/* Mind Map — Bézier SVG Engine, 3 Deterministic Layouts, Camera & Undo Stack */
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

const DEFAULT_TREE = {
  id: 'n1', label: 'Central Idea', color: '#8b5cf6', notes: 'Press Tab to add a child node!', collapsed: false,
  children: [
    { id: 'n2', label: 'Research', color: '#10b981', notes: '', collapsed: false, children: [
      { id: 'n5', label: 'User Interviews', color: '#10b981', notes: '', collapsed: false, children: [] }
    ]},
    { id: 'n3', label: 'Design', color: '#f59e0b', notes: '', collapsed: false, children: [] },
    { id: 'n4', label: 'Launch', color: '#38bdf8', notes: '', collapsed: false, children: [] }
  ]
};

let tree = structuredClone(DEFAULT_TREE);
let layoutMode = 'radial';
let selectedId = 'n1';
let focusMode = false;
let cam = { scale: 1, tx: 0, ty: 0 };
let seq = 10;
let undoStack = [], redoStack = [];
let positions = new Map();

function pushUndo() { undoStack.push(JSON.stringify(tree)); if (undoStack.length > 50) undoStack.shift(); redoStack = []; }
function undo() { if (!undoStack.length) return; redoStack.push(JSON.stringify(tree)); tree = JSON.parse(undoStack.pop()); render(); }
function redo() { if (!redoStack.length) return; undoStack.push(JSON.stringify(tree)); tree = JSON.parse(redoStack.pop()); render(); }

function findNode(root, id, parent = null) {
  if (root.id === id) return { node: root, parent };
  for (const ch of root.children || []) {
    const res = findNode(ch, id, root);
    if (res) return res;
  }
  return null;
}
function countDesc(node) { return (node.children || []).reduce((s, c) => s + 1 + countDesc(c), 0); }

function getFocusSet(root, targetId) {
  const keep = new Set();
  function walk(n, path) {
    if (n.id === targetId) {
      path.forEach((p) => keep.add(p));
      const addSub = (x) => { keep.add(x.id); (x.children || []).forEach(addSub); };
      addSub(n);
    }
    (n.children || []).forEach((c) => walk(c, [...path, n.id]));
  }
  walk(root, []);
  return keep;
}

function computeLayout() {
  positions.clear();
  const dx = 210, dy = 68;
  function placeSubtree(node, x, yStart, dir) {
    const visibleChildren = node.collapsed ? [] : (node.children || []);
    if (!visibleChildren.length) { positions.set(node.id, { x, y: yStart, dir }); return yStart + dy; }
    let curY = yStart;
    const ys = [];
    for (const ch of visibleChildren) {
      const nextY = placeSubtree(ch, x + dir * dx, curY, dir);
      ys.push(positions.get(ch.id).y);
      curY = nextY;
    }
    const midY = (ys[0] + ys[ys.length - 1]) / 2;
    positions.set(node.id, { x, y: midY, dir });
    return curY;
  }

  if (layoutMode === 'topdown') {
    let curX = 0;
    function placeTD(node, depth) {
      const vis = node.collapsed ? [] : (node.children || []);
      if (!vis.length) { const x = curX; curX += 170; positions.set(node.id, { x, y: depth * 110, dir: 1 }); return x; }
      const xs = vis.map((c) => placeTD(c, depth + 1));
      const mx = (xs[0] + xs[xs.length - 1]) / 2;
      positions.set(node.id, { x: mx, y: depth * 110, dir: 1 });
      return mx;
    }
    placeTD(tree, 0);
  } else if (layoutMode === 'right') {
    placeSubtree(tree, 0, 0, 1);
  } else {
    // Radial balanced left/right
    const vis = tree.collapsed ? [] : (tree.children || []);
    const right = vis.filter((_, i) => i % 2 === 0);
    const left = vis.filter((_, i) => i % 2 === 1);
    let ry = 0, ly = 0;
    right.forEach((c) => { ry = placeSubtree(c, dx, ry, 1); });
    left.forEach((c) => { ly = placeSubtree(c, -dx, ly, -1); });
    const midR = right.length ? (positions.get(right[0].id).y + positions.get(right[right.length - 1].id).y) / 2 : 0;
    const midL = left.length ? (positions.get(left[0].id).y + positions.get(left[left.length - 1].id).y) / 2 : 0;
    positions.set(tree.id, { x: 0, y: (midR + midL) / 2, dir: 0 });
  }
}

