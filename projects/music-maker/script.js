/* Music Maker — Lookahead Scheduler, Velocity, Pattern Chain, Scale Roll, Web MIDI, WAV & SMF Export */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
function refreshIcons() { if (typeof window.lucide !== 'undefined') window.lucide.createIcons(); }
function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = 'qu-toast'; t.textContent = msg;
  c.appendChild(t); setTimeout(() => t.remove(), 2000);
}

const DRUMS = [
  { id: 'kick', label: 'Kick', color: '#ef4444', midi: 36 },
  { id: 'snare', label: 'Snare', color: '#f59e0b', midi: 38 },
  { id: 'hat', label: 'Hi-Hat', color: '#06b6d4', midi: 42 },
  { id: 'clap', label: 'Clap', color: '#8b5cf6', midi: 39 }
];
const NOTES = [
  { name: 'C4', midi: 60, freq: 261.63, black: false, key: 'a', pc: 0 },
  { name: 'C#4', midi: 61, freq: 277.18, black: true, key: 'w', pc: 1 },
  { name: 'D4', midi: 62, freq: 293.66, black: false, key: 's', pc: 2 },
  { name: 'D#4', midi: 63, freq: 311.13, black: true, key: 'e', pc: 3 },
  { name: 'E4', midi: 64, freq: 329.63, black: false, key: 'd', pc: 4 },
  { name: 'F4', midi: 65, freq: 349.23, black: false, key: 'f', pc: 5 },
  { name: 'F#4', midi: 66, freq: 369.99, black: true, key: 't', pc: 6 },
  { name: 'G4', midi: 67, freq: 392.00, black: false, key: 'g', pc: 7 },
  { name: 'G#4', midi: 68, freq: 415.30, black: true, key: 'y', pc: 8 },
  { name: 'A4', midi: 69, freq: 440.00, black: false, key: 'h', pc: 9 },
  { name: 'A#4', midi: 70, freq: 466.16, black: true, key: 'u', pc: 10 },
  { name: 'B4', midi: 71, freq: 493.88, black: false, key: 'j', pc: 11 },
  { name: 'C5', midi: 72, freq: 523.25, black: false, key: 'k', pc: 0 }
];
const MELODY_ROWS = ['G4', 'F4', 'D#4', 'D4', 'C4'];
const SCALES = {
  chromatic: [0,1,2,3,4,5,6,7,8,9,10,11],
  cminor: [0,2,3,5,7,8,10],
  cmajor: [0,2,4,5,7,9,11],
  pentatonic: [0,3,5,7,10],
  dorian: [0,2,3,5,7,9,10]
};

function makeEmptyPattern() {
  return {
    drums: Object.fromEntries(DRUMS.map((d) => [d.id, Array(16).fill(0)])),
    melody: Object.fromEntries(MELODY_ROWS.map((n) => [n, Array(16).fill(0)]))
  };
}
let patterns = [makeEmptyPattern(), makeEmptyPattern(), makeEmptyPattern(), makeEmptyPattern()];
patterns[0].drums.kick = [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0];
patterns[0].drums.snare = [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0];
patterns[0].drums.hat = [0.65,0,1,0, 0.65,0,1,0, 0.65,0,1,0, 0.65,0,1,0.3];
patterns[0].melody.C4[0] = 1; patterns[0].melody['D#4'][6] = 1; patterns[0].melody.G4[10] = 1;

let editPat = 0, chain = [0, 0, 1, 2], chainPos = 0;
let bpm = 120, swing = 0, wave = 'sawtooth', vizMode = 'wave';
let audioCtx = null, masterGain = null, analyser = null;
let isPlaying = false, curStep = 0, nextNoteTime = 0, schedTimer = null;

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain(); masterGain.gain.value = 0.72;
    analyser = audioCtx.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.8;
    masterGain.connect(analyser); analyser.connect(audioCtx.destination);
    startViz();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

