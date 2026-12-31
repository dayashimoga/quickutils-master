/* Habit Tracker — qu_habits_v2 Schema, Freeze Days, Numeric Steppers & 52-Week Heatmap */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
function refreshIcons() { if (typeof window.lucide !== 'undefined') window.lucide.createIcons(); }
function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = 'qu-toast'; t.textContent = msg;
  c.appendChild(t); setTimeout(() => t.remove(), 2000);
}
function todayStr(offsetDays = 0) {
  const d = new Date(); d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])); }

const DEFAULT_HABITS = [
  { id: 'h1', name: 'Read 20 Pages', category: 'Learning', timeOfDay: 'evening', type: 'numeric', target: 20, unit: 'pages', color: '#8b5cf6', logs: { [todayStr()]: { value: 10, status: 'partial' } } },
  { id: 'h2', name: 'Morning Walk', category: 'Health', timeOfDay: 'morning', type: 'boolean', target: 1, unit: '', color: '#10b981', logs: { [todayStr(-1)]: { value: 1, status: 'done' }, [todayStr()]: { value: 1, status: 'done' } } },
  { id: 'h3', name: 'Hydration', category: 'Health', timeOfDay: 'anytime', type: 'numeric', target: 8, unit: 'glasses', color: '#38bdf8', logs: { [todayStr()]: { value: 4, status: 'partial' } } }
];

let habits = structuredClone(DEFAULT_HABITS);
let editingId = null;
try {
  const saved = JSON.parse(localStorage.getItem('qu_habits_v2') || 'null');
  if (Array.isArray(saved) && saved.length) habits = saved;
} catch { /* ignore */ }
function save() { localStorage.setItem('qu_habits_v2', JSON.stringify(habits)); }

function calcStreak(h) {
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const entry = h.logs?.[todayStr(-i)];
    if (!entry) { if (i === 0) continue; break; }
    if (entry.status === 'done') streak++;
    else if (entry.status === 'freeze') continue; // preserves streak without incrementing
    else break;
  }
  return streak;
}