function render() {
  computeLayout();
  const focusKeep = focusMode ? getFocusSet(tree, selectedId) : null;
  const edges = [], nodes = [];

  function walk(node, parent) {
    const pos = positions.get(node.id);
    if (!pos) return;
    const dim = focusKeep && !focusKeep.has(node.id) ? 0.2 : 1;
    if (parent) {
      const pp = positions.get(parent.id);
      if (layoutMode === 'topdown') {
        const cy = (pp.y + pos.y) / 2;
        edges.push(`<path d="M ${pp.x} ${pp.y + 18} C ${pp.x} ${cy}, ${pos.x} ${cy}, ${pos.x} ${pos.y - 18}" fill="none" stroke="${node.color}" stroke-width="2.4" opacity="${dim}"/>`);
      } else {
        const cx = (pp.x + pos.x) / 2;
        edges.push(`<path d="M ${pp.x} ${pp.y} C ${cx} ${pp.y}, ${cx} ${pos.y}, ${pos.x} ${pos.y}" fill="none" stroke="${node.color}" stroke-width="2.4" opacity="${dim}"/>`);
      }
    }
    const sel = node.id === selectedId;
    const w = Math.max(110, Math.min(200, node.label.length * 8 + 36));
    const badge = node.collapsed && node.children?.length ? `<g transform="translate(${w / 2 - 4},-18)"><circle r="10" fill="${node.color}"/><text text-anchor="middle" y="3.5" fill="#fff" font-size="9" font-weight="700">+${countDesc(node)}</text></g>` : '';
    nodes.push(`<g class="mm-node" data-id="${node.id}" transform="translate(${pos.x},${pos.y})" opacity="${dim}" style="cursor:pointer;">
      <rect x="${-w / 2}" y="-19" width="${w}" height="38" rx="10" fill="#131622" stroke="${sel ? '#fff' : node.color}" stroke-width="${sel ? 2.6 : 1.8}"/>
      <text text-anchor="middle" y="5" fill="#f8fafc" font-size="13" font-weight="600">${esc(node.label)}</text>${badge}
    </g>`);
    if (!node.collapsed) (node.children || []).forEach((c) => walk(c, node));
  }
  walk(tree, null);

  $('#mapSvg').innerHTML = `<g transform="translate(${cam.tx},${cam.ty}) scale(${cam.scale})">${edges.join('')}${nodes.join('')}</g>`;
  const vp = $('#viewport');
  vp.style.backgroundSize = `${20 * cam.scale}px ${20 * cam.scale}px`;
  vp.style.backgroundPosition = `${cam.tx}px ${cam.ty}px`;
  $('#zoomReadout').textContent = `${Math.round(cam.scale * 100)}%`;

  $$('.mm-node').forEach((g) => {
    g.addEventListener('click', (e) => { e.stopPropagation(); selectedId = g.dataset.id; render(); });
    g.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const found = findNode(tree, g.dataset.id);
      if (!found) return;
      const next = prompt('Edit node label:', found.node.label);
      if (next != null && next.trim()) { pushUndo(); found.node.label = next.trim(); render(); }
    });
  });

  // Inspector sync
  const selObj = findNode(tree, selectedId)?.node;
  if (selObj) {
    $('#nodeLabelInput').value = selObj.label;
    $('#nodeColorInput').value = selObj.color || '#8b5cf6';
    $('#nodeNotesInput').value = selObj.notes || '';
  }

  // Minimap
  const pts = [...positions.values()];
  if (pts.length) {
    const minX = Math.min(...pts.map((p) => p.x)) - 80, maxX = Math.max(...pts.map((p) => p.x)) + 80;
    const minY = Math.min(...pts.map((p) => p.y)) - 50, maxY = Math.max(...pts.map((p) => p.y)) + 50;
    $('#minimapSvg').setAttribute('viewBox', `${minX} ${minY} ${Math.max(100, maxX - minX)} ${Math.max(80, maxY - minY)}`);
    $('#minimapSvg').innerHTML = edges.join('') + pts.map((p) => `<rect x="${p.x - 16}" y="${p.y - 6}" width="32" height="12" rx="3" fill="#8b5cf6"/>`).join('');
  }
}

