/* PDF Studio — Full Client-Side PDF Engine */
if (typeof pdfjsLib !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

function refreshIcons() {
  if (typeof window.lucide !== 'undefined') window.lucide.createIcons();
}

function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div');
  t.className = 'qu-toast';
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), 2000);
}

async function copyToClipboard(text) {
  try { await navigator.clipboard.writeText(String(text)); } catch {
    const ta = document.createElement('textarea'); ta.value = String(text); document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  showToast('Copied to clipboard');
}
window.copyToClipboard = copyToClipboard;

function fmtBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(2)} MB`;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

async function readBuffer(file) {
  return await file.arrayBuffer();
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

// App Switcher
$('#appSwitcherBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  const menu = $('#appSwitcherMenu');
  menu.classList.toggle('hidden');
  $('#appSwitcherBtn').setAttribute('aria-expanded', String(!menu.classList.contains('hidden')));
});
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

// Category Filter Pills
$$('#categoryFilters .filter-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    $$('#categoryFilters .filter-pill').forEach((p) => p.classList.remove('active'));
    pill.classList.add('active');
    const cat = pill.dataset.cat;
    $$('#toolsGrid .tool-card').forEach((card) => {
      card.classList.toggle('hidden', cat !== 'all' && card.dataset.cat !== cat);
    });
  });
});

// State
let currentTool = null;
let files = [];
let universalPdfFile = null;
let organizerPages = []; // [{ srcIndex, rotation }]
let signState = { sigDataUrl: null, pageNum: 1, mode: 'draw', pdfDocProxy: null };

const TOOL_META = {
  'pdf-to-image': { title: 'PDF to Image', desc: 'Convert pages to high-res JPEGs. Multi-page PDFs download as a ZIP.', accept: 'application/pdf', multiple: false, btn: 'Convert to Images' },
  'image-to-pdf': { title: 'Image to PDF', desc: 'Combine multiple JPG/PNG images into a single PDF.', accept: 'image/*', multiple: true, btn: 'Build PDF' },
  'extract-text': { title: 'Extract Text', desc: 'Pull raw text from all pages locally.', accept: 'application/pdf', multiple: false, btn: 'Extract Text' },
  'merge-pdfs': { title: 'Merge PDFs', desc: 'Combine multiple PDFs into one document in order.', accept: 'application/pdf', multiple: true, btn: 'Merge PDFs' },
  'organize-pdf': { title: 'Visual Page Organizer', desc: 'Drag thumbnails to reorder, rotate 90°, duplicate, or delete pages.', accept: 'application/pdf', multiple: false, btn: 'Export Rebuilt PDF' },
  'split-pdf': { title: 'Split PDF', desc: 'Split by custom ranges (e.g. 1-3, 5, 8-10) or every N pages.', accept: 'application/pdf', multiple: false, btn: 'Split & Download' },
  'compress-pdf': { title: 'Compress PDF', desc: 'Render pages as compressed JPEGs and embed into a smaller PDF.', accept: 'application/pdf', multiple: false, btn: 'Compress PDF' },
  'watermark-pdf': { title: 'Watermark & Page Numbers', desc: 'Add custom text watermarks and page numbers (1 / N).', accept: 'application/pdf', multiple: false, btn: 'Apply & Download' },
  'sign-pdf': { title: 'Sign PDF', desc: 'Draw, type, or upload a signature, position on preview, and embed.', accept: 'application/pdf', multiple: false, btn: 'Embed Signature & Save' },
  'metadata-pdf': { title: 'Metadata Editor / Stripper', desc: 'View, edit, or wipe Title, Author, Subject, Creator, and Producer.', accept: 'application/pdf', multiple: false, btn: 'Save Metadata PDF' }
};

// Universal Drop Zone
const uDrop = $('#universalDrop');
const uInput = $('#universalInput');
uDrop.addEventListener('click', () => uInput.click());
uDrop.addEventListener('dragover', (e) => { e.preventDefault(); uDrop.classList.add('dragover'); });
uDrop.addEventListener('dragleave', () => uDrop.classList.remove('dragover'));
uDrop.addEventListener('drop', (e) => { e.preventDefault(); uDrop.classList.remove('dragover'); handleUniversalPdf(e.dataTransfer.files[0]); });
uInput.addEventListener('change', (e) => handleUniversalPdf(e.target.files[0]));

async function handleUniversalPdf(file) {
  if (!file || file.type !== 'application/pdf') return showToast('Please drop a valid .pdf file');
  try {
    const buf = await readBuffer(file);
    const doc = await PDFLib.PDFDocument.load(buf, { ignoreEncryption: true });
    universalPdfFile = file;
    const span = $('#qlMeta span');
    span.textContent = `${file.name} · ${doc.getPageCount()} pages · ${fmtBytes(file.size)}`;
    $('#quickLauncher').classList.remove('hidden');
    showToast(`Loaded ${file.name}`);
  } catch (err) {
    showToast('Could not read PDF: ' + err.message);
  }
}
$('#qlClearBtn')?.addEventListener('click', () => {
  universalPdfFile = null;
  $('#quickLauncher').classList.add('hidden');
});
$$('[data-quick]').forEach((btn) => {
  btn.addEventListener('click', () => {
    openWorkspace(btn.dataset.quick, universalPdfFile ? [universalPdfFile] : []);
  });
});

// Card Clicks
$$('#toolsGrid .tool-card').forEach((card) => {
  card.addEventListener('click', () => openWorkspace(card.dataset.tool));
});
$('#openMetadataBtn')?.addEventListener('click', () => openWorkspace('metadata-pdf', universalPdfFile ? [universalPdfFile] : []));

// Workspace Modal
function openWorkspace(tool, preloadedFiles = []) {
  currentTool = tool;
  const meta = TOOL_META[tool];
  $('#workspace-title').textContent = meta.title;
  $('#workspace-desc').textContent = meta.desc;
  $('#file-input').accept = meta.accept;
  $('#file-input').multiple = meta.multiple;
  $('#process-btn').textContent = meta.btn;
  $('#resultArea').innerHTML = '';
  $('#progressWrap').classList.add('hidden');
  $('#progressBar').style.width = '0%';
  files = preloadedFiles.slice();
  organizerPages = [];
  renderFiles();
  renderOptions();
  updateProcessBtn();
  $('#workspace').classList.remove('hidden');
  refreshIcons();
  if (files.length) onFilesReady();
}
function closeWorkspace() {
  $('#workspace').classList.add('hidden');
  currentTool = null;
  files = [];
}
$('#closeWorkspace').addEventListener('click', closeWorkspace);
$('#workspace').addEventListener('click', (e) => { if (e.target.id === 'workspace') closeWorkspace(); });

const dz = $('#drop-zone');
const fi = $('#file-input');
dz.addEventListener('click', () => fi.click());
dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('dragover'); addFiles(e.dataTransfer.files); });
fi.addEventListener('change', (e) => addFiles(e.target.files));

function addFiles(fileList) {
  const meta = TOOL_META[currentTool];
  const regex = new RegExp('^' + meta.accept.replace('*', '.*') + '$');
  Array.from(fileList).forEach((f) => {
    if (regex.test(f.type) || (meta.accept === 'application/pdf' && f.name.toLowerCase().endsWith('.pdf'))) {
      if (!meta.multiple) files = [f];
      else files.push(f);
    }
  });
  renderFiles();
  updateProcessBtn();
  if (files.length) onFilesReady();
}

function renderFiles() {
  $('#file-list').innerHTML = files.map((f, i) => `
    <div class="file-item">
      <span><strong>${escapeHtml(f.name)}</strong> <span class="mono" style="color:var(--text-muted);font-size:0.78rem;">(${fmtBytes(f.size)})</span></span>
      <button class="mini-icon-btn del" data-rm="${i}" title="Remove"><i data-lucide="trash-2"></i></button>
    </div>
  `).join('');
  $$('[data-rm]').forEach((b) => b.addEventListener('click', () => {
    files.splice(parseInt(b.dataset.rm, 10), 1);
    renderFiles();
    updateProcessBtn();
  }));
  refreshIcons();
}

function updateProcessBtn() {
  $('#process-btn').disabled = files.length === 0;
}

function setProgress(pct) {
  $('#progressWrap').classList.toggle('hidden', pct == null);
  if (pct != null) $('#progressBar').style.width = `${Math.min(100, Math.max(0, pct))}%`;
}

function renderOptions() {
  const area = $('#options-area');
  if (currentTool === 'split-pdf') {
    area.innerHTML = `
      <div class="opt-grid">
        <div>
          <label class="field-label">Split Mode</label>
          <select id="splitMode">
            <option value="range">Custom Ranges (e.g. 1-3, 5, 8-10)</option>
            <option value="chunk">Fixed Chunk Size (every N pages)</option>
          </select>
        </div>
        <div id="splitRangeWrap">
          <label class="field-label">Ranges</label>
          <input type="text" id="splitRanges" class="mono" placeholder="1-3, 5, 8-10">
        </div>
        <div id="splitChunkWrap" class="hidden">
          <label class="field-label">Pages per File (N)</label>
          <input type="number" id="splitChunkN" min="1" value="2">
        </div>
      </div>`;
    $('#splitMode').addEventListener('change', (e) => {
      $('#splitRangeWrap').classList.toggle('hidden', e.target.value !== 'range');
      $('#splitChunkWrap').classList.toggle('hidden', e.target.value !== 'chunk');
    });
  } else if (currentTool === 'compress-pdf') {
    area.innerHTML = `
      <div class="opt-grid">
        <div>
          <label class="field-label">Compression Preset</label>
          <select id="compressQuality">
            <option value="0.45">Low (0.45 JPEG · Smallest Size)</option>
            <option value="0.65" selected>Medium (0.65 JPEG · Balanced)</option>
            <option value="0.85">High (0.85 JPEG · Sharpest)</option>
          </select>
        </div>
        <div>
          <label class="field-label">Render Scale (DPI Factor)</label>
          <select id="compressScale">
            <option value="1.0">1.0x (Compact)</option>
            <option value="1.35" selected>1.35x (Balanced)</option>
            <option value="1.75">1.75x (High Detail)</option>
          </select>
        </div>
      </div>`;
  } else if (currentTool === 'watermark-pdf') {
    area.innerHTML = `
      <div class="opt-grid">
        <div><label class="field-label">Watermark Text</label><input type="text" id="wmText" value="CONFIDENTIAL"></div>
        <div><label class="field-label">Opacity (0.1–0.8)</label><input type="number" id="wmOpacity" min="0.1" max="0.8" step="0.05" value="0.25"></div>
        <div><label class="field-label">Rotation Angle (°)</label><input type="number" id="wmAngle" value="-45"></div>
        <div><label class="field-label">Font Size</label><input type="number" id="wmSize" value="42"></div>
      </div>
      <div class="opt-grid" style="margin-top:0.75rem;">
        <div style="display:flex;align-items:center;gap:0.5rem;"><input type="checkbox" id="wmTile" style="width:auto;" checked><label for="wmTile" style="font-size:0.84rem;">Diagonal Tiling</label></div>
        <div style="display:flex;align-items:center;gap:0.5rem;"><input type="checkbox" id="wmPageNums" style="width:auto;" checked><label for="wmPageNums" style="font-size:0.84rem;">Add Page Numbers (1 / N)</label></div>
        <div>
          <label class="field-label">Number Alignment</label>
          <select id="wmNumAlign"><option value="center">Bottom Center</option><option value="left">Bottom Left</option><option value="right">Bottom Right</option></select>
        </div>
      </div>`;
  } else if (currentTool === 'organize-pdf') {
    area.innerHTML = `<div id="organizerGrid" class="pages-grid"></div>`;
  } else if (currentTool === 'sign-pdf') {
    area.innerHTML = `
      <div class="sig-tabs">
        <button class="filter-pill active" data-sigmode="draw">Draw</button>
        <button class="filter-pill" data-sigmode="type">Type</button>
        <button class="filter-pill" data-sigmode="upload">Upload PNG</button>
      </div>
      <div id="sigDrawBox">
        <div class="sig-pad-wrap"><canvas id="sigCanvas" width="600" height="150"></canvas></div>
        <button class="btn secondary-btn btn-sm" id="sigClearBtn" style="margin-top:0.4rem;">Clear Pad</button>
      </div>
      <div id="sigTypeBox" class="hidden">
        <input type="text" id="sigTypeInput" placeholder="Type your full name..." value="Jane Doe">
      </div>
      <div id="sigUploadBox" class="hidden">
        <input type="file" id="sigUploadInput" accept="image/png">
      </div>
      <div class="opt-grid">
        <div><label class="field-label">Target Page #</label><input type="number" id="sigPageNum" min="1" value="1"></div>
      </div>
      <div style="margin-top:0.75rem;font-size:0.8rem;color:var(--text-muted);">Drag &amp; resize the signature overlay on the page preview below:</div>
      <div id="sigPreviewContainer"></div>`;
    initSignControls();
  } else if (currentTool === 'metadata-pdf') {
    area.innerHTML = `
      <div class="opt-grid">
        <div><label class="field-label">Title</label><input type="text" id="metaTitle"></div>
        <div><label class="field-label">Author</label><input type="text" id="metaAuthor"></div>
        <div><label class="field-label">Subject</label><input type="text" id="metaSubject"></div>
        <div><label class="field-label">Creator</label><input type="text" id="metaCreator"></div>
        <div><label class="field-label">Producer</label><input type="text" id="metaProducer"></div>
      </div>
      <div style="margin-top:0.75rem;">
        <button class="btn danger-btn btn-sm" id="stripMetaBtn"><i data-lucide="eraser"></i> Wipe All Metadata (1-Click Strip)</button>
      </div>`;
    $('#stripMetaBtn').addEventListener('click', () => {
      ['metaTitle', 'metaAuthor', 'metaSubject', 'metaCreator', 'metaProducer'].forEach((id) => { $(`#${id}`).value = ''; });
      showToast('Cleared metadata fields — click Save');
    });
  } else {
    area.innerHTML = '';
  }
  refreshIcons();
}

