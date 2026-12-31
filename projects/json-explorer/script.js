/* JSON Explorer — Tree Search, SVG Graph, Converters & Schema Validator */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
function refreshIcons() { if (typeof window.lucide !== 'undefined') window.lucide.createIcons(); }
function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = 'qu-toast'; t.textContent = msg;
  c.appendChild(t); setTimeout(() => t.remove(), 2000);
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}
async function copyText(txt) {
  try { await navigator.clipboard.writeText(String(txt)); } catch { /* ignore */ }
  showToast('Copied to clipboard');
}

const SAMPLE_JSON = {
  app: 'QuickUtils',
  version: 2,
  free: true,
  users: [
    { id: 1, name: 'Alice', email: 'alice@example.com', role: 'admin' },
    { id: 2, name: 'Bob', email: 'bob@example.com', role: 'editor' }
  ],
  meta: { hostedOn: 'Cloudflare Pages', backend: null }
};

let parsedData = null;
let collapsedPaths = new Set();
let activeView = 'tree';
let activeFmt = 'yaml';
let gCam = { x: 24, y: 24, scale: 1 };

const jsonInput = $('#jsonInput');
const gutter = $('#gutter');

function syncGutter() {
  const lines = jsonInput.value.split('\n').length;
  gutter.textContent = Array.from({ length: lines }, (_, i) => i + 1).join('\n');
  gutter.scrollTop = jsonInput.scrollTop;
}

function getLineColFromPos(text, pos) {
  const sub = text.slice(0, pos);
  const lines = sub.split('\n');
  return { line: lines.length, col: lines[lines.length - 1].length + 1 };
}

function parseCurrent() {
  syncGutter();
  const raw = jsonInput.value.trim();
  const errEl = $('#errorBanner');
  if (!raw) { parsedData = null; errEl.classList.add('hidden'); renderActiveView(); return; }
  try {
    parsedData = JSON.parse(raw);
    errEl.classList.add('hidden');
  } catch (err) {
    parsedData = null;
    const m = err.message.match(/position (\d+)/i);
    let loc = '';
    if (m) {
      const lc = getLineColFromPos(jsonInput.value, parseInt(m[1], 10));
      loc = ` (line ${lc.line}, col ${lc.col})`;
    }
    errEl.textContent = `JSON Error${loc}: ${err.message}`;
    errEl.classList.remove('hidden');
  }
  renderActiveView();
}

// ── TREE VIEW ──
function matchesFilter(val, key, q) {
  if (!q) return true;
  if (key != null && String(key).toLowerCase().includes(q)) return true;
  if (val === null) return 'null'.includes(q);
  if (typeof val !== 'object') return String(val).toLowerCase().includes(q);
  return Object.entries(val).some(([k, v]) => matchesFilter(v, k, q));
}
function hlText(txt, q) {
  const s = esc(txt);
  if (!q) return s;
  const idx = s.toLowerCase().indexOf(q);
  if (idx < 0) return s;
  return s.slice(0, idx) + `<mark class="hl">${s.slice(idx, idx + q.length)}</mark>` + s.slice(idx + q.length);
}
function buildTreeNode(val, key, path, q) {
  if (!matchesFilter(val, key, q)) return '';
  const isObj = val !== null && typeof val === 'object';
  const isArr = Array.isArray(val);
  const pill = isArr ? `arr[${val.length}]` : isObj ? `obj{${Object.keys(val).length}}` : val === null ? 'null' : typeof val === 'string' ? 'str' : typeof val === 'number' ? 'num' : 'bool';
  const keyHtml = key != null ? `<span class="t-key">${hlText(key, q)}</span>: ` : '';
  const valStr = isObj ? '' : typeof val === 'string' ? `"${hlText(val, q)}"` : hlText(String(val), q);
  const valCls = val === null ? 't-null' : typeof val === 'string' ? 't-str' : typeof val === 'number' ? 't-num' : 't-bool';
  const collapsed = q ? false : collapsedPaths.has(path);
  const actions = `<span class="node-actions"><button class="node-act-btn" data-cp="${esc(path)}">Path</button><button class="node-act-btn" data-cv="${esc(typeof val === 'string' ? val : JSON.stringify(val))}">Val</button></span>`;

  if (!isObj) {
    return `<div class="tree-node"><div class="tree-row"><span class="tree-toggle"></span>${keyHtml}<span class="${valCls}">${valStr}</span> <span class="type-pill">${pill}</span>${actions}</div></div>`;
  }
  const entries = Object.entries(val);
  const children = collapsed ? '' : `<div class="tree-children">${entries.map(([k, v]) => buildTreeNode(v, k, isArr ? `${path}[${k}]` : `${path}.${k}`, q)).join('')}</div>`;
  return `<div class="tree-node"><div class="tree-row"><span class="tree-toggle" data-tog="${esc(path)}">${collapsed ? '▸' : '▾'}</span>${keyHtml}<span class="type-pill">${pill}</span>${actions}</div>${children}</div>`;
}
function renderTree() {
  const c = $('#treeContainer');
  if (parsedData === null && !jsonInput.value.trim()) { c.innerHTML = '<div style="color:var(--text-muted);font-size:0.84rem;">Paste valid JSON on the left to inspect the tree.</div>'; return; }
  const q = $('#treeSearch').value.trim().toLowerCase();
  c.innerHTML = buildTreeNode(parsedData, null, '$', q) || '<div style="color:var(--text-muted);">No matching keys or values.</div>';
  $$('[data-tog]').forEach((el) => el.addEventListener('click', () => {
    const p = el.dataset.tog;
    if (collapsedPaths.has(p)) collapsedPaths.delete(p); else collapsedPaths.add(p);
    renderTree();
  }));
  $$('[data-cp]').forEach((el) => el.addEventListener('click', () => copyText(el.dataset.cp)));
  $$('[data-cv]').forEach((el) => el.addEventListener('click', () => copyText(el.dataset.cv)));
}

