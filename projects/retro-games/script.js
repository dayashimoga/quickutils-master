(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const { audio, juice, store, keys } = window.ArcadeEngine;
  const { drawStarfighter, drawAlien, drawSportsCar, drawBevelBrick, thumbSvg } = window.RetroSprites;
  const canvas = $('#arcadeCanvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;

  const WORDS = ['CRYPT','NEONZ','LASER','ORBIT','SOLAR','PULSE','PIXEL','GHOST','TURBO','SYNTH','CYBER','FLASH','BLADE','DRIVE','FLAME','CLOUD'];
  const GAMES = [
    { id: 'snake',       name: 'Neon Snake DX',      cat: 'Classic', col: '#10b981', desc: 'Glossy segmented snake, wrap portals & glowing food.', hint: 'Arrows / WASD to steer' },
    { id: 'tetris',      name: 'Tetris DX',          cat: 'Puzzle',  col: '#8b5cf6', desc: '7-bag randomizer, ghost piece & hard drop (Space).', hint: 'Arrows move/rotate · Space drop' },
    { id: 'g2048',       name: '2048 Neon',          cat: 'Puzzle',  col: '#f59e0b', desc: 'Slide & merge glowing tiles to 2048 with U Undo.', hint: 'Arrows slide · U Undo' },
    { id: 'asteroids',   name: 'Astro Blaster',      cat: 'Shooter', col: '#38bdf8', desc: 'Metallic starfighter, thrust flames & splitting rocks.', hint: 'Left/Right rotate · Up thrust · Space fire' },
    { id: 'invaders',    name: 'Space Invaders DX',  cat: 'Shooter', col: '#22d3ee', desc: 'Armored animated aliens & rapid plasma bolts.', hint: 'Left/Right move · Space fire' },
    { id: 'breakout',    name: 'Neon Breakout',      cat: 'Classic', col: '#ec4899', desc: 'Beveled metallic bricks & high-speed neon ball.', hint: 'Left/Right paddle' },
    { id: 'pong',        name: 'Cyber Pong',         cat: 'Classic', col: '#6366f1', desc: 'Spin physics, speed ramp & smart AI.', hint: 'Up/Down paddle' },
    { id: 'pacman',      name: 'Pac-Maze Runner',    cat: 'Action',  col: '#facc15', desc: '4 ghost AI chasers, power pellets & warp tunnels.', hint: 'Arrows / WASD navigate' },
    { id: 'flappy',      name: 'Flappy Neon',        cat: 'Action',  col: '#f472b6', desc: 'Synthwave skyline & tight one-tap physics.', hint: 'Space / Click / Up flap' },
    { id: 'racer',       name: 'Cyber Racer',        cat: 'Action',  col: '#fb923c', desc: 'Detailed sports cars, nitro boost & highway lanes.', hint: 'Left/Right steer · Space Nitro' },
    { id: 'minesweeper', name: 'Minesweeper Pro',    cat: 'Puzzle',  col: '#94a3b8', desc: 'Safe first click, right-click flags & timer.', hint: 'Click reveal · Right-click flag' },
    { id: 'memory',      name: 'Memory Matrix',      cat: 'Puzzle',  col: '#a855f7', desc: 'Simon Neon musical synth pads.', hint: 'Watch sequence, click pads' },
    { id: 'tower',       name: 'Tower Defense Mini', cat: 'Action',  col: '#14b8a6', desc: 'Place laser turrets ($25) to stop waves.', hint: 'Click tile outside road' },
    { id: 'connect4',    name: 'Connect 4 AI',       cat: 'Puzzle',  col: '#ef4444', desc: 'Glowing disc drops vs AI opponent.', hint: 'Click column to drop disc' },
    { id: 'galaxy',      name: 'Galaxy Shooter',     cat: 'Shooter', col: '#06b6d4', desc: 'Multi-wing starfighter vs armored alien waves.', hint: 'WASD/Arrows move · Auto-fire' },
    { id: 'pinball',     name: 'Neon Pinball',       cat: 'Classic', col: '#f472b6', desc: 'Glowing bumpers, angled flippers & neon physics.', hint: 'Left/Right arrows flip!' },
    { id: 'frogger',     name: 'Frogger Neon',       cat: 'Action',  col: '#22c55e', desc: 'Dodge sports cars & ride drifting river logs.', hint: 'Arrows hop to top goal' },
    { id: 'missile',     name: 'Missile Command',    cat: 'Shooter', col: '#ef4444', desc: 'Intercept incoming MIRVs with plasma blasts.', hint: 'Click sky to detonate blast' },
    { id: 'wordle',      name: 'Cipher Wordle',      cat: 'Puzzle',  col: '#10b981', desc: '5-letter neon word puzzle (type + Enter).', hint: 'Type letters A-Z · Enter submit' },
    { id: 'match3',      name: 'Hexa-Match Neon',    cat: 'Puzzle',  col: '#38bdf8', desc: 'Click adjacent gems to match 3+ & cascade!', hint: 'Click two adjacent gems' }
  ];

  let activeGameId = 'galaxy';
  let filterCat = 'All';
  let running = false;
  let paused = false;
  let score = 0;
  let state = {};
  let toastTimer = null;

  function showToast(msg) {
    const el = $('#quToast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }
  function addScore(pts, x = W / 2, y = H / 2) {
    score += pts; $('#scoreVal').textContent = score;
    if (store.record(activeGameId, score)) { $('#bestVal').textContent = score; renderHub(); }
    if (pts > 0) juice.popup(x, y, `+${pts}`);
  }
  function setGameOver(msg = 'GAME OVER') {
    running = false; state.over = true; state.overMsg = msg;
    audio.over(); juice.triggerShake(10); $('#extraHud').textContent = msg;
  }

  function initGame(id) {
    score = 0; $('#scoreVal').textContent = '0'; $('#bestVal').textContent = store.best(id);
    const meta = GAMES.find(g => g.id === id);
    $('#activeGameTitle').textContent = meta.name;
    $('#controlsHint').textContent = meta.hint;
    $('#extraHud').textContent = 'Playing';
    running = true; paused = false; state = { over: false, t: 0 };

    if (id === 'snake') {
      state = { ...state, snake: [{x:10,y:10},{x:9,y:10},{x:8,y:10}], dir: {x:1,y:0}, nextDir: {x:1,y:0}, food: {x:16,y:10}, step: 0, rate: 0.11 };
    } else if (id === 'tetris') {
      const shapes = [[[1,1,1,1]],[[1,1],[1,1]],[[0,1,0],[1,1,1]],[[1,0,0],[1,1,1]],[[0,0,1],[1,1,1]],[[0,1,1],[1,1,0]],[[1,1,0],[0,1,1]]];
      const cols = ['#38bdf8','#facc15','#a855f7','#3b82f6','#f97316','#10b981','#ef4444'];
      state = { ...state, board: Array.from({length:20},()=>Array(10).fill(0)), shapes, cols, bag: [], cur: null, dropT: 0 };
      spawnTetro();
    } else if (id === 'g2048') {
      state = { ...state, b: Array.from({length:4},()=>Array(4).fill(0)), prev: null };
      spawn2048(); spawn2048();
    } else if (id === 'asteroids') {
      state = { ...state, ship: {x:W/2,y:H/2,vx:0,vy:0,a:-Math.PI/2}, bullets: [], rocks: Array.from({length:6},()=>({x:Math.random()*W,y:Math.random()*120,vx:(Math.random()-0.5)*90,vy:40+Math.random()*60,r:28})), cd: 0 };
    } else if (id === 'invaders') {
      const aliens = [];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) aliens.push({x:60+c*46,y:50+r*36,alive:true,col:['#f43f5e','#f59e0b','#8b5cf6','#22d3ee'][r]});
      state = { ...state, px: W/2, bullets: [], aliens, dir: 1, cd: 0 };
    } else if (id === 'breakout') {
      const bricks = [];
      const cols = ['#ec4899','#8b5cf6','#38bdf8','#10b981','#f59e0b'];
      for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) bricks.push({x:26+c*52,y:45+r*24,w:46,h:17,alive:true,col:cols[r]});
      state = { ...state, px: W/2, balls: [{x:W/2,y:H-60,vx:180,vy:-220}], bricks };
    } else if (id === 'pong') {
      state = { ...state, p1: H/2, p2: H/2, ball: {x:W/2,y:H/2,vx:220,vy:130} };
    } else if (id === 'pacman') {
      const dots = [];
      for (let y = 40; y < H - 30; y += 36) for (let x = 40; x < W - 30; x += 36) dots.push({x,y,eaten:false,pow:(x===40&&y===40)||(x>440&&y>360)});
      state = { ...state, px: W/2, py: H/2, vx: 130, vy: 0, dots, fright: 0, ghosts: [
        {x:60,y:60,col:'#ef4444'},{x:W-60,y:60,col:'#f472b6'},{x:60,y:H-60,col:'#38bdf8'},{x:W-60,y:H-60,col:'#fb923c'}
      ]};
    } else if (id === 'flappy') {
      state = { ...state, y: H/2, vy: 0, pipes: [{x:W+40, gapY:180},{x:W+260, gapY:250}] };
    } else if (id === 'racer') {
      state = { ...state, lane: 1, x: W/2, cars: [{lane:0,y:-60,col:'#ef4444'},{lane:2,y:-240,col:'#f59e0b'}], speed: 240, scroll: 0 };
    } else if (id === 'minesweeper') {
      state = { ...state, first: true, cells: Array.from({length:80},()=>({m:false,rev:false,flag:false,n:0})) };
    } else if (id === 'memory') {
      state = { ...state, seq: [Math.floor(Math.random()*4)], step: 0, showing: true, showIdx: 0, showT: 0, lit: -1 };
    } else if (id === 'tower') {
      state = { ...state, gold: 100, lives: 10, towers: [], enemies: [], bullets: [], spawnT: 0, wave: 1 };
    } else if (id === 'connect4') {
      state = { ...state, board: Array.from({length:6},()=>Array(7).fill(0)), turn: 1 };
    } else if (id === 'galaxy') {
      state = { ...state, px: W/2, py: H-55, bullets: [], enemies: [], spawnT: 0, cd: 0, stars: Array.from({length:75},()=>({x:Math.random()*W,y:Math.random()*H,s:1+Math.random()*2.2})) };
    } else if (id === 'pinball') {
      state = { ...state, ball: {x: W/2+15, y: 80, vx: 120, vy: 60}, bumpers: [{x:180,y:140,r:24,hit:0},{x:340,y:140,r:24,hit:0},{x:260,y:215,r:22,hit:0}], lFlip: 0, rFlip: 0 };
    } else if (id === 'frogger') {
      state = { ...state, fx: W/2, fy: H-30, cars: [{x:60,y:340,sp:120,col:'#ef4444'},{x:320,y:290,sp:-140,col:'#f59e0b'},{x:160,y:240,sp:160,col:'#a855f7'}], logs: [{x:40,y:140,sp:70,w:110},{x:260,y:95,sp:-80,w:120}] };
    } else if (id === 'missile') {
      state = { ...state, cities: [60,130,200,320,390,460].map(x=>({x,alive:true})), missiles: [], blasts: [], spawnT: 0 };
    } else if (id === 'wordle') {
      state = { ...state, target: WORDS[Math.floor(Math.random()*WORDS.length)], guesses: [], cur: '', over: false };
    } else if (id === 'match3') {
      const gems = Array.from({length:6},()=>Array.from({length:6},()=>Math.floor(Math.random()*5)));
      state = { ...state, gems, sel: null };
    }
  }

  function spawnTetro() {
    if (!state.bag.length) state.bag = [0,1,2,3,4,5,6].sort(()=>Math.random()-0.5);
    const idx = state.bag.pop();
    state.cur = { m: state.shapes[idx].map(r=>r.slice()), col: state.cols[idx], x: 3, y: 0 };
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
      while (a.length<4) a.push(0); return a;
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

  let lastTs = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    if (running && !paused && !state.over) { state.t += dt; updateGame(dt); }
    juice.update(dt);

    ctx.save();
    if (juice.shake > 0.2) ctx.translate((Math.random()-0.5)*juice.shake, (Math.random()-0.5)*juice.shake);
    ctx.fillStyle = '#05070e'; ctx.fillRect(0, 0, W, H);
    drawGame();
    juice.draw(ctx);
    if (state.over) {
      ctx.fillStyle = 'rgba(5,7,14,0.8)'; ctx.fillRect(0, 0, W, H);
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
          addScore(25, head.x*20, head.y*20); audio.score(); juice.burst(head.x*20+10, head.y*20+10, '#10b981');
          state.food = { x: Math.floor(Math.random()*26), y: Math.floor(Math.random()*22) };
          state.rate = Math.max(0.055, state.rate * 0.985);
        } else state.snake.pop();
      }
    } else if (activeGameId === 'tetris') {
      state.dropT += dt;
      if (state.dropT > 0.45) { state.dropT = 0; if (!tetroCollide(state.cur.m, state.cur.x, state.cur.y+1)) state.cur.y++; else lockTetro(); }
    } else if (activeGameId === 'asteroids') {
      const s = state.ship;
      if (keys.has('ArrowLeft')||keys.has('a')) s.a -= 3.6*dt;
      if (keys.has('ArrowRight')||keys.has('d')) s.a += 3.6*dt;
      if (keys.has('ArrowUp')||keys.has('w')) { s.vx += Math.cos(s.a)*220*dt; s.vy += Math.sin(s.a)*220*dt; }
      s.x=(s.x+s.vx*dt+W)%W; s.y=(s.y+s.vy*dt+H)%H; s.vx*=0.99; s.vy*=0.99;
      state.cd = Math.max(0, state.cd-dt);
      if (keys.has(' ') && state.cd<=0) { state.bullets.push({x:s.x,y:s.y,vx:Math.cos(s.a)*360,vy:Math.sin(s.a)*360,life:1.2}); state.cd=0.2; audio.laser(); }
      state.bullets = state.bullets.filter(b=>{ b.x=(b.x+b.vx*dt+W)%W; b.y=(b.y+b.vy*dt+H)%H; b.life-=dt; return b.life>0; });
      state.rocks.forEach(r=>{ r.x=(r.x+r.vx*dt+W)%W; r.y=(r.y+r.vy*dt+H)%H; if (Math.hypot(r.x-s.x,r.y-s.y)<r.r+9) setGameOver('HULL BREACH'); });
      for (let i=state.rocks.length-1;i>=0;i--) {
        const r = state.rocks[i];
        const bi = state.bullets.findIndex(b=>Math.hypot(b.x-r.x,b.y-r.y)<r.r);
        if (bi>-1) {
          state.bullets.splice(bi,1); state.rocks.splice(i,1); addScore(50,r.x,r.y); audio.hit(); juice.burst(r.x,r.y,'#38bdf8');
          if (r.r>15) for (let k=0;k<2;k++) state.rocks.push({x:r.x,y:r.y,vx:(Math.random()-0.5)*140,vy:(Math.random()-0.5)*140,r:r.r*0.58});
        }
      }
      if (!state.rocks.length) for (let k=0;k<6;k++) state.rocks.push({x:Math.random()*W,y:0,vx:(Math.random()-0.5)*110,vy:60+Math.random()*50,r:28});
    } else if (activeGameId === 'invaders') {
      if (keys.has('ArrowLeft')||keys.has('a')) state.px = Math.max(24, state.px-260*dt);
      if (keys.has('ArrowRight')||keys.has('d')) state.px = Math.min(W-24, state.px+260*dt);
      state.cd = Math.max(0, state.cd-dt);
      if (keys.has(' ') && state.cd<=0) { state.bullets.push({x:state.px,y:H-38}); state.cd=0.2; audio.laser(); }
      state.bullets = state.bullets.filter(b=>{ b.y-=400*dt; return b.y>0; });
      let edge = false;
      state.aliens.forEach(a=>{ if(!a.alive) return; a.x+=state.dir*52*dt; if(a.x<26||a.x>W-26) edge=true; if(a.y>H-55) setGameOver('INVADED!'); });
      if (edge) { state.dir*=-1; state.aliens.forEach(a=>a.y+=16); }
      state.aliens.forEach(a=>{ if(!a.alive) return; const bi = state.bullets.findIndex(b=>Math.abs(b.x-a.x)<16&&Math.abs(b.y-a.y)<14); if(bi>-1){ a.alive=false; state.bullets.splice(bi,1); addScore(40,a.x,a.y); audio.hit(); juice.burst(a.x,a.y,a.col); } });
      if (state.aliens.every(a=>!a.alive)) initGame('invaders');
    } else if (activeGameId === 'breakout') {
      if (keys.has('ArrowLeft')||keys.has('a')) state.px = Math.max(46, state.px-340*dt);
      if (keys.has('ArrowRight')||keys.has('d')) state.px = Math.min(W-46, state.px+340*dt);
      state.balls.forEach(b=>{
        b.x+=b.vx*dt; b.y+=b.vy*dt;
        if(b.x<8||b.x>W-8) b.vx*=-1; if(b.y<8) b.vy*=-1;
        if(b.y>H-34&&b.y<H-16&&Math.abs(b.x-state.px)<48) { b.vy=-Math.abs(b.vy); b.vx+=(b.x-state.px)*3; audio.jump(); }
        state.bricks.forEach(br=>{ if(br.alive&&b.x>br.x&&b.x<br.x+br.w&&b.y>br.y&&b.y<br.y+br.h){ br.alive=false; b.vy*=-1; addScore(30,br.x+20,br.y); audio.hit(); juice.burst(br.x+20,br.y+8,br.col); } });
      });
      state.balls = state.balls.filter(b=>b.y<H+12);
      if (!state.balls.length) setGameOver('BALL LOST');
      if (state.bricks.every(b=>!b.alive)) initGame('breakout');
    } else if (activeGameId === 'pong') {
      if (keys.has('ArrowUp')) state.p1 = Math.max(40, state.p1-300*dt);
      if (keys.has('ArrowDown')) state.p1 = Math.min(H-40, state.p1+300*dt);
      state.p2 += Math.sign(state.ball.y-state.p2)*210*dt;
      const b=state.ball; b.x+=b.vx*dt; b.y+=b.vy*dt;
      if(b.y<8||b.y>H-8) b.vy*=-1;
      if(b.x<32&&Math.abs(b.y-state.p1)<44) { b.vx=Math.abs(b.vx)*1.06; b.vy+=(b.y-state.p1)*2; audio.jump(); }
      if(b.x>W-32&&Math.abs(b.y-state.p2)<44) { b.vx=-Math.abs(b.vx)*1.06; audio.jump(); }
      if(b.x>W) { addScore(100); b.x=W/2; b.y=H/2; b.vx=-220; audio.score(); }
      if(b.x<0) setGameOver('AI SCORED');
    } else if (activeGameId === 'pacman') {
      if (keys.has('ArrowLeft')||keys.has('a')) { state.vx=-135; state.vy=0; }
      if (keys.has('ArrowRight')||keys.has('d')) { state.vx=135; state.vy=0; }
      if (keys.has('ArrowUp')||keys.has('w')) { state.vx=0; state.vy=-135; }
      if (keys.has('ArrowDown')||keys.has('s')) { state.vx=0; state.vy=135; }
      state.px=(state.px+state.vx*dt+W)%W; state.py=Math.max(20,Math.min(H-20,state.py+state.vy*dt));
      state.fright = Math.max(0, state.fright-dt);
      state.dots.forEach(d=>{ if(!d.eaten&&Math.hypot(d.x-state.px,d.y-state.py)<15){ d.eaten=true; addScore(d.pow?50:10,d.x,d.y); audio.score(); if(d.pow) state.fright=6; } });
      state.ghosts.forEach(g=>{
        const dir = state.fright>0 ? -1 : 1;
        g.x+=Math.sign(state.px-g.x)*dir*68*dt; g.y+=Math.sign(state.py-g.y)*dir*68*dt;
        if(Math.hypot(g.x-state.px,g.y-state.py)<18){ if(state.fright>0){ g.x=40; g.y=40; addScore(200); audio.hit(); } else setGameOver('CAUGHT'); }
      });
      if (state.dots.every(d=>d.eaten)) initGame('pacman');
    } else if (activeGameId === 'flappy') {
      state.vy += 680*dt; state.y += state.vy*dt;
      if (state.y<10||state.y>H-10) setGameOver('CRASHED');
      state.pipes.forEach(p=>{ p.x-=165*dt; if(p.x<-40){ p.x=W+40; p.gapY=100+Math.random()*220; addScore(20); audio.score(); } if(Math.abs(p.x-120)<28&&Math.abs(state.y-p.gapY)>62) setGameOver('PIPE HIT'); });
    } else if (activeGameId === 'racer') {
      const nitro = keys.has(' ') ? 1.8 : 1;
      state.scroll = (state.scroll + state.speed*nitro*dt) % 40;
      state.x += ((140 + state.lane*120) - state.x) * 12 * dt;
      addScore(Math.round(dt*12*nitro));
      state.cars.forEach(c=>{ c.y+=state.speed*nitro*dt; if(c.y>H+50){ c.y=-60; c.lane=Math.floor(Math.random()*3); } if(Math.abs((140+c.lane*120)-state.x)<32&&Math.abs(c.y-(H-80))<48) setGameOver('WRECKED'); });
    } else if (activeGameId === 'memory') {
      if (state.showing) {
        state.showT += dt;
        if (state.showT > 0.65) {
          state.showT = 0;
          if (state.showIdx < state.seq.length) { state.lit = state.seq[state.showIdx++]; audio.tone(320+state.lit*110,0.18,'triangle'); }
          else { state.lit = -1; state.showing = false; state.step = 0; }
        }
      }
    } else if (activeGameId === 'tower') {
      state.spawnT += dt;
      if (state.spawnT > 1.35) { state.spawnT = 0; state.enemies.push({x:0,y:H/2,hp:3+state.wave,sp:60}); }
      state.enemies.forEach(e=>{ e.x+=e.sp*dt; if(e.x>W){ state.lives--; e.hp=0; if(state.lives<=0) setGameOver('BASE OVERRUN'); } });
      state.towers.forEach(t=>{
        t.cd = Math.max(0, (t.cd||0)-dt);
        const tgt = state.enemies.find(e=>e.hp>0&&Math.hypot(e.x-t.x,e.y-t.y)<120);
        if (tgt && t.cd<=0) { t.cd=0.55; tgt.hp-=2; audio.laser(); state.bullets.push({x1:t.x,y1:t.y,x2:tgt.x,y2:tgt.y,life:0.12}); if(tgt.hp<=0){ state.gold+=15; addScore(35,tgt.x,tgt.y); juice.burst(tgt.x,tgt.y,'#14b8a6'); } }
      });
      state.enemies = state.enemies.filter(e=>e.hp>0); state.bullets = state.bullets.filter(b=>{ b.life-=dt; return b.life>0; });
      $('#extraHud').textContent = `Gold: $${state.gold} · Lives: ${state.lives}`;
    } else if (activeGameId === 'galaxy') {
      if (keys.has('ArrowLeft')||keys.has('a')) state.px = Math.max(24, state.px-290*dt);
      if (keys.has('ArrowRight')||keys.has('d')) state.px = Math.min(W-24, state.px+290*dt);
      if (keys.has('ArrowUp')||keys.has('w')) state.py = Math.max(40, state.py-240*dt);
      if (keys.has('ArrowDown')||keys.has('s')) state.py = Math.min(H-28, state.py+240*dt);
      state.stars.forEach(s=>{ s.y=(s.y+s.s*65*dt)%H; });
      state.cd = Math.max(0, state.cd-dt);
      if (state.cd<=0) { state.bullets.push({x:state.px-10,y:state.py-14},{x:state.px+10,y:state.py-14}); state.cd=0.17; }
      state.bullets = state.bullets.filter(b=>{ b.y-=440*dt; return b.y>0; });
      state.spawnT += dt;
      if (state.spawnT > 0.65) { state.spawnT = 0; state.enemies.push({x:36+Math.random()*(W-72),y:-24,hp:2,col:['#f43f5e','#a855f7','#f59e0b'][Math.floor(Math.random()*3)]}); }
      state.enemies.forEach(e=>{
        e.y+=115*dt;
        if(Math.hypot(e.x-state.px,e.y-state.py)<24) setGameOver('SHIP DESTROYED');
        const bi = state.bullets.findIndex(b=>Math.hypot(b.x-e.x,b.y-e.y)<18);
        if(bi>-1){ state.bullets.splice(bi,1); e.hp--; if(e.hp<=0){ addScore(50,e.x,e.y); audio.hit(); juice.burst(e.x,e.y,e.col); } }
      });
      state.enemies = state.enemies.filter(e=>e.hp>0&&e.y<H+30);
    } else if (activeGameId === 'pinball') {
      const b = state.ball;
      b.vy += 420*dt; b.x += b.vx*dt; b.y += b.vy*dt;
      if (b.x<12||b.x>W-12) { b.x=Math.max(12,Math.min(W-12,b.x)); b.vx*=-0.9; }
      if (b.y<12) { b.y=12; b.vy=Math.abs(b.vy)*0.9; }
      state.bumpers.forEach(bp=>{
        bp.hit = Math.max(0, bp.hit-dt);
        const dx=b.x-bp.x, dy=b.y-bp.y, d=Math.hypot(dx,dy);
        if (d < bp.r + 10) {
          const nx=dx/d, ny=dy/d; b.vx=nx*320; b.vy=ny*320; bp.hit=0.18;
          addScore(50, bp.x, bp.y); audio.score(); juice.burst(bp.x, bp.y, '#f472b6', 8);
        }
      });
      state.lFlip = keys.has('ArrowLeft') ? 1 : 0;
      state.rFlip = keys.has('ArrowRight') ? 1 : 0;
      if (b.y > H-52 && b.y < H-26) {
        if (b.x > 130 && b.x < 250 && state.lFlip) { b.vy = -420; b.vx += 80; audio.jump(); }
        if (b.x > 270 && b.x < 390 && state.rFlip) { b.vy = -420; b.vx -= 80; audio.jump(); }
      }
      if (b.y > H+15) setGameOver('DRAINED!');
    } else if (activeGameId === 'frogger') {
      state.cars.forEach(c=>{
        c.x += c.sp*dt;
        if (c.x < -50) c.x = W+50; if (c.x > W+50) c.x = -50;
        if (Math.abs(c.x-state.fx)<30 && Math.abs(c.y-state.fy)<26) setGameOver('SQUISHED!');
      });
      state.logs.forEach(l=>{ l.x+=l.sp*dt; if(l.x<-130) l.x=W+20; if(l.x>W+130) l.x=-120; });
      if (state.fy < 165 && state.fy > 75) {
        const onLog = state.logs.find(l => Math.abs(l.y-state.fy)<28 && state.fx>=l.x-10 && state.fx<=l.x+l.w+10);
        if (!onLog) setGameOver('SPLASH!');
        else state.fx += onLog.sp*dt;
      }
      if (state.fy <= 55) { addScore(150, state.fx, state.fy); audio.score(); state.fx=W/2; state.fy=H-30; }
    } else if (activeGameId === 'missile') {
      state.spawnT += dt;
      if (state.spawnT > 1.25) {
        state.spawnT = 0;
        const targets = state.cities.filter(c=>c.alive);
        if (targets.length) {
          const t = targets[Math.floor(Math.random()*targets.length)];
          const sx = Math.random()*W;
          state.missiles.push({ sx, sy: 0, x: sx, y: 0, tx: t.x, ty: H-22, sp: 78 });
        }
      }
      state.missiles.forEach(m=>{
        const dx=m.tx-m.x, dy=m.ty-m.y, d=Math.hypot(dx,dy);
        if (d < 6) {
          m.dead = true;
          const hit = state.cities.find(c=>c.alive && Math.abs(c.x-m.tx)<24);
          if (hit) { hit.alive=false; juice.burst(hit.x, H-22, '#ef4444', 18); audio.over(); }
        } else { m.x += (dx/d)*m.sp*dt; m.y += (dy/d)*m.sp*dt; }
      });
      state.blasts.forEach(bl=>{
        bl.r += 90*dt;
        state.missiles.forEach(m=>{
          if (!m.dead && Math.hypot(m.x-bl.x, m.y-bl.y) < bl.r) {
            m.dead = true; addScore(50, m.x, m.y); audio.hit(); juice.burst(m.x, m.y, '#38bdf8', 10);
          }
        });
      });
      state.missiles = state.missiles.filter(m=>!m.dead);
      state.blasts = state.blasts.filter(b=>b.r < 48);
      if (state.cities.every(c=>!c.alive)) setGameOver('CITIES LOST');
    }
  }

  function drawGame() {
    if (activeGameId === 'snake') {
      ctx.fillStyle = '#ec4899'; ctx.beginPath(); ctx.arc(state.food.x*20+10, state.food.y*20+10, 8, 0, Math.PI*2); ctx.fill();
      state.snake.forEach((s, i) => {
        ctx.fillStyle = i === 0 ? '#6ee7b7' : '#10b981';
        ctx.beginPath(); ctx.roundRect(s.x*20+1, s.y*20+1, 18, 18, 5); ctx.fill();
        if (i === 0) { ctx.fillStyle = '#05070e'; ctx.fillRect(s.x*20+6, s.y*20+6, 3, 3); ctx.fillRect(s.x*20+12, s.y*20+6, 3, 3); }
      });
    } else if (activeGameId === 'tetris') {
      const ox = 150, sz = 21;
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.strokeRect(ox, 10, 10*sz, 20*sz);
      for (let y=0;y<20;y++) for (let x=0;x<10;x++) if (state.board[y][x]) drawBevelBrick(ctx, ox+x*sz+1, 10+y*sz+1, sz-2, sz-2, state.board[y][x]);
      if (state.cur) {
        let gy = state.cur.y; while (!tetroCollide(state.cur.m, state.cur.x, gy+1)) gy++;
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        state.cur.m.forEach((r,dy)=>r.forEach((v,dx)=>{ if(v) ctx.fillRect(ox+(state.cur.x+dx)*sz+1, 10+(gy+dy)*sz+1, sz-2, sz-2); }));
        state.cur.m.forEach((r,dy)=>r.forEach((v,dx)=>{ if(v) drawBevelBrick(ctx, ox+(state.cur.x+dx)*sz+1, 10+(state.cur.y+dy)*sz+1, sz-2, sz-2, state.cur.col); }));
      }
    } else if (activeGameId === 'g2048') {
      const ox = 70, oy = 30, sz = 90;
      const cols = {0:'#131622',2:'#1e293b',4:'#334155',8:'#f97316',16:'#ea580c',32:'#ef4444',64:'#dc2626',128:'#eab308',256:'#ca8a04',512:'#10b981',1024:'#38bdf8',2048:'#8b5cf6'};
      for (let r=0;r<4;r++) for (let c=0;c<4;c++) {
        const v = state.b[r][c];
        drawBevelBrick(ctx, ox+c*96, oy+r*96, sz, sz, cols[v] || '#8b5cf6');
        if (v) { ctx.fillStyle = '#fff'; ctx.font = '800 24px JetBrains Mono'; ctx.textAlign = 'center'; ctx.fillText(v, ox+c*96+sz/2, oy+r*96+sz/2+8); }
      }
    } else if (activeGameId === 'asteroids') {
      drawStarfighter(ctx, state.ship.x, state.ship.y, state.ship.a + Math.PI/2, keys.has('ArrowUp')?1.5:0.4);
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
      state.rocks.forEach(r => { ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI*2); ctx.stroke(); });
      ctx.fillStyle = '#fde047'; state.bullets.forEach(b => ctx.fillRect(b.x-2, b.y-2, 4, 4));
    } else if (activeGameId === 'invaders') {
      drawStarfighter(ctx, state.px, H-26, 0, 0.8);
      const fr = Math.floor(state.t * 3) % 2;
      state.aliens.forEach(a => { if (a.alive) drawAlien(ctx, a.x, a.y, a.col, fr); });
      ctx.fillStyle = '#38bdf8'; state.bullets.forEach(b => ctx.fillRect(b.x-2, b.y-8, 4, 12));
    } else if (activeGameId === 'breakout') {
      drawBevelBrick(ctx, state.px-44, H-26, 88, 12, '#e2e8f0');
      state.bricks.forEach(b => { if (b.alive) drawBevelBrick(ctx, b.x, b.y, b.w, b.h, b.col); });
      ctx.fillStyle = '#38bdf8'; state.balls.forEach(b => { ctx.beginPath(); ctx.arc(b.x, b.y, 7, 0, Math.PI*2); ctx.fill(); });
    } else if (activeGameId === 'pong') {
      drawBevelBrick(ctx, 18, state.p1-40, 10, 80, '#8b5cf6');
      drawBevelBrick(ctx, W-28, state.p2-40, 10, 80, '#ec4899');
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(state.ball.x, state.ball.y, 8, 0, Math.PI*2); ctx.fill();
    } else if (activeGameId === 'pacman') {
      state.dots.forEach(d => { if (!d.eaten) { ctx.fillStyle = d.pow ? '#f472b6' : '#fde68a'; ctx.beginPath(); ctx.arc(d.x, d.y, d.pow?6:2.5, 0, Math.PI*2); ctx.fill(); } });
      const chomp = 0.1 + Math.abs(Math.sin(state.t * 10)) * 0.4;
      ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(state.px, state.py, 13, chomp, Math.PI*2-chomp); ctx.lineTo(state.px, state.py); ctx.fill();
      state.ghosts.forEach(g => {
        ctx.fillStyle = state.fright > 0 ? '#3b82f6' : g.col; ctx.beginPath(); ctx.arc(g.x, g.y, 12, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(g.x-6, g.y-4, 4, 4); ctx.fillRect(g.x+2, g.y-4, 4, 4);
      });
    } else if (activeGameId === 'flappy') {
      state.pipes.forEach(p => { drawBevelBrick(ctx, p.x-22, 0, 44, p.gapY-62, '#10b981'); drawBevelBrick(ctx, p.x-22, p.gapY+62, 44, H, '#10b981'); });
      ctx.fillStyle = '#f472b6'; ctx.beginPath(); ctx.arc(120, state.y, 13, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(123, state.y-6, 5, 5);
    } else if (activeGameId === 'racer') {
      ctx.fillStyle = '#1e293b'; ctx.fillRect(80, 0, 360, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.setLineDash([18, 22]); ctx.lineDashOffset = -state.scroll;
      ctx.beginPath(); ctx.moveTo(200,0); ctx.lineTo(200,H); ctx.moveTo(320,0); ctx.lineTo(320,H); ctx.stroke(); ctx.setLineDash([]);
      drawSportsCar(ctx, state.x, H-80, '#38bdf8', false);
      state.cars.forEach(c => drawSportsCar(ctx, 140+c.lane*120, c.y, c.col, true));
    } else if (activeGameId === 'minesweeper') {
      const ox = 60, oy = 40, sz = 40;
      state.cells.forEach((c, i) => {
        const x = ox + (i%10)*sz, y = oy + Math.floor(i/10)*sz;
        drawBevelBrick(ctx, x+2, y+2, sz-4, sz-4, c.rev ? '#1e293b' : '#334155');
        ctx.font = '700 16px JetBrains Mono'; ctx.textAlign = 'center';
        if (c.rev && c.m) { ctx.fillStyle = '#ef4444'; ctx.fillText('*', x+sz/2, y+26); }
        else if (c.rev && c.n) { ctx.fillStyle = '#38bdf8'; ctx.fillText(c.n, x+sz/2, y+26); }
        else if (c.flag) { ctx.fillStyle = '#f59e0b'; ctx.fillText('F', x+sz/2, y+26); }
      });
    } else if (activeGameId === 'memory') {
      const cols = ['#ef4444','#10b981','#38bdf8','#f59e0b'];
      for (let i=0;i<4;i++) {
        ctx.globalAlpha = state.lit === i ? 1 : 0.45;
        drawBevelBrick(ctx, 110+(i%2)*155, 70+Math.floor(i/2)*155, 140, 140, state.lit === i ? '#ffffff' : cols[i]);
      }
      ctx.globalAlpha = 1;
    } else if (activeGameId === 'tower') {
      ctx.strokeStyle = 'rgba(20,184,166,0.35)'; ctx.lineWidth = 28;
      ctx.beginPath(); ctx.moveTo(0, H/2); ctx.lineTo(W, H/2); ctx.stroke(); ctx.lineWidth = 2;
      state.towers.forEach(t => { ctx.fillStyle = '#8b5cf6'; ctx.beginPath(); ctx.arc(t.x, t.y, 12, 0, Math.PI*2); ctx.fill(); });
      state.enemies.forEach(e => drawAlien(ctx, e.x, e.y, '#ef4444', 0));
      ctx.strokeStyle = '#38bdf8'; state.bullets.forEach(b => { ctx.beginPath(); ctx.moveTo(b.x1,b.y1); ctx.lineTo(b.x2,b.y2); ctx.stroke(); });
    } else if (activeGameId === 'connect4') {
      const ox = 75, oy = 40, sz = 54;
      drawBevelBrick(ctx, ox-8, oy-8, 7*sz+16, 6*sz+16, '#1e1b4b');
      for (let r=0;r<6;r++) for (let c=0;c<7;c++) {
        const v = state.board[r][c];
        ctx.fillStyle = v===1 ? '#ef4444' : v===2 ? '#facc15' : '#0b0d14';
        ctx.beginPath(); ctx.arc(ox+c*sz+sz/2, oy+r*sz+sz/2, 21, 0, Math.PI*2); ctx.fill();
      }
    } else if (activeGameId === 'galaxy') {
      ctx.fillStyle = 'rgba(255,255,255,0.65)'; state.stars.forEach(s => ctx.fillRect(s.x, s.y, s.s, s.s));
      const fr = Math.floor(state.t * 4) % 2;
      drawStarfighter(ctx, state.px, state.py, 0, 1.2);
      state.enemies.forEach(e => drawAlien(ctx, e.x, e.y, e.col, fr));
      ctx.fillStyle = '#38bdf8'; state.bullets.forEach(b => ctx.fillRect(b.x-2, b.y-10, 4, 14));
    } else if (activeGameId === 'pinball') {
      state.bumpers.forEach(bp => {
        ctx.fillStyle = bp.hit > 0 ? '#fff' : '#f472b6';
        ctx.beginPath(); ctx.arc(bp.x, bp.y, bp.r, 0, Math.PI*2); ctx.fill();
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3; ctx.stroke();
      });
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(135, H-40); ctx.lineTo(240, state.lFlip ? H-78 : H-24); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(W-135, H-40); ctx.lineTo(W-240, state.rFlip ? H-78 : H-24); ctx.stroke();
      ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(state.ball.x, state.ball.y, 10, 0, Math.PI*2); ctx.fill();
    } else if (activeGameId === 'frogger') {
      ctx.fillStyle = '#0c4a6e'; ctx.fillRect(0, 75, W, 95);
      ctx.fillStyle = '#1e293b'; ctx.fillRect(0, 210, W, 165);
      ctx.fillStyle = '#065f46'; ctx.fillRect(0, 0, W, 65);
      state.logs.forEach(l => drawBevelBrick(ctx, l.x, l.y-14, l.w, 28, '#92400e'));
      state.cars.forEach(c => drawSportsCar(ctx, c.x, c.y, c.col, false));
      ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(state.fx, state.fy, 13, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(state.fx-6, state.fy-8, 4, 4); ctx.fillRect(state.fx+2, state.fy-8, 4, 4);
    } else if (activeGameId === 'missile') {
      state.cities.forEach(c => { if (c.alive) drawBevelBrick(ctx, c.x-16, H-32, 32, 24, '#10b981'); });
      state.missiles.forEach(m => {
        ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(m.sx, m.sy); ctx.lineTo(m.x, m.y); ctx.stroke();
        ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(m.x, m.y, 3, 0, Math.PI*2); ctx.fill();
      });
      state.blasts.forEach(bl => {
        ctx.fillStyle = 'rgba(56,189,248,0.42)'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(bl.x, bl.y, bl.r, 0, Math.PI*2); ctx.fill(); ctx.stroke();
      });
    } else if (activeGameId === 'wordle') {
      const ox = 120, oy = 46, sz = 52;
      for (let r = 0; r < 6; r++) {
        const g = state.guesses[r] || (r === state.guesses.length ? state.cur : '');
        const done = r < state.guesses.length;
        for (let c = 0; c < 5; c++) {
          const ch = g[c] || '';
          let bg = '#131622';
          if (done) bg = ch === state.target[c] ? '#10b981' : state.target.includes(ch) ? '#eab308' : '#334155';
          drawBevelBrick(ctx, ox+c*58, oy+r*58, sz, sz, bg);
          if (ch) { ctx.fillStyle = '#fff'; ctx.font = '800 22px JetBrains Mono'; ctx.textAlign = 'center'; ctx.fillText(ch, ox+c*58+sz/2, oy+r*58+34); }
        }
      }
    } else if (activeGameId === 'match3') {
      const cols = ['#ec4899','#38bdf8','#f59e0b','#10b981','#8b5cf6'];
      const ox = 110, oy = 50, sz = 50;
      for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) {
        const isSel = state.sel && state.sel.r === r && state.sel.c === c;
        drawBevelBrick(ctx, ox+c*sz+3, oy+r*sz+3, sz-6, sz-6, cols[state.gems[r][c]]);
        if (isSel) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeRect(ox+c*sz+2, oy+r*sz+2, sz-4, sz-4); }
      }
    }
  }

  function onKey(key) {
    if (key.toLowerCase() === 'f' && activeGameId !== 'wordle') {
      const el = $('#stageWrap');
      if (!document.fullscreenElement) el.requestFullscreen?.();
      else document.exitFullscreen?.();
      return;
    }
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
      if (key==='ArrowUp') { const rot = state.cur.m[0].map((_,i)=>state.cur.m.map(r=>r[i]).reverse()); if (!tetroCollide(rot, state.cur.x, state.cur.y)) state.cur.m = rot; }
      if (key===' ') { while(!tetroCollide(state.cur.m, state.cur.x, state.cur.y+1)) state.cur.y++; lockTetro(); }
    } else if (activeGameId === 'g2048') {
      if (key==='ArrowLeft'||key==='a') slide2048('L');
      if (key==='ArrowRight'||key==='d') slide2048('R');
      if (key==='ArrowUp'||key==='w') slide2048('U');
      if (key==='ArrowDown'||key==='s') slide2048('D');
      if (key.toLowerCase()==='u' && state.prev) { state.b = state.prev; state.prev = null; }
    } else if (activeGameId === 'flappy' && (key===' '||key==='ArrowUp'||key==='w')) { state.vy = -270; audio.jump(); }
    else if (activeGameId === 'racer') {
      if (key==='ArrowLeft'||key==='a') state.lane = Math.max(0, state.lane-1);
      if (key==='ArrowRight'||key==='d') state.lane = Math.min(2, state.lane+1);
    } else if (activeGameId === 'frogger') {
      if (key==='ArrowUp'||key==='w') { state.fy = Math.max(30, state.fy-45); audio.jump(); }
      if (key==='ArrowDown'||key==='s') { state.fy = Math.min(H-30, state.fy+45); audio.jump(); }
      if (key==='ArrowLeft'||key==='a') { state.fx = Math.max(20, state.fx-40); }
      if (key==='ArrowRight'||key==='d') { state.fx = Math.min(W-20, state.fx+40); }
    } else if (activeGameId === 'wordle') {
      if (/^[a-zA-Z]$/.test(key) && state.cur.length < 5) state.cur += key.toUpperCase();
      else if (key === 'Backspace') state.cur = state.cur.slice(0, -1);
      else if (key === 'Enter' && state.cur.length === 5) {
        state.guesses.push(state.cur);
        if (state.cur === state.target) { addScore((7 - state.guesses.length) * 150); return setGameOver('SOLVED!'); }
        state.cur = '';
        if (state.guesses.length >= 6) setGameOver(`WORD: ${state.target}`);
      }
    }
  }

  window.addEventListener('keydown', e => {
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) e.preventDefault();
    keys.add(e.key); onKey(e.key);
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
    if (activeGameId === 'missile') { state.blasts.push({ x, y, r: 4 }); audio.laser(); return; }
    if (activeGameId === 'match3') {
      const c = Math.floor((x - 110) / 50), r = Math.floor((y - 50) / 50);
      if (r<0||r>=6||c<0||c>=6) return;
      if (!state.sel) { state.sel = { r, c }; return; }
      if (Math.abs(state.sel.r-r) + Math.abs(state.sel.c-c) === 1) {
        const tmp = state.gems[r][c]; state.gems[r][c] = state.gems[state.sel.r][state.sel.c]; state.gems[state.sel.r][state.sel.c] = tmp;
        // Clear any 3-in-a-row horizontally or vertically
        let matched = 0;
        const G = state.gems;
        for (let rr=0;rr<6;rr++) for (let cc=0;cc<4;cc++) if (G[rr][cc]===G[rr][cc+1]&&G[rr][cc]===G[rr][cc+2]) { G[rr][cc]=Math.floor(Math.random()*5); G[rr][cc+1]=Math.floor(Math.random()*5); G[rr][cc+2]=Math.floor(Math.random()*5); matched+=3; }
        for (let cc=0;cc<6;cc++) for (let rr=0;rr<4;rr++) if (G[rr][cc]===G[rr+1][cc]&&G[rr][cc]===G[rr+2][cc]) { G[rr][cc]=Math.floor(Math.random()*5); G[rr+1][cc]=Math.floor(Math.random()*5); G[rr+2][cc]=Math.floor(Math.random()*5); matched+=3; }
        if (matched) { addScore(matched*25, x, y); audio.score(); juice.burst(x, y, '#38bdf8'); }
      }
      state.sel = null;
      return;
    }
    if (activeGameId === 'minesweeper') {
      const c = Math.floor((x - 60) / 40), r = Math.floor((y - 40) / 40);
      if (c<0||c>=10||r<0||r>=8) return;
      const idx = r*10+c;
      if (e.button === 2) { state.cells[idx].flag = !state.cells[idx].flag; return; }
      if (state.first) {
        state.first = false; let placed = 0;
        while (placed < 12) { const ri = Math.floor(Math.random()*80); if (ri!==idx && !state.cells[ri].m) { state.cells[ri].m=true; placed++; } }
        for (let i=0;i<80;i++) {
          let n=0, rr=Math.floor(i/10), cc=i%10;
          for (let dr=-1;dr<=1;dr++) for (let dc=-1;dc<=1;dc++) { const nr=rr+dr, nc=cc+dc; if (nr>=0&&nr<8&&nc>=0&&nc<10&&state.cells[nr*10+nc].m) n++; }
          state.cells[i].n = n;
        }
      }
      state.cells[idx].rev = true;
      if (state.cells[idx].m) setGameOver('MINE DETONATED'); else { addScore(15, x, y); audio.score(); }
    } else if (activeGameId === 'memory' && !state.showing) {
      for (let i=0;i<4;i++) {
        const px = 110+(i%2)*155, py = 70+Math.floor(i/2)*155;
        if (x>=px && x<=px+140 && y>=py && y<=py+140) {
          audio.tone(320+i*110, 0.14, 'triangle');
          if (i === state.seq[state.step]) { state.step++; addScore(25, x, y); if (state.step>=state.seq.length) { state.seq.push(Math.floor(Math.random()*4)); state.showing=true; state.showIdx=0; state.showT=0; } }
          else setGameOver('WRONG SEQUENCE');
        }
      }
    } else if (activeGameId === 'tower') {
      if (state.gold >= 25 && Math.abs(y - H/2) > 22) { state.gold -= 25; state.towers.push({x, y, cd: 0}); audio.jump(); }
    } else if (activeGameId === 'connect4' && state.turn === 1) {
      const col = Math.floor((x - 75) / 54); if (col<0||col>=7) return;
      const drop = (c, who) => { for (let r=5;r>=0;r--) if (!state.board[r][c]) { state.board[r][c]=who; return r; } return -1; };
      if (drop(col, 1) > -1) { audio.jump(); addScore(25); const avail = [0,1,2,3,4,5,6].filter(c=>!state.board[0][c]); if (avail.length) drop(avail[Math.floor(Math.random()*avail.length)], 2); }
    }
  });

  function renderHub() {
    const list = filterCat === 'All' ? GAMES : GAMES.filter(g => g.cat === filterCat);
    $('#hubGrid').innerHTML = list.map(g => `
      <div class="game-card ${g.id === activeGameId ? 'active' : ''}" data-gid="${g.id}">
        <div class="game-thumb" style="border-color:${g.col}44;">${thumbSvg(g.id, g.col)}</div>
        <div class="game-title"><span>${g.name}</span><span style="font-size:0.68rem;color:var(--text-muted)">${g.cat}</span></div>
        <div class="game-desc">${g.desc}</div>
        <div class="game-meta"><span>Best: ${store.best(g.id)}</span><span>Play →</span></div>
      </div>
    `).join('');
    document.querySelectorAll('.game-card').forEach(c => c.addEventListener('click', () => {
      activeGameId = c.dataset.gid; renderHub(); initGame(activeGameId);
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
  $('#fullscreenBtn').addEventListener('click', () => onKey('f'));
  $('#dailyBtn').addEventListener('click', () => { const g = GAMES[store.dailyIndex(GAMES.length)]; activeGameId = g.id; renderHub(); initGame(g.id); showToast(`Daily Challenge: ${g.name}!`); });
  $('#crtBtn').addEventListener('click', () => { const on = $('#stageWrap').classList.toggle('crt'); $('#crtBtn').classList.toggle('active', on); $('#crtBtn').textContent = `CRT: ${on ? 'ON' : 'OFF'}`; });
  $('#muteBtn').addEventListener('click', () => { audio.muted = !audio.muted; $('#muteBtn').textContent = `SFX: ${audio.muted ? 'OFF' : 'ON'}`; });
  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));

  renderHub();
  initGame('galaxy');
  requestAnimationFrame(frame);
})();