function renderHabits() {
  const today = todayStr();
  $('#todayLabel').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  let doneCount = 0, best = 0;

  $('#habitsList').innerHTML = habits.map((h) => {
    const log = h.logs?.[today] || { value: 0, status: 'none', note: '' };
    const isDone = log.status === 'done';
    const isFreeze = log.status === 'freeze';
    if (isDone) doneCount++;
    const st = calcStreak(h);
    if (st > best) best = st;
    const pct = h.type === 'numeric' ? Math.min(100, Math.round((log.value / Math.max(1, h.target)) * 100)) : (isDone ? 100 : 0);

    return `
      <div class="habit-card">
        <div class="habit-top">
          <div>
            <div class="habit-title"><span class="habit-dot" style="background:${h.color};"></span>${esc(h.name)}</div>
            <div class="habit-meta">${h.timeOfDay} · Streak: <strong>${st}</strong>${isFreeze ? ' · Frozen' : ''}</div>
          </div>
          <div class="habit-actions">
            ${h.type === 'numeric'
              ? `<button class="btn btn-sm" data-dec="${h.id}">−</button><span class="mono" style="font-size:0.78rem;">${log.value}/${h.target} ${esc(h.unit)}</span><button class="btn btn-sm" data-inc="${h.id}">+</button>`
              : `<button class="btn btn-sm ${isDone ? 'btn-primary' : ''}" data-chk="${h.id}">${isDone ? 'Done' : 'Check'}</button>`}
            <button class="btn btn-icon ${isFreeze ? 'btn-primary' : ''}" data-frz="${h.id}" title="Streak Freeze / Rest Day"><i data-lucide="snowflake"></i></button>
            <button class="btn btn-icon" data-note="${h.id}" title="Daily Note"><i data-lucide="sticky-note"></i></button>
            <button class="btn btn-icon" data-edit="${h.id}" title="Edit"><i data-lucide="pencil"></i></button>
            <button class="btn btn-icon" data-del="${h.id}" title="Delete"><i data-lucide="trash-2"></i></button>
          </div>
        </div>
        <div class="prog-track"><div class="prog-fill" style="width:${pct}%;background:${isFreeze ? '#38bdf8' : h.color};"></div></div>
        ${log.note ? `<div style="font-size:0.74rem;color:var(--text-muted);font-style:italic;">Note: ${esc(log.note)}</div>` : ''}
      </div>`;
  }).join('') || '<div style="color:var(--text-muted);font-size:0.86rem;">No habits yet. Click "+ New Habit" to start.</div>';

  $('#kpiTotal').textContent = habits.length;
  $('#kpiDone').textContent = habits.length ? `${Math.round((doneCount / habits.length) * 100)}%` : '0%';
  $('#kpiBest').textContent = best;

  $$('[data-chk]').forEach((b) => b.addEventListener('click', () => {
    const h = habits.find((x) => x.id === b.dataset.chk);
    const cur = h.logs[today]?.status === 'done';
    h.logs[today] = { value: cur ? 0 : 1, status: cur ? 'none' : 'done', note: h.logs[today]?.note || '' };
    save(); renderAll();
  }));
  $$('[data-inc]').forEach((b) => b.addEventListener('click', () => {
    const h = habits.find((x) => x.id === b.dataset.inc);
    const v = (h.logs[today]?.value || 0) + 1;
    h.logs[today] = { value: v, status: v >= h.target ? 'done' : 'partial', note: h.logs[today]?.note || '' };
    save(); renderAll();
  }));
  $$('[data-dec]').forEach((b) => b.addEventListener('click', () => {
    const h = habits.find((x) => x.id === b.dataset.dec);
    const v = Math.max(0, (h.logs[today]?.value || 0) - 1);
    h.logs[today] = { value: v, status: v >= h.target ? 'done' : 'partial', note: h.logs[today]?.note || '' };
    save(); renderAll();
  }));
  $$('[data-frz]').forEach((b) => b.addEventListener('click', () => {
    const h = habits.find((x) => x.id === b.dataset.frz);
    const cur = h.logs[today]?.status === 'freeze';
    h.logs[today] = { value: 0, status: cur ? 'none' : 'freeze', note: h.logs[today]?.note || '' };
    save(); renderAll(); showToast(cur ? 'Removed freeze' : 'Streak Freeze applied');
  }));
  $$('[data-note]').forEach((b) => b.addEventListener('click', () => {
    const h = habits.find((x) => x.id === b.dataset.note);
    const note = prompt(`Daily note for "${h.name}":`, h.logs[today]?.note || '');
    if (note != null) { h.logs[today] = { ...(h.logs[today] || { value: 0, status: 'none' }), note }; save(); renderAll(); }
  }));
  $$('[data-edit]').forEach((b) => b.addEventListener('click', () => openHabitModal(b.dataset.edit)));
  $$('[data-del]').forEach((b) => b.addEventListener('click', () => {
    habits = habits.filter((x) => x.id !== b.dataset.del); save(); renderAll();
  }));
  refreshIcons();
}

function renderHeatmap() {
  const grid = $('#heatmapGrid');
  let html = '';
  for (let i = 363; i >= 0; i--) {
    const ds = todayStr(-i);
    let done = 0, freeze = false;
    habits.forEach((h) => {
      const s = h.logs?.[ds]?.status;
      if (s === 'done') done++;
      if (s === 'freeze') freeze = true;
    });
    const ratio = habits.length ? done / habits.length : 0;
    const cls = freeze && done === 0 ? 'hm-freeze' : ratio >= 1 ? 'hm-l4' : ratio >= 0.66 ? 'hm-l3' : ratio >= 0.33 ? 'hm-l2' : ratio > 0 ? 'hm-l1' : '';
    html += `<div class="hm-cell ${cls}" data-tip="${ds} · ${done}/${habits.length} habits completed${freeze ? ' (freeze)' : ''}"></div>`;
  }
  grid.innerHTML = html;
  $$('.hm-cell').forEach((c) => c.addEventListener('pointerenter', () => { $('#hmHoverInfo').textContent = c.dataset.tip; }));
}