function trigDrum(ctx, dest, id, when, vel = 1) {
  if (id === 'kick') {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(145, when); o.frequency.exponentialRampToValueAtTime(40, when + 0.2);
    g.gain.setValueAtTime(0.85 * vel, when); g.gain.exponentialRampToValueAtTime(0.001, when + 0.24);
    o.connect(g).connect(dest); o.start(when); o.stop(when + 0.26);
  } else {
    const dur = id === 'hat' ? 0.06 : id === 'clap' ? 0.14 : 0.16;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = id === 'hat' ? 'highpass' : 'bandpass'; f.frequency.value = id === 'hat' ? 6800 : 1500;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.45 * vel, when); g.gain.exponentialRampToValueAtTime(0.001, when + dur);
    src.connect(f).connect(g).connect(dest); src.start(when); src.stop(when + dur);
  }
}
function trigNote(ctx, dest, freq, when, dur = 0.22, vel = 0.35) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = wave; o.frequency.value = freq;
  g.gain.setValueAtTime(vel, when); g.gain.exponentialRampToValueAtTime(0.001, when + dur);
  o.connect(g).connect(dest); o.start(when); o.stop(when + dur + 0.02);
}

// Lookahead Scheduler
function scheduler() {
  const stepDur = 60.0 / bpm / 4.0;
  while (nextNoteTime < audioCtx.currentTime + 0.1) {
    const patIdx = chain[chainPos % chain.length];
    const pat = patterns[patIdx] || patterns[0];
    const sw = (curStep % 2 === 1) ? stepDur * (swing / 100) * 0.66 : 0;
    const t = nextNoteTime + sw;
    DRUMS.forEach((d) => { const v = pat.drums[d.id][curStep]; if (v > 0) trigDrum(audioCtx, masterGain, d.id, t, v); });
    MELODY_ROWS.forEach((n) => {
      if (pat.melody[n][curStep]) {
        const noteObj = NOTES.find((x) => x.name === n);
        if (noteObj) trigNote(audioCtx, masterGain, noteObj.freq, t, stepDur * 1.4, 0.26);
      }
    });
    const stSnap = curStep, cpSnap = chainPos % chain.length;
    setTimeout(() => {
      $$('.pad-cell').forEach((c) => c.classList.toggle('playhead', parseInt(c.dataset.s, 10) === stSnap));
      $$('.seq-num').forEach((n) => n.classList.toggle('now', parseInt(n.dataset.s, 10) === stSnap));
      $$('.chain-pill').forEach((p, i) => p.classList.toggle('playing', i === cpSnap));
    }, Math.max(0, (t - audioCtx.currentTime) * 1000));
    nextNoteTime += stepDur;
    curStep = (curStep + 1) % 16;
    if (curStep === 0) chainPos = (chainPos + 1) % chain.length;
  }
}

$('#playBtn').addEventListener('click', () => {
  ensureAudio(); if (isPlaying) return;
  isPlaying = true; curStep = 0; chainPos = 0; nextNoteTime = audioCtx.currentTime + 0.05;
  schedTimer = setInterval(scheduler, 25);
});
$('#stopBtn').addEventListener('click', () => {
  isPlaying = false; clearInterval(schedTimer);
  $$('.pad-cell').forEach((c) => c.classList.remove('playhead'));
});

// Visualizer
function startViz() {
  const c = $('#vizCanvas'), ctx = c.getContext('2d');
  const data = new Uint8Array(analyser.frequencyBinCount);
  (function draw() {
    requestAnimationFrame(draw);
    ctx.clearRect(0, 0, c.width, c.height);
    if (vizMode === 'wave') {
      analyser.getByteTimeDomainData(data);
      ctx.strokeStyle = '#8b5cf6'; ctx.lineWidth = 2.2; ctx.beginPath();
      const sw = c.width / data.length;
      for (let i = 0; i < data.length; i++) {
        const y = (data[i] / 128) * (c.height / 2);
        if (i === 0) ctx.moveTo(0, y); else ctx.lineTo(i * sw, y);
      }
      ctx.stroke();
    } else {
      analyser.getByteFrequencyData(data);
      const bars = 32, bw = c.width / bars - 2;
      ctx.fillStyle = '#a78bfa';
      for (let i = 0; i < bars; i++) {
        const h = (data[i * 2] / 255) * (c.height - 8);
        ctx.fillRect(i * (bw + 2), c.height - h, bw, Math.max(2, h));
      }
    }
  })();
}