// ── GRAPH VIEW (Pan & Zoom SVG Tree) ──
function renderGraph() {
  const svg = $('#graphSvg');
  if (parsedData === null) { svg.innerHTML = ''; return; }
  const nodes = [], edges = [];
  let rowY = 0;
  function layout(val, label, depth, path) {
    const x = depth * 190;
    const isObj = val !== null && typeof val === 'object';
    const collapsed = collapsedPaths.has(path);
    const entries = isObj && !collapsed ? Object.entries(val) : [];
    const id = nodes.length;
    if (!entries.length) {
      const y = rowY * 44; rowY++;
      const preview = isObj ? `{${Object.keys(val).length}}` : String(val).slice(0, 18);
      nodes.push({ id, x, y, label: `${label}: ${preview}`, path, isObj });
      return { x, y };
    }
    const childPos = entries.slice(0, 24).map(([k, v]) => layout(v, k, depth + 1, Array.isArray(val) ? `${path}[${k}]` : `${path}.${k}`));
    const y = (childPos[0].y + childPos[childPos.length - 1].y) / 2;
    nodes.push({ id, x, y, label: `${label} (${entries.length})`, path, isObj: true });
    childPos.forEach((cp) => edges.push({ x1: x + 135, y1: y + 14, x2: cp.x, y2: cp.y + 14 }));
    return { x, y };
  }
  layout(parsedData, '$', 0, '$');
  const eHtml = edges.map((e) => {
    const mx = (e.x1 + e.x2) / 2;
    return `<path d="M ${e.x1} ${e.y1} C ${mx} ${e.y1}, ${mx} ${e.y2}, ${e.x2} ${e.y2}" fill="none" stroke="rgba(139,92,246,0.5)" stroke-width="1.6"/>`;
  }).join('');
  const nHtml = nodes.map((n) => `
    <g transform="translate(${n.x},${n.y})" data-gtog="${esc(n.path)}" style="cursor:pointer;">
      <rect width="135" height="28" rx="6" fill="${n.isObj ? '#1a1e2e' : '#131622'}" stroke="${n.isObj ? '#8b5cf6' : 'rgba(255,255,255,0.16)'}"/>
      <text x="8" y="18" fill="#f8fafc" font-size="11" font-family="JetBrains Mono, monospace">${esc(n.label.slice(0, 17))}</text>
    </g>`).join('');
  svg.innerHTML = `<g transform="translate(${gCam.x},${gCam.y}) scale(${gCam.scale})">${eHtml}${nHtml}</g>`;
  $$('[data-gtog]').forEach((g) => g.addEventListener('click', () => {
    const p = g.dataset.gtog;
    if (collapsedPaths.has(p)) collapsedPaths.delete(p); else collapsedPaths.add(p);
    renderGraph();
  }));
}
let gDrag = false, gStart = { x: 0, y: 0 };
$('#graphSvg').addEventListener('pointerdown', (e) => { if (e.target.closest('[data-gtog]')) return; gDrag = true; gStart = { x: e.clientX - gCam.x, y: e.clientY - gCam.y }; });
window.addEventListener('pointermove', (e) => { if (!gDrag) return; gCam.x = e.clientX - gStart.x; gCam.y = e.clientY - gStart.y; renderGraph(); });
window.addEventListener('pointerup', () => { gDrag = false; });
$('#graphSvg').addEventListener('wheel', (e) => { e.preventDefault(); gCam.scale = Math.max(0.4, Math.min(2.2, gCam.scale * (e.deltaY < 0 ? 1.1 : 0.9))); renderGraph(); }, { passive: false });
$('#resetGraphBtn').addEventListener('click', () => { gCam = { x: 24, y: 24, scale: 1 }; renderGraph(); });

