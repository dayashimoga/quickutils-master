/* Focus Timer — Clean SVG Ring, Multi-Track Web Audio Ambient Mixer, PiP & CSV Log */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
function refreshIcons() { if (typeof window.lucide !== 'undefined') window.lucide.createIcons(); }
function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = 'qu-toast'; t.textContent = msg;
  c.appendChild(t); setTimeout(() => t.remove(), 2000);
}
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])); }

const CIRC = 2 * Math.PI * 108;
let settings = { focus: 25, short: 5, long: 15, autoBreak: false };
try { settings = { ...settings, ...JSON.parse(localStorage.getItem('qu_pomo_settings') || '{}') }; } catch { /* ignore */ }
let tasks = [{ id: 't1', name: 'Deep Work Sprint', done: 0, est: 4, completed: false }];
try { const st = JSON.parse(localStorage.getItem('qu_pomo_tasks') || 'null'); if (Array.isArray(st)) tasks = st; } catch { /* ignore */ }
let logs = [];
try { const sl = JSON.parse(localStorage.getItem('qu_pomo_logs') || 'null'); if (Array.isArray(sl)) logs = sl; } catch { /* ignore */ }

let mode = 'focus', activeTaskId = tasks[0]?.id || null;
let totalSec = settings.focus * 60, remainSec = totalSec, interval = null, running = false;

function saveAll() {
  localStorage.setItem('qu_pomo_settings', JSON.stringify(settings));
  localStorage.setItem('qu_pomo_tasks', JSON.stringify(tasks));
  localStorage.setItem('qu_pomo_logs', JSON.stringify(logs));
}

function fmtTime(s) { return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }

function renderTimer() {
  const txt = fmtTime(remainSec);
  $('#timerDisplay').textContent = txt;
  document.title = running ? `${txt} · ${mode === 'focus' ? 'Focus' : 'Break'}` : 'Focus Timer | QuickUtils';
  const prog = $('#ringProgress');
  prog.style.strokeDashoffset = String(CIRC * (1 - remainSec / Math.max(1, totalSec)));
  prog.style.stroke = mode === 'focus' ? '#ef4444' : '#10b981';
  const activeTask = tasks.find((t) => t.id === activeTaskId);
  $('#activeTaskLabel').textContent = activeTask ? activeTask.name : 'Select a task';
  if (window.__pipDoc) {
    const pd = window.__pipDoc.getElementById('pipDigits');
    if (pd) pd.textContent = txt;
  }
}

function playChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; g.gain.setValueAtTime(0.15, ctx.currentTime + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.14 + 0.45);
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + i * 0.14); o.stop(ctx.currentTime + i * 0.14 + 0.46);
    });
  } catch { /* ignore */ }
}

function onComplete() {
  clearInterval(interval); interval = null; running = false;
  playChime();
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification('Session Complete', { body: mode === 'focus' ? 'Great focus! Time for a break.' : 'Break finished — ready to focus?' });
  }
  const activeTask = tasks.find((t) => t.id === activeTaskId);
  if (mode === 'focus' && activeTask) activeTask.done++;
  logs.unshift({ ts: new Date().toLocaleString(), mode, mins: settings[mode], task: activeTask?.name || 'General' });
  logs = logs.slice(0, 100);
  saveAll(); renderTasks(); renderLogs();
  showToast('Session complete!');
  if (mode === 'focus' && settings.autoBreak) { setMode('short'); toggleStart(); }
  else { $('#startBtn').innerHTML = '<i data-lucide="play"></i> Start'; refreshIcons(); }
}

function toggleStart() {
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
  if (running) {
    clearInterval(interval); interval = null; running = false;
    $('#startBtn').innerHTML = '<i data-lucide="play"></i> Resume';
  } else {
    running = true;
    $('#startBtn').innerHTML = '<i data-lucide="pause"></i> Pause';
    interval = setInterval(() => {
      remainSec--;
      if (remainSec <= 0) { remainSec = 0; renderTimer(); onComplete(); return; }
      renderTimer();
    }, 1000);
  }
  refreshIcons();
}