// Offline WAV Export
function bufferToWav(buffer) {
  const nc = buffer.numberOfChannels, len = buffer.length * nc * 2 + 44;
  const ab = new ArrayBuffer(len), dv = new DataView(ab);
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); dv.setUint32(4, len - 8, true); ws(8, 'WAVE'); ws(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, nc, true);
  dv.setUint32(24, buffer.sampleRate, true); dv.setUint32(28, buffer.sampleRate * nc * 2, true);
  dv.setUint16(32, nc * 2, true); dv.setUint16(34, 16, true); ws(36, 'data'); dv.setUint32(40, len - 44, true);
  const chs = Array.from({ length: nc }, (_, i) => buffer.getChannelData(i));
  let off = 44;
  for (let i = 0; i < buffer.length; i++) for (let c = 0; c < nc; c++) {
    const s = Math.max(-1, Math.min(1, chs[c][i])); dv.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true); off += 2;
  }
  return new Blob([ab], { type: 'audio/wav' });
}
$('#exportWavBtn').addEventListener('click', async () => {
  const stepDur = 60.0 / bpm / 4.0;
  const totalSteps = 32;
  const off = new OfflineAudioContext(2, Math.ceil(44100 * (totalSteps * stepDur + 0.4)), 44100);
  const g = off.createGain(); g.gain.value = 0.72; g.connect(off.destination);
  const pat = patterns[editPat];
  for (let s = 0; s < totalSteps; s++) {
    const i = s % 16; const t = s * stepDur + (i % 2 === 1 ? stepDur * (swing / 100) * 0.66 : 0);
    DRUMS.forEach((d) => { const v = pat.drums[d.id][i]; if (v > 0) trigDrum(off, g, d.id, t, v); });
    MELODY_ROWS.forEach((n) => { if (pat.melody[n][i]) trigNote(off, g, NOTES.find((x) => x.name === n).freq, t, stepDur * 1.4, 0.25); });
  }
  const blob = bufferToWav(await off.startRendering());
  const u = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = u; a.download = `music-maker-p${editPat + 1}.wav`; a.click(); URL.revokeObjectURL(u);
  showToast('Exported 16-bit PCM WAV');
});

// Minimal Standard MIDI File Type 0 Export (.mid)
$('#exportMidBtn').addEventListener('click', () => {
  const tpq = 480, stepTicks = tpq / 4;
  const evs = [];
  const pat = patterns[editPat];
  for (let s = 0; s < 16; s++) {
    DRUMS.forEach((d) => {
      if (pat.drums[d.id][s] > 0) {
        evs.push({ tick: s * stepTicks, bytes: [0x99, d.midi, Math.round(pat.drums[d.id][s] * 110)] });
        evs.push({ tick: s * stepTicks + 90, bytes: [0x89, d.midi, 0] });
      }
    });
    MELODY_ROWS.forEach((n) => {
      if (pat.melody[n][s]) {
        const mn = NOTES.find((x) => x.name === n).midi;
        evs.push({ tick: s * stepTicks, bytes: [0x90, mn, 100] });
        evs.push({ tick: s * stepTicks + stepTicks, bytes: [0x80, mn, 0] });
      }
    });
  }
  evs.sort((a, b) => a.tick - b.tick);
  const trk = [];
  const vlq = (v) => { const out = [v & 0x7f]; while ((v >>= 7) > 0) out.unshift((v & 0x7f) | 0x80); return out; };
  let last = 0;
  evs.forEach((e) => { trk.push(...vlq(e.tick - last), ...e.bytes); last = e.tick; });
  trk.push(0x00, 0xff, 0x2f, 0x00);
  const len = trk.length;
  const smf = new Uint8Array([
    0x4d,0x54,0x68,0x64, 0,0,0,6, 0,0, 0,1, (tpq>>8)&255, tpq&255,
    0x4d,0x54,0x72,0x6b, (len>>>24)&255, (len>>>16)&255, (len>>>8)&255, len&255, ...trk
  ]);
  const u = URL.createObjectURL(new Blob([smf], { type: 'audio/midi' }));
  const a = document.createElement('a'); a.href = u; a.download = `music-maker-p${editPat + 1}.mid`; a.click(); URL.revokeObjectURL(u);
  showToast('Exported Standard MIDI (.mid)');
});

