/* Image Converter — Full Suite: Convert, Crop, Undo/Redo, Watermark, Batch ZIP, Photo Tiles, ICO & EXIF */
const $ = (s) => document.querySelector(s);
function refreshIcons() { if (typeof window.lucide !== 'undefined') window.lucide.createIcons(); }
function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = 'qu-toast'; t.textContent = msg;
  c.appendChild(t); setTimeout(() => t.remove(), 2000);
}
function fmtBytes(b) {
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1048576).toFixed(2)} MB`;
}

// Feature-detect AVIF
const testC = document.createElement('canvas'); testC.width = 2; testC.height = 2;
if (!testC.toDataURL('image/avif').startsWith('data:image/avif')) {
  $('#avifOpt').textContent = 'AVIF (browser unsupported)';
  $('#avifOpt').disabled = true;
}

const ASPECT_PRESETS = {
  passport: [413, 531], stamp: [295, 354], postcard: [1200, 1800],
  a4: [2480, 3508], a3: [3508, 4961], hd: [1920, 1080],
  square: [1080, 1080], story: [1080, 1920]
};
const PAPER_DIMS = {
  a4grid: [1240, 1754], a3grid: [1754, 2480], postcard: [1200, 1800], square: [1200, 1200]
};

let origFile = null, origImg = new Image(), currentImg = null, origUrl = '', convBlob = null, convUrl = '';
let rotDeg = 0, flipH = 1, flipV = 1, compareMode = false, cropMode = false;
let fxSepia = false, fxInvert = false;
let debounceTimer = null;
let undoStack = [], redoStack = [];
let batchFiles = [];

function snapshotState() {
  return {
    src: currentImg?.src || '', w: $('#outW').value, h: $('#outH').value,
    rotDeg, flipH, flipV, fxSepia, fxInvert,
    br: $('#fBright').value, ct: $('#fContrast').value, sat: $('#fSat').value, bl: $('#fBlur').value, gs: $('#fGray').value,
    wm: $('#wmText').value, wmOp: $('#wmOpacity').value
  };
}
function pushUndo() {
  if (!origFile) return;
  undoStack.push(snapshotState());
  if (undoStack.length > 20) undoStack.shift();
  redoStack = [];
  updateUndoBtns();
}
function updateUndoBtns() {
  $('#undoBtn').disabled = undoStack.length === 0;
  $('#redoBtn').disabled = redoStack.length === 0;
}
function applySnapshot(st) {
  $('#outW').value = st.w; $('#outH').value = st.h;
  rotDeg = st.rotDeg; flipH = st.flipH; flipV = st.flipV;
  fxSepia = st.fxSepia; fxInvert = st.fxInvert;
  $('#btnSepia').classList.toggle('active', fxSepia);
  $('#btnInvert').classList.toggle('active', fxInvert);
  $('#fBright').value = st.br; $('#brVal').textContent = st.br + '%';
  $('#fContrast').value = st.ct; $('#ctVal').textContent = st.ct + '%';
  $('#fSat').value = st.sat; $('#satVal').textContent = st.sat + '%';
  $('#fBlur').value = st.bl; $('#blVal').textContent = st.bl + 'px';
  $('#fGray').value = st.gs; $('#gsVal').textContent = st.gs + '%';
  $('#wmText').value = st.wm; $('#wmOpacity').value = st.wmOp; $('#wmOpVal').textContent = st.wmOp + '%';
  if (st.src && currentImg.src !== st.src) {
    const img = new Image(); img.onload = () => { currentImg = img; scheduleRender(); }; img.src = st.src;
  } else scheduleRender();
}
$('#undoBtn').addEventListener('click', () => {
  if (!undoStack.length) return;
  redoStack.push(snapshotState());
  applySnapshot(undoStack.pop());
  updateUndoBtns();
});
$('#redoBtn').addEventListener('click', () => {
  if (!redoStack.length) return;
  undoStack.push(snapshotState());
  applySnapshot(redoStack.pop());
  updateUndoBtns();
});

function parseJpegExifBasic(ab) {
  const dv = new DataView(ab);
  if (dv.byteLength < 4 || dv.getUint16(0) !== 0xffd8) return 'Non-JPEG format (no APP1 EXIF header).';
  let off = 2;
  while (off + 4 < dv.byteLength) {
    const marker = dv.getUint16(off);
    if (marker === 0xffe1) {
      const len = dv.getUint16(off + 2);
      const sig = String.fromCharCode(dv.getUint8(off + 4), dv.getUint8(off + 5), dv.getUint8(off + 6), dv.getUint8(off + 7));
      if (sig === 'Exif') {
        const text = new TextDecoder('latin1').decode(new Uint8Array(ab, off + 4, Math.min(len, 512)));
        const hasGps = /GPS/i.test(text);
        const dt = (text.match(/\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2}/) || [])[0];
        return `APP1 EXIF found (${len} bytes)<br>DateTime: ${dt || 'Present'}<br>GPS tag: ${hasGps ? 'Detected (stripped)' : 'None'}<br>Status: Will be wiped on export`;
      }
    }
    if ((marker & 0xff00) !== 0xff00) break;
    off += 2 + dv.getUint16(off + 2);
  }
  return 'No APP1 EXIF block detected.';
}

async function loadImageFile(file) {
  if (!file || !file.type.startsWith('image/')) return;
  origFile = file;
  const ab = await file.arrayBuffer();
  $('#exifInfo').innerHTML = parseJpegExifBasic(ab);
  if (origUrl) URL.revokeObjectURL(origUrl);
  origUrl = URL.createObjectURL(file);
  origImg = new Image();
  origImg.onload = () => {
    currentImg = origImg;
    rotDeg = 0; flipH = 1; flipV = 1; fxSepia = false; fxInvert = false;
    undoStack = []; redoStack = []; updateUndoBtns();
    $('#outW').value = origImg.naturalWidth;
    $('#outH').value = origImg.naturalHeight;
    $('#imgOrig').src = origUrl;
    $('#dropPrompt').classList.add('hidden');
    $('#compareWrap').classList.remove('hidden');
    $('#downloadBtn').disabled = false;
    $('#copyBase64Btn').disabled = false;
    scheduleRender();
  };
  origImg.src = origUrl;
}

function getFilterStr() {
  return `brightness(${$('#fBright').value}%) contrast(${$('#fContrast').value}%) saturate(${$('#fSat').value}%) blur(${$('#fBlur').value}px) grayscale(${$('#fGray').value}%)${fxSepia ? ' sepia(100%)' : ''}${fxInvert ? ' invert(100%)' : ''}`;
}

function renderToCanvas(imgEl, targetW, targetH, forceBg) {
  const c = document.createElement('canvas');
  const swapped = Math.abs(rotDeg) % 180 === 90;
  c.width = swapped ? targetH : targetW;
  c.height = swapped ? targetW : targetH;
  const ctx = c.getContext('2d');
  if (forceBg) { ctx.fillStyle = $('#bgFill').value; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.save();
  ctx.filter = getFilterStr();
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((rotDeg * Math.PI) / 180);
  ctx.scale(flipH, flipV);
  ctx.drawImage(imgEl, -targetW / 2, -targetH / 2, targetW, targetH);
  ctx.restore();

  const wm = $('#wmText').value.trim();
  if (wm) {
    ctx.save();
    ctx.globalAlpha = parseInt($('#wmOpacity').value, 10) / 100;
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.max(16, Math.round(c.width * 0.045))}px Inter, sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(wm, c.width - 18, c.height - 18);
    ctx.restore();
  }
  return c;
}

async function packIcoBlob(imgCanvas) {
  const sizes = [16, 32, 48];
  const pngs = await Promise.all(sizes.map(async (sz) => {
    const c = document.createElement('canvas'); c.width = sz; c.height = sz;
    c.getContext('2d').drawImage(imgCanvas, 0, 0, sz, sz);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    return new Uint8Array(await blob.arrayBuffer());
  }));
  const headerLen = 6 + 16 * sizes.length;
  const totalLen = headerLen + pngs.reduce((s, p) => s + p.byteLength, 0);
  const out = new Uint8Array(totalLen);
  const dv = new DataView(out.buffer);
  dv.setUint16(0, 0, true); dv.setUint16(2, 1, true); dv.setUint16(4, sizes.length, true);
  let offset = headerLen;
  sizes.forEach((sz, i) => {
    const entry = 6 + i * 16;
    dv.setUint8(entry, sz); dv.setUint8(entry + 1, sz);
    dv.setUint16(entry + 4, 1, true); dv.setUint16(entry + 6, 32, true);
    dv.setUint32(entry + 8, pngs[i].byteLength, true);
    dv.setUint32(entry + 12, offset, true);
    out.set(pngs[i], offset); offset += pngs[i].byteLength;
  });
  return new Blob([out], { type: 'image/x-icon' });
}

function scheduleRender() {
  if (!origFile || !currentImg) return;
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(doConvertPreview, 200);
}

async function doConvertPreview() {
  const w = Math.max(1, parseInt($('#outW').value, 10) || currentImg.naturalWidth);
  const h = Math.max(1, parseInt($('#outH').value, 10) || currentImg.naturalHeight);
  const fmt = $('#fmtSelect').value;
  const q = parseInt($('#qualSlider').value, 10) / 100;
  const c = renderToCanvas(currentImg, w, h, fmt === 'image/jpeg');
  if (fmt === 'ico') {
    convBlob = await packIcoBlob(c);
    if (convUrl && convUrl.startsWith('blob:')) URL.revokeObjectURL(convUrl);
    convUrl = c.toDataURL('image/png');
  } else {
    convBlob = await new Promise((res) => c.toBlob(res, fmt, q));
    if (convUrl && convUrl.startsWith('blob:')) URL.revokeObjectURL(convUrl);
    convUrl = URL.createObjectURL(convBlob);
  }
  $('#imgConv').src = convUrl;
  const pct = Math.round((1 - convBlob.size / origFile.size) * 100);
  $('#sizeReadout').innerHTML = `Original: ${fmtBytes(origFile.size)} → Output: ${fmtBytes(convBlob.size)} <span class="delta-pill">${pct >= 0 ? '-' + pct + '%' : '+' + Math.abs(pct) + '%'}</span>`;
}

// Crop Tool
let cropStart = null, cropRect = null;
const cropOverlay = $('#cropOverlay'), cropBox = $('#cropBox');
$('#cropBtn').addEventListener('click', () => {
  if (!currentImg) return showToast('Load an image first');
  cropMode = !cropMode;
  $('#cropBtn').classList.toggle('active', cropMode);
  cropOverlay.classList.toggle('hidden', !cropMode);
  if (cropMode) showToast('Drag on the image to crop, release to apply');
});
cropOverlay.addEventListener('pointerdown', (e) => {
  const r = cropOverlay.getBoundingClientRect();
  cropStart = { x: e.clientX - r.left, y: e.clientY - r.top };
  cropBox.style.left = cropStart.x + 'px'; cropBox.style.top = cropStart.y + 'px';
  cropBox.style.width = '0px'; cropBox.style.height = '0px';
});
cropOverlay.addEventListener('pointermove', (e) => {
  if (!cropStart) return;
  const r = cropOverlay.getBoundingClientRect();
  const x = Math.max(0, Math.min(r.width, e.clientX - r.left));
  const y = Math.max(0, Math.min(r.height, e.clientY - r.top));
  cropBox.style.left = Math.min(cropStart.x, x) + 'px';
  cropBox.style.top = Math.min(cropStart.y, y) + 'px';
  cropBox.style.width = Math.abs(x - cropStart.x) + 'px';
  cropBox.style.height = Math.abs(y - cropStart.y) + 'px';
  cropRect = { x: Math.min(cropStart.x, x) / r.width, y: Math.min(cropStart.y, y) / r.height, w: Math.abs(x - cropStart.x) / r.width, h: Math.abs(y - cropStart.y) / r.height };
});
cropOverlay.addEventListener('pointerup', () => {
  cropStart = null;
  if (!cropRect || cropRect.w < 0.02 || cropRect.h < 0.02) return;
  pushUndo();
  const full = renderToCanvas(currentImg, currentImg.naturalWidth, currentImg.naturalHeight, false);
  const cx = Math.round(cropRect.x * full.width), cy = Math.round(cropRect.y * full.height);
  const cw = Math.max(10, Math.round(cropRect.w * full.width)), ch = Math.max(10, Math.round(cropRect.h * full.height));
  const out = document.createElement('canvas'); out.width = cw; out.height = ch;
  out.getContext('2d').drawImage(full, cx, cy, cw, ch, 0, 0, cw, ch);
  const cropped = new Image();
  cropped.onload = () => {
    currentImg = cropped; rotDeg = 0; flipH = 1; flipV = 1;
    $('#outW').value = cw; $('#outH').value = ch;
    cropMode = false; cropRect = null;
    cropOverlay.classList.add('hidden'); $('#cropBtn').classList.remove('active');
    scheduleRender(); showToast(`Cropped to ${cw}×${ch}`);
  };
  cropped.src = out.toDataURL('image/png');
});

// Compare Slider
let dragCompare = false;
const handle = $('#compareHandle'), wrap = $('#compareWrap');
handle.addEventListener('pointerdown', (e) => { dragCompare = true; e.preventDefault(); });
window.addEventListener('pointermove', (e) => {
  if (!dragCompare || !compareMode) return;
  const r = wrap.getBoundingClientRect();
  const pct = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
  handle.style.left = `${pct}%`;
  $('#compareTop').style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
});
window.addEventListener('pointerup', () => { dragCompare = false; });
$('#compareToggleBtn').addEventListener('click', () => {
  compareMode = !compareMode;
  $('#compareToggleBtn').classList.toggle('active', compareMode);
  handle.classList.toggle('hidden', !compareMode);
  $('#compareTop').style.clipPath = compareMode ? 'inset(0 50% 0 0)' : 'inset(0 0% 0 0)';
  handle.style.left = '50%';
});

// Batch Converter Modal
$('#batchBtn').addEventListener('click', () => $('#batchModal').classList.remove('hidden'));
$('#closeBatch').addEventListener('click', () => $('#batchModal').classList.add('hidden'));
$('#batchDrop').addEventListener('click', () => $('#batchInput').click());
$('#batchDrop').addEventListener('dragover', (e) => e.preventDefault());
$('#batchDrop').addEventListener('drop', (e) => { e.preventDefault(); addBatchFiles(e.dataTransfer.files); });
$('#batchInput').addEventListener('change', (e) => addBatchFiles(e.target.files));
function addBatchFiles(list) {
  Array.from(list).forEach((f) => { if (f.type.startsWith('image/')) batchFiles.push(f); });
  $('#batchList').innerHTML = batchFiles.map((f) => `<div class="batch-row"><span>${f.name}</span><span class="mono" style="color:var(--text-muted);">${fmtBytes(f.size)}</span></div>`).join('');
  $('#convertBatchZipBtn').disabled = batchFiles.length === 0;
}
$('#clearBatchBtn').addEventListener('click', () => { batchFiles = []; $('#batchList').innerHTML = ''; $('#convertBatchZipBtn').disabled = true; });
$('#convertBatchZipBtn').addEventListener('click', async () => {
  if (!batchFiles.length || typeof JSZip === 'undefined') return showToast('Load images first');
  const fmt = $('#fmtSelect').value === 'ico' ? 'image/png' : $('#fmtSelect').value;
  const ext = fmt.split('/')[1];
  const q = parseInt($('#qualSlider').value, 10) / 100;
  const zip = new JSZip();
  for (let i = 0; i < batchFiles.length; i++) {
    const img = await new Promise((res, rej) => {
      const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(batchFiles[i]);
    });
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    if (fmt === 'image/jpeg') { ctx.fillStyle = $('#bgFill').value; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.filter = getFilterStr();
    ctx.drawImage(img, 0, 0);
    const blob = await new Promise((r) => c.toBlob(r, fmt, q));
    zip.file(batchFiles[i].name.replace(/\.[^.]+$/, '') + `.${ext}`, blob);
  }
  const zBlob = await zip.generateAsync({ type: 'blob' });
  const u = URL.createObjectURL(zBlob); const a = document.createElement('a');
  a.href = u; a.download = `batch-converted-${batchFiles.length}.zip`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u);
  showToast(`Downloaded ${batchFiles.length} images as ZIP`);
});

// Photo Tiles Modal
$('#tilesBtn').addEventListener('click', () => {
  if (!currentImg) return showToast('Load an image first to generate tiles');
  $('#tilesModal').classList.remove('hidden');
  generateTiles();
});
$('#closeTiles').addEventListener('click', () => $('#tilesModal').classList.add('hidden'));
$('#tilePresetSelect').addEventListener('change', (e) => {
  const v = e.target.value;
  if (v === 'passport-a4') { $('#tileLayout').value = 'a4grid'; $('#tileRows').value = 4; $('#tileCols').value = 2; $('#tileSpacing').value = 20; }
  else if (v === 'passport-a3') { $('#tileLayout').value = 'a3grid'; $('#tileRows').value = 6; $('#tileCols').value = 3; $('#tileSpacing').value = 20; }
  else if (v === 'stamp-a4') { $('#tileLayout').value = 'a4grid'; $('#tileRows').value = 6; $('#tileCols').value = 6; $('#tileSpacing').value = 15; }
  else if (v === 'collage-4') { $('#tileLayout').value = 'square'; $('#tileRows').value = 2; $('#tileCols').value = 2; $('#tileSpacing').value = 12; }
  generateTiles();
});
function generateTiles() {
  if (!currentImg) return;
  const [pw, ph] = PAPER_DIMS[$('#tileLayout').value] || [1240, 1754];
  const rows = Math.max(1, parseInt($('#tileRows').value, 10) || 1);
  const cols = Math.max(1, parseInt($('#tileCols').value, 10) || 1);
  const gap = Math.max(0, parseInt($('#tileSpacing').value, 10) || 0);
  const c = $('#tilesCanvas'); c.width = pw; c.height = ph;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, pw, ph);
  const cellW = (pw - gap * (cols + 1)) / cols;
  const cellH = (ph - gap * (rows + 1)) / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = gap + col * (cellW + gap);
      const y = gap + r * (cellH + gap);
      const scale = Math.min(cellW / currentImg.naturalWidth, cellH / currentImg.naturalHeight);
      const dw = currentImg.naturalWidth * scale, dh = currentImg.naturalHeight * scale;
      ctx.drawImage(currentImg, x + (cellW - dw) / 2, y + (cellH - dh) / 2, dw, dh);
      ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.strokeRect(x, y, cellW, cellH);
    }
  }
  $('#downloadTilesBtn').disabled = false;
}
$('#generateTilesBtn').addEventListener('click', generateTiles);
$('#downloadTilesBtn').addEventListener('click', () => {
  $('#tilesCanvas').toBlob((b) => {
    const u = URL.createObjectURL(b); const a = document.createElement('a');
    a.href = u; a.download = 'photo-tiles-sheet.png'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u);
    showToast('Downloaded Photo Tiles sheet');
  }, 'image/png');
});

// Controls & Filters
$('#drawerToggleBtn').addEventListener('click', () => {
  const closed = $('#adjDrawer').classList.toggle('hidden');
  $('#wsGrid').classList.toggle('drawer-closed', closed);
  $('#drawerToggleBtn').classList.toggle('active', !closed);
});
$('#dropPrompt').addEventListener('click', () => $('#fileInput').click());
$('#uploadNewBtn').addEventListener('click', () => $('#fileInput').click());
$('#fileInput').addEventListener('change', (e) => loadImageFile(e.target.files[0]));
$('#previewStage').addEventListener('dragover', (e) => e.preventDefault());
$('#previewStage').addEventListener('drop', (e) => { e.preventDefault(); loadImageFile(e.dataTransfer.files[0]); });

$('#fmtSelect').addEventListener('change', scheduleRender);
$('#qualSlider').addEventListener('input', (e) => { $('#qualVal').textContent = e.target.value + '%'; scheduleRender(); });
$('#presetSelect').addEventListener('change', (e) => {
  const p = ASPECT_PRESETS[e.target.value]; if (!p) return;
  pushUndo(); $('#outW').value = p[0]; $('#outH').value = p[1]; scheduleRender();
});
$('#outW').addEventListener('input', () => {
  if ($('#lockRatio').checked && currentImg?.naturalWidth) {
    $('#outH').value = Math.max(1, Math.round((parseInt($('#outW').value, 10) || 1) * (currentImg.naturalHeight / currentImg.naturalWidth)));
  }
  scheduleRender();
});
$('#outH').addEventListener('input', () => {
  if ($('#lockRatio').checked && currentImg?.naturalHeight) {
    $('#outW').value = Math.max(1, Math.round((parseInt($('#outH').value, 10) || 1) * (currentImg.naturalWidth / currentImg.naturalHeight)));
  }
  scheduleRender();
});
$('#rotLeftBtn').addEventListener('click', () => { pushUndo(); rotDeg = (rotDeg - 90) % 360; scheduleRender(); });
$('#rotRightBtn').addEventListener('click', () => { pushUndo(); rotDeg = (rotDeg + 90) % 360; scheduleRender(); });
$('#flipHBtn').addEventListener('click', () => { pushUndo(); flipH *= -1; scheduleRender(); });
$('#flipVBtn').addEventListener('click', () => { pushUndo(); flipV *= -1; scheduleRender(); });
$('#btnSepia').addEventListener('click', () => { pushUndo(); fxSepia = !fxSepia; $('#btnSepia').classList.toggle('active', fxSepia); scheduleRender(); });
$('#btnInvert').addEventListener('click', () => { pushUndo(); fxInvert = !fxInvert; $('#btnInvert').classList.toggle('active', fxInvert); scheduleRender(); });
$('#btnGray').addEventListener('click', () => { pushUndo(); const next = $('#fGray').value === '100' ? '0' : '100'; $('#fGray').value = next; $('#gsVal').textContent = next + '%'; scheduleRender(); });

[['fBright','brVal','%'],['fContrast','ctVal','%'],['fSat','satVal','%'],['fBlur','blVal','px'],['fGray','gsVal','%']].forEach(([id, lbl, unit]) => {
  $(`#${id}`).addEventListener('input', (e) => { $(`#${lbl}`).textContent = e.target.value + unit; scheduleRender(); });
});
$('#wmText').addEventListener('input', scheduleRender);
$('#wmOpacity').addEventListener('input', (e) => { $('#wmOpVal').textContent = e.target.value + '%'; scheduleRender(); });
$('#bgFill').addEventListener('input', scheduleRender);

