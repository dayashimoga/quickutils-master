/* Sound Board Pro — Lookahead Web Audio Engine */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

function refreshIcons() { if (typeof window.lucide !== 'undefined') window.lucide.createIcons(); }
function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = 'qu-toast'; t.textContent = msg;
  c.appendChild(t); setTimeout(() => t.remove(), 2000);
}

const PADS = [
  { id: 'kick', label: 'Kick', key: '1', color: '#ef4444' },
  { id: 'snare', label: 'Snare', key: '2', color: '#f59e0b' },
  { id: 'hihat', label: 'Hi-Hat', key: '3', color: '#eab308' },
  { id: 'laser', label: 'Laser', key: 'Q', color: '#10b981' },
  { id: 'jump', label: 'Jump', key: 'W', color: '#3b82f6' },
  { id: 'coin', label: 'Coin', key: 'E', color: '#06b6d4' },
  { id: 'explosion', label: 'Explode', key: 'A', color: '#8b5cf6' },
  { id: 'powerup', label: 'Powerup', key: 'S', color: '#ec4899' },
  { id: 'blip', label: 'Blip', key: 'D', color: '#a855f7' }
];
const SEQ_TRACKS = ['kick', 'snare', 'hihat', 'blip'];
const PRESETS = {
  house: {
    bpm: 124, swing: 8,
    grid: {
      kick: [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
      snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
      hihat: [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
      blip: [0,0,0,1, 0,0,1,0, 0,1,0,0, 0,0,1,0]
    }
  },
  trap: {
    bpm: 140, swing: 5,
    grid: {
      kick: [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0],
      snare: [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
      hihat: [1,1,1,1, 1,0,1,1, 1,1,1,0, 1,1,1,1],
      blip: [1,0,0,0, 0,0,0,1, 0,0,0,0, 0,1,0,0]
    }
  },
  synthwave: {
    bpm: 108, swing: 0,
    grid: {
      kick: [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
      snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,1,0],
      hihat: [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,1],
      blip: [1,0,1,0, 0,1,0,1, 1,0,1,0, 0,0,1,0]
    }
  },
  lofi: {
    bpm: 86, swing: 28,
    grid: {
      kick: [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
      snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1],
      hihat: [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
      blip: [0,0,1,0, 0,0,0,0, 0,1,0,0, 0,0,0,1]
    }
  }
};

let audioCtx = null, masterGain = null, analyser = null;
let vizMode = 'osc';
let bpm = 120, swing = 0, kit = '808';
let customBuffers = {}; // padId -> AudioBuffer
let muted = {}, soloed = {};
let grid = JSON.parse(JSON.stringify(PRESETS.house.grid));
let isPlaying = false, currentStep = 0, nextNoteTime = 0, schedulerId = null;

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = parseInt($('#masterVol').value, 10) / 100;
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.8;
    masterGain.connect(analyser);
    analyser.connect(audioCtx.destination);
    startVisualizer();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

function triggerSynthOnCtx(ctx, dest, type, when, activeKit, buffersMap) {
  if (buffersMap[type]) {
    const src = ctx.createBufferSource();
    src.buffer = buffersMap[type];
    src.connect(dest);
    src.start(when);
    return;
  }
  const wave = activeKit === 'retro' ? 'square' : activeKit === 'scifi' ? 'sawtooth' : activeKit === 'lofi' ? 'triangle' : 'sine';
  if (type === 'kick') {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = activeKit === 'retro' ? 'square' : 'sine';
    const startF = activeKit === 'scifi' ? 220 : 145;
    osc.frequency.setValueAtTime(startF, when);
    osc.frequency.exponentialRampToValueAtTime(38, when + 0.22);
    g.gain.setValueAtTime(0.9, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.26);
    osc.connect(g).connect(dest); osc.start(when); osc.stop(when + 0.28);
  } else if (type === 'snare' || type === 'hihat' || type === 'explosion') {
    const dur = type === 'explosion' ? 0.45 : type === 'snare' ? 0.16 : 0.06;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = type === 'hihat' ? 'highpass' : type === 'explosion' ? 'lowpass' : 'bandpass';
    filt.frequency.value = activeKit === 'lofi' ? 900 : type === 'hihat' ? 6500 : type === 'snare' ? 1400 : 420;
    const g = ctx.createGain();
    g.gain.setValueAtTime(type === 'hihat' ? 0.3 : 0.55, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + dur);
    src.connect(filt).connect(g).connect(dest); src.start(when); src.stop(when + dur);
  } else {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = wave;
    const base = { laser: 880, jump: 320, coin: 980, powerup: 440, blip: 580 }[type] || 440;
    const end = { laser: 140, jump: 640, coin: 1480, powerup: 1120, blip: 460 }[type] || 320;
    osc.frequency.setValueAtTime(base, when);
    osc.frequency.exponentialRampToValueAtTime(end, when + 0.16);
    g.gain.setValueAtTime(0.32, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.2);
    osc.connect(g).connect(dest); osc.start(when); osc.stop(when + 0.22);
  }
}

function flashPad(padId) {
  const el = document.querySelector(`.pad[data-id="${padId}"]`);
  if (!el) return;
  el.classList.add('triggered');
  setTimeout(() => el.classList.remove('triggered'), 120);
}

function playPad(padId) {
  ensureAudio();
  triggerSynthOnCtx(audioCtx, masterGain, padId, audioCtx.currentTime, kit, customBuffers);
  flashPad(padId);
}

// ── LIVE VISUALIZER ──
function startVisualizer() {
  const canvas = $('#vizCanvas');
  const ctx = canvas.getContext('2d');
  const bufLen = analyser.frequencyBinCount;
  const data = new Uint8Array(bufLen);

  function draw() {
    requestAnimationFrame(draw);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (vizMode === 'osc') {
      analyser.getByteTimeDomainData(data);
      ctx.save();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#8b5cf6';
      ctx.shadowColor = '#8b5cf6';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      const slice = canvas.width / bufLen;
      for (let i = 0; i < bufLen; i++) {
        const y = (data[i] / 128.0) * (canvas.height / 2);
        if (i === 0) ctx.moveTo(0, y);
        else ctx.lineTo(i * slice, y);
      }
      ctx.stroke();
      ctx.restore();
    } else {
      analyser.getByteFrequencyData(data);
      const bars = 32;
      const bw = canvas.width / bars - 2;
      const grad = ctx.createLinearGradient(0, canvas.height, 0, 0);
      grad.addColorStop(0, '#6366f1');
      grad.addColorStop(1, '#c084fc');
      ctx.fillStyle = grad;
      for (let i = 0; i < bars; i++) {
        const h = (data[i * 2] / 255) * (canvas.height - 8);
        const x = i * (bw + 2);
        ctx.beginPath();
        ctx.roundRect(x, canvas.height - h - 2, bw, Math.max(2, h), 3);
        ctx.fill();
      }
    }
  }
  draw();
}

// ── LOOKAHEAD 16-STEP SCHEDULER ──
const scheduleAheadTime = 0.1;
const lookahead = 25;

function stepAllowed(track) {
  const anySolo = Object.values(soloed).some(Boolean);
  if (anySolo) return Boolean(soloed[track]);
  return !muted[track];
}

function scheduleNote(step, time) {
  for (const track of SEQ_TRACKS) {
    if (grid[track]?.[step] && stepAllowed(track)) {
      triggerSynthOnCtx(audioCtx, masterGain, track, time, kit, customBuffers);
    }
  }
  const delayMs = Math.max(0, (time - audioCtx.currentTime) * 1000);
  setTimeout(() => {
    $$('.step-cell').forEach((c) => c.classList.toggle('playhead', parseInt(c.dataset.step, 10) === step));
    $$('.seq-step-num').forEach((n) => n.classList.toggle('current', parseInt(n.dataset.step, 10) === step));
  }, delayMs);
}

function scheduler() {
  const stepDur = 60.0 / bpm / 4.0;
  while (nextNoteTime < audioCtx.currentTime + scheduleAheadTime) {
    const swingDelay = (currentStep % 2 === 1) ? stepDur * (swing / 100) * 0.66 : 0;
    scheduleNote(currentStep, nextNoteTime + swingDelay);
    nextNoteTime += stepDur;
    currentStep = (currentStep + 1) % 16;
  }
}

$('#btnSeqPlay').addEventListener('click', () => {
  ensureAudio();
  if (isPlaying) return;
  isPlaying = true;
  currentStep = 0;
  nextNoteTime = audioCtx.currentTime + 0.05;
  schedulerId = setInterval(scheduler, lookahead);
});
$('#btnSeqStop').addEventListener('click', () => {
  isPlaying = false;
  clearInterval(schedulerId);
  $$('.step-cell').forEach((c) => c.classList.remove('playhead'));
});

// ── OFFLINE WAV EXPORT (16-bit PCM) ──
function audioBufferToWav(buffer) {
  const numCh = buffer.numberOfChannels;
  const len = buffer.length * numCh * 2 + 44;
  const ab = new ArrayBuffer(len);
  const view = new DataView(ab);
  const writeStr = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF'); view.setUint32(4, len - 8, true); writeStr(8, 'WAVE');
  writeStr(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true); view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * numCh * 2, true); view.setUint16(32, numCh * 2, true);
  view.setUint16(34, 16, true); writeStr(36, 'data'); view.setUint32(40, len - 44, true);
  const channels = Array.from({ length: numCh }, (_, c) => buffer.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}

$('#btnExportWav').addEventListener('click', async () => {
  const bars = parseInt($('#exportBars').value, 10);
  const stepDur = 60.0 / bpm / 4.0;
  const totalSteps = bars * 16;
  const durationSec = totalSteps * stepDur + 0.35;
  const sampleRate = 44100;
  const off = new OfflineAudioContext(2, Math.ceil(sampleRate * durationSec), sampleRate);
  const g = off.createGain(); g.gain.value = parseInt($('#masterVol').value, 10) / 100; g.connect(off.destination);
  for (let s = 0; s < totalSteps; s++) {
    const idx = s % 16;
    const sw = (idx % 2 === 1) ? stepDur * (swing / 100) * 0.66 : 0;
    const t = s * stepDur + sw;
    for (const track of SEQ_TRACKS) {
      if (grid[track]?.[idx] && stepAllowed(track)) triggerSynthOnCtx(off, g, track, t, kit, customBuffers);
    }
  }
  const rendered = await off.startRendering();
  const wav = audioBufferToWav(rendered);
  const u = URL.createObjectURL(wav);
  const a = document.createElement('a'); a.href = u; a.download = `soundboard-${bpm}bpm-${bars}bars.wav`;
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u);
  showToast('Exported 16-bit PCM WAV loop');
});

// ── UI RENDERING ──
function renderPads() {
  $('#padGrid').innerHTML = PADS.map((p) => `
    <div class="pad" data-id="${p.id}" style="--pad-color:${p.color};">
      <div class="pad-top"><span class="pad-name">${p.label}</span><span class="pad-key">${p.key}</span></div>
      <div class="pad-sub">
        <span>${customBuffers[p.id] ? 'Custom Sample' : kit.toUpperCase() + ' Synth'}</span>
        ${customBuffers[p.id] ? `<button class="pad-reset" data-reset="${p.id}">Reset</button>` : ''}
      </div>
    </div>
  `).join('');

  $$('#padGrid .pad').forEach((el) => {
    const id = el.dataset.id;
    el.addEventListener('pointerdown', (e) => { if (!e.target.closest('.pad-reset')) playPad(id); });
    el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('dragover'); });
    el.addEventListener('dragleave', () => el.classList.remove('dragover'));
    el.addEventListener('drop', async (e) => {
      e.preventDefault(); el.classList.remove('dragover');
      const file = e.dataTransfer.files[0];
      if (!file) return;
      ensureAudio();
      try {
        customBuffers[id] = await audioCtx.decodeAudioData(await file.arrayBuffer());
        renderPads();
        showToast(`Loaded ${file.name} onto ${id}`);
      } catch {
        showToast('Could not decode audio file');
      }
    });
  });
  $$('[data-reset]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation(); delete customBuffers[b.dataset.reset]; renderPads();
  }));
}