// UI Rendering
function renderChain() {
  $('#chainBar').innerHTML = chain.map((p, i) => `<button class="chain-pill" data-ci="${i}">P${p + 1}</button>`).join('');
  $$('.chain-pill').forEach((b) => b.addEventListener('click', () => {
    const i = parseInt(b.dataset.ci, 10); chain[i] = (chain[i] + 1) % 4; renderChain();
  }));
}
function renderGrids() {
  const pat = patterns[editPat];
  let dh = `<div></div>` + Array.from({ length: 16 }, (_, i) => `<div class="seq-num" data-s="${i}">${i + 1}</div>`).join('');
  DRUMS.forEach((d) => {
    dh += `<div class="seq-lbl">${d.label}</div>`;
    for (let s = 0; s < 16; s++) {
      const v = pat.drums[d.id][s];
      const alt = Math.floor(s / 4) % 2 === 1 ? ' alt' : '';
      dh += `<div class="pad-cell${alt}${v > 0 ? ' on' : ''}" style="--row-color:${d.color};opacity:${v > 0 ? Math.max(0.35, v) : 1};" data-d="${d.id}" data-s="${s}"></div>`;
    }
  });
  $('#drumGrid').innerHTML = dh;
  $$('#drumGrid .pad-cell').forEach((c) => {
    const d = c.dataset.d, s = parseInt(c.dataset.s, 10);
    c.addEventListener('click', () => { pat.drums[d][s] = pat.drums[d][s] > 0 ? 0 : 1; renderGrids(); });
    c.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const cur = pat.drums[d][s];
      pat.drums[d][s] = cur >= 0.9 ? 0.65 : cur >= 0.6 ? 0.3 : 1;
      renderGrids();
    });
  });

  let mh = `<div></div>` + Array.from({ length: 16 }, (_, i) => `<div class="seq-num" data-s="${i}">${i + 1}</div>`).join('');
  MELODY_ROWS.forEach((n) => {
    mh += `<div class="seq-lbl">${n}</div>`;
    for (let s = 0; s < 16; s++) {
      const on = pat.melody[n][s];
      const alt = Math.floor(s / 4) % 2 === 1 ? ' alt' : '';
      mh += `<div class="pad-cell${alt}${on ? ' on' : ''}" style="--row-color:#22d3ee;" data-n="${n}" data-s="${s}"></div>`;
    }
  });
  $('#melodyGrid').innerHTML = mh;
  $$('#melodyGrid .pad-cell').forEach((c) => c.addEventListener('click', () => {
    const n = c.dataset.n, s = parseInt(c.dataset.s, 10);
    pat.melody[n][s] = pat.melody[n][s] ? 0 : 1; renderGrids();
  }));
}
function renderPiano() {
  const sc = SCALES[$('#scaleSelect').value] || SCALES.chromatic;
  $('#pianoKeys').innerHTML = NOTES.map((n) => `<div class="p-key ${n.black ? 'black' : ''} ${sc.includes(n.pc) ? 'in-scale' : ''}" data-note="${n.name}">${n.key.toUpperCase()}</div>`).join('');
  $$('.p-key').forEach((k) => k.addEventListener('pointerdown', () => {
    ensureAudio(); const n = NOTES.find((x) => x.name === k.dataset.note);
    trigNote(audioCtx, masterGain, n.freq, audioCtx.currentTime, 0.35, 0.35);
    k.classList.add('pressed'); setTimeout(() => k.classList.remove('pressed'), 140);
  }));
}