function fitToScreen() {
  computeLayout();
  const vp = $('#viewport').getBoundingClientRect();
  const pts = [...positions.values()];
  if (!pts.length) return;
  const minX = Math.min(...pts.map((p) => p.x)) - 120, maxX = Math.max(...pts.map((p) => p.x)) + 120;
  const minY = Math.min(...pts.map((p) => p.y)) - 80, maxY = Math.max(...pts.map((p) => p.y)) + 80;
  cam.scale = Math.max(0.3, Math.min(1.5, Math.min(vp.width / (maxX - minX), vp.height / (maxY - minY))));
  cam.tx = vp.width / 2 - ((minX + maxX) / 2) * cam.scale;
  cam.ty = vp.height / 2 - ((minY + maxY) / 2) * cam.scale;
  render();
}

// Actions
function addChild() {
  const f = findNode(tree, selectedId); if (!f) return;
  pushUndo(); f.node.collapsed = false;
  const n = { id: `n${seq++}`, label: 'New Idea', color: f.node.color, notes: '', collapsed: false, children: [] };
  f.node.children.push(n); selectedId = n.id; render();
}
function addSibling() {
  const f = findNode(tree, selectedId); if (!f || !f.parent) return addChild();
  pushUndo();
  const n = { id: `n${seq++}`, label: 'Sibling', color: f.parent.color, notes: '', collapsed: false, children: [] };
  f.parent.children.push(n); selectedId = n.id; render();
}
function deleteSelected() {
  const f = findNode(tree, selectedId); if (!f || !f.parent) return showToast('Cannot delete root node');
  pushUndo(); f.parent.children = f.parent.children.filter((c) => c.id !== selectedId);
  selectedId = f.parent.id; render();
}

// Camera Pan & Zoom
let isPan = false, panS = { x: 0, y: 0 }, space = false;
$('#viewport').addEventListener('pointerdown', (e) => {
  if (e.target.closest('.mm-node')) return;
  isPan = true; panS = { x: e.clientX - cam.tx, y: e.clientY - cam.ty }; $('#viewport').classList.add('panning');
});
window.addEventListener('pointermove', (e) => { if (!isPan) return; cam.tx = e.clientX - panS.x; cam.ty = e.clientY - panS.y; render(); });
window.addEventListener('pointerup', () => { isPan = false; $('#viewport').classList.remove('panning'); });
$('#viewport').addEventListener('wheel', (e) => {
  e.preventDefault();
  const old = cam.scale;
  cam.scale = Math.max(0.25, Math.min(2.5, cam.scale * (e.deltaY < 0 ? 1.12 : 0.9)));
  cam.tx = e.clientX - (e.clientX - cam.tx) * (cam.scale / old);
  cam.ty = e.clientY - (e.clientY - cam.ty) * (cam.scale / old);
  render();
}, { passive: false });

// Exports
function toMarkdown(node, depth = 0) {
  return `${'  '.repeat(depth)}- ${node.label}\n` + (node.children || []).map((c) => toMarkdown(c, depth + 1)).join('');
}
function toMermaid(node, depth = 1) {
  return `${'  '.repeat(depth)}${node.label.replace(/[()]/g, '')}\n` + (node.children || []).map((c) => toMermaid(c, depth + 1)).join('');
}
function dl(content, name, type) {
  const u = URL.createObjectURL(new Blob([content], { type })); const a = document.createElement('a');
  a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u);
}
$('#exportSelect').addEventListener('change', (e) => {
  const v = e.target.value; e.target.value = '';
  if (v === 'svg') dl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" style="background:#0b0d14">${$('#mapSvg').innerHTML}</svg>`, 'mindmap.svg', 'image/svg+xml');
  else if (v === 'md') dl(toMarkdown(tree), 'mindmap.md', 'text/markdown');
  else if (v === 'mermaid') dl(`mindmap\n${toMermaid(tree)}`, 'mindmap.mmd', 'text/plain');
  else if (v === 'png') {
    const svgStr = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" style="background:#0b0d14">${$('#mapSvg').innerHTML}</svg>`;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = 1200; c.height = 800;
      const ctx = c.getContext('2d'); ctx.fillStyle = '#0b0d14'; ctx.fillRect(0, 0, 1200, 800); ctx.drawImage(img, 0, 0);
      c.toBlob((b) => { const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = 'mindmap.png'; a.click(); URL.revokeObjectURL(u); }, 'image/png');
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
  }
  if (v) showToast(`Exported ${v.toUpperCase()}`);
});