function resetFilters() {
  fxSepia = false; fxInvert = false;
  $('#btnSepia').classList.remove('active'); $('#btnInvert').classList.remove('active');
  $('#fBright').value = 100; $('#brVal').textContent = '100%';
  $('#fContrast').value = 100; $('#ctVal').textContent = '100%';
  $('#fSat').value = 100; $('#satVal').textContent = '100%';
  $('#fBlur').value = 0; $('#blVal').textContent = '0px';
  $('#fGray').value = 0; $('#gsVal').textContent = '0%';
  scheduleRender();
}
$('#resetFiltersBtn').addEventListener('click', resetFilters);
$('#resetImgBtn').addEventListener('click', () => {
  if (!origImg.naturalWidth) return;
  currentImg = origImg; rotDeg = 0; flipH = 1; flipV = 1;
  $('#outW').value = origImg.naturalWidth; $('#outH').value = origImg.naturalHeight;
  $('#wmText').value = ''; resetFilters(); showToast('Reset all edits');
});

$('#downloadBtn').addEventListener('click', () => {
  if (!convBlob) return;
  const fmt = $('#fmtSelect').value;
  const ext = fmt === 'ico' ? 'ico' : fmt.split('/')[1];
  const u = URL.createObjectURL(convBlob); const a = document.createElement('a');
  a.href = u; a.download = `converted.${ext}`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u);
  showToast(`Downloaded converted.${ext}`);
});
$('#copyBase64Btn').addEventListener('click', () => {
  if (!convBlob) return;
  const r = new FileReader();
  r.onload = async () => { try { await navigator.clipboard.writeText(r.result); } catch { /* ignore */ } showToast('Base64 data URI copied'); };
  r.readAsDataURL(convBlob);
});

$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

refreshIcons();
window.addEventListener('load', refreshIcons);
