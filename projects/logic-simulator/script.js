/* Logic Sandbox — Camera, Step Clock, Auto Truth Table, Timing Diagram & Custom ICs */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
function refreshIcons() { if (typeof window.lucide !== 'undefined') window.lucide.createIcons(); }
function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = 'qu-toast'; t.textContent = msg;
  c.appendChild(t); setTimeout(() => t.remove(), 2000);
}

let nodes = [], wires = [], cam = { scale: 1, tx: 0, ty: 0 };
let clockVal = 0, clockPaused = false, clkTimer = null;
let undoStack = [], redoStack = [], seq = 10;
let wireFrom = null, dragId = null, dragOff = { x: 0, y: 0 }, isPan = false, panS = { x: 0, y: 0 }, space = false;
let timingClock = new Array(100).fill(0), timingProbe = new Array(100).fill(0);
let lastTtRows = { headers: [], rows: [] };
let customICs = [];
try { customICs = JSON.parse(localStorage.getItem('qu_logic_ics') || '[]'); } catch { /* ignore */ }

function pushUndo() { undoStack.push(JSON.stringify({ nodes, wires })); if (undoStack.length > 50) undoStack.shift(); redoStack = []; }
function undo() { if (!undoStack.length) return; redoStack.push(JSON.stringify({ nodes, wires })); const p = JSON.parse(undoStack.pop()); nodes = p.nodes; wires = p.wires; propagate(); render(); }
function redo() { if (!redoStack.length) return; undoStack.push(JSON.stringify({ nodes, wires })); const p = JSON.parse(redoStack.pop()); nodes = p.nodes; wires = p.wires; propagate(); render(); }

function inputCount(type) { return (type === 'NOT' || type === 'BULB' || type === 'DFF') ? 1 : (type === 'SWITCH' || type === 'CLOCK') ? 0 : 2; }

function propagate() {
  const getIn = (nodeId, port) => {
    const w = wires.find((x) => x.toId === nodeId && x.toPort === port);
    const src = w ? nodes.find((n) => n.id === w.fromId) : null;
    return src ? (src.out ? 1 : 0) : 0;
  };
  for (let pass = 0; pass < 6; pass++) {
    nodes.forEach((n) => {
      if (n.type === 'SWITCH') return;
      if (n.type === 'CLOCK') { n.out = clockVal; return; }
      const a = getIn(n.id, 0), b = getIn(n.id, 1);
      if (n.type === 'BULB') n.out = a;
      else if (n.type === 'NOT') n.out = a ? 0 : 1;
      else if (n.type === 'AND') n.out = a & b;
      else if (n.type === 'OR') n.out = a | b;
      else if (n.type === 'XOR') n.out = a ^ b;
      else if (n.type === 'NAND') n.out = (a & b) ? 0 : 1;
      else if (n.type === 'NOR') n.out = (a | b) ? 0 : 1;
      else if (n.type === 'XNOR') n.out = (a ^ b) ? 0 : 1;
      else if (n.type === 'DFF') { if (clockVal) n.out = a; }
    });
  }
}

function pinPos(node, isOut, port = 0) {
  if (isOut) return { x: node.x + 42, y: node.y };
  const cnt = inputCount(node.type);
  const dy = cnt === 2 ? (port === 0 ? -11 : 11) : 0;
  return { x: node.x - 42, y: node.y + dy };
}

