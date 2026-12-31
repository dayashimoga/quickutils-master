(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const canvas = $('#mainCanvas');
  const ctx = canvas.getContext('2d');
  const SWATCHES = ['#8b5cf6','#38bdf8','#10b981','#f59e0b','#ec4899','#ef4444','#f8fafc','#cbd5e1','#64748b','#fde047','#22d3ee','#0f172a'];

  let mode = 'whiteboard'; // 'whiteboard' | 'sketch'
  let tool = 'pen';
  let brushTip = 'round';
  let color = '#8b5cf6';
  let brushSize = 6;
  let cam = { scale: 1, tx: 0, ty: 0 };
  let spaceDown = false;
  let layers = [{ id: 1, name: 'Layer 1', visible: true, opacity: 1, items: [] }];
  let activeLayerId = 1;
  let undoStack = [];
  let redoStack = [];
  let drawing = null;
  let toastTimer = null;

  function showToast(msg) {
    const el = $('#quToast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  // IndexedDB persistence
  const DB_NAME = 'qu_canvas_studio';
  function saveDB() {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('state');
      req.onsuccess = () => {
        const tx = req.result.transaction('state', 'readwrite');
        tx.objectStore('state').put({ layers, cam, mode }, 'workspace');
      };
    } catch {}
  }
  function loadDB() {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('state');
      req.onsuccess = () => {
        const tx = req.result.transaction('state', 'readonly');
        const g = tx.objectStore('state').get('workspace');
        g.onsuccess = () => {
          if (g.result && Array.isArray(g.result.layers) && g.result.layers.length) {
            layers = g.result.layers;
            activeLayerId = layers[0].id;
            renderLayers(); render();
          }
        };
      };
    } catch {}
  }

  function snapshot() {
    undoStack.push(JSON.stringify(layers));
    if (undoStack.length > 50) undoStack.shift();
    redoStack = [];
  }

  function activeLayer() { return layers.find(l => l.id === activeLayerId) || layers[0]; }

  function toWorld(cx, cy) {
    return { x: (cx - cam.tx) / cam.scale, y: (cy - cam.ty) / cam.scale };
  }

  function render() {
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.translate(cam.tx, cam.ty);
    ctx.scale(cam.scale, cam.scale);

    // Fixed artboard frame in Sketch mode
    if (mode === 'sketch') {
      ctx.fillStyle = '#0f131f';
      ctx.fillRect(140, 80, 960, 600);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2 / cam.scale;
      ctx.strokeRect(140, 80, 960, 600);
    }

    layers.forEach(layer => {
      if (!layer.visible) return;
      ctx.globalAlpha = layer.opacity;
      layer.items.forEach(item => drawItem(ctx, item));
    });
    ctx.globalAlpha = 1;
    if (drawing && drawing.item) drawItem(ctx, drawing.item);
    ctx.restore();

    $('#zoomLbl').textContent = `${Math.round(cam.scale * 100)}%`;
  }

  function drawItem(c, it) {
    c.save();
    c.strokeStyle = it.color;
    c.fillStyle = it.color;
    c.lineWidth = it.size;
    c.lineCap = 'round';
    c.lineJoin = 'round';

    if (it.type === 'stroke') {
      if (it.tip === 'highlighter') c.globalAlpha *= 0.35;
      if (it.tip === 'airbrush') {
        it.pts.forEach(p => {
          for (let i = 0; i < 6; i++) {
            c.fillRect(p.x + (Math.random() - 0.5) * it.size * 2.5, p.y + (Math.random() - 0.5) * it.size * 2.5, 2, 2);
          }
        });
      } else if (it.pts.length > 1) {
        if (it.tip === 'eraser') c.strokeStyle = mode === 'sketch' ? '#0f131f' : '#0b0d14';
        if (it.tip === 'marker') c.lineCap = 'square';
        c.beginPath();
        c.moveTo(it.pts[0].x, it.pts[0].y);
        for (let i = 1; i < it.pts.length - 1; i++) {
          const mx = (it.pts[i].x + it.pts[i + 1].x) / 2;
          const my = (it.pts[i].y + it.pts[i + 1].y) / 2;
          c.quadraticCurveTo(it.pts[i].x, it.pts[i].y, mx, my);
        }
        const last = it.pts[it.pts.length - 1];
        c.lineTo(last.x, last.y);
        c.stroke();
      }
    } else if (it.type === 'rect') {
      c.strokeRect(it.x, it.y, it.w, it.h);
    } else if (it.type === 'ellipse') {
      c.beginPath();
      c.ellipse(it.x + it.w / 2, it.y + it.h / 2, Math.abs(it.w / 2), Math.abs(it.h / 2), 0, 0, Math.PI * 2);
      c.stroke();
    } else if (it.type === 'diamond') {
      c.beginPath();
      c.moveTo(it.x + it.w / 2, it.y);
      c.lineTo(it.x + it.w, it.y + it.h / 2);
      c.lineTo(it.x + it.w / 2, it.y + it.h);
      c.lineTo(it.x, it.y + it.h / 2);
      c.closePath(); c.stroke();
    } else if (it.type === 'arrow') {
      const x1 = it.x, y1 = it.y, x2 = it.x + it.w, y2 = it.y + it.h;
      const ang = Math.atan2(y2 - y1, x2 - x1);
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2);
      c.lineTo(x2 - 14 * Math.cos(ang - 0.45), y2 - 14 * Math.sin(ang - 0.45));
      c.moveTo(x2, y2);
      c.lineTo(x2 - 14 * Math.cos(ang + 0.45), y2 - 14 * Math.sin(ang + 0.45));
      c.stroke();
    } else if (it.type === 'sticky') {
      c.fillStyle = it.color || '#fde047';
      c.fillRect(it.x, it.y, 170, 120);
      c.fillStyle = '#0f172a';
      c.font = '600 14px Inter, sans-serif';
      c.fillText(it.text || 'Sticky Note', it.x + 12, it.y + 30);
    }
    c.restore();
  }

  function renderLayers() {
    $('#layersList').innerHTML = layers.map(l => `
      <div class="layer-row ${l.id === activeLayerId ? 'active' : ''}" data-lid="${l.id}">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" ${l.visible ? 'checked' : ''} data-vis="${l.id}" style="accent-color:var(--accent);">
          <span>${l.name}</span>
        </label>
        <span style="color:var(--text-muted);font-size:0.7rem;">${l.items.length}</span>
      </div>
    `).join('');
    document.querySelectorAll('.layer-row').forEach(r => r.addEventListener('click', e => {
      if (e.target.dataset.vis) return;
      activeLayerId = +r.dataset.lid; renderLayers();
    }));
    document.querySelectorAll('[data-vis]').forEach(cb => cb.addEventListener('change', () => {
      const l = layers.find(x => x.id === +cb.dataset.vis);
      if (l) { l.visible = cb.checked; render(); }
    }));
  }

  // Pointer Events
  canvas.addEventListener('pointerdown', e => {
    const p = toWorld(e.clientX, e.clientY);
    if (tool === 'pan' || spaceDown || e.button === 1) {
      drawing = { mode: 'pan', sx: e.clientX - cam.tx, sy: e.clientY - cam.ty };
      return;
    }
    if (tool === 'sticky') {
      const text = prompt('Sticky note text:', 'Idea') || '';
      if (text) {
        snapshot();
        activeLayer().items.push({ type: 'sticky', x: p.x, y: p.y, color: '#fde047', text, size: 2 });
        saveDB(); renderLayers(); render();
      }
      return;
    }
    snapshot();
    if (tool === 'pen' || tool === 'eraser') {
      drawing = { mode: 'draw', item: { type: 'stroke', tip: tool === 'eraser' ? 'eraser' : brushTip, color, size: tool === 'eraser' ? brushSize * 2.5 : brushSize, pts: [p] } };
    } else {
      drawing = { mode: 'shape', sx: p.x, sy: p.y, item: { type: tool, x: p.x, y: p.y, w: 0, h: 0, color, size: Math.max(2, brushSize / 2) } };
    }
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', e => {
    if (!drawing) return;
    if (drawing.mode === 'pan') {
      cam.tx = e.clientX - drawing.sx;
      cam.ty = e.clientY - drawing.sy;
      render(); return;
    }
    const p = toWorld(e.clientX, e.clientY);
    if (drawing.mode === 'draw') drawing.item.pts.push(p);
    else if (drawing.mode === 'shape') { drawing.item.w = p.x - drawing.sx; drawing.item.h = p.y - drawing.sy; }
    render();
  });

  canvas.addEventListener('pointerup', () => {
    if (!drawing) return;
    if (drawing.item) { activeLayer().items.push(drawing.item); saveDB(); renderLayers(); }
    drawing = null;
    render();
  });

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    const ns = Math.max(0.25, Math.min(4, cam.scale * factor));
    cam.tx = e.clientX - (e.clientX - cam.tx) * (ns / cam.scale);
    cam.ty = e.clientY - (e.clientY - cam.ty) * (ns / cam.scale);
    cam.scale = ns;
    render();
  }, { passive: false });

  function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; render(); }
  window.addEventListener('resize', resize);
  window.addEventListener('keydown', e => {
    if (e.code === 'Space') spaceDown = true;
    if (e.ctrlKey && e.key.toLowerCase() === 'z') { e.preventDefault(); $('#undoBtn').click(); }
    if (e.ctrlKey && e.key.toLowerCase() === 'y') { e.preventDefault(); $('#redoBtn').click(); }
  });
  window.addEventListener('keyup', e => { if (e.code === 'Space') spaceDown = false; });

  // UI Wiring
  $('#swatchRow').innerHTML = SWATCHES.map(c => `<div class="swatch ${c===color?'active':''}" data-c="${c}" style="background:${c}"></div>`).join('');
  document.querySelectorAll('.swatch').forEach(s => s.addEventListener('click', () => {
    color = s.dataset.c; $('#colorPicker').value = color;
    document.querySelectorAll('.swatch').forEach(x => x.classList.toggle('active', x === s));
  }));
  $('#colorPicker').addEventListener('input', e => { color = e.target.value; });
  $('#sizeRange').addEventListener('input', e => { brushSize = +e.target.value; $('#sizeLbl').textContent = `${brushSize}px`; });
  $('#brushTip').addEventListener('change', e => { brushTip = e.target.value; });

  document.querySelectorAll('.tool-btn').forEach(b => b.addEventListener('click', () => {
    tool = b.dataset.tool;
    document.querySelectorAll('.tool-btn').forEach(x => x.classList.toggle('active', x === b));
  }));
  document.querySelectorAll('.mode-btn').forEach(b => b.addEventListener('click', () => {
    mode = b.dataset.mode;
    $('#viewport').classList.toggle('sketch-mode', mode === 'sketch');
    document.querySelectorAll('.mode-btn').forEach(x => x.classList.toggle('active', x === b));
    render();
  }));

  $('#addLayerBtn').addEventListener('click', () => {
    const id = Date.now();
    layers.push({ id, name: `Layer ${layers.length + 1}`, visible: true, opacity: 1, items: [] });
    activeLayerId = id; renderLayers(); saveDB();
  });
  $('#undoBtn').addEventListener('click', () => {
    if (!undoStack.length) return;
    redoStack.push(JSON.stringify(layers));
    layers = JSON.parse(undoStack.pop());
    activeLayerId = layers[0].id; renderLayers(); render(); saveDB();
  });
  $('#redoBtn').addEventListener('click', () => {
    if (!redoStack.length) return;
    undoStack.push(JSON.stringify(layers));
    layers = JSON.parse(redoStack.pop());
    activeLayerId = layers[0].id; renderLayers(); render(); saveDB();
  });
  $('#clearBtn').addEventListener('click', () => {
    snapshot(); activeLayer().items = []; saveDB(); renderLayers(); render(); showToast('Layer cleared');
  });

  $('#zoomInBtn').addEventListener('click', () => { cam.scale = Math.min(4, cam.scale * 1.2); render(); });
  $('#zoomOutBtn').addEventListener('click', () => { cam.scale = Math.max(0.25, cam.scale / 1.2); render(); });
  $('#zoomFitBtn').addEventListener('click', () => { cam = { scale: 1, tx: 0, ty: 0 }; render(); });

  $('#exportPngBtn').addEventListener('click', () => {
    canvas.toBlob(blob => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `canvas-studio-${Date.now()}.png`; a.click();
      showToast('Exported PNG');
    }, 'image/png');
  });
  $('#exportSvgBtn').addEventListener('click', () => {
    let body = '';
    layers.filter(l => l.visible).forEach(l => l.items.forEach(it => {
      if (it.type === 'rect') body += `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" fill="none" stroke="${it.color}" stroke-width="${it.size}"/>`;
      else if (it.type === 'ellipse') body += `<ellipse cx="${it.x+it.w/2}" cy="${it.y+it.h/2}" rx="${Math.abs(it.w/2)}" ry="${Math.abs(it.h/2)}" fill="none" stroke="${it.color}" stroke-width="${it.size}"/>`;
      else if (it.type === 'stroke' && it.pts.length > 1) body += `<polyline fill="none" stroke="${it.color}" stroke-width="${it.size}" stroke-linecap="round" points="${it.pts.map(p=>`${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}"/>`;
    }));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${canvas.width} ${canvas.height}">${body}</svg>`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); a.download = 'canvas-studio.svg'; a.click();
    showToast('Exported SVG');
  });
  $('#exportJsonBtn').addEventListener('click', () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(layers, null, 2)], { type: 'application/json' })); a.download = 'canvas-project.json'; a.click();
    showToast('Saved JSON project');
  });
  $('#importJson').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (Array.isArray(data) && data.length) { layers = data; activeLayerId = layers[0].id; renderLayers(); render(); saveDB(); showToast('Loaded project'); }
    } catch { showToast('Invalid project JSON'); }
  });

  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));

  resize();
  renderLayers();
  loadDB();
})();
