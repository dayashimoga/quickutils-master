/* PixelArt Studio — Uint32Array Layer Engine */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

function refreshIcons() {
  if (typeof window.lucide !== 'undefined') window.lucide.createIcons();
}

function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div');
  t.className = 'qu-toast'; t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), 2000);
}

// Palettes
const PALETTES = {
  pico8: ['#000000','#1D2B53','#7E2553','#008751','#AB5236','#5F574F','#C2C3C7','#FFF1E8','#FF004D','#FFA300','#FFEC27','#00E436','#29ADFF','#83769C','#FF77A8','#FFCCAA'],
  gameboy: ['#0f380f','#306230','#8bac0f','#9bbc0f'],
  endesga32: ['#be4a2f','#d77643','#ead4aa','#e4a672','#b86f50','#733e39','#3e2731','#a22633','#e43b44','#f77622','#feae34','#fee761','#63c74d','#3e8948','#265c42','#193c3e','#124e89','#0099db','#2ce8f5','#ffffff','#c0cbdc','#8b9bb4','#5a6988','#3a4466','#262b44','#181425','#ff0044','#68386c','#b55088','#f6757a','#e8b796','#c28569']
};

function hexToU32(hex) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) || 0;
  const g = parseInt(h.slice(2, 4), 16) || 0;
  const b = parseInt(h.slice(4, 6), 16) || 0;
  return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0; // 0xAABBGGRR
}
function u32ToHex(c) {
  if ((c >>> 24) === 0) return null;
  const r = (c & 0xff).toString(16).padStart(2, '0');
  const g = ((c >>> 8) & 0xff).toString(16).padStart(2, '0');
  const b = ((c >>> 16) & 0xff).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`;
}

// State
let W = 32, H = 32;
let tool = 'pencil';
let activeColor = '#8b5cf6';
let mirrorX = false, mirrorY = false, showGrid = true, onionSkin = false;
let zoom = 12, offsetX = 0, offsetY = 0;
let isPanning = false, spaceDown = false, panStart = { x: 0, y: 0 };
let drawing = false, lastPt = null, shapeStart = null;
let undoStack = [], redoStack = [];
let layerSeq = 1, frameSeq = 1;
let animTimer = null, fps = 8;

let recentColors = [];
try { recentColors = JSON.parse(localStorage.getItem('qu_pixel_palettes') || '[]'); } catch { /* ignore */ }

function makeLayer(name) {
  return { id: layerSeq++, name: name || `Layer ${layerSeq - 1}`, visible: true, opacity: 1, buf: new Uint32Array(W * H) };
}
function makeFrame() {
  return { id: frameSeq++, layers: [makeLayer('Layer 1')] };
}

let frames = [makeFrame()];
let curFrameIdx = 0;
let curLayerIdx = 0;

function activeFrame() { return frames[curFrameIdx]; }
function activeLayer() { return activeFrame().layers[curLayerIdx]; }

// Canvas refs
const mainCanvas = $('#mainCanvas');
const mainCtx = mainCanvas.getContext('2d');
const overlayCanvas = $('#overlayCanvas');
const overlayCtx = overlayCanvas.getContext('2d');
const vp = $('#viewportArea');
const stage = $('#canvasStage');

function resizeBuffers(newSize) {
  W = newSize; H = newSize;
  frames = [makeFrame()];
  curFrameIdx = 0; curLayerIdx = 0;
  undoStack = []; redoStack = [];
  mainCanvas.width = W; mainCanvas.height = H;
  overlayCanvas.width = W; overlayCanvas.height = H;
  fitViewport();
  renderAll();
}

function fitViewport() {
  const vr = vp.getBoundingClientRect();
  zoom = Math.max(1, Math.min(32, Math.floor(Math.min(vr.width * 0.78, vr.height * 0.78) / W)));
  offsetX = Math.round((vr.width - W * zoom) / 2);
  offsetY = Math.round((vr.height - H * zoom) / 2);
  applyTransform();
}
function applyTransform() {
  stage.style.width = `${W * zoom}px`;
  stage.style.height = `${H * zoom}px`;
  stage.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
  mainCanvas.style.width = `${W * zoom}px`;
  mainCanvas.style.height = `${H * zoom}px`;
  overlayCanvas.style.width = `${W * zoom}px`;
  overlayCanvas.style.height = `${H * zoom}px`;
  mainCtx.imageSmoothingEnabled = false;
  overlayCtx.imageSmoothingEnabled = false;
  updateHud(0, 0);
}
function updateHud(x, y) {
  $('#vpHud').textContent = `${W}×${H} · Zoom ${zoom}× · (${x}, ${y}) · Space+Drag to pan`;
}

// Undo / Redo (max 50)
function pushUndo() {
  const f = activeFrame(); const l = activeLayer();
  undoStack.push({ frameId: f.id, layerId: l.id, data: l.buf.slice() });
  if (undoStack.length > 50) undoStack.shift();
  redoStack = [];
}
function applySnapshot(snap, targetStack) {
  const f = frames.find((fr) => fr.id === snap.frameId);
  const l = f?.layers.find((la) => la.id === snap.layerId);
  if (!l) return;
  targetStack.push({ frameId: f.id, layerId: l.id, data: l.buf.slice() });
  l.buf.set(snap.data);
  renderAll();
}
function undo() { if (undoStack.length) applySnapshot(undoStack.pop(), redoStack); }
function redo() { if (redoStack.length) applySnapshot(redoStack.pop(), undoStack); }

// Compositing
function compositeFrame(frame, ctx, tintRgba = null) {
  const out = new Uint32Array(W * H);
  for (const layer of frame.layers) {
    if (!layer.visible || layer.opacity <= 0) continue;
    const op = layer.opacity;
    const buf = layer.buf;
    for (let i = 0; i < buf.length; i++) {
      const src = buf[i];
      const sa = ((src >>> 24) & 0xff) * op / 255;
      if (sa <= 0) continue;
      const sr = tintRgba ? tintRgba[0] : (src & 0xff);
      const sg = tintRgba ? tintRgba[1] : ((src >>> 8) & 0xff);
      const sb = tintRgba ? tintRgba[2] : ((src >>> 16) & 0xff);
      const alpha = tintRgba ? sa * tintRgba[3] : sa;

      const dst = out[i];
      const da = ((dst >>> 24) & 0xff) / 255;
      const dr = dst & 0xff;
      const dg = (dst >>> 8) & 0xff;
      const db = (dst >>> 16) & 0xff;

      const outA = alpha + da * (1 - alpha);
      if (outA <= 0) continue;
      const or = Math.round((sr * alpha + dr * da * (1 - alpha)) / outA);
      const og = Math.round((sg * alpha + dg * da * (1 - alpha)) / outA);
      const ob = Math.round((sb * alpha + db * da * (1 - alpha)) / outA);
      out[i] = ((Math.round(outA * 255) << 24) | (ob << 16) | (og << 8) | or) >>> 0;
    }
  }
  const img = new ImageData(new Uint8ClampedArray(out.buffer), W, H);
  const off = document.createElement('canvas'); off.width = W; off.height = H;
  off.getContext('2d').putImageData(img, 0, 0);
  ctx.drawImage(off, 0, 0);
}

function renderCanvas() {
  mainCtx.clearRect(0, 0, W, H);
  if (onionSkin) {
    if (curFrameIdx > 0) compositeFrame(frames[curFrameIdx - 1], mainCtx, [239, 68, 68, 0.25]);
    if (curFrameIdx < frames.length - 1) compositeFrame(frames[curFrameIdx + 1], mainCtx, [59, 130, 246, 0.25]);
  }
  compositeFrame(activeFrame(), mainCtx);
  overlayCtx.clearRect(0, 0, W, H);
  if (showGrid && zoom >= 6) {
    overlayCtx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let x = 1; x < W; x++) overlayCtx.fillRect(x, 0, 0.05, H);
    for (let y = 1; y < H; y++) overlayCtx.fillRect(0, y, W, 0.05);
  }
}

// Pixel Plotting & Symmetry
function setPixel(buf, x, y, col) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  buf[y * W + x] = col;
  if (mirrorX) buf[y * W + (W - 1 - x)] = col;
  if (mirrorY) buf[(H - 1 - y) * W + x] = col;
  if (mirrorX && mirrorY) buf[(H - 1 - y) * W + (W - 1 - x)] = col;
}

function bresenham(x0, y0, x1, y1, cb) {
  let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  let sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  while (true) {
    cb(x0, y0);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
  }
}

function floodFill(buf, sx, sy, newCol) {
  if (sx < 0 || sy < 0 || sx >= W || sy >= H) return;
  const target = buf[sy * W + sx];
  if (target === newCol) return;
  const q = [[sx, sy]];
  while (q.length) {
    const [x, y] = q.pop();
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const idx = y * W + x;
    if (buf[idx] !== target) continue;
    buf[idx] = newCol;
    q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
}

function drawShapePreview(x0, y0, x1, y1, col) {
  overlayCtx.clearRect(0, 0, W, H);
  overlayCtx.fillStyle = col;
  const plot = (x, y) => {
    overlayCtx.fillRect(x, y, 1, 1);
    if (mirrorX) overlayCtx.fillRect(W - 1 - x, y, 1, 1);
    if (mirrorY) overlayCtx.fillRect(x, H - 1 - y, 1, 1);
    if (mirrorX && mirrorY) overlayCtx.fillRect(W - 1 - x, H - 1 - y, 1, 1);
  };
  if (tool === 'line') bresenham(x0, y0, x1, y1, plot);
  else if (tool === 'rect') {
    bresenham(x0, y0, x1, y0, plot); bresenham(x1, y0, x1, y1, plot);
    bresenham(x1, y1, x0, y1, plot); bresenham(x0, y1, x0, y0, plot);
  } else if (tool === 'circle') {
    const r = Math.round(Math.hypot(x1 - x0, y1 - y0));
    let x = r, y = 0, err = 1 - x;
    while (x >= y) {
      plot(x0 + x, y0 + y); plot(x0 + y, y0 + x); plot(x0 - y, y0 + x); plot(x0 - x, y0 + y);
      plot(x0 - x, y0 - y); plot(x0 - y, y0 - x); plot(x0 + y, y0 - x); plot(x0 + x, y0 - y);
      y++;
      if (err < 0) err += 2 * y + 1;
      else { x--; err += 2 * (y - x + 1); }
    }
  }
}

function commitShape(x0, y0, x1, y1, colU32) {
  const buf = activeLayer().buf;
  if (tool === 'line') bresenham(x0, y0, x1, y1, (x, y) => setPixel(buf, x, y, colU32));
  else if (tool === 'rect') {
    bresenham(x0, y0, x1, y0, (x, y) => setPixel(buf, x, y, colU32));
    bresenham(x1, y0, x1, y1, (x, y) => setPixel(buf, x, y, colU32));
    bresenham(x1, y1, x0, y1, (x, y) => setPixel(buf, x, y, colU32));
    bresenham(x0, y1, x0, y0, (x, y) => setPixel(buf, x, y, colU32));
  } else if (tool === 'circle') {
    const r = Math.round(Math.hypot(x1 - x0, y1 - y0));
    let x = r, y = 0, err = 1 - x;
    while (x >= y) {
      setPixel(buf, x0 + x, y0 + y, colU32); setPixel(buf, x0 + y, y0 + x, colU32);
      setPixel(buf, x0 - y, y0 + x, colU32); setPixel(buf, x0 - x, y0 + y, colU32);
      setPixel(buf, x0 - x, y0 - y, colU32); setPixel(buf, x0 - y, y0 - x, colU32);
      setPixel(buf, x0 + y, y0 - x, colU32); setPixel(buf, x0 + x, y0 - y, colU32);
      y++;
      if (err < 0) err += 2 * y + 1;
      else { x--; err += 2 * (y - x + 1); }
    }
  }
}

function getCanvasPt(e) {
  const r = stage.getBoundingClientRect();
  return { x: Math.floor((e.clientX - r.left) / zoom), y: Math.floor((e.clientY - r.top) / zoom) };
}

function recordRecentColor(hex) {
  recentColors = [hex, ...recentColors.filter((c) => c.toLowerCase() !== hex.toLowerCase())].slice(0, 16);
  localStorage.setItem('qu_pixel_palettes', JSON.stringify(recentColors));
  renderPalettes();
}

// Viewport Events (Draw, Zoom, Pan)
vp.addEventListener('wheel', (e) => {
  e.preventDefault();
  const vr = vp.getBoundingClientRect();
  const mx = e.clientX - vr.left;
  const my = e.clientY - vr.top;
  const oldZ = zoom;
  zoom = Math.max(1, Math.min(32, zoom + (e.deltaY < 0 ? 1 : -1) * (zoom >= 8 ? 2 : 1)));
  offsetX = mx - (mx - offsetX) * (zoom / oldZ);
  offsetY = my - (my - offsetY) * (zoom / oldZ);
  applyTransform();
}, { passive: false });

vp.addEventListener('pointerdown', (e) => {
  if (spaceDown || e.button === 1) {
    isPanning = true;
    panStart = { x: e.clientX - offsetX, y: e.clientY - offsetY };
    vp.classList.add('panning');
    return;
  }
  const pt = getCanvasPt(e);
  if (pt.x < 0 || pt.y < 0 || pt.x >= W || pt.y >= H) return;
  if (tool === 'eyedropper') {
    const col = activeLayer().buf[pt.y * W + pt.x];
    const hex = u32ToHex(col);
    if (hex) { activeColor = hex; $('#colorPicker').value = hex; $('#hexInput').value = hex; showToast(`Picked ${hex}`); }
    return;
  }
  pushUndo();
  recordRecentColor(activeColor);
  drawing = true; lastPt = pt; shapeStart = pt;
  if (tool === 'pencil') { setPixel(activeLayer().buf, pt.x, pt.y, hexToU32(activeColor)); renderCanvas(); }
  else if (tool === 'eraser') { setPixel(activeLayer().buf, pt.x, pt.y, 0); renderCanvas(); }
  else if (tool === 'fill') { floodFill(activeLayer().buf, pt.x, pt.y, hexToU32(activeColor)); drawing = false; renderAll(); }
});

window.addEventListener('pointermove', (e) => {
  if (isPanning) {
    offsetX = e.clientX - panStart.x; offsetY = e.clientY - panStart.y;
    applyTransform();
    return;
  }
  const pt = getCanvasPt(e);
  if (pt.x >= 0 && pt.y >= 0 && pt.x < W && pt.y < H) updateHud(pt.x, pt.y);
  if (!drawing) return;
  if (tool === 'pencil' || tool === 'eraser') {
    const col = tool === 'eraser' ? 0 : hexToU32(activeColor);
    bresenham(lastPt.x, lastPt.y, pt.x, pt.y, (x, y) => setPixel(activeLayer().buf, x, y, col));
    lastPt = pt;
    renderCanvas();
  } else if (tool === 'line' || tool === 'rect' || tool === 'circle') {
    drawShapePreview(shapeStart.x, shapeStart.y, pt.x, pt.y, activeColor);
  }
});

window.addEventListener('pointerup', (e) => {
  if (isPanning) { isPanning = false; vp.classList.remove('panning'); return; }
  if (!drawing) return;
  if (tool === 'line' || tool === 'rect' || tool === 'circle') {
    const pt = getCanvasPt(e);
    commitShape(shapeStart.x, shapeStart.y, pt.x, pt.y, hexToU32(activeColor));
  }
  drawing = false;
  renderAll();
});

// Tool & Keyboard Shortcuts
function setTool(t) {
  tool = t;
  $$('#toolRail .tool-btn[data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === t));
}
$$('#toolRail .tool-btn[data-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
$('#resetViewBtn').addEventListener('click', fitViewport);

document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') { spaceDown = true; vp.classList.add('panning'); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  const map = { b: 'pencil', e: 'eraser', g: 'fill', i: 'eyedropper', l: 'line', r: 'rect', c: 'circle' };
  if (map[e.key.toLowerCase()]) setTool(map[e.key.toLowerCase()]);
});
document.addEventListener('keyup', (e) => { if (e.code === 'Space') { spaceDown = false; vp.classList.remove('panning'); } });

// Layers UI
function renderLayers() {
  const list = $('#layersList');
  const layers = activeFrame().layers;
  let dragIdx = -1;
  list.innerHTML = layers.map((l, i) => `
    <div class="layer-item ${i === curLayerIdx ? 'active' : ''}" draggable="true" data-li="${i}">
      <div class="layer-top">
        <span>${l.name}</span>
        <div class="layer-actions">
          <button class="mini-btn" data-vis="${i}" title="Toggle Visibility"><i data-lucide="${l.visible ? 'eye' : 'eye-off'}"></i></button>
        </div>
      </div>
      <input type="range" class="layer-opacity" min="0" max="100" value="${Math.round(l.opacity * 100)}" data-op="${i}">
    </div>
  `).reverse().join('');
  $$('#layersList .layer-item').forEach((el) => {
    const idx = parseInt(el.dataset.li, 10);
    el.addEventListener('click', (e) => {
      if (e.target.closest('button') || e.target.tagName === 'INPUT') return;
      curLayerIdx = idx; renderLayers();
    });
    el.addEventListener('dragstart', () => { dragIdx = idx; });
    el.addEventListener('dragover', (e) => e.preventDefault());
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      if (dragIdx === idx || dragIdx < 0) return;
      const [mv] = layers.splice(dragIdx, 1);
      layers.splice(idx, 0, mv);
      curLayerIdx = idx; renderAll();
    });
  });
  $$('[data-vis]').forEach((b) => b.addEventListener('click', () => {
    const idx = parseInt(b.dataset.vis, 10);
    layers[idx].visible = !layers[idx].visible;
    renderAll();
  }));
  $$('[data-op]').forEach((inp) => inp.addEventListener('input', () => {
    const idx = parseInt(inp.dataset.op, 10);
    layers[idx].opacity = parseInt(inp.value, 10) / 100;
    renderCanvas();
  }));
  refreshIcons();
}

$('#addLayerBtn').addEventListener('click', () => { activeFrame().layers.push(makeLayer()); curLayerIdx = activeFrame().layers.length - 1; renderAll(); });
$('#dupLayerBtn').addEventListener('click', () => {
  const src = activeLayer();
  activeFrame().layers.push({ id: layerSeq++, name: src.name + ' Copy', visible: true, opacity: src.opacity, buf: src.buf.slice() });
  curLayerIdx = activeFrame().layers.length - 1; renderAll();
});
$('#delLayerBtn').addEventListener('click', () => {
  if (activeFrame().layers.length <= 1) return showToast('Keep at least 1 layer');
  activeFrame().layers.splice(curLayerIdx, 1);
  curLayerIdx = Math.max(0, curLayerIdx - 1); renderAll();
});

// Palettes
function renderPalettes() {
  const preset = PALETTES[$('#palettePreset').value] || PALETTES.pico8;
  $('#paletteSwatches').innerHTML = preset.map((c) => `<div class="swatch ${c.toLowerCase() === activeColor.toLowerCase() ? 'active' : ''}" style="background:${c}" data-c="${c}"></div>`).join('');
  $('#recentSwatches').innerHTML = recentColors.map((c) => `<div class="swatch" style="background:${c}" data-c="${c}"></div>`).join('');
  $$('.swatch').forEach((s) => s.addEventListener('click', () => {
    activeColor = s.dataset.c; $('#colorPicker').value = activeColor; $('#hexInput').value = activeColor; renderPalettes();
  }));
}
$('#palettePreset').addEventListener('change', renderPalettes);
$('#colorPicker').addEventListener('input', (e) => { activeColor = e.target.value; $('#hexInput').value = activeColor; });
$('#hexInput').addEventListener('change', (e) => {
  if (/^#[0-9a-f]{6}$/i.test(e.target.value)) { activeColor = e.target.value; $('#colorPicker').value = activeColor; }
});

// Timeline
function renderTimeline() {
  const el = $('#timelineFrames');
  el.innerHTML = '';
  frames.forEach((f, i) => {
    const div = document.createElement('div');
    div.className = `frame-thumb ${i === curFrameIdx ? 'active' : ''}`;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    compositeFrame(f, c.getContext('2d'));
    div.appendChild(c);
    const num = document.createElement('span'); num.className = 'frame-num'; num.textContent = i + 1;
    div.appendChild(num);
    div.addEventListener('click', () => { curFrameIdx = i; curLayerIdx = Math.min(curLayerIdx, f.layers.length - 1); renderAll(); });
    el.appendChild(div);
  });
}

$('#addFrameBtn').addEventListener('click', () => { frames.push(makeFrame()); curFrameIdx = frames.length - 1; curLayerIdx = 0; renderAll(); });
$('#dupFrameBtn').addEventListener('click', () => {
  const src = activeFrame();
  frames.splice(curFrameIdx + 1, 0, { id: frameSeq++, layers: src.layers.map((l) => ({ ...l, id: layerSeq++, buf: l.buf.slice() })) });
  curFrameIdx++; renderAll();
});
$('#delFrameBtn').addEventListener('click', () => {
  if (frames.length <= 1) return showToast('Keep at least 1 frame');
  frames.splice(curFrameIdx, 1); curFrameIdx = Math.max(0, curFrameIdx - 1); curLayerIdx = 0; renderAll();
});
$('#fpsSlider').addEventListener('input', (e) => { fps = parseInt(e.target.value, 10); $('#fpsVal').textContent = fps; if (animTimer) { stopAnim(); startAnim(); } });
function startAnim() {
  animTimer = setInterval(() => { curFrameIdx = (curFrameIdx + 1) % frames.length; renderCanvas(); renderTimeline(); }, 1000 / fps);
  $('#playAnimBtn').innerHTML = '<i data-lucide="pause"></i> Pause'; refreshIcons();
}
function stopAnim() {
  clearInterval(animTimer); animTimer = null;
  $('#playAnimBtn').innerHTML = '<i data-lucide="play"></i> Play'; refreshIcons();
}
$('#playAnimBtn').addEventListener('click', () => { if (animTimer) stopAnim(); else startAnim(); });

// Exports
function downloadBlob(blob, name) {
  const u = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u);
}
$('#exportPngBtn').addEventListener('click', () => {
  const scale = parseInt($('#exportScale').value, 10);
  const c = document.createElement('canvas'); c.width = W * scale; c.height = H * scale;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
  const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
  compositeFrame(activeFrame(), tmp.getContext('2d'));
  ctx.drawImage(tmp, 0, 0, W * scale, H * scale);
  c.toBlob((b) => downloadBlob(b, `pixelart-${W}x${H}-${scale}x.png`), 'image/png');
  showToast('Exported PNG');
});
$('#exportSheetBtn').addEventListener('click', () => {
  const scale = parseInt($('#exportScale').value, 10);
  const c = document.createElement('canvas'); c.width = W * frames.length * scale; c.height = H * scale;
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
  const metaFrames = frames.map((f, i) => {
    const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
    compositeFrame(f, tmp.getContext('2d'));
    ctx.drawImage(tmp, i * W * scale, 0, W * scale, H * scale);
    return { filename: `frame_${i}.png`, frame: { x: i * W * scale, y: 0, w: W * scale, h: H * scale }, duration: Math.round(1000 / fps) };
  });
  c.toBlob((b) => downloadBlob(b, `spritesheet-${frames.length}f.png`), 'image/png');
  const json = { frames: metaFrames, meta: { size: { w: c.width, h: c.height } } };
  downloadBlob(new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' }), `spritesheet-${frames.length}f.json`);
  showToast('Exported Sprite Sheet + JSON');
});
$('#exportGifBtn').addEventListener('click', async () => {
  try {
    const { GIFEncoder, quantize, applyPalette } = await import('https://unpkg.com/gifenc@1.0.3/dist/gifenc.esm.js');
    const scale = Math.min(8, parseInt($('#exportScale').value, 10));
    const gif = GIFEncoder();
    for (const f of frames) {
      const c = document.createElement('canvas'); c.width = W * scale; c.height = H * scale;
      const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
      const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
      compositeFrame(f, tmp.getContext('2d'));
      ctx.drawImage(tmp, 0, 0, W * scale, H * scale);
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      const palette = quantize(data, 256, { format: 'rgba4444' });
      const index = applyPalette(data, palette, 'rgba4444');
      gif.writeFrame(index, c.width, c.height, { palette, delay: Math.round(1000 / fps) });
    }
    gif.finish();
    downloadBlob(new Blob([gif.bytes()], { type: 'image/gif' }), `animation-${frames.length}f.gif`);
    showToast('Exported Animated GIF');
  } catch (err) {
    showToast('GIF export failed: ' + err.message);
  }
});

// Navbar Buttons & Modals
$('#sizeSelect').addEventListener('change', (e) => resizeBuffers(parseInt(e.target.value, 10)));
$('#undoBtn').addEventListener('click', undo);
$('#redoBtn').addEventListener('click', redo);
$('#mirrorXBtn').addEventListener('click', () => { mirrorX = !mirrorX; $('#mirrorXBtn').classList.toggle('active', mirrorX); });
$('#mirrorYBtn').addEventListener('click', () => { mirrorY = !mirrorY; $('#mirrorYBtn').classList.toggle('active', mirrorY); });
$('#gridToggleBtn').addEventListener('click', () => { showGrid = !showGrid; $('#gridToggleBtn').classList.toggle('active', showGrid); renderCanvas(); });
$('#onionBtn').addEventListener('click', () => { onionSkin = !onionSkin; $('#onionBtn').classList.toggle('active', onionSkin); renderCanvas(); });
$('#clearLayerBtn').addEventListener('click', () => { pushUndo(); activeLayer().buf.fill(0); renderAll(); });

$('#openExportBtn').addEventListener('click', () => $('#exportModal').classList.remove('hidden'));
$('#closeExportBtn').addEventListener('click', () => $('#exportModal').classList.add('hidden'));
$('#openHelpBtn').addEventListener('click', () => $('#helpModal').classList.remove('hidden'));
$('#closeHelpBtn').addEventListener('click', () => $('#helpModal').classList.add('hidden'));
$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

function renderAll() { renderCanvas(); renderLayers(); renderTimeline(); renderPalettes(); }
resizeBuffers(32);
refreshIcons();
window.addEventListener('load', refreshIcons);
