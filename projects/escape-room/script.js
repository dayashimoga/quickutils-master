(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const BEST_KEY = 'qu_escape_best_v2';

  const ROOMS = [
    {
      id: 'study', name: 'The Study', accent: '#f59e0b', wall: '#1a1625', floor: '#0f0c18',
      code: '427', cipherHint: 'Shift -1: "UIF LFZ JT VOEFS" -> "THE KEY IS UNDER"',
      hotspots: [
        { id: 'books', label: 'Bookshelf', x: 60, y: 120, w: 180, h: 270, col: '#3b2416', act: 'note' },
        { id: 'painting', label: 'Portrait', x: 350, y: 95, w: 170, h: 125, col: '#2d1e40', act: 'cipher' },
        { id: 'desk', label: 'Desk Drawer', x: 320, y: 310, w: 230, h: 100, col: '#3a2618', act: 'keyitem' },
        { id: 'safe', label: 'Wall Safe', x: 630, y: 195, w: 110, h: 110, col: '#334155', act: 'safe' },
        { id: 'door', label: 'Exit Door', x: 800, y: 110, w: 120, h: 290, col: '#1f2937', act: 'door' }
      ]
    },
    {
      id: 'vault', name: 'Cyber Vault', accent: '#38bdf8', wall: '#0c1526', floor: '#070c17',
      code: '809', cipherHint: 'Hex clue found on terminal: 0x08 0x00 0x09',
      hotspots: [
        { id: 'terminal', label: 'Server Rack', x: 70, y: 100, w: 165, h: 295, col: '#1e293b', act: 'note' },
        { id: 'panel', label: 'Fuse Box', x: 330, y: 145, w: 150, h: 150, col: '#0f172a', act: 'cipher' },
        { id: 'crate', label: 'Security Crate', x: 320, y: 340, w: 210, h: 80, col: '#1e3a5f', act: 'keyitem' },
        { id: 'safe', label: 'Keypad Safe', x: 620, y: 195, w: 115, h: 115, col: '#334155', act: 'safe' },
        { id: 'door', label: 'Airlock', x: 795, y: 110, w: 125, h: 290, col: '#0e7490', act: 'door' }
      ]
    },
    {
      id: 'lab', name: 'Abandoned Lab', accent: '#10b981', wall: '#0d1f1b', floor: '#071210',
      code: '314', cipherHint: 'First three digits of Pi etched under microscope',
      hotspots: [
        { id: 'shelf', label: 'Chemical Shelf', x: 75, y: 115, w: 175, h: 265, col: '#134e4a', act: 'note' },
        { id: 'board', label: 'Chalkboard', x: 340, y: 100, w: 210, h: 130, col: '#111827', act: 'cipher' },
        { id: 'bench', label: 'Lab Bench', x: 320, y: 315, w: 235, h: 95, col: '#1f2937', act: 'keyitem' },
        { id: 'safe', label: 'Bio Vault', x: 625, y: 195, w: 110, h: 110, col: '#334155', act: 'safe' },
        { id: 'door', label: 'Exit Hatch', x: 800, y: 110, w: 120, h: 290, col: '#065f46', act: 'door' }
      ]
    },
    {
      id: 'tomb', name: "Pharaoh's Tomb", accent: '#eab308', wall: '#241c0d', floor: '#141008',
      code: '562', cipherHint: 'Scarab carvings read V - VI - II',
      hotspots: [
        { id: 'hier', label: 'Stone Tablet', x: 65, y: 115, w: 170, h: 265, col: '#451a03', act: 'note' },
        { id: 'fresco', label: 'Gold Mural', x: 345, y: 100, w: 195, h: 125, col: '#713f12', act: 'cipher' },
        { id: 'urn', label: 'Canopic Jar', x: 340, y: 315, w: 185, h: 95, col: '#78350f', act: 'keyitem' },
        { id: 'safe', label: 'Sun Chest', x: 625, y: 195, w: 115, h: 110, col: '#854d0e', act: 'safe' },
        { id: 'door', label: 'Sealed Gate', x: 795, y: 110, w: 125, h: 290, col: '#57534e', act: 'door' }
      ]
    }
  ];

  let curRoom = ROOMS[0];
  let inv = [];
  let selectedItem = null;
  let safeOpen = false;
  let elapsed = 0;
  let timerId = null;
  let muted = false;
  let toastTimer = null;
  let audioCtx = null;

  function showToast(msg) {
    const el = $('#quToast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }
  function sfx(freq = 520, dur = 0.08) {
    if (muted) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!audioCtx) audioCtx = new AC();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'triangle'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.06, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + dur);
    } catch {}
  }

  function renderTabs() {
    $('#roomTabs').innerHTML = ROOMS.map(r => `<button class="btn ${r.id===curRoom.id?'btn-primary':''}" data-rid="${r.id}">${r.name}</button>`).join('');
    document.querySelectorAll('#roomTabs button').forEach(b => b.addEventListener('click', () => loadRoom(b.dataset.rid)));
  }

  function loadRoom(id) {
    curRoom = ROOMS.find(r => r.id === id) || ROOMS[0];
    inv = []; selectedItem = null; safeOpen = false; elapsed = 0;
    clearInterval(timerId);
    timerId = setInterval(() => {
      elapsed++;
      const m = String(Math.floor(elapsed / 60)).padStart(2, '0');
      const s = String(elapsed % 60).padStart(2, '0');
      $('#timerPill').textContent = `${m}:${s}`;
    }, 1000);
    const bestMap = JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
    $('#bestPill').textContent = bestMap[curRoom.id] ? `Best: ${bestMap[curRoom.id]}s` : 'Best: —';
    $('#storyLog').textContent = `Entered ${curRoom.name}. Click glowing hotspots to discover clues and escape.`;
    renderTabs(); renderInv(); renderScene();
  }

  function renderInv() {
    const el = $('#invItems');
    if (!inv.length) { el.innerHTML = 'Empty — click objects to collect items'; return; }
    el.innerHTML = inv.map(it => `<button class="inv-item ${selectedItem===it.id?'selected':''}" data-iid="${it.id}">${it.name}</button>`).join('');
    el.querySelectorAll('.inv-item').forEach(b => b.addEventListener('click', () => {
      selectedItem = selectedItem === b.dataset.iid ? null : b.dataset.iid;
      renderInv();
      showToast(selectedItem ? `Selected: ${b.textContent}` : 'Deselected item');
    }));
  }

  function renderScene() {
    const r = curRoom;
    let svg = `<rect width="960" height="400" fill="${r.wall}"/><rect y="400" width="960" height="140" fill="${r.floor}"/>`;
    svg += `<line x1="0" y1="400" x2="960" y2="400" stroke="${r.accent}" stroke-opacity="0.3" stroke-width="2"/>`;
    // Overhead ambient glow
    svg += `<radialGradient id="lampG" cx="50%" cy="15%" r="55%"><stop offset="0%" stop-color="${r.accent}" stop-opacity="0.22"/><stop offset="100%" stop-color="${r.wall}" stop-opacity="0"/></radialGradient>`;
    svg += `<rect width="960" height="400" fill="url(#lampG)"/>`;

    r.hotspots.forEach(h => {
      const fill = (h.id === 'safe' && safeOpen) ? '#10b981' : h.col;
      svg += `
        <g class="hotspot" data-hid="${h.id}">
          <rect x="${h.x}" y="${h.y}" width="${h.w}" height="${h.h}" rx="10" fill="${fill}" stroke="${r.accent}" stroke-width="2.5" stroke-opacity="0.75"/>
          <text x="${h.x + h.w/2}" y="${h.y + h.h/2 + 5}" text-anchor="middle" fill="#f8fafc" font-family="JetBrains Mono" font-size="14" font-weight="700">${h.id === 'safe' && safeOpen ? 'OPEN SAFE' : h.label}</text>
        </g>
      `;
    });
    $('#roomSvg').innerHTML = svg;
    document.querySelectorAll('.hotspot').forEach(g => g.addEventListener('click', () => handleHotspot(g.dataset.hid)));
  }

  function openModal(title, desc, html) {
    $('#pmTitle').textContent = title;
    $('#pmDesc').textContent = desc;
    $('#pmBody').innerHTML = html;
    $('#puzzleModal').classList.add('open');
  }

  function handleHotspot(hid) {
    const h = curRoom.hotspots.find(x => x.id === hid);
    if (!h) return;
    sfx(540, 0.06);

    if (h.act === 'note') {
      $('#storyLog').textContent = `Found note inside ${h.label}: Safe code digits are ${curRoom.code}!`;
      openModal(h.label, 'You discovered a tucked-away parchment with faded ink:', `<div style="font-family:var(--font-mono);font-size:1.4rem;color:#fde68a;padding:12px;background:var(--bg-input);border-radius:10px;">CODE: ${curRoom.code}</div>`);
    } else if (h.act === 'cipher') {
      openModal(`${h.label} — Caesar Cipher`, curRoom.cipherHint, `<p style="color:#38bdf8;font-family:var(--font-mono);">Shift the alphabet ring to decode hidden clues.</p><input id="cipherShift" type="range" min="0" max="25" value="1" style="width:100%;accent-color:var(--accent);"><div id="cipherOut" style="font-family:var(--font-mono);margin-top:8px;color:#fff;">UIF LFZ JT VOEFS</div>`);
      $('#cipherShift').addEventListener('input', e => {
        const sh = +e.target.value;
        const src = 'UIF LFZ JT VOEFS';
        $('#cipherOut').textContent = src.replace(/[A-Z]/g, ch => String.fromCharCode(((ch.charCodeAt(0) - 65 - sh + 26) % 26) + 65));
      });
    } else if (h.act === 'keyitem') {
      if (!inv.some(i => i.id === 'uv')) {
        inv.push({ id: 'uv', name: 'UV Flashlight' });
        renderInv();
        $('#storyLog').textContent = `Collected UV Flashlight from ${h.label}.`;
        showToast('Collected: UV Flashlight');
      } else {
        $('#storyLog').textContent = `${h.label} is now empty.`;
      }
    } else if (h.act === 'safe') {
      if (safeOpen) { showToast('Safe is already open!'); return; }
      const d = [0, 0, 0];
      openModal(`${h.label} — Combination Dial`, 'Click each dial to enter the 3-digit code.', `
        <div class="dial-row">
          <button class="dial-btn" data-d="0">0</button>
          <button class="dial-btn" data-d="1">0</button>
          <button class="dial-btn" data-d="2">0</button>
        </div>
        <button class="btn btn-primary" id="trySafeBtn" type="button" style="width:100%;justify-content:center;">Unlock Safe</button>
      `);
      document.querySelectorAll('.dial-btn').forEach(b => b.addEventListener('click', () => {
        const i = +b.dataset.d; d[i] = (d[i] + 1) % 10; b.textContent = d[i]; sfx(720, 0.04);
      }));
      $('#trySafeBtn').addEventListener('click', () => {
        if (d.join('') === curRoom.code) {
          safeOpen = true;
          inv.push({ id: 'masterkey', name: 'Master Key' });
          renderInv(); renderScene();
          $('#puzzleModal').classList.remove('open');
          $('#storyLog').textContent = 'Safe unlocked! Collected the Master Key — click the Exit Door!';
          showToast('Unlocked! Got Master Key');
          sfx(980, 0.18);
        } else {
          showToast('Wrong combination!'); sfx(180, 0.2);
        }
      });
    } else if (h.act === 'door') {
      if (inv.some(i => i.id === 'masterkey')) {
        clearInterval(timerId);
        const bestMap = JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
        if (!bestMap[curRoom.id] || elapsed < bestMap[curRoom.id]) {
          bestMap[curRoom.id] = elapsed;
          localStorage.setItem(BEST_KEY, JSON.stringify(bestMap));
        }
        $('#bestPill').textContent = `Best: ${bestMap[curRoom.id]}s`;
        sfx(1046, 0.3);
        openModal('Escaped!', `You escaped ${curRoom.name} in ${elapsed} seconds!`, `<button class="btn btn-primary" id="nextRoomBtn" style="width:100%;justify-content:center;">Play Again / Next Room</button>`);
        $('#nextRoomBtn').addEventListener('click', () => {
          $('#puzzleModal').classList.remove('open');
          const nxt = ROOMS[(ROOMS.indexOf(curRoom) + 1) % ROOMS.length];
          loadRoom(nxt.id);
        });
      } else {
        $('#storyLog').textContent = 'The exit door is locked. Find the Master Key inside the safe!';
        showToast('Locked — needs Master Key');
      }
    }
  }

  $('#pmClose').addEventListener('click', () => $('#puzzleModal').classList.remove('open'));
  $('#resetRoomBtn').addEventListener('click', () => loadRoom(curRoom.id));
  $('#muteBtn').addEventListener('click', () => { muted = !muted; $('#muteBtn').textContent = `SFX: ${muted ? 'OFF' : 'ON'}`; });
  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));

  loadRoom('study');
})();
