(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const canvas = $('#physCanvas');
  const ctx = canvas.getContext('2d');
  const eCanvas = $('#energyCanvas');
  const ectx = eCanvas.getContext('2d');

  const MATS = {
    wood:   { density: 0.6, rest: 0.35, fric: 0.5,  col: '#b45309', hi: '#f59e0b' },
    metal:  { density: 2.5, rest: 0.25, fric: 0.3,  col: '#64748b', hi: '#e2e8f0' },
    rubber: { density: 0.9, rest: 0.92, fric: 0.8,  col: '#8b5cf6', hi: '#c4b5fd' },
    ice:    { density: 0.8, rest: 0.12, fric: 0.02, col: '#06b6d4', hi: '#a5f3fc' }
  };

  let bodies = [];
  let sparks = [];
  let energyHist = { ke: [], pe: [], tot: [] };
  let gravity = 9.81;
  let running = true;
  let tool = 'sling';
  let showTrails = true;
  let windOn = false;
  let muted = false;
  let dragStart = null, dragCur = null;
  let toastTimer = null;
  let audioCtx = null;

  function showToast(msg) {
    const el = $('#quToast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  function impactSound(imp) {
    if (muted || imp < 40) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!audioCtx) audioCtx = new AC();
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = Math.min(480, 90 + imp * 0.6);
      g.gain.setValueAtTime(Math.min(0.08, imp / 2500), audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.09);
      osc.connect(g); g.connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + 0.09);
    } catch {}
  }

  function emitSparks(x, y, col, n = 6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 140;
      sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.35, col });
    }
  }

  function spawnBody(x, y, r, matKey, vx = 0, vy = 0, pinned = false) {
    const m = MATS[matKey] || MATS.rubber;
    bodies.push({ x, y, vx, vy, r, mat: matKey, mass: m.density * r * r * 0.01, rest: m.rest, fric: m.fric, pinned, trail: [] });
  }

  function loadStackDemo() {
    bodies = []; energyHist = { ke: [], pe: [], tot: [] };
    const cx = canvas.width / 2, floor = canvas.height - 22;
    const mats = ['wood', 'metal', 'rubber', 'ice'];
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4 - row; col++) {
        const x = cx - ((4 - row - 1) * 26) + col * 52;
        const y = floor - 24 - row * 48;
        spawnBody(x, y, 22, mats[(row + col) % 4]);
      }
    }
    // Launch a rubber striker ball
    spawnBody(cx - 260, floor - 140, 24, 'metal', 340, -60);
    showToast('Loaded Interactive Block Stack');
  }

  function loadCradleDemo() {
    bodies = []; energyHist = { ke: [], pe: [], tot: [] };
    const cx = canvas.width / 2, floor = canvas.height - 22;
    for (let i = 0; i < 5; i++) {
      spawnBody(cx - 96 + i * 48, floor - 120, 23, 'metal', i === 0 ? -180 : 0);
    }
    showToast('Loaded Newton’s Cradle Balls');
  }

  function loadDropDemo() {
    bodies = []; energyHist = { ke: [], pe: [], tot: [] };
    const cx = canvas.width / 2;
    ['wood', 'metal', 'rubber', 'ice'].forEach((m, i) => {
      spawnBody(cx - 135 + i * 90, 90, 24, m, 0, 0);
    });
    showToast('Comparing Wood, Metal, Rubber & Ice');
  }

  function drawMaterial(b) {
    const m = MATS[b.mat];
    ctx.save();
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    if (b.mat === 'metal') {
      const g = ctx.createLinearGradient(b.x - b.r, b.y - b.r, b.x + b.r, b.y + b.r);
      g.addColorStop(0, '#e2e8f0'); g.addColorStop(0.5, '#64748b'); g.addColorStop(1, '#1e293b');
      ctx.fillStyle = g;
    } else if (b.mat === 'rubber') {
      const g = ctx.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.3, 2, b.x, b.y, b.r);
      g.addColorStop(0, '#c4b5fd'); g.addColorStop(1, '#6d28d9');
      ctx.fillStyle = g;
    } else if (b.mat === 'ice') {
      ctx.fillStyle = 'rgba(34, 211, 238, 0.72)';
    } else {
      ctx.fillStyle = '#b45309';
    }
    ctx.fill();
    ctx.strokeStyle = m.hi; ctx.lineWidth = 1.6; ctx.stroke();
    if (b.mat === 'wood') {
      ctx.strokeStyle = 'rgba(69,26,3,0.45)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(b.x - b.r * 0.6, b.y - 4); ctx.lineTo(b.x + b.r * 0.6, b.y - 4);
      ctx.moveTo(b.x - b.r * 0.7, b.y + 5); ctx.lineTo(b.x + b.r * 0.7, b.y + 5); ctx.stroke();
    }
    ctx.restore();
  }

  function stepPhysics(dt) {
    const W = canvas.width, H = canvas.height;
    const gPx = gravity * 55;
    bodies.forEach(b => {
      if (b.pinned) return;
      b.vy += gPx * dt;
      if (windOn) b.vx += 120 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.y + b.r > H - 4) {
        if (Math.abs(b.vy) > 65) { emitSparks(b.x, H - 4, MATS[b.mat].hi, 4); impactSound(Math.abs(b.vy)); }
        b.y = H - 4 - b.r;
        b.vy = -b.vy * b.rest;
        b.vx *= (1 - b.fric * 0.08);
      }
      if (b.x - b.r < 4) { b.x = 4 + b.r; b.vx = Math.abs(b.vx) * b.rest; }
      if (b.x + b.r > W - 4) { b.x = W - 4 - b.r; b.vx = -Math.abs(b.vx) * b.rest; }

      if (showTrails) {
        b.trail.push([b.x, b.y]);
        if (b.trail.length > 18) b.trail.shift();
      } else b.trail.length = 0;
    });

    // Pairwise elastic collisions
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.r + b.r;
        if (dist > 0 && dist < minDist) {
          const nx = dx / dist, ny = dy / dist;
          const overlap = minDist - dist;
          const tm = a.mass + b.mass;
          a.x -= nx * overlap * (b.mass / tm);
          a.y -= ny * overlap * (b.mass / tm);
          b.x += nx * overlap * (a.mass / tm);
          b.y += ny * overlap * (a.mass / tm);

          const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
          const vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            const e = Math.min(a.rest, b.rest);
            const imp = -(1 + e) * vn / (1 / a.mass + 1 / b.mass);
            a.vx -= (imp / a.mass) * nx; a.vy -= (imp / a.mass) * ny;
            b.vx += (imp / b.mass) * nx; b.vy += (imp / b.mass) * ny;
            if (Math.abs(vn) > 70) { emitSparks((a.x+b.x)/2, (a.y+b.y)/2, '#fde047', 6); impactSound(Math.abs(vn)); }
          }
        }
      }
    }

    sparks = sparks.filter(s => { s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; return s.life > 0; });
  }

  function renderEnergy() {
    let ke = 0, pe = 0;
    const H = canvas.height;
    bodies.forEach(b => {
      const v2 = b.vx * b.vx + b.vy * b.vy;
      ke += 0.5 * b.mass * v2 * 0.0001;
      pe += b.mass * gravity * Math.max(0, H - b.y - b.r) * 0.01;
    });
    energyHist.ke.push(ke); energyHist.pe.push(pe); energyHist.tot.push(ke + pe);
    if (energyHist.ke.length > 140) { energyHist.ke.shift(); energyHist.pe.shift(); energyHist.tot.shift(); }

    const w = eCanvas.width, h = eCanvas.height;
    ectx.clearRect(0, 0, w, h);
    const maxE = Math.max(10, ...energyHist.tot);
    const plot = (arr, col) => {
      if (arr.length < 2) return;
      ectx.strokeStyle = col; ectx.lineWidth = 2; ectx.beginPath();
      arr.forEach((v, i) => {
        const x = (i / (arr.length - 1)) * w;
        const y = h - 4 - (v / maxE) * (h - 10);
        i === 0 ? ectx.moveTo(x, y) : ectx.lineTo(x, y);
      });
      ectx.stroke();
    };
    plot(energyHist.ke, '#38bdf8');
    plot(energyHist.pe, '#f59e0b');
    plot(energyHist.tot, '#10b981');
  }

  let lastTs = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.03, (now - lastTs) / 1000);
    lastTs = now;
    if (running) stepPhysics(dt);

    ctx.fillStyle = '#080b12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Trails
    if (showTrails) {
      bodies.forEach(b => {
        if (b.trail.length < 2) return;
        ctx.strokeStyle = MATS[b.mat].hi; ctx.globalAlpha = 0.28; ctx.lineWidth = 2;
        ctx.beginPath(); b.trail.forEach(([tx, ty], i) => i === 0 ? ctx.moveTo(tx, ty) : ctx.lineTo(tx, ty));
        ctx.stroke(); ctx.globalAlpha = 1;
      });
    }

    bodies.forEach(drawMaterial);
    sparks.forEach(s => {
      ctx.globalAlpha = Math.max(0, s.life / 0.35);
      ctx.fillStyle = s.col; ctx.fillRect(s.x, s.y, 3, 3);
    });
    ctx.globalAlpha = 1;

    if (dragStart && dragCur) {
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.5; ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(dragStart.x, dragStart.y); ctx.lineTo(dragCur.x, dragCur.y); ctx.stroke();
      ctx.setLineDash([]);
    }

    renderEnergy();
    $('#hudBar').textContent = `Objects: ${bodies.length} · ${running ? 'Running' : 'Paused'} · Drag to launch with slingshot`;
  }

  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    canvas.width = r.width; canvas.height = r.height;
    eCanvas.width = eCanvas.parentElement.clientWidth - 24;
  }
  window.addEventListener('resize', resize);
  resize();

  canvas.addEventListener('pointerdown', e => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (tool === 'box') { spawnBody(x, y, 22, $('#matSel').value); return; }
    dragStart = { x, y }; dragCur = { x, y };
  });
  canvas.addEventListener('pointermove', e => {
    if (!dragStart) return;
    const r = canvas.getBoundingClientRect();
    dragCur = { x: e.clientX - r.left, y: e.clientY - r.top };
  });
  window.addEventListener('pointerup', () => {
    if (!dragStart || !dragCur) return;
    const vx = (dragStart.x - dragCur.x) * 3.8;
    const vy = (dragStart.y - dragCur.y) * 3.8;
    spawnBody(dragStart.x, dragStart.y, 20, $('#matSel').value, vx, vy);
    dragStart = null; dragCur = null;
  });

  document.querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => {
    tool = b.dataset.tool;
    document.querySelectorAll('[data-tool]').forEach(x => x.classList.toggle('active', x === b));
  }));
  $('#playBtn').addEventListener('click', () => { running = !running; $('#playBtn').textContent = running ? 'Pause' : 'Play'; });
  $('#resetBtn').addEventListener('click', loadStackDemo);
  $('#demoStack').addEventListener('click', loadStackDemo);
  $('#demoCradle').addEventListener('click', loadCradleDemo);
  $('#demoDrop').addEventListener('click', loadDropDemo);
  $('#clearBtn').addEventListener('click', () => { bodies = []; energyHist = { ke: [], pe: [], tot: [] }; });
  $('#envSel').addEventListener('change', e => { gravity = +e.target.value; $('#gravRange').value = gravity; $('#gravVal').textContent = gravity.toFixed(2); });
  $('#gravRange').addEventListener('input', e => { gravity = +e.target.value; $('#gravVal').textContent = gravity.toFixed(2); });
  $('#chkTrails').addEventListener('change', e => { showTrails = e.target.checked; });
  $('#chkWind').addEventListener('change', e => { windOn = e.target.checked; });
  $('#muteBtn').addEventListener('click', () => { muted = !muted; $('#muteBtn').textContent = `SFX: ${muted ? 'OFF' : 'ON'}`; });
  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));

  loadStackDemo();
  requestAnimationFrame(loop);
})();