function renderSequencer() {
  let html = `<div></div>` + Array.from({ length: 16 }, (_, i) => `<div class="seq-step-num" data-step="${i}">${i + 1}</div>`).join('');
  for (const track of SEQ_TRACKS) {
    html += `<div class="seq-label"><span>${track.toUpperCase()}</span><span style="display:flex;gap:2px;"><button class="ms-btn ${muted[track]?'muted':''}" data-m="${track}">M</button><button class="ms-btn ${soloed[track]?'solo':''}" data-s="${track}">S</button></span></div>`;
    for (let i = 0; i < 16; i++) {
      const alt = Math.floor(i / 4) % 2 === 1 ? ' alt-group' : '';
      const on = grid[track]?.[i] ? ' on' : '';
      html += `<div class="step-cell${alt}${on}" data-track="${track}" data-step="${i}"></div>`;
    }
  }
  $('#sequencerGrid').innerHTML = html;
  $$('.step-cell').forEach((c) => c.addEventListener('click', () => {
    const tr = c.dataset.track, st = parseInt(c.dataset.step, 10);
    grid[tr][st] = grid[tr][st] ? 0 : 1;
    c.classList.toggle('on', Boolean(grid[tr][st]));
  }));
  $$('[data-m]').forEach((b) => b.addEventListener('click', () => { muted[b.dataset.m] = !muted[b.dataset.m]; renderSequencer(); }));
  $$('[data-s]').forEach((b) => b.addEventListener('click', () => { soloed[b.dataset.s] = !soloed[b.dataset.s]; renderSequencer(); }));
}