// ── FORMAT CONVERTERS (YAML, CSV, TOML, XML) ──
function toCsv(data) {
  const arr = Array.isArray(data) ? data : [data];
  const keys = [...new Set(arr.flatMap((o) => (o && typeof o === 'object' ? Object.keys(o) : ['value'])))];
  const rows = arr.map((o) => keys.map((k) => JSON.stringify(o && typeof o === 'object' ? (o[k] ?? '') : o)).join(','));
  return [keys.join(','), ...rows].join('\n');
}
function toXml(obj, tag = 'root') {
  if (obj === null || typeof obj !== 'object') return `<${tag}>${esc(obj)}</${tag}>`;
  if (Array.isArray(obj)) return obj.map((x) => toXml(x, 'item')).join('\n');
  return `<${tag}>\n${Object.entries(obj).map(([k, v]) => '  ' + toXml(v, k)).join('\n')}\n</${tag}>`;
}
function toToml(obj, prefix = '') {
  if (obj === null || typeof obj !== 'object') return String(obj);
  const lines = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      lines.push(`\n[${prefix ? prefix + '.' : ''}${k}]`, toToml(v, prefix ? `${prefix}.${k}` : k));
    } else lines.push(`${k} = ${JSON.stringify(v)}`);
  }
  return lines.join('\n').trim();
}
function renderConvert() {
  if (parsedData === null) { $('#convOutput').value = ''; return; }
  if (activeFmt === 'yaml') $('#convOutput').value = typeof window.jsyaml !== 'undefined' ? window.jsyaml.dump(parsedData) : JSON.stringify(parsedData, null, 2);
  else if (activeFmt === 'csv') $('#convOutput').value = toCsv(parsedData);
  else if (activeFmt === 'toml') $('#convOutput').value = toToml(parsedData);
  else if (activeFmt === 'xml') $('#convOutput').value = toXml(parsedData);
}
$$('[data-fmt]').forEach((b) => b.addEventListener('click', () => {
  $$('[data-fmt]').forEach((x) => x.classList.remove('active')); b.classList.add('active');
  activeFmt = b.dataset.fmt; renderConvert();
}));
$('#importConvBtn').addEventListener('click', () => {
  try {
    const txt = $('#convOutput').value;
    if (activeFmt === 'yaml' && typeof window.jsyaml !== 'undefined') {
      jsonInput.value = JSON.stringify(window.jsyaml.load(txt), null, 2); parseCurrent(); showToast('Converted YAML → JSON');
    } else if (activeFmt === 'csv') {
      const [head, ...rows] = txt.trim().split(/\r?\n/);
      const keys = head.split(',');
      const arr = rows.map((r) => { const vals = r.split(','); const o = {}; keys.forEach((k, i) => o[k.trim()] = vals[i]?.replace(/^"|"$/g, '') ?? ''); return o; });
      jsonInput.value = JSON.stringify(arr, null, 2); parseCurrent(); showToast('Converted CSV → JSON');
    } else showToast('Paste YAML or CSV to convert back to JSON');
  } catch (err) { showToast('Parse error: ' + err.message); }
});
$('#copyConvBtn').addEventListener('click', () => copyText($('#convOutput').value));

// ── JSON SCHEMA VALIDATOR (Recursive Draft-07 subset) ──
$('#schemaInput').value = JSON.stringify({
  type: 'object',
  required: ['app', 'version', 'users'],
  properties: {
    app: { type: 'string' },
    version: { type: 'number' },
    users: { type: 'array', items: { type: 'object', required: ['id', 'email'] } }
  }
}, null, 2);