async function onFilesReady() {
  if (currentTool === 'organize-pdf' && files[0]) await buildOrganizerThumbnails(files[0]);
  if (currentTool === 'metadata-pdf' && files[0]) await loadPdfMetadata(files[0]);
  if (currentTool === 'sign-pdf' && files[0]) await loadSignPagePreview(files[0], 1);
}

// ── VISUAL PAGE ORGANIZER ──
async function buildOrganizerThumbnails(file) {
  const grid = $('#organizerGrid');
  if (!grid) return;
  grid.innerHTML = `<div style="color:var(--text-muted);font-size:0.84rem;">Rendering page thumbnails...</div>`;
  const buf = await readBuffer(file);
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  organizerPages = Array.from({ length: pdf.numPages }, (_, i) => ({ srcIndex: i, rotation: 0 }));

  const thumbCache = {};
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale: 0.35 });
    const c = document.createElement('canvas');
    c.width = vp.width; c.height = vp.height;
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    thumbCache[i - 1] = c.toDataURL('image/jpeg', 0.75);
  }
  window.__quThumbCache = thumbCache;
  renderOrganizerGrid();
}

function renderOrganizerGrid() {
  const grid = $('#organizerGrid');
  if (!grid) return;
  let dragIdx = -1;
  grid.innerHTML = organizerPages.map((p, idx) => `
    <div class="page-thumb" draggable="true" data-idx="${idx}">
      <img src="${window.__quThumbCache[p.srcIndex]}" style="max-width:100%;border-radius:4px;transform:rotate(${p.rotation}deg);background:#fff;transition:transform 0.2s;">
      <span class="page-thumb-label">Page ${idx + 1} (src ${p.srcIndex + 1})</span>
      <div class="page-thumb-actions">
        <button class="mini-icon-btn" data-act="rot" data-idx="${idx}" title="Rotate 90°"><i data-lucide="rotate-cw"></i></button>
        <button class="mini-icon-btn" data-act="dup" data-idx="${idx}" title="Duplicate"><i data-lucide="copy"></i></button>
        <button class="mini-icon-btn del" data-act="del" data-idx="${idx}" title="Delete"><i data-lucide="trash-2"></i></button>
      </div>
    </div>
  `).join('');

  $$('#organizerGrid .page-thumb').forEach((el) => {
    el.addEventListener('dragstart', () => { dragIdx = parseInt(el.dataset.idx, 10); el.classList.add('dragging'); });
    el.addEventListener('dragend', () => el.classList.remove('dragging'));
    el.addEventListener('dragover', (e) => e.preventDefault());
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      const targetIdx = parseInt(el.dataset.idx, 10);
      if (dragIdx === targetIdx || dragIdx < 0) return;
      const [moved] = organizerPages.splice(dragIdx, 1);
      organizerPages.splice(targetIdx, 0, moved);
      renderOrganizerGrid();
    });
  });

  $$('#organizerGrid [data-act]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = parseInt(btn.dataset.idx, 10);
      const act = btn.dataset.act;
      if (act === 'rot') organizerPages[idx].rotation = (organizerPages[idx].rotation + 90) % 360;
      else if (act === 'dup') organizerPages.splice(idx + 1, 0, { ...organizerPages[idx] });
      else if (act === 'del' && organizerPages.length > 1) organizerPages.splice(idx, 1);
      renderOrganizerGrid();
    });
  });
  refreshIcons();
}

