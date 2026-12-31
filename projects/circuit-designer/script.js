/* Circuit Designer — SVG Schematic, Camera, Simulation & Oscilloscope */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
function refreshIcons() { if (typeof window.lucide !== 'undefined') window.lucide.createIcons(); }
function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = 'qu-toast'; t.textContent = msg;
  c.appendChild(t); setTimeout(() => t.remove(), 2000);
}
function snap(v) { return Math.round(v / 20) * 20; }

const COMP_DEFS = [
  { type: 'R', label: 'Resistor', defaultVal: '1k', prefix: 'R', svg: '<path d="M2 11 H9 L12 4 L16 18 L20 4 L24 18 L27 11 H34" fill="none" stroke="currentColor" stroke-width="2"/>' },
  { type: 'C', label: 'Capacitor', defaultVal: '10u', prefix: 'C', svg: '<path d="M2 11 H14 M22 11 H34 M14 3 V19 M22 3 V19" fill="none" stroke="currentColor" stroke-width="2"/>' },
  { type: 'L', label: 'Inductor', defaultVal: '1m', prefix: 'L', svg: '<path d="M2 11 H8 Q11 2 14 11 Q17 2 20 11 Q23 2 26 11 H34" fill="none" stroke="currentColor" stroke-width="2"/>' },
  { type: 'D', label: 'Diode', defaultVal: '1N4148', prefix: 'D', svg: '<polygon points="12,4 24,11 12,18" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2 11 H12 M24 11 H34 M24 4 V18" fill="none" stroke="currentColor" stroke-width="2"/>' },
  { type: 'LED', label: 'LED', defaultVal: '2.1V', prefix: 'D', svg: '<polygon points="11,5 23,11 11,17" fill="none" stroke="#10b981" stroke-width="2"/><path d="M2 11 H11 M23 11 H34 M23 5 V17" stroke="#10b981" stroke-width="2"/>' },
  { type: 'V', label: 'DC Source', defaultVal: '5', prefix: 'V', svg: '<circle cx="18" cy="11" r="8" fill="none" stroke="#fbbf24" stroke-width="2"/><path d="M18 6 V10 M16 8 H20 M16 14 H20" stroke="#fbbf24" stroke-width="1.5"/>' },
  { type: 'AC', label: 'AC Source', defaultVal: '5', prefix: 'V', svg: '<circle cx="18" cy="11" r="8" fill="none" stroke="#38bdf8" stroke-width="2"/><path d="M13 11 Q15.5 6 18 11 T23 11" fill="none" stroke="#38bdf8" stroke-width="1.5"/>' },
  { type: 'GND', label: 'Ground', defaultVal: '0', prefix: 'G', svg: '<path d="M18 2 V11 M10 11 H26 M13 15 H23 M16 19 H20" fill="none" stroke="currentColor" stroke-width="2"/>' },
  { type: 'Q', label: 'NPN BJT', defaultVal: '2N2222', prefix: 'Q', svg: '<path d="M6 11 H14 M14 4 V18 M14 8 L26 3 M14 14 L26 19" fill="none" stroke="currentColor" stroke-width="2"/>' },
  { type: 'U', label: 'Op-Amp', defaultVal: 'LM741', prefix: 'U', svg: '<polygon points="8,3 28,11 8,19" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2 8 H8 M2 14 H8 M28 11 H34" stroke="currentColor" stroke-width="1.6"/>' }
];

let components = [];
let wires = [];
let cam = { scale: 1, tx: 0, ty: 0 };
let mode = 'select'; // 'select' | 'wire'
let selectedId = null;
let wireStart = null;
let draggingId = null, dragOff = { x: 0, y: 0 };
let isPanning = false, spaceDown = false, panStart = { x: 0, y: 0 };
let simulating = false, dashOffset = 0, animPhase = 0;
let undoStack = [], redoStack = [];
let scopeV = new Array(200).fill(0);
let scopeI = new Array(200).fill(0);

function pushUndo() {
  undoStack.push(JSON.stringify({ components, wires }));
  if (undoStack.length > 50) undoStack.shift();
  redoStack = [];
}
function undo() {
  if (!undoStack.length) return;
  redoStack.push(JSON.stringify({ components, wires }));
  const prev = JSON.parse(undoStack.pop());
  components = prev.components; wires = prev.wires; render();
}
function redo() {
  if (!redoStack.length) return;
  undoStack.push(JSON.stringify({ components, wires }));
  const next = JSON.parse(redoStack.pop());
  components = next.components; wires = next.wires; render();
}