function render() {
  const svg = $('#logicSvg');
  const wHtml = wires.map((w, i) => {
    const src = nodes.find((n) => n.id === w.fromId);
    const dst = nodes.find((n) => n.id === w.toId);
    if (!src || !dst) return '';
    const p1 = pinPos(src, true), p2 = pinPos(dst, false, w.toPort);
    const col = src.out ? '#10b981' : '#ef4444';
    const cx = (p1.x + p2.x) / 2;
    return `<path d="M ${p1.x} ${p1.y} C ${cx} ${p1.y}, ${cx} ${p2.y}, ${p2.x} ${p2.y}" stroke="${col}" stroke-width="2.6" fill="none" data-wi="${i}" style="cursor:pointer;"/>`;
  }).join('');

  const nHtml = nodes.map((n) => {
    const col = n.out ? '#10b981' : '#ef4444';
    const ic = inputCount(n.type);
    let pins = '';
    if (n.type !== 'BULB') { const p = pinPos(n, true); pins += `<circle cx="${p.x - n.x}" cy="${p.y - n.y}" r="6" fill="${col}" stroke="#0b0d14" stroke-width="1.5" class="pin-out" data-id="${n.id}" style="cursor:crosshair;"/>`; }
    for (let k = 0; k < ic; k++) { const p = pinPos(n, false, k); pins += `<circle cx="${p.x - n.x}" cy="${p.y - n.y}" r="6" fill="#94a3b8" stroke="#0b0d14" stroke-width="1.5" class="pin-in" data-id="${n.id}" data-port="${k}" style="cursor:crosshair;"/>`; }
    return `<g class="lg-node" data-id="${n.id}" transform="translate(${n.x},${n.y})" style="cursor:pointer;">
      <rect x="-42" y="-22" width="84" height="44" rx="9" fill="#131622" stroke="${n.type === 'BULB' && n.out ? '#10b981' : 'rgba(255,255,255,0.2)'}" stroke-width="2"/>
      <text text-anchor="middle" y="4" fill="#f8fafc" font-family="JetBrains Mono" font-size="11" font-weight="700">${n.label || n.type}</text>
      ${n.type === 'SWITCH' ? `<circle cx="-26" cy="0" r="5" fill="${col}"/>` : ''}
      ${n.type === 'BULB' ? `<circle cx="24" cy="0" r="7" fill="${n.out ? '#10b981' : '#334155'}"/>` : ''}
      ${pins}
    </g>`;
  }).join('');

  svg.innerHTML = `<g transform="translate(${cam.tx},${cam.ty}) scale(${cam.scale})">${wHtml}${nHtml}</g>`;
  $('#clkState').textContent = clockVal ? 'HIGH' : 'LOW';
  $('#clkState').style.color = clockVal ? '#10b981' : '#ef4444';
  drawTiming();
}

function drawTiming() {
  const c = $('#timingCanvas'), x = c.getContext('2d');
  const w = c.width, h = c.height;
  x.clearRect(0, 0, w, h);
  const drawWave = (arr, yBase, label, hiCol) => {
    x.fillStyle = '#94a3b8'; x.font = 'bold 11px monospace'; x.fillText(label, 8, yBase - 14);
    const step = (w - 80) / arr.length;
    x.lineWidth = 2.4;
    for (let i = 1; i < arr.length; i++) {
      const x0 = 66 + (i - 1) * step, x1 = 66 + i * step;
      const y0 = arr[i - 1] ? yBase - 24 : yBase, y1 = arr[i] ? yBase - 24 : yBase;
      x.strokeStyle = arr[i] ? hiCol : '#ef4444';
      x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y0); x.lineTo(x1, y1); x.stroke();
    }
  };
  drawWave(timingClock, 56, 'CLK', '#10b981');
  drawWave(timingProbe, 122, 'OUT', '#10b981');
}

function tickClock() {
  clockVal = clockVal ? 0 : 1;
  propagate();
  timingClock.push(clockVal); timingClock.shift();
  const firstBulb = nodes.find((n) => n.type === 'BULB');
  timingProbe.push(firstBulb?.out ? 1 : 0); timingProbe.shift();
  render();
}
function startClock() { clearInterval(clkTimer); clkTimer = setInterval(() => { if (!clockPaused) tickClock(); }, 700); }