// ── SIGN PDF CONTROLS ──
function initSignControls() {
  const canvas = $('#sigCanvas');
  const ctx = canvas.getContext('2d');
  ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.strokeStyle = '#0f172a';
  let drawing = false;

  const getPos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
  };
  canvas.addEventListener('pointerdown', (e) => { drawing = true; const p = getPos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); });
  canvas.addEventListener('pointermove', (e) => { if (!drawing) return; const p = getPos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); });
  window.addEventListener('pointerup', () => {
    if (drawing) { drawing = false; signState.sigDataUrl = canvas.toDataURL('image/png'); updateOverlayImg(); }
  });
  $('#sigClearBtn').addEventListener('click', () => { ctx.clearRect(0, 0, canvas.width, canvas.height); signState.sigDataUrl = null; updateOverlayImg(); });

  const renderTypedSig = () => {
    const txt = $('#sigTypeInput').value.trim() || 'Signature';
    const c = document.createElement('canvas'); c.width = 480; c.height = 140;
    const x = c.getContext('2d');
    x.font = '700 62px "Dancing Script", cursive';
    x.fillStyle = '#0f172a';
    x.textBaseline = 'middle';
    x.fillText(txt, 20, 74);
    signState.sigDataUrl = c.toDataURL('image/png');
    updateOverlayImg();
  };
  $('#sigTypeInput').addEventListener('input', renderTypedSig);

  $('#sigUploadInput').addEventListener('change', (e) => {
    const f = e.target.files[0]; if (!f) return;
    const reader = new FileReader();
    reader.onload = () => { signState.sigDataUrl = reader.result; updateOverlayImg(); };
    reader.readAsDataURL(f);
  });

  $$('[data-sigmode]').forEach((b) => b.addEventListener('click', () => {
    $$('[data-sigmode]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    const m = b.dataset.sigmode;
    signState.mode = m;
    $('#sigDrawBox').classList.toggle('hidden', m !== 'draw');
    $('#sigTypeBox').classList.toggle('hidden', m !== 'type');
    $('#sigUploadBox').classList.toggle('hidden', m !== 'upload');
    if (m === 'type') renderTypedSig();
  }));

  $('#sigPageNum').addEventListener('change', () => {
    const n = Math.max(1, parseInt($('#sigPageNum').value, 10) || 1);
    if (files[0]) loadSignPagePreview(files[0], n);
  });
}

