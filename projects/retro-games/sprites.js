/* Procedural Sprite & Mini-Art Thumbnail Renderer for Retro Arcade */
(() => {
  'use strict';

  function drawStarfighter(ctx, x, y, tilt = 0, thrust = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    // Dual thruster flames
    const fl = 8 + Math.random() * 10 * thrust;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.moveTo(-9, 12); ctx.lineTo(-5, 12 + fl); ctx.lineTo(-2, 12); ctx.fill();
    ctx.beginPath(); ctx.moveTo(2, 12); ctx.lineTo(5, 12 + fl); ctx.lineTo(9, 12); ctx.fill();
    // Wings with metallic gradient
    const g = ctx.createLinearGradient(-20, 0, 20, 0);
    g.addColorStop(0, '#0284c7'); g.addColorStop(0.5, '#e2e8f0'); g.addColorStop(1, '#0284c7');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -18); ctx.lineTo(18, 12); ctx.lineTo(8, 14); ctx.lineTo(4, 8);
    ctx.lineTo(-4, 8); ctx.lineTo(-8, 14); ctx.lineTo(-18, 12); ctx.closePath();
    ctx.fill();
    // Cockpit canopy
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.ellipse(0, -2, 4, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawAlien(ctx, x, y, col = '#f43f5e', frame = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = col;
    // Armored body
    ctx.beginPath();
    ctx.roundRect(-13, -9, 26, 15, 5);
    ctx.fill();
    // Animated antennae / pincers
    const dy = frame ? 3 : -2;
    ctx.fillRect(-15, dy, 4, 7);
    ctx.fillRect(11, dy, 4, 7);
    // Glowing eyes
    ctx.fillStyle = '#0b0d14';
    ctx.fillRect(-7, -4, 4, 4);
    ctx.fillRect(3, -4, 4, 4);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-6, -3, 2, 2);
    ctx.fillRect(4, -3, 2, 2);
    ctx.restore();
  }

  function drawSportsCar(ctx, x, y, col = '#38bdf8', braking = false) {
    ctx.save();
    ctx.translate(x, y);
    // Shadow & tires
    ctx.fillStyle = '#020617';
    ctx.fillRect(-19, -22, 5, 12); ctx.fillRect(14, -22, 5, 12);
    ctx.fillRect(-19, 10, 5, 12); ctx.fillRect(14, 10, 5, 12);
    // Body
    const g = ctx.createLinearGradient(-16, 0, 16, 0);
    g.addColorStop(0, col); g.addColorStop(0.5, '#f8fafc'); g.addColorStop(1, col);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.roundRect(-16, -26, 32, 52, 8); ctx.fill();
    // Windshield
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.roundRect(-11, -12, 22, 16, 4); ctx.fill();
    // Headlights
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-13, -26, 7, 3); ctx.fillRect(6, -26, 7, 3);
    // Tail / brake lights
    ctx.fillStyle = braking ? '#ff2a55' : '#991b1b';
    ctx.fillRect(-13, 23, 8, 3); ctx.fillRect(5, 23, 8, 3);
    ctx.restore();
  }

  function drawBevelBrick(ctx, x, y, w, h, col) {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(x + 2, y + 1, w - 4, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(x + 2, y + h - 3, w - 4, 2);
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
      match3: `<polygon points="30,18 40,32 30,46 20,32" fill="#ec4899"/><circle cx="52" cy="32" r="10" fill="#38bdf8"/><rect x="66" y="22" width="18" height="18" rx="4" fill="#f59e0b"/>`
    };
    return `<svg viewBox="0 0 100 62" width="100%" height="100%" style="display:block;">${icons[id] || icons.galaxy}</svg>`;
  }

  window.RetroSprites = { drawStarfighter, drawAlien, drawSportsCar, drawBevelBrick, thumbSvg };
})();