// Controls
$('#bpmSlider').addEventListener('input', (e) => { bpm = parseInt(e.target.value, 10); $('#bpmVal').textContent = bpm; });
$('#swingSlider').addEventListener('input', (e) => { swing = parseInt(e.target.value, 10); $('#swingVal').textContent = swing + '%'; });
$('#waveSelect').addEventListener('change', (e) => { wave = e.target.value; });
$('#scaleSelect').addEventListener('change', renderPiano);
$('#patternSelect').addEventListener('change', (e) => { editPat = parseInt(e.target.value, 10); renderGrids(); });
$('#clearPatBtn').addEventListener('click', () => { patterns[editPat] = makeEmptyPattern(); renderGrids(); });
$('#addChainBtn').addEventListener('click', () => { chain.push(editPat); renderChain(); });
$('#toggleRollBtn').addEventListener('click', () => $('#rollWrap').classList.toggle('hidden'));
$('#vizWaveBtn').addEventListener('click', () => { vizMode = 'wave'; $('#vizWaveBtn').classList.add('active'); $('#vizSpecBtn').classList.remove('active'); });
$('#vizSpecBtn').addEventListener('click', () => { vizMode = 'spec'; $('#vizSpecBtn').classList.add('active'); $('#vizWaveBtn').classList.remove('active'); });

// Web MIDI
$('#midiConnectBtn').addEventListener('click', async () => {
  if (!navigator.requestMIDIAccess) return showToast('Web MIDI unavailable in this browser');
  try {
    const access = await navigator.requestMIDIAccess();
    for (const input of access.inputs.values()) {
      input.onmidimessage = (m) => {
        const [cmd, note, vel] = m.data;
        if (cmd === 144 && vel > 0) {
          ensureAudio();
          const freq = 440 * Math.pow(2, (note - 69) / 12);
          trigNote(audioCtx, masterGain, freq, audioCtx.currentTime, 0.35, (vel / 127) * 0.4);
        }
      };
    }
    showToast(`MIDI ready (${access.inputs.size} input(s))`);
  } catch { showToast('MIDI access denied'); }
});

// Share Song via URL Hash
$('#shareBtn').addEventListener('click', async () => {
  history.replaceState(null, '', '#song=' + btoa(JSON.stringify({ bpm, swing, patterns, chain, wave })));
  try { await navigator.clipboard.writeText(location.href); } catch { /* ignore */ }
  showToast('Song link copied to clipboard');
});
if (location.hash.startsWith('#song=')) {
  try {
    const s = JSON.parse(atob(location.hash.slice(6)));
    if (s.bpm) { bpm = s.bpm; $('#bpmSlider').value = bpm; $('#bpmVal').textContent = bpm; }
    if (s.swing != null) { swing = s.swing; $('#swingSlider').value = swing; $('#swingVal').textContent = swing + '%'; }
    if (Array.isArray(s.patterns)) patterns = s.patterns;
    if (Array.isArray(s.chain)) chain = s.chain;
    if (s.wave) { wave = s.wave; $('#waveSelect').value = wave; }
  } catch { /* ignore */ }
}

document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const n = NOTES.find((x) => x.key === e.key.toLowerCase());
  if (n) {
    ensureAudio(); trigNote(audioCtx, masterGain, n.freq, audioCtx.currentTime, 0.35, 0.35);
    const el = document.querySelector(`.p-key[data-note="${n.name}"]`);
    if (el) { el.classList.add('pressed'); setTimeout(() => el.classList.remove('pressed'), 120); }
  }
});
$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

renderChain(); renderGrids(); renderPiano(); refreshIcons();
window.addEventListener('load', refreshIcons);