function updateOverlayImg() {
  const img = $('#sigOverlayImg');
  if (img && signState.sigDataUrl) img.src = signState.sigDataUrl;
}

async function loadSignPagePreview(file, pageNum) {
  const container = $('#sigPreviewContainer');
  if (!container) return;
  const buf = await readBuffer(file);
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  const safeNum = Math.min(pdf.numPages, Math.max(1, pageNum));
  signState.pageNum = safeNum;
  $('#sigPageNum').value = safeNum;
  const page = await pdf.getPage(safeNum);
  const vp = page.getViewport({ scale: 1.0 });
  const stage = document.createElement('div');
  stage.className = 'sign-preview-stage';
  stage.id = 'sigStage';
  const c = document.createElement('canvas');
  c.width = vp.width; c.height = vp.height;
  await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  stage.appendChild(c);

  const overlay = document.createElement('div');
  overlay.className = 'sig-overlay';
  overlay.id = 'sigOverlay';
  overlay.innerHTML = `<img id="sigOverlayImg" src="${signState.sigDataUrl || ''}" alt="Signature"><div class="sig-resize-handle" id="sigResize"></div>`;
  stage.appendChild(overlay);
  container.innerHTML = '';
  container.appendChild(stage);

  // Drag & resize overlay
  let mode = null, sx = 0, sy = 0, sl = 0, st = 0, sw = 0, sh = 0;
  overlay.addEventListener('pointerdown', (e) => {
    if (e.target.id === 'sigResize') mode = 'resize';
    else mode = 'drag';
    sx = e.clientX; sy = e.clientY;
    sl = overlay.offsetLeft; st = overlay.offsetTop;
    sw = overlay.offsetWidth; sh = overlay.offsetHeight;
    e.preventDefault();
  });
  window.addEventListener('pointermove', (e) => {
    if (!mode) return;
    if (mode === 'drag') {
      overlay.style.left = `${Math.max(0, sl + e.clientX - sx)}px`;
      overlay.style.top = `${Math.max(0, st + e.clientY - sy)}px`;
    } else if (mode === 'resize') {
      overlay.style.width = `${Math.max(60, sw + e.clientX - sx)}px`;
      overlay.style.height = `${Math.max(28, sh + e.clientY - sy)}px`;
    }
  });
  window.addEventListener('pointerup', () => { mode = null; });
}