// Render palette
$('#compPalette').innerHTML = COMP_DEFS.map((d) => `
  <button class="comp-btn" data-add="${d.type}">
    <svg viewBox="0 0 36 22">${d.svg}</svg>
    <span>${d.label}</span>
  </button>
`).join('');
$$('[data-add]').forEach((b) => b.addEventListener('click', () => {
  pushUndo();
  const def = COMP_DEFS.find((d) => d.type === b.dataset.add);
  const id = `${def.prefix}${components.length + 1}`;
  components.push({ id, type: def.type, x: snap(240 + Math.random() * 140), y: snap(160 + Math.random() * 120), rot: 0, value: def.defaultVal });
  selectedId = id; render();
}));

function loadTemplate(name) {
  pushUndo();
  if (name === 'divider') {
    components = [
      { id: 'V1', type: 'V', x: 160, y: 200, rot: 0, value: '10' },
      { id: 'R1', type: 'R', x: 300, y: 140, rot: 0, value: '1k' },
      { id: 'R2', type: 'R', x: 300, y: 260, rot: 0, value: '1k' },
      { id: 'G1', type: 'GND', x: 240, y: 340, rot: 0, value: '0' }
    ];
    wires = [
      { x1: 160, y1: 160, x2: 260, y2: 140 }, { x1: 340, y1: 140, x2: 340, y2: 260 },
      { x1: 260, y1: 260, x2: 160, y2: 240 }, { x1: 240, y1: 260, x2: 240, y2: 320 }
    ];
  } else if (name === 'led') {
    components = [
      { id: 'V1', type: 'V', x: 160, y: 200, rot: 0, value: '5' },
      { id: 'R1', type: 'R', x: 280, y: 140, rot: 0, value: '220' },
      { id: 'D1', type: 'LED', x: 420, y: 200, rot: 0, value: '2.1V' },
      { id: 'G1', type: 'GND', x: 280, y: 300, rot: 0, value: '0' }
    ];
    wires = [
      { x1: 160, y1: 160, x2: 240, y2: 140 }, { x1: 320, y1: 140, x2: 420, y2: 160 },
      { x1: 420, y1: 240, x2: 280, y2: 280 }, { x1: 280, y1: 280, x2: 160, y2: 240 }
    ];
  } else if (name === 'rc') {
    components = [
      { id: 'V1', type: 'AC', x: 160, y: 200, rot: 0, value: '5' },
      { id: 'R1', type: 'R', x: 300, y: 140, rot: 0, value: '1k' },
      { id: 'C1', type: 'C', x: 420, y: 220, rot: 90, value: '10u' },
      { id: 'G1', type: 'GND', x: 420, y: 320, rot: 0, value: '0' }
    ];
    wires = [
      { x1: 160, y1: 160, x2: 260, y2: 140 }, { x1: 340, y1: 140, x2: 420, y2: 180 },
      { x1: 420, y1: 260, x2: 420, y2: 300 }, { x1: 160, y1: 240, x2: 420, y2: 300 }
    ];
  } else {
    components = [
      { id: 'V1', type: 'AC', x: 180, y: 200, rot: 0, value: '5' },
      { id: 'R1', type: 'R', x: 340, y: 200, rot: 0, value: '500' },
      { id: 'G1', type: 'GND', x: 260, y: 300, rot: 0, value: '0' }
    ];
    wires = [
      { x1: 180, y1: 160, x2: 300, y2: 200 }, { x1: 380, y1: 200, x2: 260, y2: 280 }, { x1: 260, y1: 280, x2: 180, y2: 240 }
    ];
  }
  selectedId = components[0]?.id || null;
  render();
}
$$('[data-tpl]').forEach((b) => b.addEventListener('click', () => loadTemplate(b.dataset.tpl)));

// SVG Rendering
const svg = $('#circuitSvg');
function getWorldPt(e) {
  const r = svg.getBoundingClientRect();
  return { x: (e.clientX - r.left - cam.tx) / cam.scale, y: (e.clientY - r.top - cam.ty) / cam.scale };
}

