(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const canvas = $('#cityCanvas');
  const ctx = canvas.getContext('2d');

  const COLS = 24, ROWS = 16;
  let grid = [];
  let occupancy = [];
  let agents = [];
  let brush = 'road';
  let isoMode = true;
  let paused = false;
  let showHeatmap = true;
  let showFrontier = false;
  let algo = 'astar';
  let simSpeed = 1;
  let clockMin = 15 * 60; // 15:00
  let pathsSolved = 0;
  let arrivals = [];
  let commuteSamples = [];
  let lastFrontier = [];
  let selectedAgentId = null;
  let toastTimer = null;

  function showToast(msg) {
    const el = $('#quToast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  function isDrivable(t) { return t === 'road' || t === 'highway'; }

  function buildStarterCity() {
    grid = Array.from({ length: ROWS }, () => Array(COLS).fill('empty'));
    occupancy = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    agents = [];
    selectedAgentId = null;
    $('#agentCard').classList.remove('open');

    // Horizontal arteries & highway
    for (let x = 1; x < COLS - 1; x++) {
      grid[3][x] = 'road';
      grid[8][x] = 'highway';
      grid[13][x] = 'road';
    }
    // Vertical avenues
    for (let y = 1; y < ROWS - 1; y++) {
      grid[y][4] = 'road';
      grid[y][11] = 'highway';
      grid[y][18] = 'road';
      grid[y][22] = 'road';
    }
    // Zoning blocks
    for (let y = 1; y < ROWS - 1; y++) {
      for (let x = 1; x < COLS - 1; x++) {
        if (grid[y][x] !== 'empty') continue;
        if (x < 9) grid[y][x] = (x + y) % 5 === 0 ? 'park' : 'res';
        else if (x < 17) grid[y][x] = (x + y) % 6 === 0 ? 'park' : 'com';
        else grid[y][x] = y > 9 ? 'ind' : 'com';
      }
    }
    spawnAgents(48);
    showToast('Living 24×16 starter city active (48 commuters)');
  }

  function getAdjacentRoad(x, y) {
    const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
    for (const [dx, dy] of dirs) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS && isDrivable(grid[ny][nx])) return { x: nx, y: ny };
    }
    return null;
  }

  function findPath(sx, sy, gx, gy) {
    const key = (x, y) => y * COLS + x;
    const open = [{ x: sx, y: sy, g: 0, f: Math.abs(gx - sx) + Math.abs(gy - sy) }];
    const came = new Map();
    const gScore = new Map([[key(sx, sy), 0]]);
    const closed = new Set();
    const explored = [];

    while (open.length) {
      let bestI = 0;
      for (let i = 1; i < open.length; i++) if (open[i].f < open[bestI].f) bestI = i;
      const cur = open.splice(bestI, 1)[0];
      const ck = key(cur.x, cur.y);
      if (closed.has(ck)) continue;
      closed.add(ck);
      explored.push([cur.x, cur.y]);

      if (cur.x === gx && cur.y === gy) {
        pathsSolved++;
        lastFrontier = explored;
        const path = [];
        let k = ck;
        while (k !== undefined) {
          path.push({ x: k % COLS, y: Math.floor(k / COLS) });
          k = came.get(k);
        }
        return path.reverse();
      }

      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx = cur.x + dx, ny = cur.y + dy;
        if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
        if (!isDrivable(grid[ny][nx])) continue;
        const nk = key(nx, ny);
        if (closed.has(nk)) continue;
        const baseCost = grid[ny][nx] === 'highway' ? 0.65 : 1.0;
        const stepCost = baseCost * (1 + occupancy[ny][nx] * 2.5);
        const ng = cur.g + stepCost;
        if (ng < (gScore.get(nk) ?? Infinity)) {
          gScore.set(nk, ng);
          came.set(nk, ck);
          const h = algo === 'astar' ? (Math.abs(gx - nx) + Math.abs(gy - ny)) * 0.65 : 0;
          open.push({ x: nx, y: ny, g: ng, f: ng + h });
        }
      }
    }
    return null;
  }

  function spawnAgents(count) {
    const resRoads = [], comRoads = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x] === 'res') { const r = getAdjacentRoad(x, y); if (r) resRoads.push(r); }
        if (grid[y][x] === 'com' || grid[y][x] === 'ind') { const r = getAdjacentRoad(x, y); if (r) comRoads.push(r); }
      }
    }
    if (!resRoads.length || !comRoads.length) return;
    const palette = ['#38bdf8', '#a78bfa', '#f472b6', '#34d399', '#fbbf24'];
    for (let i = 0; i < count; i++) {
      const s = resRoads[Math.floor(Math.random() * resRoads.length)];
      const g = comRoads[Math.floor(Math.random() * comRoads.length)];
      const path = findPath(s.x, s.y, g.x, g.y);
      if (path && path.length > 1) {
        agents.push({
          id: i + 1, x: s.x, y: s.y, path, idx: 0, prog: Math.random(),
          color: palette[i % palette.length], startTs: performance.now(),
          goal: g, speed: 1.8 + Math.random() * 0.9
        });
      }
    }
  }

  function toScreen(gx, gy) {
    const w = canvas.width, h = canvas.height;
    if (!isoMode) {
      const cw = Math.min(w / COLS, h / ROWS) * 0.92;
      const ox = (w - cw * COLS) / 2, oy = (h - cw * ROWS) / 2;
      return { sx: ox + (gx + 0.5) * cw, sy: oy + (gy + 0.5) * cw, cw };
    }
    const tw = Math.min(w / (COLS + ROWS) * 1.55, 42);
    const th = tw * 0.52;
    const ox = w * 0.5;
    const oy = h * 0.14;
    return {
      sx: ox + (gx - gy) * (tw / 2),
      sy: oy + (gx + gy) * (th / 2),
      tw, th
    };
  }

  function fromScreen(mx, my) {
    if (!isoMode) {
      const cw = Math.min(canvas.width / COLS, canvas.height / ROWS) * 0.92;
      const ox = (canvas.width - cw * COLS) / 2, oy = (canvas.height - cw * ROWS) / 2;
      return { gx: Math.floor((mx - ox) / cw), gy: Math.floor((my - oy) / cw) };
    }
    const tw = Math.min(canvas.width / (COLS + ROWS) * 1.55, 42);
    const th = tw * 0.52;
    const dx = mx - canvas.width * 0.5;
    const dy = my - canvas.height * 0.14;
    const gx = Math.floor((dx / (tw / 2) + dy / (th / 2)) / 2);
    const gy = Math.floor((dy / (th / 2) - dx / (tw / 2)) / 2);
    return { gx, gy };
  }

  function drawIsoTile(sx, sy, tw, th, fill, stroke = 'rgba(255,255,255,0.05)') {
    ctx.beginPath();
    ctx.moveTo(sx, sy - th / 2);
    ctx.lineTo(sx + tw / 2, sy);
    ctx.lineTo(sx, sy + th / 2);
    ctx.lineTo(sx - tw / 2, sy);
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = stroke; ctx.lineWidth = 0.8; ctx.stroke();
  }

  function drawIsoBox(sx, sy, tw, th, hPx, topCol, leftCol, rightCol, night) {
    const hw = tw * 0.38, hh = th * 0.38;
    // Left face
    ctx.beginPath();
    ctx.moveTo(sx - hw, sy); ctx.lineTo(sx, sy + hh);
    ctx.lineTo(sx, sy + hh - hPx); ctx.lineTo(sx - hw, sy - hPx);
    ctx.closePath(); ctx.fillStyle = leftCol; ctx.fill();
    // Right face
    ctx.beginPath();
    ctx.moveTo(sx + hw, sy); ctx.lineTo(sx, sy + hh);
    ctx.lineTo(sx, sy + hh - hPx); ctx.lineTo(sx + hw, sy - hPx);
    ctx.closePath(); ctx.fillStyle = rightCol; ctx.fill();
    // Top face
    ctx.beginPath();
    ctx.moveTo(sx, sy - hh - hPx); ctx.lineTo(sx + hw, sy - hPx);
    ctx.lineTo(sx, sy + hh - hPx); ctx.lineTo(sx - hw, sy - hPx);
    ctx.closePath(); ctx.fillStyle = topCol; ctx.fill();

    // Glowing windows at night
    if (night && hPx > 14) {
      ctx.fillStyle = 'rgba(253, 224, 71, 0.78)';
      for (let wy = 5; wy < hPx - 4; wy += 7) {
        ctx.fillRect(sx - hw * 0.6, sy - wy, 3, 3);
        ctx.fillRect(sx + hw * 0.3, sy - wy, 3, 3);
      }
    }
  }

  let lastTs = performance.now(), fpsFrames = 0, fpsLast = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    fpsFrames++;
    if (now - fpsLast > 500) {
      $('#hudFps').textContent = Math.round(fpsFrames * 1000 / (now - fpsLast));
      fpsFrames = 0; fpsLast = now;
    }

    if (!paused) {
      clockMin = (clockMin + dt * simSpeed * 12) % (24 * 60);
      occupancy.forEach(row => row.fill(0));
      agents.forEach(a => {
        const cur = a.path[a.idx];
        if (cur) occupancy[cur.y][cur.x]++;
      });

      const lightGreenH = Math.floor(clockMin / 8) % 2 === 0;
      agents.forEach(a => {
        const cur = a.path[a.idx];
        const nxt = a.path[a.idx + 1];
        if (!nxt) {
          arrivals.push(now);
          commuteSamples.push((now - a.startTs) / 1000);
          if (commuteSamples.length > 40) commuteSamples.shift();
          // Reverse trip
          const start = a.path[a.path.length - 1];
          const dest = a.path[0];
          const p = findPath(start.x, start.y, dest.x, dest.y);
          if (p && p.length > 1) { a.path = p; a.idx = 0; a.prog = 0; a.startTs = now; a.goal = dest; }
          return;
        }
        const occ = occupancy[nxt.y][nxt.x];
        const speedMul = (grid[cur.y][cur.x] === 'highway' ? 1.5 : 1.0) / (1 + occ * 0.6);
        const horiz = nxt.x !== cur.x;
        const atIntersection = (cur.x === 4 || cur.x === 11 || cur.x === 18) && (cur.y === 3 || cur.y === 8 || cur.y === 13);
        const redLight = atIntersection && ((horiz && !lightGreenH) || (!horiz && lightGreenH));
        if (!redLight) {
          a.prog += dt * simSpeed * a.speed * speedMul;
          if (a.prog >= 1) { a.prog = 0; a.idx++; a.x = nxt.x; a.y = nxt.y; }
        }
      });
    }

    const hr = Math.floor(clockMin / 60);
    const mn = Math.floor(clockMin % 60);
    const night = hr >= 18 || hr < 6;
    $('#clockOverlay').textContent = `Time: ${String(hr).padStart(2,'0')}:${String(mn).padStart(2,'0')} · ${night ? 'NIGHT' : 'DAY'}`;

    // Render scene
    ctx.fillStyle = night ? '#05070e' : '#0b101d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    let congestedCells = 0, roadCells = 0, closures = 0;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const t = grid[y][x];
        const pos = toScreen(x, y);
        if (t === 'closed') closures++;
        if (isDrivable(t)) {
          roadCells++;
          if (occupancy[y][x] >= 2) congestedCells++;
        }

        let tileCol = night ? '#0e1422' : '#131b2c';
        if (t === 'road') tileCol = '#273044';
        else if (t === 'highway') tileCol = '#334155';
        else if (t === 'park') tileCol = night ? '#0f3626' : '#155e3d';
        else if (t === 'closed') tileCol = '#7f1d1d';

        if (showHeatmap && isDrivable(t) && occupancy[y][x] > 0) {
          const occ = occupancy[y][x];
          tileCol = occ >= 3 ? '#dc2626' : occ === 2 ? '#d97706' : '#059669';
        }

        if (isoMode) {
          drawIsoTile(pos.sx, pos.sy, pos.tw, pos.th, tileCol);
          if (t === 'res') drawIsoBox(pos.sx, pos.sy, pos.tw, pos.th, 14, '#38bdf8', '#0284c7', '#0369a1', night);
          else if (t === 'com') drawIsoBox(pos.sx, pos.sy, pos.tw, pos.th, 28, '#a78bfa', '#7c3aed', '#5b21b6', night);
          else if (t === 'ind') drawIsoBox(pos.sx, pos.sy, pos.tw, pos.th, 18, '#fbbf24', '#d97706', '#92400e', night);
        } else {
          ctx.fillStyle = tileCol;
          ctx.fillRect(pos.sx - pos.cw/2 + 1, pos.sy - pos.cw/2 + 1, pos.cw - 2, pos.cw - 2);
          if (t === 'res' || t === 'com' || t === 'ind') {
            ctx.fillStyle = t === 'res' ? '#0ea5e9' : t === 'com' ? '#8b5cf6' : '#f59e0b';
            ctx.fillRect(pos.sx - pos.cw*0.32, pos.sy - pos.cw*0.32, pos.cw*0.64, pos.cw*0.64);
          }
        }
      }
    }

    // Live Search Frontier overlay
    if (showFrontier && lastFrontier.length) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      lastFrontier.forEach(([fx, fy]) => {
        const p = toScreen(fx, fy);
        ctx.beginPath(); ctx.arc(p.sx, p.sy, 4, 0, Math.PI * 2); ctx.fill();
      });
    }

    // Highlight selected agent path
    const sel = agents.find(a => a.id === selectedAgentId);
    if (sel) {
      ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 3;
      ctx.beginPath();
      sel.path.forEach((pt, i) => {
        const p = toScreen(pt.x, pt.y);
        i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy);
      });
      ctx.stroke();
      const remSteps = Math.max(0, sel.path.length - 1 - sel.idx);
      $('#agentCard').innerHTML = `
        <strong style="color:#22d3ee">VEHICLE #${sel.id}</strong>
        <div>Pos: (${sel.x}, ${sel.y}) → Dest: (${sel.goal.x}, ${sel.goal.y})</div>
        <div>Remaining Hops: ${remSteps} · Est. ETA: ${(remSteps / sel.speed).toFixed(1)}s</div>
      `;
    }

    // Render Vehicles + Headlight Cones at night
    agents.forEach(a => {
      const c = a.path[a.idx], n = a.path[a.idx + 1] || c;
      const gx = c.x + (n.x - c.x) * a.prog;
      const gy = c.y + (n.y - c.y) * a.prog;
      const p = toScreen(gx, gy);
      a._sx = p.sx; a._sy = p.sy;

      if (night) {
        const pn = toScreen(n.x, n.y);
        const ang = Math.atan2(pn.sy - p.sy, pn.sx - p.sx);
        ctx.save(); ctx.translate(p.sx, p.sy); ctx.rotate(ang);
        ctx.fillStyle = 'rgba(254, 240, 138, 0.28)';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(22, -6); ctx.lineTo(22, 6); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = a.id === selectedAgentId ? '#ffffff' : a.color;
      ctx.beginPath(); ctx.arc(p.sx, p.sy, a.id === selectedAgentId ? 5.5 : 3.8, 0, Math.PI * 2); ctx.fill();
    });

    // Update HUD metrics
    arrivals = arrivals.filter(t => now - t < 60000);
    $('#hudAgents').textContent = agents.length;
    $('#hudCongest').textContent = `${roadCells ? Math.round((congestedCells / roadCells) * 100) : 0}%`;
    $('#hudThru').textContent = `${arrivals.length}/m`;
    $('#anPaths').textContent = pathsSolved;
    $('#anClosures').textContent = closures;
    const avgC = commuteSamples.length ? commuteSamples.reduce((s,v)=>s+v,0) / commuteSamples.length : 0;
    $('#anCommute').textContent = `${avgC.toFixed(1)}s`;
  }

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
  }
  window.addEventListener('resize', resize);
  resize();

  // Painting & Agent Click Inspection
  let painting = false;
  function paintAt(e) {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    // Check agent click first
    const hitAgent = agents.find(a => Math.hypot((a._sx || 0) - mx, (a._sy || 0) - my) < 10);
    if (hitAgent && !painting) {
      selectedAgentId = hitAgent.id;
      $('#agentCard').classList.add('open');
      return;
    }
    const { gx, gy } = fromScreen(mx, my);
    if (gx >= 0 && gx < COLS && gy >= 0 && gy < ROWS) {
      grid[gy][gx] = brush;
    }
  }
  canvas.addEventListener('pointerdown', e => { paintAt(e); painting = true; });
  canvas.addEventListener('pointermove', e => { if (painting) paintAt(e); });
  window.addEventListener('pointerup', () => { painting = false; });

  // Wiring
  document.querySelectorAll('[data-brush]').forEach(b => b.addEventListener('click', () => {
    brush = b.dataset.brush;
    document.querySelectorAll('[data-brush]').forEach(x => x.classList.toggle('active', x === b));
  }));
  $('#pauseBtn').addEventListener('click', () => { paused = !paused; $('#pauseBtn').textContent = paused ? 'Resume' : 'Pause'; });
  $('#clearBtn').addEventListener('click', () => { grid = Array.from({ length: ROWS }, () => Array(COLS).fill('empty')); agents = []; showToast('City cleared'); });
  $('#demoBtn').addEventListener('click', buildStarterCity);
  $('#camBtn').addEventListener('click', () => { isoMode = !isoMode; $('#camBtn').textContent = `Camera: ${isoMode ? '2.5D Isometric' : 'Top-Down 2D'}`; });
  $('#algoSel').addEventListener('change', e => { algo = e.target.value; showToast(`Switched to ${algo.toUpperCase()}`); });
  $('#chkHeat').addEventListener('change', e => { showHeatmap = e.target.checked; });
  $('#chkFrontier').addEventListener('change', e => { showFrontier = e.target.checked; });
  $('#speedSlider').addEventListener('input', e => { simSpeed = parseFloat(e.target.value); $('#speedLbl').textContent = `${simSpeed}x`; });
  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));

  buildStarterCity();
  requestAnimationFrame(loop);
})();