// ── METADATA ──
async function loadPdfMetadata(file) {
  const buf = await readBuffer(file);
  const doc = await PDFLib.PDFDocument.load(buf, { ignoreEncryption: true });
  $('#metaTitle').value = doc.getTitle() || '';
  $('#metaAuthor').value = doc.getAuthor() || '';
  $('#metaSubject').value = doc.getSubject() || '';
  $('#metaCreator').value = doc.getCreator() || '';
  $('#metaProducer').value = doc.getProducer() || '';
}

// ── RANGE PARSER ──
function parseRanges(str, maxPages) {
  const out = [];
  for (const part of str.split(',')) {
    const p = part.trim();
    if (!p) continue;
    const m = p.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) {
      const s = Math.max(1, parseInt(m[1], 10));
      const e = Math.min(maxPages, parseInt(m[2], 10));
      if (s <= e) out.push(Array.from({ length: e - s + 1 }, (_, k) => s + k - 1));
    } else {
      const n = parseInt(p, 10);
      if (n >= 1 && n <= maxPages) out.push([n - 1]);
    }
  }
  return out;
}

// ── PROCESS HANDLER ──
$('#process-btn').addEventListener('click', async () => {
  if (!files.length || !currentTool) return;
  $('#loader').classList.remove('hidden');
  $('#process-btn').disabled = true;
  $('#resultArea').innerHTML = '';
  try {
    switch (currentTool) {
      case 'merge-pdfs': await doMerge(); break;
      case 'image-to-pdf': await doImageToPdf(); break;
      case 'pdf-to-image': await doPdfToImage(); break;
      case 'extract-text': await doExtractText(); break;
      case 'organize-pdf': await doOrganize(); break;
      case 'split-pdf': await doSplit(); break;
      case 'compress-pdf': await doCompress(); break;
      case 'watermark-pdf': await doWatermark(); break;
      case 'sign-pdf': await doSign(); break;
      case 'metadata-pdf': await doSaveMetadata(); break;
    }
  } catch (err) {
    showToast('Error: ' + err.message);
    console.error(err);
  }
  setProgress(null);
  $('#loader').classList.add('hidden');
  $('#process-btn').disabled = false;
});