// UI Wiring
$('#addChildBtn').addEventListener('click', addChild);
$('#undoBtn').addEventListener('click', undo);
$('#redoBtn').addEventListener('click', redo);
$('#delBtn').addEventListener('click', deleteSelected);
$('#layoutSelect').addEventListener('change', (e) => { layoutMode = e.target.value; fitToScreen(); });
$('#focusBtn').addEventListener('click', () => { focusMode = !focusMode; $('#focusBtn').classList.toggle('active', focusMode); render(); });
$('#inspectorBtn').addEventListener('click', () => $('#inspector').classList.toggle('hidden'));
$('#toggleMapBtn').addEventListener('click', () => $('#minimapBox').classList.toggle('hidden'));
$('#zoomInBtn').addEventListener('click', () => { cam.scale = Math.min(2.5, cam.scale * 1.15); render(); });
$('#zoomOutBtn').addEventListener('click', () => { cam.scale = Math.max(0.25, cam.scale * 0.85); render(); });
$('#fitBtn').addEventListener('click', fitToScreen);
$('#nodeLabelInput').addEventListener('input', (e) => { const f = findNode(tree, selectedId); if (f) { f.node.label = e.target.value; render(); } });
$('#nodeColorInput').addEventListener('input', (e) => { const f = findNode(tree, selectedId); if (f) { f.node.color = e.target.value; render(); } });
$('#nodeNotesInput').addEventListener('input', (e) => { const f = findNode(tree, selectedId); if (f) f.node.notes = e.target.value; });
$('#toggleCollapseBtn').addEventListener('click', () => { const f = findNode(tree, selectedId); if (f) { pushUndo(); f.node.collapsed = !f.node.collapsed; render(); } });
$('#shareBtn').addEventListener('click', async () => {
  history.replaceState(null, '', '#map=' + btoa(JSON.stringify(tree)));
  try { await navigator.clipboard.writeText(location.href); } catch { /* ignore */ }
  showToast('Mind map URL copied');
});
$('#searchBtn').addEventListener('click', () => { $('#searchPop').classList.remove('hidden'); $('#searchInput').focus(); });
$('#closeSearchBtn').addEventListener('click', () => $('#searchPop').classList.add('hidden'));
$('#searchInput').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const q = e.target.value.trim().toLowerCase();
  if (!q) return;
  let match = null;
  const walk = (n) => { if (!match && n.label.toLowerCase().includes(q)) match = n; (n.children || []).forEach(walk); };
  walk(tree);
  if (match) {
    selectedId = match.id; const p = positions.get(match.id);
    if (p) { const vp = $('#viewport').getBoundingClientRect(); cam.tx = vp.width / 2 - p.x * cam.scale; cam.ty = vp.height / 2 - p.y * cam.scale; }
    render(); showToast(`Found "${match.label}"`);
  } else showToast('No matching node');
});

document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); $('#searchPop').classList.remove('hidden'); $('#searchInput').focus(); return; }
  if (e.key === 'Tab') { e.preventDefault(); addChild(); }
  else if (e.key === 'Enter') { e.preventDefault(); addSibling(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); }
  else if (e.key === 'F2') { const f = findNode(tree, selectedId); if (f) { const n = prompt('Rename:', f.node.label); if (n) { pushUndo(); f.node.label = n; render(); } } }
});

if (location.hash.startsWith('#map=')) {
  try { tree = JSON.parse(atob(location.hash.slice(5))); } catch { /* ignore */ }
}
fitToScreen();
refreshIcons();
window.addEventListener('load', refreshIcons);
