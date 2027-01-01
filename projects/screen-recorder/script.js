(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const canvas = $('#previewCanvas');
  const ctx = canvas.getContext('2d');

  let screenStream = null, camStream = null, micStream = null;
  const screenVid = document.createElement('video'); screenVid.muted = true; screenVid.playsInline = true;
  const camVid = document.createElement('video'); camVid.muted = true; camVid.playsInline = true;

  let recorder = null, chunks = [], timerId = null, seconds = 0, drawTimer = null;
  let audioCtx = null, analyser = null, toastTimer = null;

  function showToast(msg) {
    const el = $('#quToast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  function startCompositor() {
    clearInterval(drawTimer);
    drawTimer = setInterval(() => {
      const [w, h] = $('#resSel').value.split('x').map(Number);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      ctx.fillStyle = '#05070e';
      ctx.fillRect(0, 0, w, h);

      if (screenStream && screenVid.readyState >= 2) {
        ctx.drawImage(screenVid, 0, 0, w, h);
      } else {
        ctx.fillStyle = '#64748b'; ctx.font = 'bold 28px Inter, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('Preview Stage — Select Screen / Tab', w / 2, h / 2);
      }

      if (camStream && camVid.readyState >= 2) {
        const r = Math.min(w, h) * 0.14;
        const pad = 28;
        const corner = $('#pipCorner').value;
        const cx = corner.includes('l') ? pad + r : w - pad - r;
        const cy = corner.includes('t') ? pad + r : h - pad - r;
        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
        ctx.drawImage(camVid, cx - r, cy - r, r * 2, r * 2);
        ctx.restore();
        ctx.strokeStyle = '#8b5cf6'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      }

      if (analyser) {
        const arr = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(arr);
        const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
        $('#vuFill').style.width = `${Math.min(100, (avg / 128) * 100)}%`;
      }
    }, 1000 / (+$('#fpsSel').value || 30));
  }

  async function selectScreen() {
    try {
      screenStream = await navigator.mediaDevices.getDisplayMedia({ video: { cursor: 'always' }, audio: true });
      screenVid.srcObject = screenStream;
      await screenVid.play();
      $('#startBtn').disabled = false;
      $('#statusLbl').textContent = 'Screen ready — click Start Recording';
      showToast('Screen source connected');
    } catch { showToast('Screen capture canceled'); }
  }

  async function selectCam() {
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      camVid.srcObject = camStream;
      await camVid.play();
      showToast('Webcam PiP bubble active');
    } catch { showToast('Webcam permission denied'); }
  }

  async function startRecording() {
    if (!screenStream) return showToast('Select a screen first');
    if ($('#chkCount').checked) {
      for (let i = 3; i > 0; i--) {
        $('#statusLbl').textContent = `Starting in ${i}...`;
        await new Promise(r => setTimeout(r, 1000));
      }
    }

    const AC = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AC();
    const dest = audioCtx.createMediaStreamDestination();
    analyser = audioCtx.createAnalyser(); analyser.fftSize = 128;

    if (screenStream.getAudioTracks().length) {
      const sSrc = audioCtx.createMediaStreamSource(new MediaStream(screenStream.getAudioTracks()));
      sSrc.connect(dest); sSrc.connect(analyser);
    }
    if ($('#chkMic').checked) {
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mSrc = audioCtx.createMediaStreamSource(micStream);
        mSrc.connect(dest); mSrc.connect(analyser);
      } catch {}
    }

    const canvasStream = canvas.captureStream(+$('#fpsSel').value || 30);
    const mixed = new MediaStream([...canvasStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
    chunks = [];
    recorder = new MediaRecorder(mixed, {
      mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ? 'video/webm;codecs=vp9,opus' : 'video/webm',
      videoBitsPerSecond: +$('#bpsSel').value || 5000000
    });
    recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const vid = $('#playbackVid');
      vid.src = url;
      $('#downloadLink').href = url;
      $('#resultCard').style.display = 'block';
      $('#recBadge').classList.remove('active');
      clearInterval(timerId);
      $('#startBtn').disabled = false; $('#pauseBtn').disabled = true; $('#stopBtn').disabled = true;
      $('#statusLbl').textContent = 'Recording saved locally — preview & trim below';
      showToast('Recording ready for download!');
    };
    recorder.start(500);
    seconds = 0;
    $('#recBadge').classList.add('active');
    $('#startBtn').disabled = true; $('#pauseBtn').disabled = false; $('#stopBtn').disabled = false;
    $('#statusLbl').textContent = 'Recording in progress...';
    timerId = setInterval(() => {
      seconds++;
      $('#timerVal').textContent = `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
    }, 1000);
  }

  $('#selScreenBtn').addEventListener('click', selectScreen);
  $('#selCamBtn').addEventListener('click', selectCam);
  $('#startBtn').addEventListener('click', startRecording);
  $('#pauseBtn').addEventListener('click', () => {
    if (!recorder) return;
    if (recorder.state === 'recording') { recorder.pause(); $('#pauseBtn').textContent = 'Resume'; }
    else { recorder.resume(); $('#pauseBtn').textContent = 'Pause'; }
  });
  $('#stopBtn').addEventListener('click', () => { if (recorder && recorder.state !== 'inactive') recorder.stop(); });

  /* Post-Record Trim Scrubber */
  const playbackVid = $('#playbackVid');
  const fmtTrim = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  let trimPreviewing = false;
  function updateTrimUi() {
    let s = parseFloat($('#trimStart').value) || 0;
    let e = parseFloat($('#trimEnd').value) || 0;
    if (s >= e) { s = Math.max(0, e - 0.1); $('#trimStart').value = s.toFixed(1); }
    $('#trimStartLbl').textContent = `${s.toFixed(1)}s`;
    $('#trimEndLbl').textContent = `${e.toFixed(1)}s`;
    $('#trimSummary').textContent = `${fmtTrim(s)} → ${fmtTrim(e)} (${Math.max(0, e - s).toFixed(1)}s)`;
  }
  playbackVid.addEventListener('loadedmetadata', () => {
    const dur = Number.isFinite(playbackVid.duration) && playbackVid.duration > 0 ? playbackVid.duration : Math.max(1, seconds);
    $('#trimStart').max = dur.toFixed(1); $('#trimStart').value = '0';
    $('#trimEnd').max = dur.toFixed(1); $('#trimEnd').value = dur.toFixed(1);
    updateTrimUi();
  });
  playbackVid.addEventListener('timeupdate', () => {
    if (!trimPreviewing) return;
    const e = parseFloat($('#trimEnd').value) || 0;
    if (playbackVid.currentTime >= e) {
      playbackVid.pause(); trimPreviewing = false;
    }
  });
  $('#trimStart').addEventListener('input', () => { updateTrimUi(); playbackVid.currentTime = parseFloat($('#trimStart').value) || 0; });
  $('#trimEnd').addEventListener('input', updateTrimUi);
  $('#previewTrimBtn').addEventListener('click', () => {
    trimPreviewing = true;
    playbackVid.currentTime = parseFloat($('#trimStart').value) || 0;
    playbackVid.play();
  });
  $('#exportTrimBtn').addEventListener('click', async () => {
    const startT = parseFloat($('#trimStart').value) || 0;
    const endT = parseFloat($('#trimEnd').value) || 0;
    if (endT <= startT + 0.1) return showToast('Select a valid trim range');
    if (typeof playbackVid.captureStream !== 'function') return showToast('Browser does not support captureStream trim — use Video Studio');
    $('#exportTrimBtn').disabled = true;
    $('#trimStatus').textContent = 'Trimming in real time...';
    trimPreviewing = false;
    playbackVid.pause();
    playbackVid.currentTime = startT;
    await new Promise(res => { playbackVid.onseeked = res; });
    const stream = playbackVid.captureStream();
    const tChunks = [];
    const mr = new MediaRecorder(stream, {
      mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ? 'video/webm;codecs=vp9,opus' : 'video/webm'
    });
    mr.ondataavailable = ev => { if (ev.data && ev.data.size > 0) tChunks.push(ev.data); };
    mr.onstop = () => {
      const b = new Blob(tChunks, { type: 'video/webm' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `recording-trimmed-${startT.toFixed(0)}s-${endT.toFixed(0)}s.webm`;
      a.click();
      $('#trimStatus').textContent = 'Trimmed clip exported!';
      $('#exportTrimBtn').disabled = false;
      showToast('Exported trimmed .WebM!');
    };
    mr.start(250);
    await playbackVid.play();
    const watch = setInterval(() => {
      if (playbackVid.currentTime >= endT || playbackVid.ended) {
        clearInterval(watch);
        playbackVid.pause();
        if (mr.state !== 'inactive') mr.stop();
      }
    }, 80);
  });

  $('#helpBtn').addEventListener('click', () => $('#helpModal').classList.add('open'));
  $('#closeHelpBtn').addEventListener('click', () => $('#helpModal').classList.remove('open'));
  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));

  startCompositor();
})();