async function doMerge() {
  const { PDFDocument } = PDFLib;
  const merged = await PDFDocument.create();
  for (const f of files) {
    const doc = await PDFDocument.load(await readBuffer(f));
    const copied = await merged.copyPages(doc, doc.getPageIndices());
    copied.forEach((p) => merged.addPage(p));
  }
  downloadBlob(new Blob([await merged.save()], { type: 'application/pdf' }), 'merged.pdf');
  showToast('Merged PDF downloaded');
}

async function doImageToPdf() {
  const { PDFDocument } = PDFLib;
  const doc = await PDFDocument.create();
  for (const f of files) {
    const buf = await readBuffer(f);
    const img = f.type === 'image/png' ? await doc.embedPng(buf) : await doc.embedJpg(buf);
    const page = doc.addPage([img.width, img.height]);
    page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
  }
  downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), 'images.pdf');
  showToast('Images converted to PDF');
}

async function doPdfToImage() {
  const pdf = await pdfjsLib.getDocument({ data: await readBuffer(files[0]) }).promise;
  if (pdf.numPages === 1) {
    const page = await pdf.getPage(1);
    const vp = page.getViewport({ scale: 2 });
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    c.toBlob((blob) => downloadBlob(blob, 'page-1.jpg'), 'image/jpeg', 0.92);
    return;
  }
  const zip = new JSZip();
  for (let i = 1; i <= pdf.numPages; i++) {
    setProgress((i / pdf.numPages) * 100);
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale: 1.75 });
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
    zip.file(`page-${i}.jpg`, blob);
  }
  downloadBlob(await zip.generateAsync({ type: 'blob' }), 'pdf-images.zip');
  showToast(`Exported ${pdf.numPages} images as ZIP`);
}

