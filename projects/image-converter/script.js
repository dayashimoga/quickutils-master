/* Image Converter — Live Filter, Compare Slider, ICO Encoder & EXIF Parser */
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

// Feature-detect AVIF encoding
const testC = document.createElement('canvas'); testC.width = 2; testC.height = 2;
const avifSupported = testC.toDataURL('image/avif').startsWith('data:image/avif');
if (!avifSupported) {
  const opt = $('#avifOpt');
  opt.textContent = 'AVIF (browser unsupported)';
  opt.disabled = true;
}

let origFile = null, origImg = new Image(), origUrl = '', convBlob = null, convUrl = '';
let rotDeg = 0, flipH = 1, flipV = 1, compareMode = false, debounceTimer = null;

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
        return `APP1 EXIF found (${len} bytes)<br>DateTime: ${dt || 'Present/Unparsed'}<br>GPS tag: ${hasGps ? 'Detected (stripped)' : 'None'}<br>Status: Will be wiped on export`;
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
    rotDeg = 0; flipH = 1; flipV = 1;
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
  return `brightness(${$('#fBright').value}%) contrast(${$('#fContrast').value}%) saturate(${$('#fSat').value}%) blur(${$('#fBlur').value}px) grayscale(${$('#fGray').value}%)`;
}

function renderToCanvas(targetW, targetH, forceBg) {
  const c = document.createElement('canvas');
  const swapped = Math.abs(rotDeg) % 180 === 90;
  c.width = swapped ? targetH : targetW;
  c.height = swapped ? targetW : targetH;
  const ctx = c.getContext('2d');
  if (forceBg) { ctx.fillStyle = $('#bgFill').value; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.filter = getFilterStr();
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((rotDeg * Math.PI) / 180);
  ctx.scale(flipH, flipV);
  ctx.drawImage(origImg, -targetW / 2, -targetH / 2, targetW, targetH);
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
    dv.setUint8(entry + 2, 0); dv.setUint8(entry + 3, 0);
    dv.setUint16(entry + 4, 1, true); dv.setUint16(entry + 6, 32, true);
    dv.setUint32(entry + 8, pngs[i].byteLength, true);
    dv.setUint32(entry + 12, offset, true);
    out.set(pngs[i], offset);
    offset += pngs[i].byteLength;
  });
  return new Blob([out], { type: 'image/x-icon' });
}

function scheduleRender() {
  if (!origFile) return;
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(doConvertPreview, 200);
}

async function doConvertPreview() {
  const w = Math.max(1, parseInt($('#outW').value, 10) || origImg.naturalWidth);
  const h = Math.max(1, parseInt($('#outH').value, 10) || origImg.naturalHeight);
  const fmt = $('#fmtSelect').value;
  const q = parseInt($('#qualSlider').value, 10) / 100;
  const c = renderToCanvas(w, h, fmt === 'image/jpeg');

  if (fmt === 'ico') {
    convBlob = await packIcoBlob(c);
    if (convUrl) URL.revokeObjectURL(convUrl);
    convUrl = c.toDataURL('image/png');
    $('#imgConv').src = convUrl;
  } else {
    convBlob = await new Promise((res) => c.toBlob(res, fmt, q));
    if (convUrl && convUrl.startsWith('blob:')) URL.revokeObjectURL(convUrl);
    convUrl = URL.createObjectURL(convBlob);
    $('#imgConv').src = convUrl;
  }
  const pct = Math.round((1 - convBlob.size / origFile.size) * 100);
  const deltaStr = pct >= 0 ? `-${pct}%` : `+${Math.abs(pct)}%`;
  $('#sizeReadout').innerHTML = `Original: ${fmtBytes(origFile.size)} → Output: ${fmtBytes(convBlob.size)} <span class="delta-pill">${deltaStr}</span>`;
  $('#compareTop').style.clipPath = compareMode ? 'inset(0 50% 0 0)' : 'inset(0 0% 0 0)';
}

