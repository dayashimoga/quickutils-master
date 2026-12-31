(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const canvas = $('#memeCanvas');
  const ctx = canvas.getContext('2d');

  let bgImg = null;
  let template = 'cosmic';
  const fx = { deepfry: false, pixelate: false, vignette: false };
  let layers = [
    { id: 1, type: 'text', content: 'WHEN YOUR CODE COMPILES', x: 400, y: 74, fontSize: 52, fontFamily: 'Impact', fill: '#ffffff', stroke: '#000000', strokeWidth: 6, rotation: 0, align: 'center' },
    { id: 2, type: 'text', content: 'ON THE VERY FIRST TRY', x: 400, y: 730, fontSize: 52, fontFamily: 'Impact', fill: '#ffffff', stroke: '#000000', strokeWidth: 6, rotation: 0, align: 'center' }
  ];
  let activeId = 1;
  let dragging = null;
  let toastTimer = null;

  function showToast(msg, type = 'info') {
    const el = $('#quToast');
    el.textContent = msg;
    el.className = `qu-toast show ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  function activeLayer() { return layers.find(l => l.id === activeId) || layers[0]; }

  function drawTemplate(c, w, h) {
    if (bgImg) {
      c.drawImage(bgImg, 0, 0, w, h);
      return;
    }
    if (template === 'cosmic') {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#1e1b4b'); g.addColorStop(0.5, '#4f46e5'); g.addColorStop(1, '#0f172a');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    } else if (template === 'two-panel') {
      c.fillStyle = '#1e293b'; c.fillRect(0, 0, w, h / 2);
      c.fillStyle = '#0f172a'; c.fillRect(0, h / 2, w, h / 2);
      c.strokeStyle = '#ffffff'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke();
    } else if (template === 'four-panel') {
      const cols = ['#1e293b', '#1e1b4b', '#172554', '#0f172a'];
      cols.forEach((col, i) => {
        c.fillStyle = col;
        c.fillRect((i % 2) * (w / 2), Math.floor(i / 2) * (h / 2), w / 2, h / 2);
      });
      c.strokeStyle = '#fff'; c.lineWidth = 6;
      c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke();
    } else if (template === 'drake') {
      c.fillStyle = '#f97316'; c.fillRect(0, 0, w * 0.42, h / 2);
      c.fillStyle = '#10b981'; c.fillRect(0, h / 2, w * 0.42, h / 2);
      c.fillStyle = '#f8fafc'; c.fillRect(w * 0.42, 0, w * 0.58, h);
      c.fillStyle = '#0f172a'; c.font = 'bold 42px Inter, sans-serif'; c.textAlign = 'center';
      c.fillText('NOPE', w * 0.21, h * 0.27);
      c.fillText('YES!', w * 0.21, h * 0.77);
      c.strokeStyle = '#0f172a'; c.lineWidth = 6;
      c.beginPath(); c.moveTo(w * 0.42, 0); c.lineTo(w * 0.42, h); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke();
    } else if (template === 'compare') {
      c.fillStyle = '#1e1b4b'; c.fillRect(0, 0, w / 2, h);
      c.fillStyle = '#312e81'; c.fillRect(w / 2, 0, w / 2, h);
      c.strokeStyle = '#fff'; c.lineWidth = 6; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke();
    }
  }

  function wrapText(c, text, maxW) {
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (c.measureText(test).width > maxW && line) { lines.push(line); line = w; }
      else line = test;
    }
    if (line) lines.push(line);
    return lines.length ? lines : [''];
  }

  function render(includeSelection = true) {
    const w = canvas.width, h = canvas.height;
    const off = document.createElement('canvas');
    off.width = w; off.height = h;
    const octx = off.getContext('2d');
    if (fx.deepfry) octx.filter = 'contrast(2.4) saturate(3.2)';
    drawTemplate(octx, w, h);
    octx.filter = 'none';

    ctx.clearRect(0, 0, w, h);
    if (fx.pixelate) {
      const small = document.createElement('canvas');
      small.width = Math.max(8, Math.round(w / 8));
      small.height = Math.max(8, Math.round(h / 8));
      small.getContext('2d').drawImage(off, 0, 0, small.width, small.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small, 0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
    } else {
      ctx.drawImage(off, 0, 0, w, h);
    }

    if (fx.vignette) {
      const vg = ctx.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.72)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }

    layers.forEach(l => {
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate((l.rotation || 0) * Math.PI / 180);
      ctx.font = `900 ${l.fontSize}px "${l.fontFamily}", Impact, sans-serif`;
      ctx.textAlign = l.align || 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(2, l.fontSize * 0.12);
      ctx.strokeStyle = l.stroke;
      ctx.fillStyle = l.fill;

      const lines = wrapText(ctx, l.content, w * 0.9);
      const lh = l.fontSize * 1.12;
      const totalH = lines.length * lh;
      let maxLineW = 80;
      lines.forEach((ln, idx) => {
        const yOff = (idx - (lines.length - 1) / 2) * lh;
        maxLineW = Math.max(maxLineW, ctx.measureText(ln).width);
        ctx.strokeText(ln, 0, yOff);
        ctx.fillText(ln, 0, yOff);
      });
      l._box = { w: maxLineW + 24, h: totalH + 16 };

      if (includeSelection && l.id === activeId) {
        ctx.strokeStyle = '#8b5cf6';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(-l._box.w / 2, -l._box.h / 2, l._box.w, l._box.h);
      }
      ctx.restore();
    });
  }

  function syncInspector() {
    const l = activeLayer();
    $('#layerList').innerHTML = layers.map(x => `
      <div class="layer-item ${x.id === activeId ? 'active' : ''}" data-id="${x.id}">
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${x.content || '(empty)'}</span>
        <span class="mono" style="color:var(--text-muted);font-size:0.7rem;">${x.fontSize}px</span>
      </div>
    `).join('');
    document.querySelectorAll('.layer-item').forEach(el => el.addEventListener('click', () => {
      activeId = +el.dataset.id; syncInspector(); render();
    }));
    if (!l) return;
    $('#layerText').value = l.content;
    $('#layerFont').value = l.fontFamily;
    $('#layerSize').value = l.fontSize; $('#sizeLbl').textContent = `${l.fontSize}px`;
    $('#layerFill').value = l.fill;
    $('#layerStroke').value = l.stroke;
    $('#layerRot').value = l.rotation; $('#rotLbl').textContent = `${l.rotation}°`;
  }

  function loadImageFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const img = new Image();
    img.onload = () => {
      bgImg = img;
      const scale = Math.min(1, 900 / Math.max(img.width, img.height));
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      layers.forEach((l, i) => { l.x = canvas.width / 2; l.y = i === 0 ? 70 : canvas.height - 70; });
      render();
      showToast('Image loaded', 'success');
    };
    img.src = URL.createObjectURL(file);
  }

  // Direct Canvas Pointer Hit-Testing
  function canvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height)
    };
  }
  canvas.addEventListener('pointerdown', e => {
    const p = canvasCoords(e);
    for (let i = layers.length - 1; i >= 0; i--) {
      const l = layers[i];
      const bw = (l._box && l._box.w) || 200;
      const bh = (l._box && l._box.h) || 60;
      if (Math.abs(p.x - l.x) <= bw / 2 && Math.abs(p.y - l.y) <= bh / 2) {
        activeId = l.id;
        dragging = { l, dx: p.x - l.x, dy: p.y - l.y };
        canvas.setPointerCapture(e.pointerId);
        syncInspector(); render();
        return;
      }
    }
  });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    const p = canvasCoords(e);
    dragging.l.x = Math.max(20, Math.min(canvas.width - 20, p.x - dragging.dx));
    dragging.l.y = Math.max(20, Math.min(canvas.height - 20, p.y - dragging.dy));
    render();
  });
  canvas.addEventListener('pointerup', () => { dragging = null; });

  // Events
  const dz = $('#dropZone');
  dz.addEventListener('click', () => $('#imgUpload').click());
  $('#imgUpload').addEventListener('change', e => loadImageFile(e.target.files[0]));
  ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('dragover'); }));
  ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('dragover'); }));
  dz.addEventListener('drop', e => loadImageFile(e.dataTransfer.files[0]));
  window.addEventListener('paste', e => {
    const item = Array.from(e.clipboardData?.items || []).find(i => i.type.startsWith('image/'));
    if (item) loadImageFile(item.getAsFile());
  });

  document.querySelectorAll('.tpl-btn').forEach(btn => btn.addEventListener('click', () => {
    bgImg = null;
    template = btn.dataset.tpl;
    canvas.width = 800; canvas.height = 800;
    document.querySelectorAll('.tpl-btn').forEach(b => b.classList.toggle('active', b === btn));
    render();
  }));
  document.querySelectorAll('.effect-btn').forEach(btn => btn.addEventListener('click', () => {
    const k = btn.dataset.fx;
    fx[k] = !fx[k];
    btn.classList.toggle('active', fx[k]);
    render();
  }));
  $('#clearFxBtn').addEventListener('click', () => {
    fx.deepfry = fx.pixelate = fx.vignette = false;
    document.querySelectorAll('.effect-btn').forEach(b => b.classList.remove('active'));
    render();
  });

  $('#addLayerBtn').addEventListener('click', () => {
    const id = Date.now();
    layers.push({ id, type: 'text', content: 'NEW CAPTION', x: canvas.width / 2, y: canvas.height / 2, fontSize: 44, fontFamily: 'Impact', fill: '#ffffff', stroke: '#000000', strokeWidth: 5, rotation: 0, align: 'center' });
    activeId = id; syncInspector(); render();
  });
  $('#delLayerBtn').addEventListener('click', () => {
    if (layers.length <= 1) return showToast('Keep at least 1 layer', 'error');
    layers = layers.filter(l => l.id !== activeId);
    activeId = layers[0].id; syncInspector(); render();
  });

  $('#layerText').addEventListener('input', e => { const l = activeLayer(); if (l) { l.content = e.target.value; syncInspector(); render(); } });
  $('#layerFont').addEventListener('change', e => { const l = activeLayer(); if (l) { l.fontFamily = e.target.value; render(); } });
  $('#layerSize').addEventListener('input', e => { const l = activeLayer(); if (l) { l.fontSize = +e.target.value; $('#sizeLbl').textContent = `${l.fontSize}px`; render(); } });
  $('#layerFill').addEventListener('input', e => { const l = activeLayer(); if (l) { l.fill = e.target.value; render(); } });
  $('#layerStroke').addEventListener('input', e => { const l = activeLayer(); if (l) { l.stroke = e.target.value; render(); } });
  $('#layerRot').addEventListener('input', e => { const l = activeLayer(); if (l) { l.rotation = +e.target.value; $('#rotLbl').textContent = `${l.rotation}°`; render(); } });

  $('#downloadBtn').addEventListener('click', () => {
    render(false);
    canvas.toBlob(blob => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `meme-${Date.now()}.png`; a.click();
      render(true);
      showToast('Downloaded PNG!', 'success');
    }, 'image/png');
  });
  $('#copyBtn').addEventListener('click', () => {
    render(false);
    canvas.toBlob(async blob => {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast('Copied image to clipboard!', 'success');
      } catch { showToast('Clipboard image copy not supported here', 'error'); }
      render(true);
    }, 'image/png');
  });

  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));

  syncInspector();
  render();
})();