async function doExtractText() {
  const pdf = await pdfjsLib.getDocument({ data: await readBuffer(files[0]) }).promise;
  let full = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    full += `--- Page ${i} ---\n${tc.items.map((x) => x.str).join(' ')}\n\n`;
  }
  $('#resultArea').innerHTML = `<div class="result-box"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem;"><strong>Extracted ${pdf.numPages} pages</strong><button class="btn secondary-btn btn-sm" id="copyExtractedBtn">Copy Text</button></div><textarea rows="6" readonly>${escapeHtml(full)}</textarea></div>`;
  $('#copyExtractedBtn').addEventListener('click', () => copyToClipboard(full));
  downloadBlob(new Blob([full], { type: 'text/plain' }), 'extracted-text.txt');
}

async function doOrganize() {
  const { PDFDocument, degrees } = PDFLib;
  const src = await PDFDocument.load(await readBuffer(files[0]));
  const out = await PDFDocument.create();
  for (const item of organizerPages) {
    const [copied] = await out.copyPages(src, [item.srcIndex]);
    if (item.rotation) copied.setRotation(degrees((copied.getRotation().angle + item.rotation) % 360));
    out.addPage(copied);
  }
  downloadBlob(new Blob([await out.save()], { type: 'application/pdf' }), 'organized.pdf');
  showToast('Rebuilt PDF downloaded');
}

async function doSplit() {
  const { PDFDocument } = PDFLib;
  const src = await PDFDocument.load(await readBuffer(files[0]));
  const total = src.getPageCount();
  const mode = $('#splitMode').value;
  let groups = [];
  if (mode === 'range') {
    groups = parseRanges($('#splitRanges').value, total);
    if (!groups.length) return showToast('Enter valid page ranges (e.g. 1-3, 5)');
  } else {
    const n = Math.max(1, parseInt($('#splitChunkN').value, 10) || 1);
    for (let i = 0; i < total; i += n) {
      groups.push(Array.from({ length: Math.min(n, total - i) }, (_, k) => i + k));
    }
  }
  if (groups.length === 1) {
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, groups[0]);
    copied.forEach((p) => out.addPage(p));
    downloadBlob(new Blob([await out.save()], { type: 'application/pdf' }), 'split-part-1.pdf');
    return;
  }
  const zip = new JSZip();
  for (let i = 0; i < groups.length; i++) {
    setProgress(((i + 1) / groups.length) * 100);
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, groups[i]);
    copied.forEach((p) => out.addPage(p));
    zip.file(`split-part-${i + 1}.pdf`, await out.save());
  }
  downloadBlob(await zip.generateAsync({ type: 'blob' }), 'split-pdfs.zip');
  showToast(`Downloaded ${groups.length} split PDFs in ZIP`);
}

async function doCompress() {
  const quality = parseFloat($('#compressQuality').value);
  const scale = parseFloat($('#compressScale').value);
  const origSize = files[0].size;
  const pdf = await pdfjsLib.getDocument({ data: await readBuffer(files[0]) }).promise;
  const out = await PDFLib.PDFDocument.create();
  for (let i = 1; i <= pdf.numPages; i++) {
    setProgress((i / pdf.numPages) * 100);
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale });
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', quality));
    const jpg = await out.embedJpg(await blob.arrayBuffer());
    const origVp = page.getViewport({ scale: 1 });
    const outPage = out.addPage([origVp.width, origVp.height]);
    outPage.drawImage(jpg, { x: 0, y: 0, width: origVp.width, height: origVp.height });
  }
  const bytes = await out.save();
  const savedPct = Math.round((1 - bytes.byteLength / origSize) * 100);
  $('#resultArea').innerHTML = `<div class="result-box"><strong>Original Size:</strong> ${fmtBytes(origSize)} → <strong>New Size:</strong> ${fmtBytes(bytes.byteLength)} (<strong>${savedPct >= 0 ? savedPct + '% saved' : Math.abs(savedPct) + '% larger'}</strong>)</div>`;
  downloadBlob(new Blob([bytes], { type: 'application/pdf' }), 'compressed.pdf');
}