function estimateCircuit() {
  const vSrc = components.find((c) => c.type === 'V' || c.type === 'AC');
  const V = vSrc ? parseFloat(vSrc.value) || 5 : 5;
  const rComp = components.find((c) => c.type === 'R');
  let R = 1000;
  if (rComp) {
    const raw = String(rComp.value).toLowerCase();
    R = parseFloat(raw) * (raw.endsWith('k') ? 1000 : raw.endsWith('m') ? 1e6 : 1);
    if (!R || R <= 0) R = 1000;
  }
  const I = V / R; // amps
  return { V, R, I, mA: I * 1000, mW: V * I * 1000, isAC: vSrc?.type === 'AC' };
}

function render() {
  const est = estimateCircuit();
  const wiresHtml = wires.map((w, i) => `
    <path d="M ${w.x1} ${w.y1} L ${w.x2} ${w.y2}" stroke="var(--eda-wire)" stroke-width="2.5" fill="none" class="wire-path" data-wi="${i}"/>
    ${simulating ? `<path d="M ${w.x1} ${w.y1} L ${w.x2} ${w.y2}" stroke="var(--eda-node)" stroke-width="3" fill="none" stroke-dasharray="4 12" stroke-dashoffset="${-dashOffset}" pointer-events="none"/>` : ''}
    <circle cx="${w.x1}" cy="${w.y1}" r="3.5" fill="var(--eda-node)" class="probe-node" data-v="${est.V.toFixed(2)}" data-i="${est.mA.toFixed(2)}" data-p="${est.mW.toFixed(2)}"/>
    <circle cx="${w.x2}" cy="${w.y2}" r="3.5" fill="var(--eda-node)" class="probe-node" data-v="${(est.V * 0.5).toFixed(2)}" data-i="${est.mA.toFixed(2)}" data-p="${(est.mW * 0.5).toFixed(2)}"/>
  `).join('');

  const compsHtml = components.map((c) => {
    const def = COMP_DEFS.find((d) => d.type === c.type);
    const sel = c.id === selectedId;
    return `<g class="comp-node" data-id="${c.id}" transform="translate(${c.x},${c.y}) rotate(${c.rot})" style="cursor:pointer;">
      <rect x="-32" y="-22" width="64" height="44" rx="8" fill="${sel ? 'rgba(139,92,246,0.22)' : 'rgba(19,22,34,0.85)'}" stroke="${sel ? '#8b5cf6' : 'rgba(148,163,184,0.4)'}" stroke-width="${sel ? 2 : 1}"/>
      <g transform="translate(-18,-11)" style="color:var(--eda-label);">${def.svg}</g>
      <text x="0" y="-27" text-anchor="middle" fill="var(--eda-label)" font-size="11" font-family="JetBrains Mono, monospace" font-weight="700">${c.id}</text>
      <text x="0" y="34" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="JetBrains Mono, monospace">${c.value}</text>
    </g>`;
  }).join('');

  svg.innerHTML = `<g transform="translate(${cam.tx},${cam.ty}) scale(${cam.scale})">${wiresHtml}${compsHtml}</g>`;
  $('#statusText').textContent = `${cam.scale.toFixed(1)}× · ${mode === 'wire' ? 'Wire Mode' : 'Select Mode'}`;
  renderProps();
  if (simulating) {
    $('#simReadout').innerHTML = `V: <strong>${est.V.toFixed(2)} V</strong><br>I: <strong>${est.mA.toFixed(2)} mA</strong><br>P: <strong>${est.mW.toFixed(2)} mW</strong>`;
  }
}

function renderProps() {
  const box = $('#propsContent');
  const c = components.find((x) => x.id === selectedId);
  if (!c) { box.innerHTML = '<span style="color:var(--text-muted);">Select a component to edit value &amp; rotation.</span>'; return; }
  box.innerHTML = `
    <div class="mono" style="font-weight:700;color:#c4b5fd;">${c.id} (${c.type})</div>
    <label class="fl">Value</label><input type="text" id="propVal" class="mono" value="${c.value}">
    <label class="fl">Rotation (°)</label><input type="number" id="propRot" class="mono" step="90" value="${c.rot}">
  `;
  $('#propVal').addEventListener('input', (e) => { c.value = e.target.value; render(); });
  $('#propRot').addEventListener('change', (e) => { c.rot = parseInt(e.target.value, 10) || 0; render(); });
}

// Pointer Interactions (Drag, Wire, Zoom, Pan, Probe Tooltip)
svg.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = svg.getBoundingClientRect();
  const mx = e.clientX - r.left, my = e.clientY - r.top;
  const old = cam.scale;
  cam.scale = Math.max(0.5, Math.min(2.5, cam.scale * (e.deltaY < 0 ? 1.1 : 0.9)));
  cam.tx = mx - (mx - cam.tx) * (cam.scale / old);
  cam.ty = my - (my - cam.ty) * (cam.scale / old);
  render();
}, { passive: false });

