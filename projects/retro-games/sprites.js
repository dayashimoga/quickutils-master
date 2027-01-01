/* Procedural Sprite, Material Cache, Parallax Backgrounds & SVG Thumbnails */
(() => {
  'use strict';

  /* Offscreen cached textures / backdrops to avoid per-frame gradient allocations */
  const cache = { nebula: null, skyline: null, brickGrid: new Map() };

  function getNebula(W, H) {
    if (cache.nebula && cache.nebula.width === W && cache.nebula.height === H) return cache.nebula;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#05070e'; g.fillRect(0, 0, W, H);
    const blobs = [
      { x: W * 0.25, y: H * 0.3, r: 190, col: 'rgba(139, 92, 246, 0.16)' },
      { x: W * 0.78, y: H * 0.65, r: 220, col: 'rgba(56, 189, 248, 0.13)' },
      { x: W * 0.52, y: H * 0.15, r: 150, col: 'rgba(236, 72, 153, 0.11)' }
    ];
    blobs.forEach(b => {
      const rg = g.createRadialGradient(b.x, b.y, 10, b.x, b.y, b.r);
      rg.addColorStop(0, b.col); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(0, 0, W, H);
    });
    cache.nebula = c;
    return c;
  }

  function getSkyline(W, H) {
    if (cache.skyline && cache.skyline.width === W && cache.skyline.height === H) return cache.skyline;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0f0728'); sky.addColorStop(0.62, '#2e1065'); sky.addColorStop(1, '#4c1d95');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // Synthwave retro sun
    const sunY = H * 0.64;
    const sg = g.createLinearGradient(0, sunY - 70, 0, sunY + 70);
    sg.addColorStop(0, '#fde047'); sg.addColorStop(0.55, '#fb7185'); sg.addColorStop(1, '#ec4899');
    g.fillStyle = sg;
    g.beginPath(); g.arc(W / 2, sunY, 68, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2e1065';
    for (let y = sunY + 6; y < sunY + 70; y += 11) g.fillRect(W / 2 - 72, y, 144, 3 + (y - sunY) * 0.04);
    // Layered silhouettes
    const bgs = [
      { col: '#1e1b4b', step: 34, base: 0.72, amp: 95 },
      { col: '#0b0d14', step: 28, base: 0.84, amp: 58 }
    ];
    bgs.forEach((layer, li) => {
      g.fillStyle = layer.col;
      for (let x = 0; x < W; x += layer.step) {
        const bh = 24 + ((x * 37 + li * 83) % layer.amp);
        g.fillRect(x, H * layer.base - bh + 70, layer.step - 2, bh + 120);
        if (li === 1) {
          g.fillStyle = 'rgba(56,189,248,0.28)';
          for (let wy = H * layer.base - bh + 78; wy < H - 10; wy += 12) {
            for (let wx = x + 4; wx < x + layer.step - 7; wx += 8) {
              if ((wx + wy) % 3 === 0) g.fillRect(wx, wy, 4, 5);
            }
          }
          g.fillStyle = layer.col;
        }
      }
    });
    cache.skyline = c;
    return c;
  }

  function drawStarfield(ctx, W, H, stars, scroll = 0) {
    ctx.drawImage(getNebula(W, H), 0, 0);
    stars.forEach(s => {
      const y = (s.y + scroll * (s.s * 0.45)) % H;
      ctx.globalAlpha = 0.35 + s.s * 0.22;
      ctx.fillStyle = s.col || '#e2e8f0';
      ctx.fillRect(s.x, y < 0 ? y + H : y, s.s, s.s);
    });
    ctx.globalAlpha = 1;
  }

  function drawStarfighter(ctx, x, y, tilt = 0, thrust = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    const fl = 9 + Math.random() * 11 * thrust;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.moveTo(-9, 12); ctx.lineTo(-5, 12 + fl); ctx.lineTo(-2, 12); ctx.fill();
    ctx.beginPath(); ctx.moveTo(2, 12); ctx.lineTo(5, 12 + fl); ctx.lineTo(9, 12); ctx.fill();
    const g = ctx.createLinearGradient(-20, 0, 20, 0);
    g.addColorStop(0, '#0284c7'); g.addColorStop(0.5, '#f1f5f9'); g.addColorStop(1, '#0284c7');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -18); ctx.lineTo(18, 12); ctx.lineTo(8, 14); ctx.lineTo(4, 8);
    ctx.lineTo(-4, 8); ctx.lineTo(-8, 14); ctx.lineTo(-18, 12); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.ellipse(0, -2, 4, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawAlien(ctx, x, y, col = '#f43f5e', frame = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.roundRect(-13, -9, 26, 15, 5); ctx.fill();
    const dy = frame ? 3 : -2;
    ctx.fillRect(-15, dy, 4, 7); ctx.fillRect(11, dy, 4, 7);
    ctx.fillStyle = '#0b0d14'; ctx.fillRect(-7, -4, 4, 4); ctx.fillRect(3, -4, 4, 4);
    ctx.fillStyle = '#fde047'; ctx.fillRect(-6, -3, 2, 2); ctx.fillRect(4, -3, 2, 2);
    ctx.restore();
  }

  function drawSportsCar(ctx, x, y, col = '#38bdf8', braking = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#020617';
    ctx.fillRect(-19, -22, 5, 12); ctx.fillRect(14, -22, 5, 12);
    ctx.fillRect(-19, 10, 5, 12); ctx.fillRect(14, 10, 5, 12);
    const g = ctx.createLinearGradient(-16, 0, 16, 0);
    g.addColorStop(0, col); g.addColorStop(0.5, '#f8fafc'); g.addColorStop(1, col);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.roundRect(-16, -26, 32, 52, 8); ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.roundRect(-11, -12, 22, 16, 4); ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-13, -26, 7, 3); ctx.fillRect(6, -26, 7, 3);
    ctx.fillStyle = braking ? '#ff2a55' : '#991b1b';
    ctx.fillRect(-13, 23, 8, 3); ctx.fillRect(5, 23, 8, 3);
    ctx.restore();
  }

  function drawTank(ctx, x, y, bodyAngle, turretAngle, col = '#10b981') {
    ctx.save();
    ctx.translate(x, y);
    ctx.save();
    ctx.rotate(bodyAngle);
    ctx.fillStyle = '#020617';
    ctx.fillRect(-15, -14, 30, 5);
    ctx.fillRect(-15, 9, 30, 5);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.roundRect(-12, -10, 24, 20, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(-9, -7, 18, 4);
    ctx.restore();
    ctx.rotate(turretAngle);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, -3, 18, 6);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
  }

  function drawBevelBrick(ctx, x, y, w, h, col, cracked = false) {
    const key = `${Math.round(w)}x${Math.round(h)}:${col}:${cracked ? 1 : 0}`;
    let sp = cache.brickGrid.get(key);
    if (!sp && w > 0 && h > 0 && w <= 220 && h <= 220) {
      sp = document.createElement('canvas'); sp.width = Math.ceil(w); sp.height = Math.ceil(h);
      const sg = sp.getContext('2d');
      sg.fillStyle = col;
      sg.beginPath(); sg.roundRect(0, 0, w, h, Math.min(5, w * 0.16, h * 0.2)); sg.fill();
      sg.fillStyle = 'rgba(255,255,255,0.26)'; sg.fillRect(2, 1, Math.max(0, w - 4), 3);
      sg.fillStyle = 'rgba(0,0,0,0.26)'; sg.fillRect(2, Math.max(0, h - 3), Math.max(0, w - 4), 2);
      if (cracked) {
        sg.strokeStyle = 'rgba(11,13,20,0.65)'; sg.lineWidth = 1.5;
        sg.beginPath(); sg.moveTo(w * 0.25, 0); sg.lineTo(w * 0.48, h * 0.52); sg.lineTo(w * 0.35, h);
        sg.moveTo(w * 0.48, h * 0.52); sg.lineTo(w * 0.78, h * 0.35); sg.stroke();
      }
      if (cache.brickGrid.size < 256) cache.brickGrid.set(key, sp);
    }
    if (sp) ctx.drawImage(sp, x, y, w, h);
    else { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); }
  }

  function thumbSvg(id, col) {
    const icons = {
      snake: `<path d="M12 48 H38 V26 H64 V18" stroke="${col}" stroke-width="8" stroke-linecap="round" fill="none"/><circle cx="76" cy="18" r="5" fill="#ec4899"/>`,
      tetris: `<rect x="28" y="20" width="14" height="14" fill="${col}"/><rect x="42" y="20" width="14" height="14" fill="${col}"/><rect x="56" y="20" width="14" height="14" fill="${col}"/><rect x="42" y="34" width="14" height="14" fill="#38bdf8"/>`,
      g2048: `<rect x="22" y="12" width="24" height="24" rx="4" fill="#f59e0b"/><rect x="52" y="12" width="24" height="24" rx="4" fill="#8b5cf6"/><text x="34" y="29" fill="#fff" font-size="10" font-weight="800" text-anchor="middle">2</text><text x="64" y="29" fill="#fff" font-size="10" font-weight="800" text-anchor="middle">4</text>`,
      asteroids: `<polygon points="50,12 62,48 50,40 38,48" fill="none" stroke="${col}" stroke-width="2.5"/><circle cx="24" cy="24" r="9" fill="none" stroke="#94a3b8" stroke-width="2"/>`,
      invaders: `<rect x="30" y="16" width="40" height="20" rx="5" fill="${col}"/><rect x="38" y="22" width="6" height="6" fill="#0b0d14"/><rect x="56" y="22" width="6" height="6" fill="#0b0d14"/>`,
      breakout: `<rect x="14" y="12" width="22" height="8" rx="2" fill="#ec4899"/><rect x="39" y="12" width="22" height="8" rx="2" fill="#8b5cf6"/><rect x="64" y="12" width="22" height="8" rx="2" fill="#38bdf8"/><circle cx="50" cy="34" r="5" fill="#fff"/><rect x="34" y="48" width="32" height="6" rx="3" fill="#e2e8f0"/>`,
      pong: `<rect x="16" y="16" width="6" height="26" fill="${col}"/><rect x="78" y="22" width="6" height="26" fill="#ec4899"/><circle cx="50" cy="30" r="5" fill="#fff"/>`,
      pacman: `<path d="M50 32 L70 20 A22 22 0 1 0 70 44 Z" fill="#facc15"/><circle cx="78" cy="32" r="3" fill="#f472b6"/>`,
      flappy: `<rect x="60" y="0" width="14" height="20" fill="#10b981"/><rect x="60" y="42" width="14" height="22" fill="#10b981"/><circle cx="32" cy="30" r="7" fill="#f472b6"/>`,
      racer: `<rect x="38" y="12" width="24" height="38" rx="6" fill="${col}"/><rect x="42" y="20" width="16" height="12" rx="2" fill="#0f172a"/><rect x="40" y="12" width="6" height="3" fill="#fde047"/><rect x="54" y="12" width="6" height="3" fill="#fde047"/>`,
      minesweeper: `<circle cx="50" cy="32" r="11" fill="#ef4444"/><line x1="50" y1="14" x2="50" y2="50" stroke="#ef4444" stroke-width="3"/><line x1="32" y1="32" x2="68" y2="32" stroke="#ef4444" stroke-width="3"/>`,
      memory: `<rect x="28" y="10" width="19" height="19" rx="3" fill="#ef4444"/><rect x="52" y="10" width="19" height="19" rx="3" fill="#10b981"/><rect x="28" y="34" width="19" height="19" rx="3" fill="#38bdf8"/><rect x="52" y="34" width="19" height="19" rx="3" fill="#f59e0b"/>`,
      tower: `<line x1="8" y1="42" x2="92" y2="42" stroke="#14b8a6" stroke-width="6"/><circle cx="50" cy="24" r="9" fill="#8b5cf6"/><line x1="50" y1="24" x2="72" y2="42" stroke="#38bdf8" stroke-width="2"/>`,
      connect4: `<circle cx="34" cy="26" r="8" fill="#ef4444"/><circle cx="54" cy="26" r="8" fill="#facc15"/><circle cx="44" cy="44" r="8" fill="#ef4444"/>`,
      galaxy: `<polygon points="50,12 66,46 50,39 34,46" fill="${col}"/><circle cx="50" cy="26" r="4" fill="#fff"/>`,
      pinball: `<circle cx="35" cy="20" r="7" fill="#f472b6"/><circle cx="65" cy="20" r="7" fill="#38bdf8"/><line x1="26" y1="48" x2="46" y2="42" stroke="#facc15" stroke-width="5" stroke-linecap="round"/><line x1="74" y1="48" x2="54" y2="42" stroke="#facc15" stroke-width="5" stroke-linecap="round"/>`,
      frogger: `<rect x="12" y="16" width="76" height="8" rx="3" fill="#92400e"/><circle cx="50" cy="40" r="8" fill="#22c55e"/><circle cx="46" cy="36" r="2.5" fill="#fff"/><circle cx="54" cy="36" r="2.5" fill="#fff"/>`,
      missile: `<line x1="16" y1="8" x2="50" y2="34" stroke="#ef4444" stroke-width="2"/><circle cx="50" cy="34" r="10" fill="rgba(56,189,248,0.45)" stroke="#38bdf8" stroke-width="2"/><rect x="20" y="50" width="12" height="10" fill="#10b981"/><rect x="68" y="50" width="12" height="10" fill="#10b981"/>`,
      wordle: `<rect x="14" y="18" width="13" height="24" rx="2" fill="#10b981"/><rect x="30" y="18" width="13" height="24" rx="2" fill="#eab308"/><rect x="46" y="18" width="13" height="24" rx="2" fill="#334155"/><rect x="62" y="18" width="13" height="24" rx="2" fill="#10b981"/><rect x="78" y="18" width="13" height="24" rx="2" fill="#334155"/>`,
      match3: `<polygon points="30,18 40,32 30,46 20,32" fill="#ec4899"/><circle cx="52" cy="32" r="10" fill="#38bdf8"/><rect x="66" y="22" width="18" height="18" rx="4" fill="#f59e0b"/>`,
      minigolf: `<rect x="12" y="10" width="76" height="42" rx="6" fill="#064e3b" stroke="${col}" stroke-width="2"/><circle cx="28" cy="32" r="5" fill="#f8fafc"/><circle cx="72" cy="24" r="6" fill="#0b0d14" stroke="#38bdf8" stroke-width="1.5"/><line x1="28" y1="32" x2="62" y2="26" stroke="#fde047" stroke-width="2" stroke-dasharray="3 3"/><line x1="72" y1="24" x2="72" y2="12" stroke="#f43f5e" stroke-width="2"/>`,
      airhockey: `<rect x="12" y="10" width="76" height="42" rx="6" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/><line x1="50" y1="10" x2="50" y2="52" stroke="rgba(255,255,255,0.2)" stroke-width="1.5"/><circle cx="28" cy="31" r="8" fill="#38bdf8"/><circle cx="72" cy="31" r="8" fill="#ec4899"/><circle cx="50" cy="31" r="5" fill="#f8fafc"/>`,
      tanks: `<rect x="18" y="24" width="22" height="16" rx="3" fill="#10b981"/><rect x="30" y="30" width="16" height="4" fill="#e2e8f0"/><rect x="60" y="22" width="22" height="16" rx="3" fill="#ef4444"/><rect x="52" y="28" width="16" height="4" fill="#e2e8f0"/><circle cx="49" cy="31" r="3" fill="#fde047"/>`,
      synthhero: `<rect x="18" y="6" width="12" height="50" fill="rgba(236,72,153,0.18)"/><rect x="34" y="6" width="12" height="50" fill="rgba(139,92,246,0.18)"/><rect x="50" y="6" width="12" height="50" fill="rgba(56,189,248,0.18)"/><rect x="66" y="6" width="12" height="50" fill="rgba(16,185,129,0.18)"/><rect x="18" y="20" width="12" height="6" rx="2" fill="#ec4899"/><rect x="34" y="32" width="12" height="6" rx="2" fill="#8b5cf6"/><rect x="50" y="14" width="12" height="6" rx="2" fill="#38bdf8"/><rect x="66" y="40" width="12" height="6" rx="2" fill="#10b981"/>`,
      reversi: `<rect x="22" y="8" width="56" height="46" rx="4" fill="#065f46" stroke="${col}" stroke-width="2"/><circle cx="38" cy="22" r="8" fill="#0f172a" stroke="#94a3b8" stroke-width="1.5"/><circle cx="60" cy="22" r="8" fill="#f8fafc"/><circle cx="38" cy="40" r="8" fill="#f8fafc"/><circle cx="60" cy="40" r="8" fill="#0f172a" stroke="#94a3b8" stroke-width="1.5"/>`,
      dungeon: `<rect x="12" y="8" width="76" height="46" rx="4" fill="#090d16"/><circle cx="48" cy="31" r="24" fill="rgba(251,191,36,0.22)"/><circle cx="48" cy="31" r="12" fill="rgba(251,146,60,0.35)"/><circle cx="48" cy="31" r="5" fill="#fef08a"/><rect x="66" y="18" width="12" height="10" rx="2" fill="#f59e0b"/>`
    };
    return `<svg viewBox="0 0 100 62" width="100%" height="100%" style="display:block;">${icons[id] || icons.galaxy}</svg>`;
  }

  window.RetroSprites = { getNebula, getSkyline, drawStarfield, drawStarfighter, drawAlien, drawSportsCar, drawTank, drawBevelBrick, thumbSvg };
})();
