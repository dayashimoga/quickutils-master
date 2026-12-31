/* screen-recorder — MediaRecorder with Mic Mixing, Countdown, Pause/Resume & Playback */
'use strict';

(function () {
  const $ = s => document.querySelector(s);
  if (typeof QU !== 'undefined') QU.init({ kofi: true, discover: true });

  let stream = null;
  let micStream = null;
  let recorder = null;
  let chunks = [];
  let timerId = null;
  let elapsedSec = 0;

  function formatTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function stopTracks() {
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    if (micStream) { micStream.getTracks().forEach(t => t.stop()); micStream = null; }
  }

  function startTimer() {
    clearInterval(timerId);
    timerId = setInterval(() => {
      elapsedSec++;
      $('#timer').textContent = formatTime(elapsedSec);
    }, 1000);
  }

  function pickMimeType() {
    const candidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    return candidates.find(t => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) || 'video/webm';
  }

  async function attachMicIfRequested(baseStream) {
    if (!$('#includeMic').checked) return baseStream;
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const combined = new MediaStream([
        ...baseStream.getVideoTracks(),
        ...baseStream.getAudioTracks(),
        ...micStream.getAudioTracks()
      ]);
      return combined;
    } catch {
      return baseStream;
    }
  }

  $('#recScreen').addEventListener('click', async () => {
    stopTracks();
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      stream = await attachMicIfRequested(display);
      $('#preview').srcObject = stream;
      $('#preview').muted = true;
      $('#startBtn').disabled = false;
      $('#status').textContent = 'Screen source ready — click Start Recording';
      $('#status').style.color = '';
    } catch {
      $('#status').textContent = 'Screen capture permission was cancelled or denied.';
    }
  });

  $('#recCamera').addEventListener('click', async () => {
    stopTracks();
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: $('#includeMic').checked
      });
      $('#preview').srcObject = stream;
      $('#preview').muted = true;
      $('#startBtn').disabled = false;
      $('#status').textContent = 'Camera ready — click Start Recording';
      $('#status').style.color = '';
    } catch {
      $('#status').textContent = 'Camera permission was denied.';
    }
  });

  async function beginCapture() {
    if (!stream) return;
    chunks = [];
    elapsedSec = 0;
    $('#timer').textContent = '00:00';
    $('#downloads').innerHTML = '';

    const mimeType = pickMimeType();
    recorder = new MediaRecorder(stream, { mimeType });
    recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    recorder.onstop = () => {
      clearInterval(timerId);
      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const sizeMB = (blob.size / (1024 * 1024)).toFixed(2);
      $('#preview').srcObject = null;
      $('#preview').src = url;
      $('#preview').muted = false;
      $('#preview').controls = true;
      $('#downloads').innerHTML = `
        <a href="${url}" download="quickutils-recording-${stamp}.webm" class="btn btn-primary">
          ⬇️ Download WebM (${sizeMB} MB)
        </a>`;
      $('#status').textContent = `Recording ready (${formatTime(elapsedSec)}, ${sizeMB} MB) — preview above or download.`;
      $('#status').style.color = '#4ade80';
      $('#pauseBtn').disabled = true;
      $('#stopBtn').disabled = true;
      $('#startBtn').disabled = false;
    };

    recorder.start(250);
    startTimer();
    $('#startBtn').disabled = true;
    $('#pauseBtn').disabled = false;
    $('#pauseBtn').textContent = '⏸ Pause';
    $('#stopBtn').disabled = false;
    $('#status').textContent = '🔴 Recording in progress...';
    $('#status').style.color = '#ef4444';
  }

  $('#startBtn').addEventListener('click', () => {
    if (!stream) return;
    if ($('#useCountdown').checked) {
      let c = 3;
      $('#startBtn').disabled = true;
      $('#status').style.color = '#f59e0b';
      $('#status').textContent = `Starting in ${c}...`;
      const iv = setInterval(() => {
        c--;
        if (c <= 0) {
          clearInterval(iv);
          beginCapture();
        } else {
          $('#status').textContent = `Starting in ${c}...`;
        }
      }, 1000);
    } else {
      beginCapture();
    }
  });

  $('#pauseBtn').addEventListener('click', () => {
    if (!recorder) return;
    if (recorder.state === 'recording') {
      recorder.pause();
      clearInterval(timerId);
      $('#pauseBtn').textContent = '▶ Resume';
      $('#status').textContent = '⏸ Recording paused';
      $('#status').style.color = '#f59e0b';
    } else if (recorder.state === 'paused') {
      recorder.resume();
      startTimer();
      $('#pauseBtn').textContent = '⏸ Pause';
      $('#status').textContent = '🔴 Recording in progress...';
      $('#status').style.color = '#ef4444';
    }
  });

  $('#stopBtn').addEventListener('click', () => {
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
  });
})();
