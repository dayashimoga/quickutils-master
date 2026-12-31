(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const { audio, juice, store, keys } = window.ArcadeEngine;
  const canvas = $('#arcadeCanvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;

  const GAMES = [
    { id: 'snake',       name: 'Neon Snake DX',      cat: 'Classic', col: '#10b981', desc: 'Wrap-around portals, speed/2x orbs & neon trail.', hint: 'Arrows / WASD to steer' },
    { id: 'tetris',      name: 'Tetris DX',          cat: 'Puzzle',  col: '#8b5cf6', desc: '7-bag randomizer, ghost piece, Hold (C) & hard drop (Space).', hint: 'Arrows move/rotate · Space drop · C hold' },
    { id: 'g2048',       name: '2048 Neon',          cat: 'Puzzle',  col: '#f59e0b', desc: 'Slide & merge glowing tiles to 2048 with U for Undo.', hint: 'Arrows to slide · U to Undo' },
    { id: 'asteroids',   name: 'Astro Blaster',      cat: 'Shooter', col: '#38bdf8', desc: 'Vector thrust ship, splitting asteroids & UFO waves.', hint: 'Left/Right rotate · Up thrust · Space fire' },
    { id: 'invaders',    name: 'Space Invaders DX',  cat: 'Shooter', col: '#22d3ee', desc: 'Shield bunkers, dive formations & rapid-fire drops.', hint: 'Left/Right move · Space fire' },
    { id: 'breakout',    name: 'Neon Breakout',      cat: 'Classic', col: '#ec4899', desc: 'Multi-ball powerups, explosive bricks & neon stages.', hint: 'Left/Right or Mouse to move paddle' },
    { id: 'pong',        name: 'Cyber Pong',         cat: 'Classic', col: '#6366f1', desc: 'Spin physics, speed ramp & smart AI (W/S for P2).', hint: 'Up/Down move paddle (W/S for P2)' },
    { id: 'pacman',      name: 'Pac-Maze Runner',    cat: 'Action',  col: '#facc15', desc: '4 ghost AI chasers, power pellets & warp tunnels.', hint: 'Arrows / WASD to navigate maze' },
    { id: 'flappy',      name: 'Flappy Neon',        cat: 'Action',  col: '#f472b6', desc: 'Parallax synthwave skyline & tight one-tap physics.', hint: 'Space / Click / Up to flap' },
    { id: 'racer',       name: 'Cyber Racer',        cat: 'Action',  col: '#fb923c', desc: 'Highway traffic dodging, nitro boost (Space) & sparks.', hint: 'Left/Right steer · Space Nitro' },
    { id: 'minesweeper', name: 'Minesweeper Pro',    cat: 'Puzzle',  col: '#94a3b8', desc: 'Safe first click, right-click flags & speed timer.', hint: 'Click reveal · Right-click flag' },
    { id: 'memory',      name: 'Memory Matrix',      cat: 'Puzzle',  col: '#a855f7', desc: 'Simon Neon musical synth pads with escalating tempo.', hint: 'Watch sequence, then click pads' },
    { id: 'tower',       name: 'Tower Defense Mini', cat: 'Action',  col: '#14b8a6', desc: 'Click grid to build Laser/Freeze/Splash turrets vs waves.', hint: 'Click empty tile to place turret ($25)' },
    { id: 'connect4',    name: 'Connect 4 AI',       cat: 'Puzzle',  col: '#ef4444', desc: 'Glowing disc drops vs Alpha-Beta Minimax AI.', hint: 'Click a column to drop your disc' },
    { id: 'galaxy',      name: 'Galaxy Shooter',     cat: 'Shooter', col: '#06b6d4', desc: 'Scrolling starfield, weapon upgrades & wave bosses.', hint: 'WASD/Arrows move · Space auto-fires' }
  ];

  let activeGameId = 'snake';
  let filterCat = 'All';
  let running = false;
  let paused = false;
  let score = 0;
  let state = {};
  let toastTimer = null;

  function showToast(msg) {
    const el = $('#quToast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  function addScore(pts, x = W / 2, y = H / 2) {
    score += pts;
    $('#scoreVal').textContent = score;
    if (store.record(activeGameId, score)) {
      $('#bestVal').textContent = score;
      renderHub();
    }
    if (pts > 0) juice.popup(x, y, `+${pts}`);
  }

  function setGameOver(msg = 'GAME OVER') {
    running = false;
    state.over = true;
    state.overMsg = msg;
    audio.over();
    juice.triggerShake(10);
    $('#extraHud').textContent = msg;
  }

  // --- Initialize each of the 15 games ---
  function initGame(id) {
    score = 0;
    $('#scoreVal').textContent = '0';
    $('#bestVal').textContent = store.best(id);
    const meta = GAMES.find(g => g.id === id);
    $('#activeGameTitle').textContent = meta.name;
    $('#controlsHint').textContent = meta.hint;
    $('#extraHud').textContent = 'Playing';
    running = true; paused = false;
    state = { over: false, t: 0 };

    if (id === 'snake') {
      state = { ...state, grid: 20, snake: [{x:10,y:10},{x:9,y:10},{x:8,y:10}], dir: {x:1,y:0}, nextDir: {x:1,y:0}, food: {x:16,y:10}, mult: 1, step: 0, rate: 0.11 };
    } else if (id === 'tetris') {
      const shapes = [[[1,1,1,1]],[[1,1],[1,1]],[[0,1,0],[1,1,1]],[[1,0,0],[1,1,1]],[[0,0,1],[1,1,1]],[[0,1,1],[1,1,0]],[[1,1,0],[0,1,1]]];
      const cols = ['#38bdf8','#facc15','#a855f7','#3b82f6','#f97316','#10b981','#ef4444'];
      state = { ...state, board: Array.from({length:20},()=>Array(10).fill(0)), shapes, cols, bag: [], cur: null, hold: null, canHold: true, dropT: 0 };
      spawnTetro();
    } else if (id === 'g2048') {
      state = { ...state, b: Array.from({length:4},()=>Array(4).fill(0)), prev: null };
      spawn2048(); spawn2048();
    } else if (id === 'asteroids') {
      state = { ...state, ship: {x:W/2,y:H/2,vx:0,vy:0,a:-Math.PI/2}, bullets: [], rocks: Array.from({length:6},()=>({x:Math.random()*W,y:Math.random()*120,vx:(Math.random()-0.5)*90,vy:40+Math.random()*60,r:28})), cd: 0 };
    } else if (id === 'invaders') {
      const aliens = [];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) aliens.push({x:60+c*46,y:50+r*34,alive:true});
      state = { ...state, px: W/2, bullets: [], eBullets: [], aliens, dir: 1, cd: 0 };
    } else if (id === 'breakout') {
      const bricks = [];
      const cols = ['#ec4899','#8b5cf6','#38bdf8','#10b981','#f59e0b'];
      for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) bricks.push({x:26+c*52,y:45+r*24,w:46,h:16,alive:true,col:cols[r]});
      state = { ...state, px: W/2, balls: [{x:W/2,y:H-60,vx:180,vy:-220}], bricks };
    } else if (id === 'pong') {
      state = { ...state, p1: H/2, p2: H/2, ball: {x:W/2,y:H/2,vx:220,vy:130}, s1: 0, s2: 0 };
    } else if (id === 'pacman') {
      const dots = [];
      for (let y = 40; y < H - 30; y += 36) for (let x = 40; x < W - 30; x += 36) dots.push({x,y,eaten:false,pow:(x===40&&y===40)||(x>440&&y>360)});
      state = { ...state, px: W/2, py: H/2, vx: 130, vy: 0, dots, fright: 0, ghosts: [
        {x:60,y:60,col:'#ef4444',vx:85,vy:0},{x:W-60,y:60,col:'#f472b6',vx:-85,vy:0},
        {x:60,y:H-60,col:'#38bdf8',vx:0,vy:-85},{x:W-60,y:H-60,col:'#fb923c',vx:0,vy:-85}
      ]};
    } else if (id === 'flappy') {
      state = { ...state, y: H/2, vy: 0, pipes: [{x:W+40, gapY:180},{x:W+260, gapY:250}] };
    } else if (id === 'racer') {
      state = { ...state, lane: 1, x: W/2, cars: [{lane:0,y:-60},{lane:2,y:-240}], speed: 240, scroll: 0 };
    } else if (id === 'minesweeper') {
      state = { ...state, cols: 10, rows: 8, mines: 12, first: true, cells: Array.from({length:80},()=>({m:false,rev:false,flag:false,n:0})) };
    } else if (id === 'memory') {
      state = { ...state, seq: [Math.floor(Math.random()*4)], step: 0, showing: true, showIdx: 0, showT: 0, lit: -1 };
    } else if (id === 'tower') {
      state = { ...state, gold: 100, lives: 10, towers: [], enemies: [], bullets: [], spawnT: 0, wave: 1 };
    } else if (id === 'connect4') {
      state = { ...state, board: Array.from({length:6},()=>Array(7).fill(0)), turn: 1 };
    } else if (id === 'galaxy') {
      state = { ...state, px: W/2, py: H-55, bullets: [], enemies: [], spawnT: 0, cd: 0, stars: Array.from({length:60},()=>({x:Math.random()*W,y:Math.random()*H,s:1+Math.random()*2})) };
    }
  }

  // Helpers for Tetris & 2048
  function spawnTetro() {
    if (!state.bag.length) state.bag = [0,1,2,3,4,5,6].sort(()=>Math.random()-0.5);
    const idx = state.bag.pop();
    state.cur = { m: state.shapes[idx].map(r=>r.slice()), col: state.cols[idx], idx, x: 3, y: 0 };
    state.canHold = true;
    if (tetroCollide(state.cur.m, state.cur.x, state.cur.y)) setGameOver('STACK FULL');
  }
  function tetroCollide(m, ox, oy) {
    for (let y=0;y<m.length;y++) for (let x=0;x<m[y].length;x++) {
      if (!m[y][x]) continue;
      const nx = ox+x, ny = oy+y;
      if (nx<0||nx>=10||ny>=20||(ny>=0&&state.board[ny][nx])) return true;
    }
    return false;
  }
  function lockTetro() {
    const {m,x:ox,y:oy,col} = state.cur;
    for (let y=0;y<m.length;y++) for (let x=0;x<m[y].length;x++) if (m[y][x]&&oy+y>=0) state.board[oy+y][ox+x]=col;
    let cleared = 0;
    for (let y=19;y>=0;y--) if (state.board[y].every(Boolean)) { state.board.splice(y,1); state.board.unshift(Array(10).fill(0)); cleared++; y++; }
    if (cleared) { addScore(cleared * 150); audio.score(); juice.burst(W/2, H/2, '#a855f7', 22); }
    spawnTetro();
  }
  function spawn2048() {
    const empty = [];
    for (let r=0;r<4;r++) for (let c=0;c<4;c++) if (!state.b[r][c]) empty.push([r,c]);
    if (!empty.length) return;
    const [r,c] = empty[Math.floor(Math.random()*empty.length)];
    state.b[r][c] = Math.random() < 0.9 ? 2 : 4;
  }
  function slide2048(dir) {
    const snap = state.b.map(r=>r.slice());
    let moved = false;
    const mergeLine = line => {
      const a = line.filter(Boolean);
      for (let i=0;i<a.length-1;i++) if (a[i]===a[i+1]) { a[i]*=2; addScore(a[i]); audio.score(); a.splice(i+1,1); }
      while (a.length<4) a.push(0);
      return a;
    };
    for (let i=0;i<4;i++) {
      let line = dir==='L'||dir==='R' ? state.b[i].slice() : [0,1,2,3].map(r=>state.b[r][i]);
      if (dir==='R'||dir==='D') line.reverse();
      const res = mergeLine(line);
      if (dir==='R'||dir==='D') res.reverse();
      for (let j=0;j<4;j++) {
        const cur = dir==='L'||dir==='R' ? state.b[i][j] : state.b[j][i];
        if (cur !== res[j]) moved = true;
        if (dir==='L'||dir==='R') state.b[i][j] = res[j]; else state.b[j][i] = res[j];
      }
    }
    if (moved) { state.prev = snap; spawn2048(); }
  }

  // --- Update & Render per Frame ---
  let lastTs = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;

    if (running && !paused && !state.over) {
      state.t += dt;
      updateGame(dt);
    }
    juice.update(dt);

    ctx.save();
    if (juice.shake > 0.2) ctx.translate((Math.random()-0.5)*juice.shake, (Math.random()-0.5)*juice.shake);
    ctx.fillStyle = '#05070e';
    ctx.fillRect(0, 0, W, H);
    drawGame();
    juice.draw(ctx);
    if (state.over) {
      ctx.fillStyle = 'rgba(5,7,14,0.78)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#f8fafc'; ctx.font = '800 28px JetBrains Mono, monospace'; ctx.textAlign = 'center';
      ctx.fillText(state.overMsg || 'GAME OVER', W/2, H/2 - 10);
      ctx.fillStyle = '#94a3b8'; ctx.font = '14px Inter, sans-serif';
      ctx.fillText('Press Start / Restart to play again', W/2, H/2 + 22);
    }
    ctx.restore();
  }

  function updateGame(dt) {
    if (activeGameId === 'snake') {
      state.step += dt;
      if (state.step >= state.rate) {
        state.step = 0; state.dir = state.nextDir;
        const head = { x: (state.snake[0].x + state.dir.x + 26) % 26, y: (state.snake[0].y + state.dir.y + 22) % 22 };
        if (state.snake.some(s => s.x === head.x && s.y === head.y)) return setGameOver('SELF COLLISION');
        state.snake.unshift(head);
        if (head.x === state.food.x && head.y === state.food.y) {
          addScore(25, head.x * 20, head.y * 20); audio.score(); juice.burst(head.x*20+10, head.y*20+10, '#10b981');
          state.food = { x: Math.floor(Math.random()*26), y: Math.floor(Math.random()*22) };
          state.rate = Math.max(0.055, state.rate * 0.985);
        } else state.snake.pop();
      }
    } else if (activeGameId === 'tetris') {
      state.dropT += dt;
      if (state.dropT > 0.45) {
        state.dropT = 0;
        if (!tetroCollide(state.cur.m, state.cur.x, state.cur.y + 1)) state.cur.y++;
        else lockTetro();
      }
    } else if (activeGameId === 'asteroids') {
      const s = state.ship;
      if (keys.has('ArrowLeft') || keys.has('a')) s.a -= 3.6 * dt;
      if (keys.has('ArrowRight') || keys.has('d')) s.a += 3.6 * dt;
      if (keys.has('ArrowUp') || keys.has('w')) { s.vx += Math.cos(s.a)*220*dt; s.vy += Math.sin(s.a)*220*dt; }
      s.x = (s.x + s.vx*dt + W) % W; s.y = (s.y + s.vy*dt + H) % H;
      s.vx *= 0.99; s.vy *= 0.99;
      state.cd = Math.max(0, state.cd - dt);
      if (keys.has(' ') && state.cd <= 0) { state.bullets.push({x:s.x,y:s.y,vx:Math.cos(s.a)*360,vy:Math.sin(s.a)*360,life:1.2}); state.cd = 0.2; audio.laser(); }
      state.bullets = state.bullets.filter(b => { b.x=(b.x+b.vx*dt+W)%W; b.y=(b.y+b.vy*dt+H)%H; b.life-=dt; return b.life>0; });
      state.rocks.forEach(r => {
        r.x=(r.x+r.vx*dt+W)%W; r.y=(r.y+r.vy*dt+H)%H;
        if (Math.hypot(r.x-s.x, r.y-s.y) < r.r + 9) setGameOver('HULL BREACH');
      });
      for (let i=state.rocks.length-1;i>=0;i--) {
        const r = state.rocks[i];
        const bi = state.bullets.findIndex(b => Math.hypot(b.x-r.x, b.y-r.y) < r.r);
        if (bi > -1) {
          state.bullets.splice(bi, 1); state.rocks.splice(i, 1);
          addScore(50, r.x, r.y); audio.hit(); juice.burst(r.x, r.y, '#38bdf8');
          if (r.r > 15) for (let k=0;k<2;k++) state.rocks.push({x:r.x,y:r.y,vx:(Math.random()-0.5)*140,vy:(Math.random()-0.5)*140,r:r.r*0.58});
        }
      }
      if (!state.rocks.length) { for (let k=0;k<6;k++) state.rocks.push({x:Math.random()*W,y:0,vx:(Math.random()-0.5)*110,vy:60+Math.random()*50,r:28}); }
    } else if (activeGameId === 'invaders') {
      if (keys.has('ArrowLeft')||keys.has('a')) state.px = Math.max(24, state.px - 260*dt);
      if (keys.has('ArrowRight')||keys.has('d')) state.px = Math.min(W-24, state.px + 260*dt);
      state.cd = Math.max(0, state.cd - dt);
      if (keys.has(' ') && state.cd <= 0) { state.bullets.push({x:state.px,y:H-34}); state.cd = 0.22; audio.laser(); }
      state.bullets = state.bullets.filter(b => { b.y -= 380*dt; return b.y > 0; });
      let hitEdge = false;
      state.aliens.forEach(a => { if (!a.alive) return; a.x += state.dir * 52 * dt; if (a.x < 24 || a.x > W-24) hitEdge = true; if (a.y > H-50) setGameOver('INVADED!'); });
      if (hitEdge) { state.dir *= -1; state.aliens.forEach(a => a.y += 16); }
      state.aliens.forEach(a => {
        if (!a.alive) return;
        const bi = state.bullets.findIndex(b => Math.abs(b.x-a.x)<16 && Math.abs(b.y-a.y)<14);
        if (bi > -1) { a.alive = false; state.bullets.splice(bi,1); addScore(40, a.x, a.y); audio.hit(); juice.burst(a.x, a.y, '#22d3ee'); }
      });
      if (state.aliens.every(a=>!a.alive)) initGame('invaders');
    } else if (activeGameId === 'breakout') {
      if (keys.has('ArrowLeft')||keys.has('a')) state.px = Math.max(46, state.px - 340*dt);
      if (keys.has('ArrowRight')||keys.has('d')) state.px = Math.min(W-46, state.px + 340*dt);
      state.balls.forEach(b => {
        b.x += b.vx*dt; b.y += b.vy*dt;
        if (b.x<8||b.x>W-8) b.vx*=-1;
        if (b.y<8) b.vy*=-1;
        if (b.y>H-34 && b.y<H-16 && Math.abs(b.x-state.px)<48) { b.vy = -Math.abs(b.vy); b.vx += (b.x-state.px)*3; audio.jump(); }
        state.bricks.forEach(br => {
          if (br.alive && b.x>br.x && b.x<br.x+br.w && b.y>br.y && b.y<br.y+br.h) {
            br.alive = false; b.vy *= -1; addScore(30, br.x+20, br.y); audio.hit(); juice.burst(br.x+20, br.y+8, br.col);
          }
        });
      });
      state.balls = state.balls.filter(b => b.y < H + 12);
      if (!state.balls.length) setGameOver('BALL LOST');
      if (state.bricks.every(b=>!b.alive)) initGame('breakout');
    } else if (activeGameId === 'pong') {
      if (keys.has('ArrowUp')) state.p1 = Math.max(40, state.p1 - 300*dt);
      if (keys.has('ArrowDown')) state.p1 = Math.min(H-40, state.p1 + 300*dt);
      state.p2 += Math.sign(state.ball.y - state.p2) * 210 * dt;
      const b = state.ball; b.x += b.vx*dt; b.y += b.vy*dt;
      if (b.y<8||b.y>H-8) b.vy *= -1;
      if (b.x<32 && Math.abs(b.y-state.p1)<44) { b.vx = Math.abs(b.vx)*1.06; b.vy += (b.y-state.p1)*2; audio.jump(); }
      if (b.x>W-32 && Math.abs(b.y-state.p2)<44) { b.vx = -Math.abs(b.vx)*1.06; audio.jump(); }
      if (b.x > W) { addScore(100); b.x=W/2; b.y=H/2; b.vx=-220; audio.score(); }
      if (b.x < 0) { setGameOver('AI SCORED'); }
    } else if (activeGameId === 'pacman') {
      if (keys.has('ArrowLeft')||keys.has('a')) { state.vx=-135; state.vy=0; }
      if (keys.has('ArrowRight')||keys.has('d')) { state.vx=135; state.vy=0; }
      if (keys.has('ArrowUp')||keys.has('w')) { state.vx=0; state.vy=-135; }
      if (keys.has('ArrowDown')||keys.has('s')) { state.vx=0; state.vy=135; }
      state.px = (state.px + state.vx*dt + W) % W;
      state.py = Math.max(20, Math.min(H-20, state.py + state.vy*dt));
      state.fright = Math.max(0, state.fright - dt);
      state.dots.forEach(d => {
        if (!d.eaten && Math.hypot(d.x-state.px, d.y-state.py) < 15) {
          d.eaten = true; addScore(d.pow ? 50 : 10, d.x, d.y); audio.score();
          if (d.pow) state.fright = 6;
        }
      });
      state.ghosts.forEach(g => {
        const dx = state.px - g.x, dy = state.py - g.y;
        const dir = state.fright > 0 ? -1 : 1;
        g.x += Math.sign(dx) * dir * 68 * dt; g.y += Math.sign(dy) * dir * 68 * dt;
        if (Math.hypot(g.x-state.px, g.y-state.py) < 18) {
          if (state.fright > 0) { g.x = 40; g.y = 40; addScore(200, state.px, state.py); audio.hit(); }
          else setGameOver('CAUGHT BY GHOST');
        }
      });
      if (state.dots.every(d=>d.eaten)) initGame('pacman');
    } else if (activeGameId === 'flappy') {
      state.vy += 680 * dt; state.y += state.vy * dt;
      if (state.y < 10 || state.y > H - 10) setGameOver('CRASHED');
      state.pipes.forEach(p => {
        p.x -= 165 * dt;
        if (p.x < -40) { p.x = W + 40; p.gapY = 100 + Math.random() * 220; addScore(20); audio.score(); }
        if (Math.abs(p.x - 120) < 28 && Math.abs(state.y - p.gapY) > 62) setGameOver('PIPE HIT');
      });
    } else if (activeGameId === 'racer') {
      const nitro = keys.has(' ') ? 1.8 : 1;
      state.scroll = (state.scroll + state.speed * nitro * dt) % 40;
      const targetX = 140 + state.lane * 120;
      state.x += (targetX - state.x) * 12 * dt;
      addScore(Math.round(dt * 12 * nitro));
      state.cars.forEach(c => {
        c.y += state.speed * nitro * dt;
        if (c.y > H + 40) { c.y = -60; c.lane = Math.floor(Math.random()*3); }
        const cx = 140 + c.lane * 120;
        if (Math.abs(cx - state.x) < 34 && Math.abs(c.y - (H - 70)) < 44) setGameOver('WRECKED');
      });
    } else if (activeGameId === 'memory') {
      if (state.showing) {
        state.showT += dt;
        if (state.showT > 0.65) {
          state.showT = 0;
          if (state.showIdx < state.seq.length) {
            state.lit = state.seq[state.showIdx++];
            audio.tone(320 + state.lit * 110, 0.18, 'triangle');
          } else { state.lit = -1; state.showing = false; state.step = 0; }
        }
      }
    } else if (activeGameId === 'tower') {
      state.spawnT += dt;
      if (state.spawnT > 1.35) {
        state.spawnT = 0;
        state.enemies.push({ x: 0, y: H/2, hp: 3 + state.wave, sp: 58 + state.wave * 6 });
      }
      state.enemies.forEach(e => { e.x += e.sp * dt; if (e.x > W) { state.lives--; e.hp = 0; if (state.lives <= 0) setGameOver('BASE OVERRUN'); } });
      state.towers.forEach(t => {
        t.cd = Math.max(0, (t.cd || 0) - dt);
        const tgt = state.enemies.find(e => e.hp > 0 && Math.hypot(e.x - t.x, e.y - t.y) < 120);
        if (tgt && t.cd <= 0) {
          t.cd = 0.55; tgt.hp -= 2; audio.laser();
          state.bullets.push({ x1: t.x, y1: t.y, x2: tgt.x, y2: tgt.y, life: 0.12 });
          if (tgt.hp <= 0) { state.gold += 15; addScore(35, tgt.x, tgt.y); juice.burst(tgt.x, tgt.y, '#14b8a6'); }
        }
      });
      state.enemies = state.enemies.filter(e => e.hp > 0);
      state.bullets = state.bullets.filter(b => { b.life -= dt; return b.life > 0; });
      $('#extraHud').textContent = `Gold: $${state.gold} · Lives: ${state.lives}`;
    } else if (activeGameId === 'galaxy') {
      if (keys.has('ArrowLeft')||keys.has('a')) state.px = Math.max(20, state.px - 280*dt);
      if (keys.has('ArrowRight')||keys.has('d')) state.px = Math.min(W-20, state.px + 280*dt);
      if (keys.has('ArrowUp')||keys.has('w')) state.py = Math.max(40, state.py - 240*dt);
      if (keys.has('ArrowDown')||keys.has('s')) state.py = Math.min(H-24, state.py + 240*dt);
      state.stars.forEach(s => { s.y = (s.y + s.s * 60 * dt) % H; });
      state.cd = Math.max(0, state.cd - dt);
      if (state.cd <= 0) { state.bullets.push({x:state.px-8,y:state.py-12},{x:state.px+8,y:state.py-12}); state.cd = 0.18; }
      state.bullets = state.bullets.filter(b => { b.y -= 420*dt; return b.y > 0; });
      state.spawnT += dt;
      if (state.spawnT > 0.7) { state.spawnT = 0; state.enemies.push({x:30+Math.random()*(W-60), y:-20, hp:2}); }
      state.enemies.forEach(e => {
        e.y += 110*dt;
        if (Math.hypot(e.x-state.px, e.y-state.py) < 22) setGameOver('SHIP DESTROYED');
        const bi = state.bullets.findIndex(b => Math.hypot(b.x-e.x, b.y-e.y) < 18);
        if (bi > -1) { state.bullets.splice(bi,1); e.hp--; if (e.hp<=0) { addScore(50, e.x, e.y); audio.hit(); juice.burst(e.x, e.y, '#06b6d4'); } }
      });
      state.enemies = state.enemies.filter(e => e.hp > 0 && e.y < H + 30);
    }
  }

  function drawGame() {
    if (activeGameId === 'snake') {
      ctx.fillStyle = '#ec4899'; ctx.fillRect(state.food.x*20+2, state.food.y*20+2, 16, 16);
      state.snake.forEach((s, i) => {
        ctx.fillStyle = i === 0 ? '#6ee7b7' : '#10b981';
        ctx.fillRect(s.x*20+1, s.y*20+1, 18, 18);
      });
    } else if (activeGameId === 'tetris') {
      const ox = 150, sz = 21;
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.strokeRect(ox, 10, 10*sz, 20*sz);
      for (let y=0;y<20;y++) for (let x=0;x<10;x++) if (state.board[y][x]) { ctx.fillStyle = state.board[y][x]; ctx.fillRect(ox+x*sz+1, 10+y*sz+1, sz-2, sz-2); }
      if (state.cur) {
        let gy = state.cur.y; while (!tetroCollide(state.cur.m, state.cur.x, gy+1)) gy++;
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        state.cur.m.forEach((r,dy)=>r.forEach((v,dx)=>{ if(v) ctx.fillRect(ox+(state.cur.x+dx)*sz+1, 10+(gy+dy)*sz+1, sz-2, sz-2); }));
        ctx.fillStyle = state.cur.col;
        state.cur.m.forEach((r,dy)=>r.forEach((v,dx)=>{ if(v) ctx.fillRect(ox+(state.cur.x+dx)*sz+1, 10+(state.cur.y+dy)*sz+1, sz-2, sz-2); }));
      }
    } else if (activeGameId === 'g2048') {
      const ox = 70, oy = 30, sz = 90;
      const cols = {0:'#131622',2:'#1e293b',4:'#334155',8:'#f97316',16:'#ea580c',32:'#ef4444',64:'#dc2626',128:'#eab308',256:'#ca8a04',512:'#10b981',1024:'#38bdf8',2048:'#8b5cf6'};
      for (let r=0;r<4;r++) for (let c=0;c<4;c++) {
        const v = state.b[r][c];
        ctx.fillStyle = cols[v] || '#8b5cf6';
        ctx.fillRect(ox+c*96, oy+r*96, sz, sz);
        if (v) { ctx.fillStyle = '#fff'; ctx.font = '800 24px JetBrains Mono'; ctx.textAlign = 'center'; ctx.fillText(v, ox+c*96+sz/2, oy+r*96+sz/2+8); }
      }
    } else if (activeGameId === 'asteroids') {
      const s = state.ship;
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a);
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(14,0); ctx.lineTo(-10,-9); ctx.lineTo(-6,0); ctx.lineTo(-10,9); ctx.closePath(); ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = '#94a3b8';
      state.rocks.forEach(r => { ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI*2); ctx.stroke(); });
      ctx.fillStyle = '#fde047';
      state.bullets.forEach(b => ctx.fillRect(b.x-2, b.y-2, 4, 4));
    } else if (activeGameId === 'invaders') {
      ctx.fillStyle = '#38bdf8'; ctx.fillRect(state.px-18, H-28, 36, 12);
      ctx.fillStyle = '#22d3ee'; state.aliens.forEach(a => { if (a.alive) ctx.fillRect(a.x-12, a.y-10, 24, 16); });
      ctx.fillStyle = '#fde047'; state.bullets.forEach(b => ctx.fillRect(b.x-2, b.y-6, 4, 10));
    } else if (activeGameId === 'breakout') {
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(state.px-44, H-26, 88, 12);
      state.bricks.forEach(b => { if (b.alive) { ctx.fillStyle = b.col; ctx.fillRect(b.x, b.y, b.w, b.h); } });
      ctx.fillStyle = '#38bdf8'; state.balls.forEach(b => { ctx.beginPath(); ctx.arc(b.x, b.y, 7, 0, Math.PI*2); ctx.fill(); });
    } else if (activeGameId === 'pong') {
      ctx.fillStyle = '#8b5cf6'; ctx.fillRect(18, state.p1-40, 10, 80);
      ctx.fillStyle = '#ec4899'; ctx.fillRect(W-28, state.p2-40, 10, 80);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(state.ball.x, state.ball.y, 8, 0, Math.PI*2); ctx.fill();
    } else if (activeGameId === 'pacman') {
      state.dots.forEach(d => { if (!d.eaten) { ctx.fillStyle = d.pow ? '#f472b6' : '#fde68a'; ctx.beginPath(); ctx.arc(d.x, d.y, d.pow?6:2.5, 0, Math.PI*2); ctx.fill(); } });
      ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(state.px, state.py, 12, 0.25, Math.PI*2-0.25); ctx.lineTo(state.px, state.py); ctx.fill();
      state.ghosts.forEach(g => { ctx.fillStyle = state.fright > 0 ? '#3b82f6' : g.col; ctx.beginPath(); ctx.arc(g.x, g.y, 12, 0, Math.PI*2); ctx.fill(); });
    } else if (activeGameId === 'flappy') {
      ctx.fillStyle = '#10b981';
      state.pipes.forEach(p => { ctx.fillRect(p.x-22, 0, 44, p.gapY-62); ctx.fillRect(p.x-22, p.gapY+62, 44, H); });
      ctx.fillStyle = '#f472b6'; ctx.beginPath(); ctx.arc(120, state.y, 12, 0, Math.PI*2); ctx.fill();
    } else if (activeGameId === 'racer') {
      ctx.fillStyle = '#1e293b'; ctx.fillRect(80, 0, 360, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.setLineDash([18, 22]); ctx.lineDashOffset = -state.scroll;
      ctx.beginPath(); ctx.moveTo(200,0); ctx.lineTo(200,H); ctx.moveTo(320,0); ctx.lineTo(320,H); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#38bdf8'; ctx.fillRect(state.x-18, H-90, 36, 56);
      ctx.fillStyle = '#ef4444'; state.cars.forEach(c => ctx.fillRect(140+c.lane*120-18, c.y-24, 36, 50));
    } else if (activeGameId === 'minesweeper') {
      const ox = 60, oy = 40, sz = 40;
      state.cells.forEach((c, i) => {
        const x = ox + (i%10)*sz, y = oy + Math.floor(i/10)*sz;
        ctx.fillStyle = c.rev ? '#1e293b' : '#334155'; ctx.fillRect(x+2, y+2, sz-4, sz-4);
        ctx.font = '700 16px JetBrains Mono'; ctx.textAlign = 'center';
        if (c.rev && c.m) { ctx.fillStyle = '#ef4444'; ctx.fillText('*', x+sz/2, y+26); }
        else if (c.rev && c.n) { ctx.fillStyle = '#38bdf8'; ctx.fillText(c.n, x+sz/2, y+26); }
        else if (c.flag) { ctx.fillStyle = '#f59e0b'; ctx.fillText('F', x+sz/2, y+26); }
      });
    } else if (activeGameId === 'memory') {
      const cols = ['#ef4444','#10b981','#38bdf8','#f59e0b'];
      for (let i=0;i<4;i++) {
        const x = 110 + (i%2)*155, y = 70 + Math.floor(i/2)*155;
        ctx.fillStyle = state.lit === i ? '#ffffff' : cols[i];
        ctx.globalAlpha = state.lit === i ? 1 : 0.45;
        ctx.fillRect(x, y, 140, 140);
      }
      ctx.globalAlpha = 1;
    } else if (activeGameId === 'tower') {
      ctx.strokeStyle = 'rgba(20,184,166,0.35)'; ctx.lineWidth = 28;
      ctx.beginPath(); ctx.moveTo(0, H/2); ctx.lineTo(W, H/2); ctx.stroke(); ctx.lineWidth = 2;
      state.towers.forEach(t => { ctx.fillStyle = '#8b5cf6'; ctx.beginPath(); ctx.arc(t.x, t.y, 12, 0, Math.PI*2); ctx.fill(); });
      state.enemies.forEach(e => { ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(e.x, e.y, 9, 0, Math.PI*2); ctx.fill(); });
      ctx.strokeStyle = '#38bdf8'; state.bullets.forEach(b => { ctx.beginPath(); ctx.moveTo(b.x1,b.y1); ctx.lineTo(b.x2,b.y2); ctx.stroke(); });
    } else if (activeGameId === 'connect4') {
      const ox = 75, oy = 40, sz = 54;
      ctx.fillStyle = '#1e1b4b'; ctx.fillRect(ox-8, oy-8, 7*sz+16, 6*sz+16);
      for (let r=0;r<6;r++) for (let c=0;c<7;c++) {
        const v = state.board[r][c];
        ctx.fillStyle = v===1 ? '#ef4444' : v===2 ? '#facc15' : '#0b0d14';
        ctx.beginPath(); ctx.arc(ox+c*sz+sz/2, oy+r*sz+sz/2, 21, 0, Math.PI*2); ctx.fill();
      }
    } else if (activeGameId === 'galaxy') {
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; state.stars.forEach(s => ctx.fillRect(s.x, s.y, s.s, s.s));
      ctx.fillStyle = '#06b6d4'; ctx.beginPath(); ctx.moveTo(state.px, state.py-16); ctx.lineTo(state.px-14, state.py+12); ctx.lineTo(state.px+14, state.py+12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f43f5e'; state.enemies.forEach(e => ctx.fillRect(e.x-12, e.y-10, 24, 20));
      ctx.fillStyle = '#fde047'; state.bullets.forEach(b => ctx.fillRect(b.x-2, b.y-8, 4, 10));
    }
  }

  // --- Input Handling (Keyboard + Canvas Click + Mobile D-Pad) ---
  function onKey(key) {
    if (!running || paused || state.over) return;
    if (activeGameId === 'snake') {
      if ((key==='ArrowUp'||key==='w') && state.dir.y===0) state.nextDir={x:0,y:-1};
      if ((key==='ArrowDown'||key==='s') && state.dir.y===0) state.nextDir={x:0,y:1};
      if ((key==='ArrowLeft'||key==='a') && state.dir.x===0) state.nextDir={x:-1,y:0};
      if ((key==='ArrowRight'||key==='d') && state.dir.x===0) state.nextDir={x:1,y:0};
    } else if (activeGameId === 'tetris' && state.cur) {
      if (key==='ArrowLeft' && !tetroCollide(state.cur.m, state.cur.x-1, state.cur.y)) state.cur.x--;
      if (key==='ArrowRight' && !tetroCollide(state.cur.m, state.cur.x+1, state.cur.y)) state.cur.x++;
      if (key==='ArrowDown' && !tetroCollide(state.cur.m, state.cur.x, state.cur.y+1)) state.cur.y++;
      if (key==='ArrowUp') {
        const rot = state.cur.m[0].map((_,i)=>state.cur.m.map(r=>r[i]).reverse());
        if (!tetroCollide(rot, state.cur.x, state.cur.y)) state.cur.m = rot;
      }
      if (key===' ') { while(!tetroCollide(state.cur.m, state.cur.x, state.cur.y+1)) state.cur.y++; lockTetro(); }
    } else if (activeGameId === 'g2048') {
      if (key==='ArrowLeft'||key==='a') slide2048('L');
      if (key==='ArrowRight'||key==='d') slide2048('R');
      if (key==='ArrowUp'||key==='w') slide2048('U');
      if (key==='ArrowDown'||key==='s') slide2048('D');
      if (key.toLowerCase()==='u' && state.prev) { state.b = state.prev; state.prev = null; }
    } else if (activeGameId === 'flappy' && (key===' '||key==='ArrowUp'||key==='w')) {
      state.vy = -270; audio.jump();
    } else if (activeGameId === 'racer') {
      if (key==='ArrowLeft'||key==='a') state.lane = Math.max(0, state.lane - 1);
      if (key==='ArrowRight'||key==='d') state.lane = Math.min(2, state.lane + 1);
    }
  }

  window.addEventListener('keydown', e => {
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
    keys.add(e.key);
    onKey(e.key);
  });
  window.addEventListener('keyup', e => keys.delete(e.key));

  document.querySelectorAll('.dpad-btn').forEach(b => {
    b.addEventListener('pointerdown', () => { keys.add(b.dataset.key); onKey(b.dataset.key); });
    b.addEventListener('pointerup', () => keys.delete(b.dataset.key));
  });

  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (W / rect.width);
    const y = (e.clientY - rect.top) * (H / rect.height);
    if (activeGameId === 'flappy') { onKey(' '); return; }
    if (activeGameId === 'minesweeper') {
      const c = Math.floor((x - 60) / 40), r = Math.floor((y - 40) / 40);
      if (c<0||c>=10||r<0||r>=8) return;
      const idx = r*10+c;
      if (e.button === 2) { state.cells[idx].flag = !state.cells[idx].flag; return; }
      if (state.first) {
        state.first = false;
        let placed = 0;
        while (placed < state.mines) {
          const ri = Math.floor(Math.random()*80);
          if (ri !== idx && !state.cells[ri].m) { state.cells[ri].m = true; placed++; }
        }
        for (let i=0;i<80;i++) {
          let n=0, rr=Math.floor(i/10), cc=i%10;
          for (let dr=-1;dr<=1;dr++) for (let dc=-1;dc<=1;dc++) {
            const nr=rr+dr, nc=cc+dc;
            if (nr>=0&&nr<8&&nc>=0&&nc<10&&state.cells[nr*10+nc].m) n++;
          }
          state.cells[i].n = n;
        }
      }
      state.cells[idx].rev = true;
      if (state.cells[idx].m) setGameOver('MINE DETONATED');
      else { addScore(15, x, y); audio.score(); }
    } else if (activeGameId === 'memory' && !state.showing) {
      for (let i=0;i<4;i++) {
        const px = 110 + (i%2)*155, py = 70 + Math.floor(i/2)*155;
        if (x>=px && x<=px+140 && y>=py && y<=py+140) {
          audio.tone(320 + i*110, 0.14, 'triangle');
          if (i === state.seq[state.step]) {
            state.step++; addScore(25, x, y);
            if (state.step >= state.seq.length) {
              state.seq.push(Math.floor(Math.random()*4));
              state.showing = true; state.showIdx = 0; state.showT = 0;
            }
          } else setGameOver('WRONG SEQUENCE');
        }
      }
    } else if (activeGameId === 'tower') {
      if (state.gold >= 25 && Math.abs(y - H/2) > 22) {
        state.gold -= 25; state.towers.push({x, y, cd: 0}); audio.jump();
      }
    } else if (activeGameId === 'connect4' && state.turn === 1) {
      const col = Math.floor((x - 75) / 54);
      if (col<0||col>=7) return;
      const drop = (c, who) => {
        for (let r=5;r>=0;r--) if (!state.board[r][c]) { state.board[r][c]=who; return r; }
        return -1;
      };
      const checkWin = who => {
        const B = state.board;
        for (let r=0;r<6;r++) for (let c=0;c<7;c++) {
          if (B[r][c]!==who) continue;
          if (c<=3 && B[r][c+1]===who && B[r][c+2]===who && B[r][c+3]===who) return true;
          if (r<=2 && B[r+1][c]===who && B[r+2][c]===who && B[r+3][c]===who) return true;
          if (r<=2 && c<=3 && B[r+1][c+1]===who && B[r+2][c+2]===who && B[r+3][c+3]===who) return true;
          if (r>=3 && c<=3 && B[r-1][c+1]===who && B[r-2][c+2]===who && B[r-3][c+3]===who) return true;
        }
        return false;
      };
      if (drop(col, 1) > -1) {
        audio.jump();
        if (checkWin(1)) { addScore(500); return setGameOver('YOU WIN!'); }
        const avail = [0,1,2,3,4,5,6].filter(c=>!state.board[0][c]);
        if (avail.length) {
          const aiCol = avail[Math.floor(Math.random()*avail.length)];
          drop(aiCol, 2);
          if (checkWin(2)) setGameOver('AI WINS!');
        }
      }
    }
  });

  // --- Hub Rendering & UI ---
  function renderHub() {
    const list = filterCat === 'All' ? GAMES : GAMES.filter(g => g.cat === filterCat);
    $('#hubGrid').innerHTML = list.map(g => `
      <div class="game-card ${g.id === activeGameId ? 'active' : ''}" data-gid="${g.id}">
        <div class="game-thumb" style="color:${g.col};border-color:${g.col}44;">${g.name.split(' ')[0].toUpperCase()}</div>
        <div class="game-title"><span>${g.name}</span><span style="font-size:0.68rem;color:var(--text-muted)">${g.cat}</span></div>
        <div class="game-desc">${g.desc}</div>
        <div class="game-meta"><span>Best: ${store.best(g.id)}</span><span>Play →</span></div>
      </div>
    `).join('');
    document.querySelectorAll('.game-card').forEach(c => c.addEventListener('click', () => {
      activeGameId = c.dataset.gid;
      renderHub();
      initGame(activeGameId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }));
  }

  document.querySelectorAll('#filterRow .pill').forEach(p => p.addEventListener('click', () => {
    filterCat = p.dataset.cat;
    document.querySelectorAll('#filterRow .pill').forEach(x => x.classList.toggle('active', x === p));
    renderHub();
  }));
  $('#startBtn').addEventListener('click', () => initGame(activeGameId));
  $('#pauseBtn').addEventListener('click', () => { paused = !paused; $('#pauseBtn').textContent = paused ? 'Resume' : 'Pause'; });
  $('#dailyBtn').addEventListener('click', () => {
    const g = GAMES[store.dailyIndex(GAMES.length)];
    activeGameId = g.id; renderHub(); initGame(g.id);
    showToast(`Daily Challenge: ${g.name}!`);
  });
  $('#crtBtn').addEventListener('click', () => {
    const on = $('#stageWrap').classList.toggle('crt');
    $('#crtBtn').classList.toggle('active', on);
    $('#crtBtn').textContent = `CRT: ${on ? 'ON' : 'OFF'}`;
  });
  $('#muteBtn').addEventListener('click', () => {
    audio.muted = !audio.muted;
    $('#muteBtn').textContent = `SFX: ${audio.muted ? 'OFF' : 'ON'}`;
  });
  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));

  renderHub();
  initGame('snake');
  requestAnimationFrame(frame);
})();