async function doWatermark() {
  const { PDFDocument, StandardFonts, rgb, degrees } = PDFLib;
  const doc = await PDFDocument.load(await readBuffer(files[0]));
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const text = $('#wmText').value || 'CONFIDENTIAL';
  const opacity = Math.min(0.8, Math.max(0.1, parseFloat($('#wmOpacity').value) || 0.25));
  const angle = parseFloat($('#wmAngle').value) || -45;
  const size = parseFloat($('#wmSize').value) || 42;
  const tile = $('#wmTile').checked;
  const addNums = $('#wmPageNums').checked;
  const align = $('#wmNumAlign').value;
  const pages = doc.getPages();

  pages.forEach((p, idx) => {
    const { width, height } = p.getSize();
    if (tile) {
      for (let x = 0; x < width + 100; x += 260) {
        for (let y = 0; y < height + 100; y += 200) {
          p.drawText(text, { x, y, size, font, color: rgb(0.55, 0.36, 0.96), opacity, rotate: degrees(angle) });
        }
      }
    } else {
      p.drawText(text, { x: width * 0.2, y: height * 0.5, size, font, color: rgb(0.55, 0.36, 0.96), opacity, rotate: degrees(angle) });
    }
    if (addNums) {
      const label = `${idx + 1} / ${pages.length}`;
      const lw = font.widthOfTextAtSize(label, 11);
      const nx = align === 'left' ? 28 : align === 'right' ? width - lw - 28 : (width - lw) / 2;
      p.drawText(label, { x: nx, y: 18, size: 11, font, color: rgb(0.3, 0.35, 0.45) });
    }
  });
  downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), 'watermarked.pdf');
  showToast('Watermarked PDF downloaded');
}

async function doSign() {
  if (!signState.sigDataUrl) return showToast('Draw, type, or upload a signature first');
  const stage = $('#sigStage');
  const overlay = $('#sigOverlay');
  if (!stage || !overlay) return showToast('Load a PDF first');
  const doc = await PDFLib.PDFDocument.load(await readBuffer(files[0]));
  const page = doc.getPage(Math.max(0, signState.pageNum - 1));
  const { width: pageWidth, height: pageHeight } = page.getSize();

  const stageRect = stage.getBoundingClientRect();
  const scaleX = pageWidth / stageRect.width;
  const scaleY = pageHeight / stageRect.height;

  const domX = overlay.offsetLeft * scaleX;
  const domY = overlay.offsetTop * scaleY;
  const sigWidth = overlay.offsetWidth * scaleX;
  const sigHeight = overlay.offsetHeight * scaleY;
  const pdfY = pageHeight - domY - sigHeight; // Bottom-left PDF coordinate mapping

  const pngBytes = await fetch(signState.sigDataUrl).then((r) => r.arrayBuffer());
  const pngImg = await doc.embedPng(pngBytes);
  page.drawImage(pngImg, { x: domX, y: pdfY, width: sigWidth, height: sigHeight });
  downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), 'signed.pdf');
  showToast('Signed PDF downloaded');
}

async function doSaveMetadata() {
  const doc = await PDFLib.PDFDocument.load(await readBuffer(files[0]), { ignoreEncryption: true });
  doc.setTitle($('#metaTitle').value || '');
  doc.setAuthor($('#metaAuthor').value || '');
  doc.setSubject($('#metaSubject').value || '');
  doc.setCreator($('#metaCreator').value || '');
  doc.setProducer($('#metaProducer').value || '');
  downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), 'metadata-updated.pdf');
  showToast('Saved updated PDF metadata');
}

refreshIcons();
window.addEventListener('load', refreshIcons);