function setMode(m) {
  mode = m;
  clearInterval(interval); interval = null; running = false;
  totalSec = settings[m] * 60; remainSec = totalSec;
  $$('#modePills .btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
  $('#startBtn').innerHTML = `<i data-lucide="play"></i> Start ${m === 'focus' ? 'Focus' : 'Break'}`;
  renderTimer(); refreshIcons();
}

$('#startBtn').addEventListener('click', toggleStart);
$('#resetBtn').addEventListener('click', () => setMode(mode));
$$('#modePills .btn').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

// ── MULTI-TRACK WEB AUDIO AMBIENT MIXER ──
const AMBIENT = [
  { id: 'rain', label: 'Rain', freq: 1200, type: 'lowpass' },
  { id: 'cafe', label: 'Cafe Murmur', freq: 650, type: 'bandpass' },
  { id: 'fire', label: 'Campfire', freq: 380, type: 'lowpass' },
  { id: 'forest', label: 'Forest Wind', freq: 900, type: 'bandpass' },
  { id: 'lofi', label: 'Lo-Fi Drone', freq: 240, type: 'drone' }
];
let ambCtx = null, ambMaster = null, ambTracks = {}, masterMuted = false;
function ensureAmb() {
  if (!ambCtx) {
    ambCtx = new (window.AudioContext || window.webkitAudioContext)();
    ambMaster = ambCtx.createGain(); ambMaster.gain.value = 1; ambMaster.connect(ambCtx.destination);
  }
  if (ambCtx.state === 'suspended') ambCtx.resume();
}
function toggleTrack(tr, on) {
  ensureAmb();
  if (on && !ambTracks[tr.id]) {
    const g = ambCtx.createGain(); g.gain.value = (parseInt($(`#vol-${tr.id}`).value, 10) || 40) / 100 * 0.28;
    if (tr.type === 'drone') {
      const o = ambCtx.createOscillator(); o.type = 'sine'; o.frequency.value = 110;
      o.connect(g).connect(ambMaster); o.start();
      ambTracks[tr.id] = { src: o, gain: g };
    } else {
      const len = ambCtx.sampleRate * 2;
      const buf = ambCtx.createBuffer(1, len, ambCtx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = ambCtx.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = ambCtx.createBiquadFilter(); f.type = tr.type; f.frequency.value = tr.freq;
      src.connect(f).connect(g).connect(ambMaster); src.start();
      ambTracks[tr.id] = { src, gain: g };
    }
  } else if (!on && ambTracks[tr.id]) {
    try { ambTracks[tr.id].src.stop(); } catch { /* ignore */ }
    delete ambTracks[tr.id];
  }
}

$('#mixerTracks').innerHTML = AMBIENT.map((t) => `
  <div class="mixer-row">
    <button class="btn btn-sm" data-amb="${t.id}">${t.label}</button>
    <input type="range" id="vol-${t.id}" min="0" max="100" value="40">
    <span class="mono" id="vtxt-${t.id}" style="font-size:0.7rem;color:var(--text-muted);text-align:right;">40%</span>
  </div>`).join('');
AMBIENT.forEach((t) => {
  const btn = document.querySelector(`[data-amb="${t.id}"]`);
  btn.addEventListener('click', () => {
    const on = !btn.classList.contains('active');
    btn.classList.toggle('active', on);
    toggleTrack(t, on);
  });
  $(`#vol-${t.id}`).addEventListener('input', (e) => {
    $(`#vtxt-${t.id}`).textContent = e.target.value + '%';
    if (ambTracks[t.id]) ambTracks[t.id].gain.gain.value = (e.target.value / 100) * 0.28;
  });
});
$('#masterMuteBtn').addEventListener('click', () => {
  masterMuted = !masterMuted;
  if (ambMaster) ambMaster.gain.value = masterMuted ? 0 : 1;
  $('#masterMuteBtn').classList.toggle('active', masterMuted);
});

// ── TASKS (Drag Reorder + Bind Active) ──
function renderTasks() {
  let dragIdx = -1;
  $('#taskList').innerHTML = tasks.map((t, i) => `
    <div class="task-item ${t.id === activeTaskId ? 'active' : ''} ${t.completed ? 'done' : ''}" draggable="true" data-ti="${i}" data-id="${t.id}">
      <span class="task-name" style="font-size:0.86rem;font-weight:600;">${esc(t.name)}</span>
      <span style="display:flex;align-items:center;gap:0.4rem;">
        <span class="mono" style="font-size:0.74rem;color:var(--text-muted);">${t.done}/${t.est}</span>
        <button class="btn btn-icon" data-tdel="${t.id}"><i data-lucide="trash-2"></i></button>
      </span>
    </div>`).join('');
  $$('.task-item').forEach((el) => {
    const idx = parseInt(el.dataset.ti, 10);
    el.addEventListener('click', (e) => { if (e.target.closest('button')) return; activeTaskId = el.dataset.id; renderTasks(); renderTimer(); });
    el.addEventListener('dragstart', () => { dragIdx = idx; });
    el.addEventListener('dragover', (e) => e.preventDefault());
    el.addEventListener('drop', (e) => {
      e.preventDefault(); if (dragIdx === idx || dragIdx < 0) return;
      const [mv] = tasks.splice(dragIdx, 1); tasks.splice(idx, 0, mv); saveAll(); renderTasks();
    });
  });
  $$('[data-tdel]').forEach((b) => b.addEventListener('click', () => {
    tasks = tasks.filter((x) => x.id !== b.dataset.tdel); saveAll(); renderTasks(); renderTimer();
  }));
  refreshIcons();
}
$('#addTaskBtn').addEventListener('click', () => {
  const n = $('#taskInput').value.trim(); if (!n) return;
  const t = { id: 't' + Date.now(), name: n, done: 0, est: parseInt($('#taskEst').value, 10) || 2, completed: false };
  tasks.push(t); if (!activeTaskId) activeTaskId = t.id;
  $('#taskInput').value = ''; saveAll(); renderTasks(); renderTimer();
});

function renderLogs() {
  $('#sessionLog').innerHTML = logs.length ? logs.map((l) => `<div style="padding:0.35rem 0;border-bottom:1px solid var(--border);"><strong>${l.mode.toUpperCase()}</strong> · ${l.mins}m · ${esc(l.task)} <span style="opacity:0.65;">(${l.ts})</span></div>`).join('') : 'No completed sessions yet.';
}
$('#exportCsvBtn').addEventListener('click', () => {
  const csv = ['Timestamp,Mode,Minutes,Task', ...logs.map((l) => `"${l.ts}",${l.mode},${l.mins},"${l.task}"`)].join('\n');
  const u = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = document.createElement('a'); a.href = u; a.download = 'focus-sessions.csv'; a.click(); URL.revokeObjectURL(u);
});

// Zen, PiP & Settings
$('#zenBtn').addEventListener('click', () => { document.body.classList.add('zen-mode'); $('#exitZenBtn').classList.remove('hidden'); });
$('#exitZenBtn').addEventListener('click', () => { document.body.classList.remove('zen-mode'); $('#exitZenBtn').classList.add('hidden'); });
$('#pipBtn').addEventListener('click', async () => {
  if ('documentPictureInPicture' in window) {
    const win = await window.documentPictureInPicture.requestWindow({ width: 220, height: 110 });
    win.document.body.style.cssText = 'margin:0;background:#0b0d14;color:#f8fafc;display:flex;align-items:center;justify-content:center;height:100vh;font-family:monospace;font-size:2rem;font-weight:800;';
    win.document.body.innerHTML = `<div id="pipDigits">${fmtTime(remainSec)}</div>`;
    window.__pipDoc = win.document;
  } else showToast('Document PiP unavailable in this browser');
});
$('#settingsBtn').addEventListener('click', () => {
  $('#setFocus').value = settings.focus; $('#setShort').value = settings.short; $('#setLong').value = settings.long; $('#setAutoBreak').checked = settings.autoBreak;
  $('#settingsModal').classList.remove('hidden');
});
$('#closeSettingsBtn').addEventListener('click', () => $('#settingsModal').classList.add('hidden'));
$('#saveSettingsBtn').addEventListener('click', () => {
  settings = { focus: parseInt($('#setFocus').value, 10) || 25, short: parseInt($('#setShort').value, 10) || 5, long: parseInt($('#setLong').value, 10) || 15, autoBreak: $('#setAutoBreak').checked };
  saveAll(); $('#settingsModal').classList.add('hidden'); setMode(mode); showToast('Settings saved');
});
$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

renderTimer(); renderTasks(); renderLogs(); refreshIcons();
window.addEventListener('load', refreshIcons);