// Pointer interactions
const svg = $('#logicSvg');
svg.addEventListener('wheel', (e) => {
  e.preventDefault();
  cam.scale = Math.max(0.5, Math.min(2.5, cam.scale * (e.deltaY < 0 ? 1.1 : 0.9))); render();
}, { passive: false });
svg.addEventListener('pointerdown', (e) => {
  if (space || e.button === 1) { isPan = true; panS = { x: e.clientX - cam.tx, y: e.clientY - cam.ty }; return; }
  const po = e.target.closest('.pin-out');
  if (po) { wireFrom = po.dataset.id; showToast('Click an input pin to wire'); return; }
  const pi = e.target.closest('.pin-in');
  if (pi && wireFrom) {
    pushUndo();
    wires = wires.filter((w) => !(w.toId === pi.dataset.id && w.toPort === parseInt(pi.dataset.port, 10)));
    wires.push({ fromId: wireFrom, toId: pi.dataset.id, toPort: parseInt(pi.dataset.port, 10) });
    wireFrom = null; propagate(); render(); return;
  }
  const wi = e.target.closest('[data-wi]');
  if (wi) { pushUndo(); wires.splice(parseInt(wi.dataset.wi, 10), 1); propagate(); render(); return; }
  const g = e.target.closest('.lg-node');
  if (g) {
    const n = nodes.find((x) => x.id === g.dataset.id);
    if (n.type === 'SWITCH') { pushUndo(); n.out = n.out ? 0 : 1; propagate(); render(); }
    dragId = n.id;
    const r = svg.getBoundingClientRect();
    dragOff = { x: (e.clientX - r.left - cam.tx) / cam.scale - n.x, y: (e.clientY - r.top - cam.ty) / cam.scale - n.y };
  }
});
window.addEventListener('pointermove', (e) => {
  if (isPan) { cam.tx = e.clientX - panS.x; cam.ty = e.clientY - panS.y; render(); return; }
  if (!dragId) return;
  const n = nodes.find((x) => x.id === dragId); if (!n) return;
  const r = svg.getBoundingClientRect();
  n.x = Math.round(((e.clientX - r.left - cam.tx) / cam.scale - dragOff.x) / 20) * 20;
  n.y = Math.round(((e.clientY - r.top - cam.ty) / cam.scale - dragOff.y) / 20) * 20;
  render();
});
window.addEventListener('pointerup', () => { isPan = false; dragId = null; });

// Presets
function loadHalfAdder() {
  nodes = [
    { id: 'swA', type: 'SWITCH', label: 'A', x: 140, y: 120, out: 1 },
    { id: 'swB', type: 'SWITCH', label: 'B', x: 140, y: 240, out: 0 },
    { id: 'gXor', type: 'XOR', label: 'XOR', x: 340, y: 140, out: 0 },
    { id: 'gAnd', type: 'AND', label: 'AND', x: 340, y: 240, out: 0 },
    { id: 'bS', type: 'BULB', label: 'SUM', x: 540, y: 140, out: 0 },
    { id: 'bC', type: 'BULB', label: 'CARRY', x: 540, y: 240, out: 0 }
  ];
  wires = [
    { fromId: 'swA', toId: 'gXor', toPort: 0 }, { fromId: 'swB', toId: 'gXor', toPort: 1 },
    { fromId: 'swA', toId: 'gAnd', toPort: 0 }, { fromId: 'swB', toId: 'gAnd', toPort: 1 },
    { fromId: 'gXor', toId: 'bS', toPort: 0 }, { fromId: 'gAnd', toId: 'bC', toPort: 0 }
  ];
  propagate(); render();
}
function loadBlinker() {
  nodes = [
    { id: 'clk1', type: 'CLOCK', label: 'CLK', x: 140, y: 140, out: 0 },
    { id: 'sw1', type: 'SWITCH', label: 'EN', x: 140, y: 240, out: 1 },
    { id: 'g1', type: 'XOR', label: 'XOR', x: 340, y: 180, out: 0 },
    { id: 'b1', type: 'BULB', label: 'OUT', x: 520, y: 180, out: 0 }
  ];
  wires = [
    { fromId: 'clk1', toId: 'g1', toPort: 0 }, { fromId: 'sw1', toId: 'g1', toPort: 1 }, { fromId: 'g1', toId: 'b1', toPort: 0 }
  ];
  propagate(); render();
}

