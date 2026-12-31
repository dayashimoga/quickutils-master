/* Decision Maker Suite v2 — Interactive Controller */
(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const $$ = s => document.querySelectorAll(s);
  const C = window.DecisionCore;

  const SAVED_WHEELS_KEY = 'dm_saved_wheels_v2';
  const SPIN_HIST_KEY = 'dm_spin_history_v2';
  const COIN_STATS_KEY = 'dm_coin_stats_v2';

  // State
  let activePane = 'wheel';
  let paletteName = 'sunset';
  let items = C.WHEEL_PRESETS.eat.items.map((it, i) => ({
    label: it.label,
    weight: it.weight,
    color: C.PALETTES.sunset[i % C.PALETTES.sunset.length],
  }));
  let rotation = 0;
  let spinning = false;
  let lastWinnerIdx = -1;

  // Coin state
  let coinAngle = 0;
  let coinFlipping = false;
  let coinStats = (() => {
    try { return JSON.parse(localStorage.getItem(COIN_STATS_KEY)) || { heads: 0, tails: 0, last: null, streak: 0 }; }
    catch { return { heads: 0, tails: 0, last: null, streak: 0 }; }
  })();

  // Dice & RNG history
  let diceHist = [];
  let rngHist = [];

  // Icons & Toasts
  function icons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
  }
  function toast(msg) {
    const el = document.createElement('div');
    el.className = 'dm-toast';
    el.innerHTML = `<i data-lucide="check-circle-2" class="icon-sm"></i><span></span>`;
    el.querySelector('span').textContent = msg;
    $('#toastStack').appendChild(el);
    icons();
    setTimeout(() => el.remove(), 2600);
  }

  // Theme & Mute toggles
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    localStorage.setItem('qu_theme', t);
    $('#themeBtn').innerHTML = `<i data-lucide="${t === 'light' ? 'moon' : 'sun'}" class="icon"></i>`;
    icons();
  }
  applyTheme(localStorage.getItem('qu_theme') === 'light' ? 'light' : 'dark');
  $('#themeBtn').addEventListener('click', () => {
    applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  });

  $('#muteBtn').addEventListener('click', () => {
    const next = !C.AudioFX.isMuted();
    C.AudioFX.setMuted(next);
    $('#muteBtn').innerHTML = `<i data-lucide="${next ? 'volume-x' : 'volume-2'}" class="icon"></i>`;
    icons();
    toast(next ? 'Sound muted' : 'Sound enabled');
  });

  // Top Tabbed Navigation
  $$('.dm-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      activePane = tab.dataset.pane;
      $$('.dm-tab').forEach(t => {
        t.classList.toggle('active', t === tab);
        t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
      });
      $$('.dm-pane').forEach(p => p.classList.toggle('active', p.id === `pane-${activePane}`));
      if (activePane === 'wheel') drawWheel();
    });
  });

  // ═══ WHEEL RENDERER (Radial Outward Labels + Outer Rim + Peg Dots) ═══
  const wCanvas = $('#wheelCanvas');
  const wCtx = wCanvas.getContext('2d');

  function getContrastText(hex) {
    const s = String(hex || '#000000').replace('#', '');
    if (s.length !== 6) return '#ffffff';
    const r = parseInt(s.slice(0, 2), 16), g = parseInt(s.slice(2, 4), 16), b = parseInt(s.slice(4, 6), 16);
    const yiq = (r * 299 + g * 587 + b * 114) / 1000;
    return yiq >= 150 ? '#111827' : '#ffffff';
  }

  function drawWheel() {
    const size = wCanvas.width;
    const cx = size / 2;
    const cy = size / 2;
    const outerR = size / 2 - 10;
    const wheelR = outerR - 14;

    wCtx.clearRect(0, 0, size, size);

    // Outer metallic rim
    wCtx.beginPath();
    wCtx.arc(cx, cy, outerR, 0, Math.PI * 2);
    const rimGrad = wCtx.createLinearGradient(0, 0, size, size);
    rimGrad.addColorStop(0, '#333652');
    rimGrad.addColorStop(0.5, '#191b2b');
    rimGrad.addColorStop(1, '#3c4060');
    wCtx.fillStyle = rimGrad;
    wCtx.fill();
    wCtx.lineWidth = 2;
    wCtx.strokeStyle = 'rgba(255,255,255,0.16)';
    wCtx.stroke();

    if (!items.length) {
      wCtx.fillStyle = '#989cb4';
      wCtx.font = 'bold 18px Inter, sans-serif';
      wCtx.textAlign = 'center';
      wCtx.fillText('Add options to spin', cx, cy);
      return;
    }

    const slices = C.computeSliceAngles(items);

    slices.forEach(s => {
      const it = items[s.idx];
      const a0 = rotation + s.start;
      const a1 = rotation + s.end;

      // Slice fill
      wCtx.beginPath();
      wCtx.moveTo(cx, cy);
      wCtx.arc(cx, cy, wheelR, a0, a1);
      wCtx.closePath();
      wCtx.fillStyle = it.color || C.PALETTES[paletteName][s.idx % 8];
      wCtx.fill();
      wCtx.lineWidth = 2;
      wCtx.strokeStyle = 'rgba(11,12,18,0.45)';
      wCtx.stroke();

      // Radial outward label (flipped cleanly on left hemisphere so never upside down)
      const mid = rotation + s.mid;
      const normMid = ((mid % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const isLeft = normMid > Math.PI / 2 && normMid < Math.PI * 1.5;
      const label = (it.label || 'Option').slice(0, 18) + (it.weight > 1 ? ` (${it.weight}x)` : '');

      wCtx.save();
      wCtx.translate(cx, cy);
      wCtx.rotate(mid);
      wCtx.fillStyle = getContrastText(it.color);
      wCtx.font = '700 16px Inter, sans-serif';
      wCtx.textBaseline = 'middle';
      if (isLeft) {
        wCtx.rotate(Math.PI);
        wCtx.textAlign = 'left';
        wCtx.fillText(label, -wheelR + 20, 0);
      } else {
        wCtx.textAlign = 'right';
        wCtx.fillText(label, wheelR - 20, 0);
      }
      wCtx.restore();
    });

    // Rim peg dots at every slice boundary
    slices.forEach(s => {
      const ang = rotation + s.start;
      const px = cx + Math.cos(ang) * (wheelR + 7);
      const py = cy + Math.sin(ang) * (wheelR + 7);
      wCtx.beginPath();
      wCtx.arc(px, py, 4, 0, Math.PI * 2);
      wCtx.fillStyle = '#eef0f8';
      wCtx.fill();
      wCtx.lineWidth = 1;
      wCtx.strokeStyle = 'rgba(0,0,0,0.4)';
      wCtx.stroke();
    });
  }

  // Confetti burst
  function fireConfetti() {
    const c = $('#confettiCanvas');
    c.width = window.innerWidth;
    c.height = window.innerHeight;
    const ctx = c.getContext('2d');
    const cols = ['#7c5cff', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#fff'];
    const parts = Array.from({ length: 110 }, () => ({
      x: c.width / 2,
      y: c.height * 0.42,
      vx: (Math.random() - 0.5) * 14,
      vy: Math.random() * -14 - 4,
      g: 0.35,
      s: Math.random() * 7 + 4,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.25,
      col: cols[Math.floor(Math.random() * cols.length)],
      life: 1,
    }));
    function tick() {
      ctx.clearRect(0, 0, c.width, c.height);
      let alive = false;
      parts.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.vy += p.g; p.r += p.vr; p.life -= 0.012;
        if (p.life > 0) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.life;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.r);
          ctx.fillStyle = p.col;
          ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6);
          ctx.restore();
        }
      });
      if (alive) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, c.width, c.height);
    }
    requestAnimationFrame(tick);
  }

  function spinWheel() {
    if (spinning || items.length < 2) {
      if (items.length < 2) toast('Add at least 2 options to spin');
      return;
    }
    spinning = true;
    $('#spinBtn').disabled = true;
    $('#spinHubBtn').disabled = true;

    const startRot = rotation;
    const totalDelta = Math.PI * (10 + C.cryptoRandom() * 6);
    const duration = 4200;
    const t0 = performance.now();
    let prevSlice = C.pickWinnerIndex(rotation, items);

    function frame(now) {
      const p = Math.min(1, (now - t0) / duration);
      const ease = 1 - Math.pow(1 - p, 4);
      rotation = startRot + totalDelta * ease;
      drawWheel();

      const curSlice = C.pickWinnerIndex(rotation, items);
      if (curSlice !== prevSlice) {
        prevSlice = curSlice;
        C.AudioFX.tick();
        const ptr = $('#wheelPointer');
        ptr.classList.remove('tick');
        void ptr.offsetWidth;
        ptr.classList.add('tick');
      }

      if (p < 1) {
        requestAnimationFrame(frame);
      } else {
        spinning = false;
        $('#spinBtn').disabled = false;
        $('#spinHubBtn').disabled = false;
        lastWinnerIdx = C.pickWinnerIndex(rotation, items);
        const winner = items[lastWinnerIdx];
        if (winner) {
          C.AudioFX.win();
          fireConfetti();
          addSpinHistory(winner.label);
          $('#winnerName').textContent = winner.label;
          $('#removeWinnerBtn').classList.toggle('hidden', items.length <= 1);
          $('#winnerModal').classList.remove('hidden');
          if ($('#elimMode').checked && items.length > 1) {
            items.splice(lastWinnerIdx, 1);
            lastWinnerIdx = -1;
            renderOptionsList();
            drawWheel();
          }
        }
      }
    }
    requestAnimationFrame(frame);
  }

  $('#spinBtn').addEventListener('click', spinWheel);
  $('#spinHubBtn').addEventListener('click', spinWheel);
  $('#closeWinnerBtn').addEventListener('click', () => $('#winnerModal').classList.add('hidden'));
  $('#removeWinnerBtn').addEventListener('click', () => {
    if (lastWinnerIdx >= 0 && items[lastWinnerIdx]) {
      items.splice(lastWinnerIdx, 1);
      lastWinnerIdx = -1;
      renderOptionsList();
      drawWheel();
    }
    $('#winnerModal').classList.add('hidden');
  });

  // Options List CRUD + Inline Edit + Weights + Color Picker
  function renderOptionsList() {
    const list = $('#optionsList');
    list.innerHTML = '';
    items.forEach((it, idx) => {
      const row = document.createElement('div');
      row.className = 'opt-row';
      row.innerHTML = `
        <input type="color" value="${it.color}" aria-label="Slice color">
        <input type="text" value="" aria-label="Option name">
        <select aria-label="Slice weight">
          <option value="1">1x</option><option value="2">2x</option><option value="3">3x</option><option value="4">4x</option><option value="5">5x</option>
        </select>
        <button class="opt-del" type="button" aria-label="Delete option"><i data-lucide="x" class="icon-sm"></i></button>`;
      const [colInp, txtInp, wtSel, delBtn] = row.children;
      txtInp.value = it.label;
      wtSel.value = String(it.weight || 1);
      colInp.addEventListener('input', e => { items[idx].color = e.target.value; drawWheel(); });
      txtInp.addEventListener('input', e => { items[idx].label = e.target.value; drawWheel(); });
      wtSel.addEventListener('change', e => { items[idx].weight = Number(e.target.value) || 1; drawWheel(); });
      delBtn.addEventListener('click', () => { items.splice(idx, 1); renderOptionsList(); drawWheel(); });
      list.appendChild(row);
    });
    icons();
  }

  function addOption() {
    const val = $('#newOptInput').value.trim();
    if (!val) return;
    const pal = C.PALETTES[paletteName];
    items.push({ label: val, weight: 1, color: pal[items.length % pal.length] });
    $('#newOptInput').value = '';
    renderOptionsList();
    drawWheel();
  }
  $('#addOptBtn').addEventListener('click', addOption);
  $('#newOptInput').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addOption(); } });

  $('#shuffleOptsBtn').addEventListener('click', () => { items = C.shuffleArray(items); renderOptionsList(); drawWheel(); });
  $('#sortOptsBtn').addEventListener('click', () => { items.sort((a, b) => a.label.localeCompare(b.label)); renderOptionsList(); drawWheel(); });
  $('#toggleBulkBtn').addEventListener('click', () => $('#bulkPasteBox').classList.toggle('hidden'));
  $('#applyBulkBtn').addEventListener('click', () => {
    const lines = $('#bulkPasteArea').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (!lines.length) return;
    const pal = C.PALETTES[paletteName];
    items = lines.map((label, i) => ({ label, weight: 1, color: pal[i % pal.length] }));
    $('#bulkPasteBox').classList.add('hidden');
    renderOptionsList();
    drawWheel();
    toast(`Loaded ${items.length} options`);
  });

  // Presets & Palettes
  $$('[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = C.WHEEL_PRESETS[btn.dataset.preset];
      if (!p) return;
      paletteName = p.palette;
      $('#wheelTitle').value = p.title;
      const pal = C.PALETTES[paletteName];
      items = p.items.map((it, i) => ({ ...it, color: pal[i % pal.length] }));
      renderPalettes();
      renderOptionsList();
      drawWheel();
      toast(`Loaded "${p.title}"`);
    });
  });

  function renderPalettes() {
    const bar = $('#paletteBar');
    bar.innerHTML = '';
    Object.entries(C.PALETTES).forEach(([key, cols]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `palette-chip ${key === paletteName ? 'active' : ''}`;
      btn.innerHTML = `<span class="palette-dot" style="background:linear-gradient(135deg,${cols[0]},${cols[1]})"></span><span>${key[0].toUpperCase() + key.slice(1)}</span>`;
      btn.addEventListener('click', () => {
        paletteName = key;
        items.forEach((it, i) => { it.color = cols[i % cols.length]; });
        renderPalettes();
        renderOptionsList();
        drawWheel();
      });
      bar.appendChild(btn);
    });
  }

  // Share URL & Saved Wheels & Spin History
  $('#shareWheelBtn').addEventListener('click', () => {
    const enc = C.encodeShareState({
      title: $('#wheelTitle').value,
      palette: paletteName,
      items: items.map(it => ({ l: it.label, w: it.weight, c: it.color })),
    });
    const url = `${window.location.origin}${window.location.pathname}#wheel=${enc}`;
    navigator.clipboard.writeText(url).then(() => toast('Shareable wheel URL copied!')).catch(() => toast('URL ready in address bar'));
    window.history.replaceState(null, '', `#wheel=${enc}`);
  });

  function loadSavedWheels() {
    try { return JSON.parse(localStorage.getItem(SAVED_WHEELS_KEY) || '[]'); } catch { return []; }
  }
  function renderSavedWheels() {
    const list = loadSavedWheels();
    const bar = $('#savedWheelsBar');
    bar.innerHTML = list.length ? '' : '<span style="font-size:0.75rem;color:var(--dm-muted);">No saved wheels yet</span>';
    list.forEach((w, idx) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'dm-btn dm-btn-sm';
      chip.textContent = w.title || `Wheel ${idx + 1}`;
      chip.addEventListener('click', () => {
        $('#wheelTitle').value = w.title;
        paletteName = w.palette || 'neon';
        items = w.items;
        renderPalettes();
        renderOptionsList();
        drawWheel();
        toast(`Loaded "${w.title}"`);
      });
      bar.appendChild(chip);
    });
  }
  $('#saveWheelBtn').addEventListener('click', () => {
    const title = ($('#wheelTitle').value || 'Custom Wheel').trim();
    const list = loadSavedWheels().filter(w => w.title !== title);
    list.unshift({ title, palette: paletteName, items: items.slice() });
    localStorage.setItem(SAVED_WHEELS_KEY, JSON.stringify(list.slice(0, 8)));
    renderSavedWheels();
    toast(`Saved "${title}"`);
  });

  function addSpinHistory(name) {
    let hist = [];
    try { hist = JSON.parse(localStorage.getItem(SPIN_HIST_KEY) || '[]'); } catch { hist = []; }
    hist.unshift(name);
    localStorage.setItem(SPIN_HIST_KEY, JSON.stringify(hist.slice(0, 12)));
    renderSpinHistory();
  }
  function renderSpinHistory() {
    let hist = [];
    try { hist = JSON.parse(localStorage.getItem(SPIN_HIST_KEY) || '[]'); } catch { hist = []; }
    const el = $('#spinHistory');
    el.innerHTML = hist.length
      ? hist.map(h => `<span class="history-pill">${h.replace(/</g, '&lt;')}</span>`).join('')
      : '<span class="history-pill">No spins yet</span>';
  }
  $('#clearSpinHistBtn').addEventListener('click', () => {
    localStorage.removeItem(SPIN_HIST_KEY);
    renderSpinHistory();
  });

  // Restore shared wheel hash if present
  const shared = C.decodeShareState(window.location.hash);
  if (shared && Array.isArray(shared.items) && shared.items.length) {
    $('#wheelTitle').value = shared.title || 'Shared Wheel';
    paletteName = shared.palette && C.PALETTES[shared.palette] ? shared.palette : 'neon';
    items = shared.items.map((it, i) => ({
      label: it.l || it.label || `Option ${i + 1}`,
      weight: Number(it.w || it.weight) || 1,
      color: it.c || it.color || C.PALETTES[paletteName][i % 8],
    }));
  }

  // ═══ 3D COIN FLIP ═══
  function renderCoinStats() {
    const total = coinStats.heads + coinStats.tails;
    $('#coinHeadsCount').textContent = coinStats.heads;
    $('#coinTailsCount').textContent = coinStats.tails;
    $('#coinHeadsPct').textContent = total ? `${Math.round((coinStats.heads / total) * 100)}%` : '0%';
    $('#coinTailsPct').textContent = total ? `${Math.round((coinStats.tails / total) * 100)}%` : '0%';
    $('#coinStreak').textContent = coinStats.last ? `${coinStats.streak}× ${coinStats.last}` : '—';
  }
  function flipCoin() {
    if (coinFlipping) return;
    coinFlipping = true;
    const isHeads = C.randInt(0, 1) === 0;
    const spins = 5 + C.randInt(0, 2);
    const targetRemainder = isHeads ? 0 : 180;
    const currentMod = coinAngle % 360;
    coinAngle += spins * 360 + (targetRemainder - currentMod + 360) % 360;
    $('#coin3d').style.transform = `rotateY(${coinAngle}deg)`;
    C.AudioFX.coin();
    $('#coinStatus').textContent = 'Flipping…';

    setTimeout(() => {
      coinFlipping = false;
      const side = isHeads ? 'Heads' : 'Tails';
      if (isHeads) coinStats.heads++; else coinStats.tails++;
      coinStats.streak = coinStats.last === side ? coinStats.streak + 1 : 1;
      coinStats.last = side;
      localStorage.setItem(COIN_STATS_KEY, JSON.stringify(coinStats));
      $('#coinStatus').textContent = `Result: ${side.toUpperCase()}!`;
      renderCoinStats();
    }, 1620);
  }
  $('#flipCoinBtn').addEventListener('click', flipCoin);
  $('#coin3d').addEventListener('click', flipCoin);
  $('#coinResetBtn').addEventListener('click', () => {
    coinStats = { heads: 0, tails: 0, last: null, streak: 0 };
    localStorage.setItem(COIN_STATS_KEY, JSON.stringify(coinStats));
    $('#coinStatus').textContent = 'Stats reset — click to flip';
    renderCoinStats();
  });

  // ═══ DICE ROLLER ═══
  $('#diceSides').addEventListener('change', () => {
    $('#customSidesWrap').classList.toggle('hidden', $('#diceSides').value !== 'custom');
  });
  function performDiceRoll() {
    const count = Number($('#diceCount').value) || 2;
    const rawSides = $('#diceSides').value;
    const sides = rawSides === 'custom' ? (Number($('#customSides').value) || 6) : Number(rawSides);
    const res = C.rollDice(count, sides);
    C.AudioFX.dice();
    $('#diceGrid').innerHTML = res.rolls.map(v => `<div class="die-box rolling"><span>${v}</span><small>D${res.sides}</small></div>`).join('');
    $('#diceSum').textContent = `Total: ${res.sum}`;
    diceHist.unshift(`${res.rolls.join(' + ')} = ${res.sum}`);
    diceHist = diceHist.slice(0, 6);
    $('#diceHistory').innerHTML = diceHist.map(h => `<span class="history-pill">${h}</span>`).join('');
  }
  $('#rollDiceBtn').addEventListener('click', performDiceRoll);

  // ═══ RANDOM NUMBER & TEAM SPLITTER ═══
  $('#rngBtn').addEventListener('click', () => {
    const min = Number($('#rngMin').value);
    const max = Number($('#rngMax').value);
    const n = C.randInt(min, max);
    $('#rngOutput').textContent = n;
    rngHist.unshift(n);
    rngHist = rngHist.slice(0, 10);
    $('#rngHistory').innerHTML = rngHist.map(v => `<span class="history-pill">${v}</span>`).join('');
  });
  $('#splitTeamsBtn').addEventListener('click', () => {
    const names = $('#teamNames').value.split(/\r?\n/).filter(Boolean);
    if (names.length < 2) { toast('Enter at least 2 names'); return; }
    const teams = C.splitIntoTeams(names, Number($('#teamCount').value) || 2);
    $('#teamResults').innerHTML = teams.map(t => `
      <div class="team-card">
        <h4>${t.name} (${t.members.length})</h4>
        <ul>${t.members.map(m => `<li>${m.replace(/</g, '&lt;')}</li>`).join('')}</ul>
      </div>`).join('');
  });

  // ═══ WEIGHTED PROS & CONS MATRIX ═══
  const matrixState = {
    criteria: [
      { name: 'Cost / Value', weight: 8 },
      { name: 'Time Savings', weight: 9 },
      { name: 'Ease of Use', weight: 7 },
    ],
    options: [
      { name: 'Option A', scores: [8, 9, 7] },
      { name: 'Option B', scores: [6, 7, 9] },
    ],
  };
  function renderMatrix() {
    let html = '<table class="matrix-table"><thead><tr><th>Criterion</th><th>Weight</th>';
    matrixState.options.forEach((o, oi) => {
      html += `<th><input type="text" data-mopt="${oi}" value="${o.name.replace(/"/g, '&quot;')}" style="min-width:110px;"></th>`;
    });
    html += '</tr></thead><tbody>';
    matrixState.criteria.forEach((c, ci) => {
      html += `<tr><td><input type="text" data-mcrit="${ci}" value="${c.name.replace(/"/g, '&quot;')}" style="min-width:120px;"></td><td><input type="number" min="1" max="10" data-mw="${ci}" value="${c.weight}" style="width:62px;"></td>`;
      matrixState.options.forEach((o, oi) => {
        html += `<td><input type="number" min="1" max="10" data-ms="${oi}:${ci}" value="${o.scores[ci] || 5}" style="width:62px;"></td>`;
      });
      html += '</tr>';
    });
    html += '</tbody></table>';
    $('#matrixWrap').innerHTML = html;
    $('#matrixWrap').querySelectorAll('input').forEach(inp => {
      inp.addEventListener('input', e => {
        const el = e.target;
        if (el.dataset.mopt !== undefined) matrixState.options[+el.dataset.mopt].name = el.value;
        if (el.dataset.mcrit !== undefined) matrixState.criteria[+el.dataset.mcrit].name = el.value;
        if (el.dataset.mw !== undefined) matrixState.criteria[+el.dataset.mw].weight = Math.max(1, Math.min(10, +el.value || 1));
        if (el.dataset.ms !== undefined) {
          const [oi, ci] = el.dataset.ms.split(':').map(Number);
          matrixState.options[oi].scores[ci] = Math.max(1, Math.min(10, +el.value || 1));
        }
        renderMatrixResults();
      });
    });
    renderMatrixResults();
  }
  function renderMatrixResults() {
    const ranked = C.scoreProsCons(matrixState.criteria, matrixState.options);
    $('#matrixResults').innerHTML = ranked.map((r, i) => `
      <div style="margin-bottom:0.65rem;">
        <div style="display:flex;justify-content:space-between;font-size:0.88rem;">
          <span><strong>${i === 0 ? 'Winner: ' : ''}${r.name.replace(/</g, '&lt;')}</strong></span>
          <span style="font-family:'JetBrains Mono',monospace;">${r.total} pts (${r.pct}%)</span>
        </div>
        <div class="score-bar"><div class="score-fill" style="width:${r.pct}%;"></div></div>
      </div>`).join('');
  }
  $('#addOptMatrixBtn').addEventListener('click', () => {
    matrixState.options.push({ name: `Option ${String.fromCharCode(65 + matrixState.options.length)}`, scores: matrixState.criteria.map(() => 5) });
    renderMatrix();
  });
  $('#addCritMatrixBtn').addEventListener('click', () => {
    matrixState.criteria.push({ name: `Factor ${matrixState.criteria.length + 1}`, weight: 5 });
    matrixState.options.forEach(o => o.scores.push(5));
    renderMatrix();
  });

  // Global Keyboard Shortcuts (Space to spin/flip/roll)
  document.addEventListener('keydown', e => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (activePane === 'wheel') spinWheel();
      else if (activePane === 'coin') flipCoin();
      else if (activePane === 'dice') performDiceRoll();
    }
  });

  // Init
  renderPalettes();
  renderOptionsList();
  renderSavedWheels();
  renderSpinHistory();
  renderCoinStats();
  performDiceRoll();
  renderMatrix();
  drawWheel();
  icons();
})();
