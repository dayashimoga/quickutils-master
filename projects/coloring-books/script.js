(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const PALETTE = [
    '#ef4444','#f97316','#f59e0b','#facc15',
    '#84cc16','#22c55e','#14b8a6','#06b6d4',
    '#3b82f6','#6366f1','#8b5cf6','#a855f7',
    '#ec4899','#f43f5e','#fda4af','#fde68a',
    '#99f6e4','#bfdbfe','#78350f','#111827'
  ];

  function mandalaSvg(petals = 12, rings = 3) {
    let s = '';
    for (let r = rings; r >= 1; r--) {
      const rad = 52 * r;
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * Math.PI * 2;
        const px = 200 + Math.cos(a) * (rad * 0.65);
        const py = 200 + Math.sin(a) * (rad * 0.65);
        s += `<circle data-region cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(rad*0.32).toFixed(1)}" fill="#ffffff" stroke="#111827" stroke-width="2"/>`;
      }
    }
    s += `<circle data-region cx="200" cy="200" r="34" fill="#ffffff" stroke="#111827" stroke-width="2.5"/>`;
    return s;
  }

  const PAGES = [
    { id: 1, title: 'Mandala Bloom', cat: 'Mandalas', svg: mandalaSvg(12, 3) },
    { id: 2, title: 'Sun Lotus', cat: 'Mandalas', svg: mandalaSvg(8, 3) },
    { id: 3, title: 'Cute Cat', cat: 'Animals', svg: `
      <polygon data-region points="110,160 135,70 185,130" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <polygon data-region points="290,160 265,70 215,130" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <circle data-region cx="200" cy="210" r="95" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <ellipse data-region cx="165" cy="195" rx="18" ry="22" fill="#fff" stroke="#111827" stroke-width="2"/>
      <ellipse data-region cx="235" cy="195" rx="18" ry="22" fill="#fff" stroke="#111827" stroke-width="2"/>
      <polygon data-region points="200,220 184,238 216,238" fill="#fff" stroke="#111827" stroke-width="2"/>
      <ellipse data-region cx="200" cy="340" rx="68" ry="48" fill="#fff" stroke="#111827" stroke-width="2.5"/>` },
    { id: 4, title: 'Butterfly', cat: 'Animals', svg: `
      <ellipse data-region cx="135" cy="150" rx="70" ry="52" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <ellipse data-region cx="265" cy="150" rx="70" ry="52" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <ellipse data-region cx="145" cy="255" rx="52" ry="48" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <ellipse data-region cx="255" cy="255" rx="52" ry="48" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <circle data-region cx="130" cy="150" r="22" fill="#fff" stroke="#111827" stroke-width="2"/>
      <circle data-region cx="270" cy="150" r="22" fill="#fff" stroke="#111827" stroke-width="2"/>
      <rect data-region x="186" y="110" width="28" height="190" rx="14" fill="#fff" stroke="#111827" stroke-width="2.5"/>` },
    { id: 5, title: 'Rocket Ship', cat: 'Space', svg: `
      <rect data-region x="0" y="0" width="400" height="400" fill="#fff" stroke="#111827" stroke-width="2"/>
      <polygon data-region points="200,55 155,145 245,145" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <rect data-region x="155" y="145" width="90" height="145" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <circle data-region cx="200" cy="200" r="24" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <polygon data-region points="155,235 105,305 155,290" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <polygon data-region points="245,235 295,305 245,290" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <polygon data-region points="175,290 225,290 200,360" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <circle data-region cx="75" cy="95" r="28" fill="#fff" stroke="#111827" stroke-width="2"/>
      <circle data-region cx="325" cy="120" r="18" fill="#fff" stroke="#111827" stroke-width="2"/>` },
    { id: 6, title: 'Cozy House', cat: 'Nature', svg: `
      <rect data-region x="0" y="0" width="400" height="290" fill="#fff" stroke="#111827" stroke-width="2"/>
      <rect data-region x="0" y="290" width="400" height="110" fill="#fff" stroke="#111827" stroke-width="2"/>
      <polygon data-region points="85,180 200,75 315,180" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <rect data-region x="105" y="180" width="190" height="135" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <rect data-region x="176" y="235" width="48" height="80" fill="#fff" stroke="#111827" stroke-width="2"/>
      <rect data-region x="122" y="200" width="38" height="38" fill="#fff" stroke="#111827" stroke-width="2"/>
      <rect data-region x="240" y="200" width="38" height="38" fill="#fff" stroke="#111827" stroke-width="2"/>
      <circle data-region cx="330" cy="68" r="32" fill="#fff" stroke="#111827" stroke-width="2"/>` },
    { id: 7, title: 'Sailboat', cat: 'Vehicles', svg: `
      <rect data-region x="0" y="0" width="400" height="250" fill="#fff" stroke="#111827" stroke-width="2"/>
      <rect data-region x="0" y="250" width="400" height="150" fill="#fff" stroke="#111827" stroke-width="2"/>
      <polygon data-region points="195,65 195,220 95,220" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <polygon data-region points="210,95 210,220 295,220" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <polygon data-region points="80,235 320,235 280,295 120,295" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <circle data-region cx="85" cy="70" r="28" fill="#fff" stroke="#111827" stroke-width="2"/>` },
    { id: 8, title: 'Diamond Prism', cat: 'Geometry', svg: `
      <polygon data-region points="200,30 340,140 200,200" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <polygon data-region points="200,30 60,140 200,200" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <polygon data-region points="60,140 200,200 200,370" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <polygon data-region points="340,140 200,200 200,370" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <polygon data-region points="130,140 200,90 270,140 200,200" fill="#fff" stroke="#111827" stroke-width="2.5"/>` },
    { id: 9, title: 'Flower Vase', cat: 'Nature', svg: `
      <circle data-region cx="200" cy="120" r="40" fill="#fff" stroke="#111827" stroke-width="2"/>
      <circle data-region cx="155" cy="155" r="32" fill="#fff" stroke="#111827" stroke-width="2"/>
      <circle data-region cx="245" cy="155" r="32" fill="#fff" stroke="#111827" stroke-width="2"/>
      <circle data-region cx="200" cy="145" r="22" fill="#fff" stroke="#111827" stroke-width="2"/>
      <polygon data-region points="145,230 255,230 235,360 165,360" fill="#fff" stroke="#111827" stroke-width="2.5"/>` },
    { id: 10, title: 'Hex Mosaic', cat: 'Geometry', svg: Array.from({length:9},(_,i)=>{
      const cx = 110 + (i%3)*90, cy = 110 + Math.floor(i/3)*90;
      return `<polygon data-region points="${cx},${cy-42} ${cx+38},${cy-21} ${cx+38},${cy+21} ${cx},${cy+42} ${cx-38},${cy+21} ${cx-38},${cy-21}" fill="#fff" stroke="#111827" stroke-width="2.5"/>`;
    }).join('') },
    { id: 11, title: 'Saturn Rings', cat: 'Space', svg: `
      <rect data-region x="0" y="0" width="400" height="400" fill="#fff" stroke="#111827" stroke-width="2"/>
      <ellipse data-region cx="200" cy="200" rx="150" ry="38" fill="#fff" stroke="#111827" stroke-width="2.5" transform="rotate(-18 200 200)"/>
      <circle data-region cx="200" cy="200" r="76" fill="#fff" stroke="#111827" stroke-width="2.5"/>
      <circle data-region cx="80" cy="80" r="20" fill="#fff" stroke="#111827" stroke-width="2"/>
      <circle data-region cx="320" cy="310" r="26" fill="#fff" stroke="#111827" stroke-width="2"/>` },
    { id: 12, title: 'Star Wheel', cat: 'Mandalas', svg: mandalaSvg(10, 2) }
  ];

  const CATS = ['All', 'Mandalas', 'Animals', 'Space', 'Nature', 'Vehicles', 'Geometry'];
  let activeCat = 'All';
  let activePageId = 1;
  let color = PALETTE[10];
  let tool = 'fill';
  let showNumbers = false;
  let zoom = 1;
  let undoStack = [];
  let redoStack = [];
  let coloredSet = new Set();
  let toastTimer = null;

  function showToast(msg) {
    const el = $('#quToast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  function renderCats() {
    $('#catTabs').innerHTML = CATS.map(c => `<button class="cat-pill ${c===activeCat?'active':''}" data-c="${c}">${c}</button>`).join('');
    document.querySelectorAll('.cat-pill').forEach(b => b.addEventListener('click', () => { activeCat = b.dataset.c; renderCats(); renderThumbs(); }));
  }

  function renderThumbs() {
    const list = activeCat === 'All' ? PAGES : PAGES.filter(p => p.cat === activeCat);
    $('#thumbGrid').innerHTML = list.map(p => `
      <div class="thumb-card ${p.id===activePageId?'active':''}" data-pid="${p.id}">
        <svg viewBox="0 0 400 400">${p.svg}</svg>
        <span>${p.title}</span>
      </div>
    `).join('');
    document.querySelectorAll('.thumb-card').forEach(c => c.addEventListener('click', () => loadPage(+c.dataset.pid)));
    $('#progBadge').textContent = `${coloredSet.size}/${PAGES.length}`;
  }

  function renderPalette() {
    $('#swatchGrid').innerHTML = PALETTE.map((c, i) =>
      `<div class="swatch ${c===color?'active':''}" data-c="${c}" style="background:${c}">${showNumbers ? i + 1 : ''}</div>`
    ).join('');
    document.querySelectorAll('.swatch').forEach(s => s.addEventListener('click', () => {
      color = s.dataset.c; $('#customColor').value = color;
      document.querySelectorAll('.swatch').forEach(x => x.classList.toggle('active', x === s));
    }));
  }

  function loadPage(id) {
    const p = PAGES.find(x => x.id === id) || PAGES[0];
    activePageId = p.id;
    undoStack = []; redoStack = [];
    $('#pageTitle').textContent = p.title;
    const svg = $('#coloringSvg');
    svg.innerHTML = p.svg;
    bindRegions();
    renderThumbs();
    if (showNumbers) overlayNumbers();
  }

  function snapshot() {
    const fills = Array.from(document.querySelectorAll('#coloringSvg [data-region]')).map(el => el.getAttribute('fill'));
    undoStack.push(fills);
    if (undoStack.length > 30) undoStack.shift();
    redoStack = [];
  }
  function applyFills(fills) {
    document.querySelectorAll('#coloringSvg [data-region]').forEach((el, i) => { if (fills[i]) el.setAttribute('fill', fills[i]); });
  }

  function overlayNumbers() {
    document.querySelectorAll('#coloringSvg .cbn-label').forEach(n => n.remove());
    if (!showNumbers) return;
    const svg = $('#coloringSvg');
    svg.querySelectorAll('[data-region]').forEach((el, idx) => {
      const bb = el.getBBox();
      const txt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      txt.setAttribute('class', 'cbn-label');
      txt.setAttribute('x', bb.x + bb.width / 2);
      txt.setAttribute('y', bb.y + bb.height / 2 + 4);
      txt.setAttribute('text-anchor', 'middle');
      txt.setAttribute('font-size', '12');
      txt.setAttribute('font-family', 'JetBrains Mono, monospace');
      txt.setAttribute('fill', '#64748b');
      txt.setAttribute('pointer-events', 'none');
      txt.textContent = (idx % PALETTE.length) + 1;
      svg.appendChild(txt);
    });
  }

  function bindRegions() {
    document.querySelectorAll('#coloringSvg [data-region]').forEach(el => {
      el.addEventListener('click', () => {
        if (tool === 'pick') {
          color = el.getAttribute('fill') || '#ffffff';
          $('#customColor').value = color; renderPalette();
          tool = 'fill'; setActiveTool('#toolFill');
          showToast(`Picked ${color}`); return;
        }
        snapshot();
        el.setAttribute('fill', tool === 'erase' ? '#ffffff' : color);
        if (tool === 'fill') { coloredSet.add(activePageId); $('#progBadge').textContent = `${coloredSet.size}/${PAGES.length}`; }
      });
    });
  }

  function setActiveTool(sel) {
    ['#toolFill', '#toolErase', '#toolPick'].forEach(id => $(id).classList.toggle('active', id === sel));
  }

  $('#toolFill').addEventListener('click', () => { tool = 'fill'; setActiveTool('#toolFill'); });
  $('#toolErase').addEventListener('click', () => { tool = 'erase'; setActiveTool('#toolErase'); });
  $('#toolPick').addEventListener('click', () => { tool = 'pick'; setActiveTool('#toolPick'); });
  $('#toolNumbers').addEventListener('click', () => {
    showNumbers = !showNumbers;
    $('#toolNumbers').classList.toggle('active', showNumbers);
    renderPalette(); overlayNumbers();
  });
  $('#customColor').addEventListener('input', e => { color = e.target.value; });
  $('#undoBtn').addEventListener('click', () => {
    if (!undoStack.length) return;
    redoStack.push(Array.from(document.querySelectorAll('#coloringSvg [data-region]')).map(el => el.getAttribute('fill')));
    applyFills(undoStack.pop());
  });
  $('#redoBtn').addEventListener('click', () => {
    if (!redoStack.length) return;
    undoStack.push(Array.from(document.querySelectorAll('#coloringSvg [data-region]')).map(el => el.getAttribute('fill')));
    applyFills(redoStack.pop());
  });
  $('#resetPageBtn').addEventListener('click', () => { loadPage(activePageId); showToast('Page reset'); });
  $('#printPdfBtn').addEventListener('click', () => window.print());
  $('#exportPngBtn').addEventListener('click', () => {
    const svgData = new XMLSerializer().serializeToString($('#coloringSvg'));
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = 1000; c.height = 1000;
      const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, 1000, 1000); cx.drawImage(img, 0, 0, 1000, 1000);
      c.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `coloring-${activePageId}.png`; a.click(); showToast('Exported PNG'); });
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgData);
  });

  function setZoom(z) { zoom = Math.max(0.6, Math.min(2.6, z)); $('#svgWrap').style.transform = `scale(${zoom})`; $('#zoomLbl').textContent = `${Math.round(zoom * 100)}%`; }
  $('#zoomInBtn').addEventListener('click', () => setZoom(zoom + 0.2));
  $('#zoomOutBtn').addEventListener('click', () => setZoom(zoom - 0.2));
  $('#zoomFitBtn').addEventListener('click', () => setZoom(1));
  $('#canvasStage').addEventListener('wheel', e => { e.preventDefault(); setZoom(zoom + (e.deltaY > 0 ? -0.1 : 0.1)); }, { passive: false });
  document.addEventListener('keydown', e => { if (e.key.toLowerCase() === 'i') { tool = 'pick'; setActiveTool('#toolPick'); } });

  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));

  renderCats();
  renderPalette();
  loadPage(1);
})();