// Compare Slider Drag
let dragCompare = false;
const handle = $('#compareHandle');
const wrap = $('#compareWrap');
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

$('#drawerToggleBtn').addEventListener('click', () => {
  const closed = $('#adjDrawer').classList.toggle('hidden');
  $('#wsGrid').classList.toggle('drawer-closed', closed);
  $('#drawerToggleBtn').classList.toggle('active', !closed);
});

// Upload & Drag/Drop
$('#dropPrompt').addEventListener('click', () => $('#fileInput').click());
$('#uploadNewBtn').addEventListener('click', () => $('#fileInput').click());
$('#fileInput').addEventListener('change', (e) => loadImageFile(e.target.files[0]));
$('#previewStage').addEventListener('dragover', (e) => e.preventDefault());
$('#previewStage').addEventListener('drop', (e) => { e.preventDefault(); loadImageFile(e.dataTransfer.files[0]); });

// Controls
$('#fmtSelect').addEventListener('change', scheduleRender);
$('#qualSlider').addEventListener('input', (e) => { $('#qualVal').textContent = e.target.value + '%'; scheduleRender(); });
$('#outW').addEventListener('input', () => {
  if ($('#lockRatio').checked && origImg.naturalWidth) {
    $('#outH').value = Math.max(1, Math.round((parseInt($('#outW').value, 10) || 1) * (origImg.naturalHeight / origImg.naturalWidth)));
  }
  scheduleRender();
});
$('#outH').addEventListener('input', () => {
  if ($('#lockRatio').checked && origImg.naturalHeight) {
    $('#outW').value = Math.max(1, Math.round((parseInt($('#outH').value, 10) || 1) * (origImg.naturalWidth / origImg.naturalHeight)));
  }
  scheduleRender();
});
$('#rotLeftBtn').addEventListener('click', () => { rotDeg = (rotDeg - 90) % 360; scheduleRender(); });
$('#rotRightBtn').addEventListener('click', () => { rotDeg = (rotDeg + 90) % 360; scheduleRender(); });
$('#flipHBtn').addEventListener('click', () => { flipH *= -1; scheduleRender(); });
$('#flipVBtn').addEventListener('click', () => { flipV *= -1; scheduleRender(); });

[['fBright','brVal','%'],['fContrast','ctVal','%'],['fSat','satVal','%'],['fBlur','blVal','px'],['fGray','gsVal','%']].forEach(([id, lbl, unit]) => {
  $(`#${id}`).addEventListener('input', (e) => { $(`#${lbl}`).textContent = e.target.value + unit; scheduleRender(); });
});
$('#bgFill').addEventListener('input', scheduleRender);
$('#resetFiltersBtn').addEventListener('click', () => {
  $('#fBright').value = 100; $('#brVal').textContent = '100%';
  $('#fContrast').value = 100; $('#ctVal').textContent = '100%';
  $('#fSat').value = 100; $('#satVal').textContent = '100%';
  $('#fBlur').value = 0; $('#blVal').textContent = '0px';
  $('#fGray').value = 0; $('#gsVal').textContent = '0%';
  scheduleRender();
});

// Downloads & Base64
$('#downloadBtn').addEventListener('click', () => {
  if (!convBlob) return;
  const fmt = $('#fmtSelect').value;
  const ext = fmt === 'ico' ? 'ico' : fmt.split('/')[1];
  const u = URL.createObjectURL(convBlob);
  const a = document.createElement('a'); a.href = u; a.download = `converted.${ext}`;
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u);
  showToast(`Downloaded converted.${ext}`);
});
$('#copyBase64Btn').addEventListener('click', async () => {
  if (!convBlob) return;
  const reader = new FileReader();
  reader.onload = async () => {
    try { await navigator.clipboard.writeText(reader.result); } catch { /* ignore */ }
    showToast('Base64 data URI copied');
  };
  reader.readAsDataURL(convBlob);
});

$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

refreshIcons();
window.addEventListener('load', refreshIcons);