function renderWeeklyChart() {
  const bars = [];
  for (let i = 6; i >= 0; i--) {
    const ds = todayStr(-i);
    const done = habits.filter((h) => h.logs?.[ds]?.status === 'done').length;
    const pct = habits.length ? Math.round((done / habits.length) * 100) : 0;
    bars.push({ lbl: ds.slice(5), pct });
  }
  $('#weeklyChart').innerHTML = bars.map((b, i) => {
    const x = 16 + i * 48, h = Math.max(4, (b.pct / 100) * 105), y = 122 - h;
    return `<rect x="${x}" y="${y}" width="32" height="${h}" rx="5" fill="#8b5cf6"/><text x="${x + 16}" y="${y - 5}" text-anchor="middle" fill="#c4b5fd" font-size="10" font-family="JetBrains Mono">${b.pct}%</text><text x="${x + 16}" y="140" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="JetBrains Mono">${b.lbl}</text>`;
  }).join('');
}

function openHabitModal(id = null) {
  editingId = id;
  const h = id ? habits.find((x) => x.id === id) : null;
  $('#habitModalTitle').textContent = h ? 'Edit Habit' : 'New Habit';
  $('#hName').value = h?.name || '';
  $('#hTime').value = h?.timeOfDay || 'anytime';
  $('#hType').value = h?.type || 'boolean';
  $('#hTarget').value = h?.target || 8;
  $('#hUnit').value = h?.unit || 'glasses';
  $('#hColor').value = h?.color || '#8b5cf6';
  $('#numFields').classList.toggle('hidden', $('#hType').value !== 'numeric');
  $('#habitModal').classList.remove('hidden');
}
$('#hType').addEventListener('change', (e) => $('#numFields').classList.toggle('hidden', e.target.value !== 'numeric'));
$('#newHabitBtn').addEventListener('click', () => openHabitModal(null));
$('#closeHabitModal').addEventListener('click', () => $('#habitModal').classList.add('hidden'));
$('#cancelHabitBtn').addEventListener('click', () => $('#habitModal').classList.add('hidden'));
$('#saveHabitBtn').addEventListener('click', () => {
  const name = $('#hName').value.trim(); if (!name) return showToast('Enter a habit name');
  const data = { name, timeOfDay: $('#hTime').value, type: $('#hType').value, target: Math.max(1, parseInt($('#hTarget').value, 10) || 1), unit: $('#hUnit').value.trim(), color: $('#hColor').value };
  if (editingId) { Object.assign(habits.find((x) => x.id === editingId), data); }
  else habits.push({ id: 'h' + Date.now(), category: 'General', logs: {}, ...data });
  save(); $('#habitModal').classList.add('hidden'); renderAll(); showToast('Habit saved');
});

$('#exportJsonBtn').addEventListener('click', () => {
  const u = URL.createObjectURL(new Blob([JSON.stringify(habits, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = u; a.download = 'habits-backup.json'; a.click(); URL.revokeObjectURL(u);
});
$('#importJsonBtn').addEventListener('click', () => $('#importJsonFile').click());
$('#importJsonFile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try { const arr = JSON.parse(await f.text()); if (Array.isArray(arr)) { habits = arr; save(); renderAll(); showToast('Imported habits'); } } catch { showToast('Invalid JSON'); }
});
$('#remindBtn').addEventListener('click', async () => {
  if (!('Notification' in window)) return showToast('Notifications unsupported');
  const perm = await Notification.requestPermission();
  showToast(perm === 'granted' ? 'Reminders enabled!' : 'Permission denied');
});
$('#helpBtn').addEventListener('click', () => $('#helpModal').classList.remove('hidden'));
$('#closeHelpBtn').addEventListener('click', () => $('#helpModal').classList.add('hidden'));
$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

function renderAll() { renderHabits(); renderHeatmap(); renderWeeklyChart(); }
renderAll();
refreshIcons();
window.addEventListener('load', refreshIcons);