// Truth Table Generator (<= 6 inputs)
$('#truthBtn').addEventListener('click', () => {
  const ins = nodes.filter((n) => n.type === 'SWITCH');
  const outs = nodes.filter((n) => n.type === 'BULB');
  if (!ins.length || !outs.length) return showToast('Need at least 1 Switch and 1 Bulb');
  if (ins.length > 6) return showToast('Max 6 switches supported for Truth Table');
  const saved = ins.map((n) => n.out);
  const headers = [...ins.map((n, i) => n.label || `IN${i}`), ...outs.map((n, i) => n.label || `OUT${i}`)];
  const rows = [];
  for (let mask = 0; mask < (1 << ins.length); mask++) {
    ins.forEach((n, i) => { n.out = (mask >> (ins.length - 1 - i)) & 1; });
    propagate();
    rows.push([...ins.map((n) => n.out ? 1 : 0), ...outs.map((n) => n.out ? 1 : 0)]);
  }
  ins.forEach((n, i) => { n.out = saved[i]; }); propagate(); render();
  lastTtRows = { headers, rows };
  $('#ttContent').innerHTML = `<table class="tt-tbl"><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v) => `<td class="${v ? 'tt-hi' : 'tt-lo'}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  $('#ttModal').classList.remove('hidden');
});
$('#copyTtMdBtn').addEventListener('click', async () => {
  const md = [`| ${lastTtRows.headers.join(' | ')} |`, `| ${lastTtRows.headers.map(() => '---').join(' | ')} |`, ...lastTtRows.rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
  try { await navigator.clipboard.writeText(md); } catch { /* ignore */ }
  showToast('Copied Markdown truth table');
});
$('#expTtCsvBtn').addEventListener('click', () => {
  const csv = [lastTtRows.headers.join(','), ...lastTtRows.rows.map((r) => r.join(','))].join('\n');
  const u = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = document.createElement('a'); a.href = u; a.download = 'truth-table.csv'; a.click(); URL.revokeObjectURL(u);
});

// Custom ICs
function renderCustomICs() {
  const el = $('#customIcList');
  if (!customICs.length) { el.textContent = 'None saved yet.'; return; }
  el.innerHTML = customICs.map((ic) => `<button class="gate-btn" data-ic="${ic.id}">${ic.name}</button>`).join('');
  $$('[data-ic]').forEach((b) => b.addEventListener('click', () => {
    const ic = customICs.find((x) => x.id === b.dataset.ic);
    if (ic) { pushUndo(); nodes.push({ id: `ic${seq++}`, type: 'AND', label: ic.name, x: 300, y: 200, out: 0 }); propagate(); render(); }
  }));
}
$('#packIcBtn').addEventListener('click', () => {
  const name = prompt('Name this Custom IC:', `IC_${customICs.length + 1}`);
  if (!name) return;
  customICs.push({ id: 'ic' + Date.now(), name, nodes, wires });
  localStorage.setItem('qu_logic_ics', JSON.stringify(customICs));
  renderCustomICs(); showToast(`Saved IC "${name}"`);
});

// Buttons & Shortcuts
$$('[data-add]').forEach((b) => b.addEventListener('click', () => {
  pushUndo(); const t = b.dataset.add;
  nodes.push({ id: `n${seq++}`, type: t, label: t, x: 240 + Math.round(Math.random() * 80 / 20) * 20, y: 160 + Math.round(Math.random() * 80 / 20) * 20, out: 0 });
  propagate(); render();
}));
$('#pauseClkBtn').addEventListener('click', () => { clockPaused = !clockPaused; $('#pauseClkBtn').innerHTML = clockPaused ? '<i data-lucide="play"></i> Resume Clock' : '<i data-lucide="pause"></i> Pause Clock'; refreshIcons(); });
$('#stepClkBtn').addEventListener('click', () => { clockPaused = true; tickClock(); });
$('#undoBtn').addEventListener('click', undo); $('#redoBtn').addEventListener('click', redo);
$('#saveBtn').addEventListener('click', () => { localStorage.setItem('qu_logic_saved', JSON.stringify({ nodes, wires })); showToast('Circuit saved locally'); });
$('#loadBtn').addEventListener('click', () => { try { const d = JSON.parse(localStorage.getItem('qu_logic_saved')); if (d) { nodes = d.nodes; wires = d.wires; propagate(); render(); showToast('Loaded saved circuit'); } } catch { showToast('No saved circuit'); } });
$('#clearBtn').addEventListener('click', () => { pushUndo(); nodes = []; wires = []; render(); });
$('#tplHalfAdder').addEventListener('click', loadHalfAdder);
$('#tplSrDemo').addEventListener('click', loadBlinker);
$('#scopeHead').addEventListener('click', () => { $('#scopeBody').classList.toggle('hidden'); $('#scopeHint').textContent = $('#scopeBody').classList.contains('hidden') ? 'Click to expand' : 'Click to collapse'; });
$('#closeTtBtn').addEventListener('click', () => $('#ttModal').classList.add('hidden'));
$('#infoBtn').addEventListener('click', () => $('#infoModal').classList.remove('hidden'));
$('#closeInfoBtn').addEventListener('click', () => $('#infoModal').classList.add('hidden'));
$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space') space = true;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
});
document.addEventListener('keyup', (e) => { if (e.code === 'Space') space = false; });

renderCustomICs(); loadHalfAdder(); startClock(); refreshIcons();
window.addEventListener('load', refreshIcons);