svg.addEventListener('pointerdown', (e) => {
  if (spaceDown || e.button === 1) {
    isPanning = true; panStart = { x: e.clientX - cam.tx, y: e.clientY - cam.ty }; return;
  }
  const wp = getWorldPt(e);
  if (mode === 'wire') {
    const sx = snap(wp.x), sy = snap(wp.y);
    if (!wireStart) { wireStart = { x: sx, y: sy }; showToast('Click end point to place wire'); }
    else { pushUndo(); wires.push({ x1: wireStart.x, y1: wireStart.y, x2: sx, y2: sy }); wireStart = null; render(); }
    return;
  }
  const g = e.target.closest('.comp-node');
  if (g) {
    selectedId = g.dataset.id;
    const c = components.find((x) => x.id === selectedId);
    draggingId = selectedId; dragOff = { x: wp.x - c.x, y: wp.y - c.y };
    pushUndo(); render();
  } else { selectedId = null; render(); }
});

window.addEventListener('pointermove', (e) => {
  if (isPanning) { cam.tx = e.clientX - panStart.x; cam.ty = e.clientY - panStart.y; render(); return; }
  if (draggingId) {
    const wp = getWorldPt(e);
    const c = components.find((x) => x.id === draggingId);
    if (c) { c.x = snap(wp.x - dragOff.x); c.y = snap(wp.y - dragOff.y); render(); }
    return;
  }
  const tip = $('#probeTooltip');
  const node = e.target.closest('.probe-node');
  if (simulating && node) {
    const r = $('#canvasArea').getBoundingClientRect();
    tip.classList.remove('hidden');
    tip.style.left = `${e.clientX - r.left + 12}px`;
    tip.style.top = `${e.clientY - r.top + 12}px`;
    tip.textContent = `V=${node.dataset.v}V · I=${node.dataset.i}mA · P=${node.dataset.p}mW`;
  } else tip.classList.add('hidden');
});
window.addEventListener('pointerup', () => { isPanning = false; draggingId = null; });

// Oscilloscope Ring Buffer Loop
const scopeCtx = $('#scopeCanvas').getContext('2d');
function drawScope() {
  requestAnimationFrame(drawScope);
  const est = estimateCircuit();
  if (simulating) {
    const speed = Math.min(4.5, Math.max(0.6, Math.abs(est.mA) * 0.25));
    dashOffset = (dashOffset + speed) % 16;
    animPhase += 0.14;
    const vSample = est.isAC ? Math.sin(animPhase) * est.V : est.V * (1 - Math.exp(-(animPhase % 8)));
    const iSample = vSample / est.R * 1000;
    scopeV.push(vSample); scopeV.shift();
    scopeI.push(iSample); scopeI.shift();
    render();
  }
  const w = scopeCtx.canvas.width, h = scopeCtx.canvas.height;
  scopeCtx.clearRect(0, 0, w, h);
  scopeCtx.strokeStyle = 'rgba(148,163,184,0.12)';
  for (let y = 0; y < h; y += h / 4) { scopeCtx.beginPath(); scopeCtx.moveTo(0, y); scopeCtx.lineTo(w, y); scopeCtx.stroke(); }
  const plot = (arr, color, scale) => {
    scopeCtx.strokeStyle = color; scopeCtx.lineWidth = 2; scopeCtx.beginPath();
    arr.forEach((v, i) => {
      const x = (i / (arr.length - 1)) * w;
      const y = h / 2 - v * scale;
      if (i === 0) scopeCtx.moveTo(x, y); else scopeCtx.lineTo(x, y);
    });
    scopeCtx.stroke();
  };
  plot(scopeV, '#38bdf8', 7);
  plot(scopeI, '#fbbf24', 5);
}

