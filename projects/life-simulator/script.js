(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const canvas = $('#lifeCanvas');
  const ctx = canvas.getContext('2d');

  const CELL = 10;
  let cols = 120, rows = 80;
  let cur = new Uint8Array(cols * rows);
  let nxt = new Uint8Array(cols * rows);
  let gen = 0, running = true, genPerSec = 18, wrap = true, ruleKey = 'conway';
  let activePattern = null, rotTurns = 0, hoverCell = null, toastTimer = null;

  const RULES = {
    conway:   { b: [3], s: [2, 3] },
    highlife: { b: [3, 6], s: [2, 3] },
    seeds:    { b: [2], s: [] },
    daynight: { b: [3, 6, 7, 8], s: [3, 4, 6, 7, 8] }
  };

  const PATTERNS = [
    { name: 'Glider', desc: 'Spaceship', pts: [[1,0],[2,1],[0,2],[1,2],[2,2]] },
    { name: 'LWSS', desc: 'Lightweight Ship', pts: [[1,0],[4,0],[0,1],[0,2],[4,2],[0,3],[1,3],[2,3],[3,3]] },
    { name: 'R-Pentomino', desc: 'Chaotic Methuselah', pts: [[1,0],[2,0],[0,1],[1,1],[1,2]] },
    { name: 'Acorn', desc: '5206-gen growth', pts: [[1,0],[3,1],[0,2],[1,2],[4,2],[5,2],[6,2]] },
    { name: 'Pulsar', desc: 'Period-3 Oscillator', pts: [[2,0],[3,0],[4,0],[8,0],[9,0],[10,0],[0,2],[5,2],[7,2],[12,2],[0,3],[5,3],[7,3],[12,3],[0,4],[5,4],[7,4],[12,4],[2,5],[3,5],[4,5],[8,5],[9,5],[10,5]] },
    { name: 'Pentadecathlon', desc: 'Period-15', pts: [[1,0],[1,1],[0,2],[2,2],[1,3],[1,4],[1,5],[1,6],[0,7],[2,7],[1,8],[1,9]] },
    { name: 'Gosper Gun', desc: 'Infinite Gliders', pts: [[24,0],[22,1],[24,1],[12,2],[13,2],[20,2],[21,2],[34,2],[35,2],[11,3],[15,3],[20,3],[21,3],[34,3],[35,3],[0,4],[1,4],[10,4],[16,4],[20,4],[21,4],[0,5],[1,5],[10,5],[14,5],[16,5],[17,5],[22,5],[24,5],[10,6],[16,6],[24,6],[11,7],[15,7],[12,8],[13,8]] }
  ];

  function showToast(msg) {
    const el = $('#quToast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    cols = Math.max(40, Math.floor(canvas.width / CELL));
    rows = Math.max(30, Math.floor(canvas.height / CELL));
    cur = new Uint8Array(cols * rows);
    nxt = new Uint8Array(cols * rows);
    randomize(0.2);
  }

  function randomize(prob = 0.22) {
    gen = 0;
    for (let i = 0; i < cur.length; i++) cur[i] = Math.random() < prob ? 1 : 0;
  }

  function step() {
    const rule = RULES[ruleKey];
    let pop = 0;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            let nx = x + dx, ny = y + dy;
            if (wrap) { nx = (nx + cols) % cols; ny = (ny + rows) % rows; }
            else if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
            if (cur[ny * cols + nx] > 0) n++;
          }
        }
        const idx = y * cols + x;
        const alive = cur[idx] > 0;
        if (alive && rule.s.includes(n)) { nxt[idx] = Math.min(255, cur[idx] + 1); pop++; }
        else if (!alive && rule.b.includes(n)) { nxt[idx] = 1; pop++; }
        else nxt[idx] = 0;
      }
    }
    const tmp = cur; cur = nxt; nxt = tmp;
    gen++;
    $('#genVal').textContent = gen;
    $('#popVal').textContent = pop;
  }

  function rotatedPts(pts, turns) {
    let out = pts.map(([x, y]) => [x, y]);
    for (let t = 0; t < turns % 4; t++) out = out.map(([x, y]) => [-y, x]);
    const minX = Math.min(...out.map(p => p[0])), minY = Math.min(...out.map(p => p[1]));
    return out.map(([x, y]) => [x - minX, y - minY]);
  }

  function draw() {
    ctx.fillStyle = '#070910';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const age = cur[y * cols + x];
        if (!age) continue;
        ctx.fillStyle = age < 3 ? '#22d3ee' : age < 12 ? '#10b981' : '#a855f7';
        ctx.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2);
      }
    }

    // Ghost stamp preview
    if (activePattern && hoverCell) {
      const pts = rotatedPts(activePattern.pts, rotTurns);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.45)';
      pts.forEach(([dx, dy]) => {
        const px = (hoverCell.x + dx) * CELL, py = (hoverCell.y + dy) * CELL;
        ctx.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
      });
    }
  }

  function renderPatternLibrary() {
    const list = $('#patternList');
    list.innerHTML = '';
    PATTERNS.forEach((p, idx) => {
      const card = document.createElement('div');
      card.className = 'pat-card';
      const thumb = document.createElement('canvas');
      thumb.width = 42; thumb.height = 42;
      const tctx = thumb.getContext('2d');
      const maxX = Math.max(...p.pts.map(a => a[0])) + 1;
      const maxY = Math.max(...p.pts.map(a => a[1])) + 1;
      const sc = Math.min(34 / maxX, 34 / maxY);
      tctx.fillStyle = '#22d3ee';
      p.pts.forEach(([x, y]) => tctx.fillRect(4 + x * sc, 4 + y * sc, Math.max(2, sc - 0.5), Math.max(2, sc - 0.5)));
      card.innerHTML = `<div><strong>${p.name}</strong><small>${p.desc}</small></div>`;
      card.prepend(thumb);
      card.addEventListener('click', () => {
        activePattern = p; rotTurns = 0;
        document.querySelectorAll('.pat-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        showToast(`Selected ${p.name} — click grid to stamp`);
      });
      list.appendChild(card);
    });
  }

  // Interaction
  let painting = false;
  canvas.addEventListener('pointermove', e => {
    hoverCell = { x: Math.floor(e.clientX / CELL), y: Math.floor(e.clientY / CELL) };
    if (painting && !activePattern) {
      const i = hoverCell.y * cols + hoverCell.x;
      if (i >= 0 && i < cur.length) cur[i] = 1;
    }
  });
  canvas.addEventListener('pointerdown', e => {
    const gx = Math.floor(e.clientX / CELL), gy = Math.floor(e.clientY / CELL);
    if (activePattern) {
      rotatedPts(activePattern.pts, rotTurns).forEach(([dx, dy]) => {
        const nx = (gx + dx + cols) % cols, ny = (gy + dy + rows) % rows;
        cur[ny * cols + nx] = 1;
      });
      showToast(`Stamped ${activePattern.name}`);
      return;
    }
    painting = true;
    if (gx >= 0 && gx < cols && gy >= 0 && gy < rows) cur[gy * cols + gx] = 1;
  });
  window.addEventListener('pointerup', () => { painting = false; });
  window.addEventListener('keydown', e => { if (e.key.toLowerCase() === 'r') rotTurns = (rotTurns + 1) % 4; });

  // Export RLE
  $('#exportRleBtn').addEventListener('click', () => {
    let rle = `x = ${cols}, y = ${rows}, rule = B3/S23\n`;
    const rowsStr = [];
    for (let y = 0; y < rows; y++) {
      let s = '';
      for (let x = 0; x < cols; x++) s += cur[y * cols + x] > 0 ? 'o' : 'b';
      rowsStr.push(s.replace(/b+$/, ''));
    }
    rle += rowsStr.join('$').replace(/\$+$/, '') + '!';
    navigator.clipboard.writeText(rle).then(() => showToast('Copied RLE pattern to clipboard!'));
  });

  $('#playBtn').addEventListener('click', () => { running = !running; $('#playBtn').textContent = running ? 'Pause' : 'Play'; });
  $('#stepBtn').addEventListener('click', () => { step(); draw(); });
  $('#randBtn').addEventListener('click', () => { randomize(0.22); draw(); });
  $('#clearBtn').addEventListener('click', () => { cur.fill(0); gen = 0; $('#genVal').textContent = '0'; $('#popVal').textContent = '0'; draw(); });
  $('#speedRange').addEventListener('input', e => { genPerSec = +e.target.value; $('#speedLbl').textContent = genPerSec; });
  $('#ruleSel').addEventListener('change', e => { ruleKey = e.target.value; });
  $('#chkWrap').addEventListener('change', e => { wrap = e.target.checked; });
  $('#cancelStampBtn').addEventListener('click', () => { activePattern = null; document.querySelectorAll('.pat-card').forEach(c => c.classList.remove('active')); });
  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));
  window.addEventListener('resize', resize);

  let last = performance.now(), acc = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (running) {
      acc += dt;
      const interval = 1 / genPerSec;
      while (acc >= interval) { step(); acc -= interval; }
    }
    draw();
  }

  resize();
  renderPatternLibrary();
  requestAnimationFrame(loop);
})();