// Controls
$('#masterVol').addEventListener('input', (e) => { $('#volVal').textContent = e.target.value + '%'; if (masterGain) masterGain.gain.value = e.target.value / 100; });
$('#seqBpm').addEventListener('input', (e) => { bpm = parseInt(e.target.value, 10); $('#bpmVal').textContent = bpm; });
$('#seqSwing').addEventListener('input', (e) => { swing = parseInt(e.target.value, 10); $('#swingVal').textContent = swing + '%'; });
$('#kitSelect').addEventListener('change', (e) => { kit = e.target.value; renderPads(); });
$('#vizOscBtn').addEventListener('click', () => { vizMode = 'osc'; $('#vizOscBtn').classList.add('active'); $('#vizSpecBtn').classList.remove('active'); });
$('#vizSpecBtn').addEventListener('click', () => { vizMode = 'spec'; $('#vizSpecBtn').classList.add('active'); $('#vizOscBtn').classList.remove('active'); });
$('#btnClearSeq').addEventListener('click', () => { SEQ_TRACKS.forEach((t) => grid[t] = Array(16).fill(0)); renderSequencer(); });
$$('[data-preset]').forEach((b) => b.addEventListener('click', () => {
  const p = PRESETS[b.dataset.preset]; if (!p) return;
  bpm = p.bpm; swing = p.swing; grid = JSON.parse(JSON.stringify(p.grid));
  $('#seqBpm').value = bpm; $('#bpmVal').textContent = bpm;
  $('#seqSwing').value = swing; $('#swingVal').textContent = swing + '%';
  renderSequencer(); showToast(`Loaded ${b.dataset.preset} beat`);
}));

// Share Beat via URL Hash
$('#shareBeatBtn').addEventListener('click', async () => {
  const payload = btoa(JSON.stringify({ bpm, swing, kit, grid }));
  const url = `${location.origin}${location.pathname}#beat=${payload}`;
  history.replaceState(null, '', `#beat=${payload}`);
  try { await navigator.clipboard.writeText(url); } catch { /* ignore */ }
  showToast('Beat link copied to clipboard');
});
if (location.hash.startsWith('#beat=')) {
  try {
    const parsed = JSON.parse(atob(location.hash.slice(6)));
    if (parsed.bpm) { bpm = parsed.bpm; $('#seqBpm').value = bpm; $('#bpmVal').textContent = bpm; }
    if (parsed.swing != null) { swing = parsed.swing; $('#seqSwing').value = swing; $('#swingVal').textContent = swing + '%'; }
    if (parsed.kit) { kit = parsed.kit; $('#kitSelect').value = kit; }
    if (parsed.grid) grid = parsed.grid;
  } catch { /* ignore */ }
}

// Keyboard triggers
document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const p = PADS.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
  if (p) playPad(p.id);
});
$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

renderPads();
renderSequencer();
refreshIcons();
window.addEventListener('load', refreshIcons);