function validateSchema(data, schema, path = '$', errs = []) {
  if (!schema || typeof schema !== 'object') return errs;
  const actualType = Array.isArray(data) ? 'array' : data === null ? 'null' : typeof data;
  if (schema.type && schema.type !== actualType) { errs.push({ path, msg: `Expected ${schema.type}, got ${actualType}` }); return errs; }
  if (actualType === 'object') {
    (schema.required || []).forEach((k) => { if (!(k in data)) errs.push({ path: `${path}.${k}`, msg: `Missing required property "${k}"` }); });
    Object.entries(schema.properties || {}).forEach(([k, s]) => { if (k in data) validateSchema(data[k], s, `${path}.${k}`, errs); });
  }
  if (actualType === 'array' && schema.items) {
    data.forEach((item, i) => validateSchema(item, schema.items, `${path}[${i}]`, errs));
  }
  return errs;
}
$('#validateSchemaBtn').addEventListener('click', () => {
  const out = $('#schemaErrors');
  if (parsedData === null) return showToast('Fix JSON syntax first');
  try {
    const schema = JSON.parse($('#schemaInput').value);
    const errs = validateSchema(parsedData, schema);
    if (!errs.length) out.innerHTML = `<div style="color:#34d399;font-weight:700;font-size:0.86rem;">✓ Valid against JSON Schema</div>`;
    else out.innerHTML = errs.map((e) => `<div class="err-item" data-jump="${esc(e.path)}"><strong>${esc(e.path)}</strong>: ${esc(e.msg)}</div>`).join('');
    $$('[data-jump]').forEach((el) => el.addEventListener('click', () => {
      switchView('tree'); $('#treeSearch').value = el.dataset.jump.split('.').pop(); renderTree();
    }));
  } catch (err) { out.innerHTML = `<div class="err-item">Schema syntax error: ${esc(err.message)}</div>`; }
});

// ── VIEW SWITCHING & CONTROLS ──
function renderActiveView() {
  if (activeView === 'tree') renderTree();
  else if (activeView === 'graph') renderGraph();
  else if (activeView === 'convert') renderConvert();
}
function switchView(v) {
  activeView = v;
  $$('#viewTabs .tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
  ['tree', 'graph', 'convert', 'schema'].forEach((id) => $(`#view-${id}`).classList.toggle('hidden', id !== v));
  renderActiveView();
}
$$('#viewTabs .tab-btn').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.view)));

jsonInput.addEventListener('input', parseCurrent);
jsonInput.addEventListener('scroll', () => { gutter.scrollTop = jsonInput.scrollTop; });
jsonInput.addEventListener('paste', () => setTimeout(() => { try { jsonInput.value = JSON.stringify(JSON.parse(jsonInput.value), null, 2); parseCurrent(); } catch { /* keep raw */ } }, 10));
$('#treeSearch').addEventListener('input', renderTree);
$('#expandAllBtn').addEventListener('click', () => { collapsedPaths.clear(); renderTree(); });
$('#collapseAllBtn').addEventListener('click', () => {
  if (parsedData && typeof parsedData === 'object') Object.keys(parsedData).forEach((k) => collapsedPaths.add(`$.${k}`));
  renderTree();
});
$('#sampleBtn').addEventListener('click', () => { jsonInput.value = JSON.stringify(SAMPLE_JSON, null, 2); parseCurrent(); });
$('#formatBtn').addEventListener('click', () => { if (parsedData !== null) { jsonInput.value = JSON.stringify(parsedData, null, 2); parseCurrent(); } });
$('#minifyBtn').addEventListener('click', () => { if (parsedData !== null) { jsonInput.value = JSON.stringify(parsedData); parseCurrent(); } });
$('#clearBtn').addEventListener('click', () => { jsonInput.value = ''; parseCurrent(); });
$('#uploadBtn').addEventListener('click', () => $('#uploadFile').click());
$('#uploadFile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  jsonInput.value = await f.text(); parseCurrent(); showToast(`Loaded ${f.name}`);
});
$('#fetchUrlBtn').addEventListener('click', async () => {
  const url = prompt('Enter CORS-enabled JSON URL:', 'https://api.ippriv.com/api/geo');
  if (!url) return;
  try {
    const r = await fetch(url);
    jsonInput.value = JSON.stringify(await r.json(), null, 2);
    parseCurrent(); showToast('Fetched JSON from URL');
  } catch (err) { showToast('Fetch failed: ' + err.message); }
});
$('#helpBtn').addEventListener('click', () => $('#helpModal').classList.remove('hidden'));
$('#closeHelpBtn').addEventListener('click', () => $('#helpModal').classList.add('hidden'));
$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

jsonInput.value = JSON.stringify(SAMPLE_JSON, null, 2);
parseCurrent();
refreshIcons();
window.addEventListener('load', refreshIcons);