// Toolbar & Shortcuts
function setMode(m) {
  mode = m; wireStart = null;
  $('#modeSelectBtn').classList.toggle('active', m === 'select');
  $('#modeWireBtn').classList.toggle('active', m === 'wire');
  render();
}
$('#modeSelectBtn').addEventListener('click', () => setMode('select'));
$('#modeWireBtn').addEventListener('click', () => setMode('wire'));
$('#rotateBtn').addEventListener('click', () => {
  const c = components.find((x) => x.id === selectedId);
  if (c) { pushUndo(); c.rot = (c.rot + 90) % 360; render(); }
});
$('#deleteSelBtn').addEventListener('click', () => {
  if (!selectedId) return;
  pushUndo(); components = components.filter((x) => x.id !== selectedId); selectedId = null; render();
});
$('#simBtn').addEventListener('click', () => {
  simulating = !simulating;
  $('#simBtn').classList.toggle('running', simulating);
  $('#simBtn').innerHTML = simulating ? '<i data-lucide="square"></i> Stop' : '<i data-lucide="play"></i> Simulate';
  refreshIcons(); render();
});
$('#undoBtn').addEventListener('click', undo);
$('#redoBtn').addEventListener('click', redo);
$('#clearBtn').addEventListener('click', () => { pushUndo(); components = []; wires = []; render(); });
$('#scopeToggle').addEventListener('click', () => {
  const b = $('#scopeBody');
  b.classList.toggle('hidden');
  $('#scopeToggleHint').textContent = b.classList.contains('hidden') ? 'Click to expand' : 'Click to collapse';
});
$('#themeBtn').addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme') || 'dark';
  document.documentElement.setAttribute('data-theme', cur === 'dark' ? 'light' : 'dark');
});

// Exports & Share
function dl(content, name, type) {
  const u = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u);
}
$('#exportSvgBtn').addEventListener('click', () => {
  dl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" style="background:#0f172a">${svg.innerHTML}</svg>`, 'circuit.svg', 'image/svg+xml');
  showToast('Exported SVG schematic');
});
$('#exportSpiceBtn').addEventListener('click', () => {
  const lines = ['* QuickUtils Circuit Designer Netlist'];
  components.forEach((c, idx) => {
    if (c.type === 'GND') return;
    const n1 = `n${idx + 1}`, n2 = idx + 1 === components.length ? '0' : `n${idx + 2}`;
    if (c.type === 'V') lines.push(`${c.id} ${n1} 0 DC ${c.value}`);
    else if (c.type === 'AC') lines.push(`${c.id} ${n1} 0 SIN(0 ${c.value} 60)`);
    else lines.push(`${c.id} ${n1} ${n2} ${c.value}`);
  });
  lines.push('.end');
  dl(lines.join('\n'), 'circuit.cir', 'text/plain');
  showToast('Exported SPICE netlist (.cir)');
});
$('#shareBtn').addEventListener('click', async () => {
  const hash = '#circuit=' + btoa(JSON.stringify({ components, wires }));
  history.replaceState(null, '', hash);
  try { await navigator.clipboard.writeText(location.href); } catch { /* ignore */ }
  showToast('Circuit share link copied');
});

// Ohm's Law
$('#ohmCalcBtn').addEventListener('click', () => {
  let V = parseFloat($('#ohmV').value), I = parseFloat($('#ohmI').value), R = parseFloat($('#ohmR').value);
  if (isNaN(V) && !isNaN(I) && !isNaN(R)) $('#ohmV').value = (I * R).toFixed(3);
  else if (isNaN(I) && !isNaN(V) && !isNaN(R) && R !== 0) $('#ohmI').value = (V / R).toFixed(4);
  else if (isNaN(R) && !isNaN(V) && !isNaN(I) && I !== 0) $('#ohmR').value = (V / I).toFixed(2);
  else showToast('Enter any 2 values to calculate the 3rd');
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'Space') { spaceDown = true; return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  const k = e.key.toLowerCase();
  if (k === 'w') setMode('wire');
  else if (k === 'v') setMode('select');
  else if (k === 'r' && selectedId) { const c = components.find((x) => x.id === selectedId); if (c) { pushUndo(); c.rot = (c.rot + 90) % 360; render(); } }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) { pushUndo(); components = components.filter((x) => x.id !== selectedId); selectedId = null; render(); }
});
document.addEventListener('keyup', (e) => { if (e.code === 'Space') spaceDown = false; });
$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

// Hydrate from URL or load default template
if (location.hash.startsWith('#circuit=')) {
  try {
    const parsed = JSON.parse(atob(location.hash.slice(9)));
    if (Array.isArray(parsed.components)) { components = parsed.components; wires = parsed.wires || []; }
  } catch { loadTemplate('rc'); }
} else {
  loadTemplate('rc');
}
render();
drawScope();
refreshIcons();
window.addEventListener('load', refreshIcons);
