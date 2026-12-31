(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const QUIZ_KEY = 'qu_country_quiz';

  // Regional center approximations + key country coordinates for Leaflet & Choropleth
  const REGION_POS = {
    Africa: [4, 20], Americas: [10, -80], Asia: [30, 95], Europe: [50, 14], Oceania: [-22, 138]
  };
  const KEY_COORDS = {
    US:[38,-97], CA:[56,-106], BR:[-14,-51], AR:[-38,-63], MX:[23,-102], GB:[55,-3], FR:[46,2], DE:[51,10],
    IT:[42,12], ES:[40,-4], RU:[61,105], CN:[35,104], IN:[20,78], JP:[36,138], AU:[-25,133], ZA:[-30,22],
    EG:[26,30], NG:[9,8], KE:[0,38], SA:[24,45], TR:[39,35], KR:[36,128], ID:[-1,114], NZ:[-41,174], PK:[30,69]
  };
  const NEIGHBORS = {
    US:['CA','MX'], CA:['US'], MX:['US','GT','BZ'], FR:['ES','DE','IT','BE','CH'], DE:['FR','PL','NL','BE','AT','CH','CZ','DK'],
    IN:['PK','CN','NP','BT','BD','MM'], CN:['IN','RU','MN','KZ','VN','KP'], BR:['AR','UY','PY','BO','PE','CO','VE'],
    IT:['FR','CH','AT','SI'], ES:['PT','FR'], GB:['IE'], AU:['NZ','ID'], JP:['KR','CN'], RU:['CN','KZ','UA','FI','NO','MN']
  };

  function isoFromFlag(flag) {
    if (!flag) return '';
    const pts = [...flag].map(c => c.codePointAt(0) - 0x1F1E6);
    if (pts.length >= 2 && pts[0] >= 0 && pts[0] < 26 && pts[1] >= 0 && pts[1] < 26) {
      return String.fromCharCode(65 + pts[0], 65 + pts[1]);
    }
    return '';
  }

  function hashOffset(str, scale) {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
    return (((h % 1000) / 1000) - 0.5) * scale;
  }

  const countries = (window.COUNTRIES_RAW || []).map(r => {
    const iso = isoFromFlag(r[7]) || (r[12] || '').replace('.', '').toUpperCase().slice(0, 2);
    const currParts = String(r[8] || 'USD:US Dollar').split(':');
    const regBase = REGION_POS[r[3]] || [15, 10];
    const coords = KEY_COORDS[iso] || [
      Math.max(-55, Math.min(70, regBase[0] + hashOffset(r[0] + 'a', 34))),
      Math.max(-165, Math.min(170, regBase[1] + hashOffset(r[0] + 'b', 52)))
    ];
    return {
      name: r[0], official: r[1], capital: r[2], region: r[3], subregion: r[4],
      pop: Number(r[5]) || 0, area: Number(r[6]) || 1, flag: r[7], iso,
      currCode: currParts[0] || 'USD', currName: currParts[1] || currParts[0] || 'USD',
      languages: r[9], tz: r[10], calling: r[11], tld: r[12], drive: r[13],
      lat: coords[0], lon: coords[1]
    };
  });

  let clockTimer = null, miniMap = null, toastTimer = null;

  function showToast(msg, type = 'info') {
    const el = $('#quToast');
    el.textContent = msg;
    el.className = `qu-toast show ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  function flagUrl(iso) {
    return iso ? `https://flagcdn.com/w320/${iso.toLowerCase()}.png` : '';
  }

  function renderGrid() {
    const q = $('#searchInput').value.trim().toLowerCase();
    const reg = $('#regionFilter').value;
    const sort = $('#sortBy').value;

    let list = countries.filter(c => {
      if (reg && c.region !== reg) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.capital.toLowerCase().includes(q) || c.currCode.toLowerCase().includes(q);
    });

    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'pop') list.sort((a, b) => b.pop - a.pop);
    else if (sort === 'area') list.sort((a, b) => b.area - a.area);
    else if (sort === 'density') list.sort((a, b) => (b.pop / b.area) - (a.pop / a.area));

    $('#countDisplay').textContent = `${list.length} countries`;
    $('#countriesGrid').innerHTML = list.map(c => `
      <article class="c-card" data-iso="${c.iso}" data-name="${c.name}">
        <div class="c-flag-box"><img src="${flagUrl(c.iso)}" alt="${c.name} flag" loading="lazy"></div>
        <div class="c-body">
          <div class="c-name">${c.name}</div>
          <div class="c-meta"><span>${c.capital || '—'}</span><span class="mono">${c.currCode}</span></div>
          <div class="c-meta"><span>Pop</span><span class="mono">${c.pop.toLocaleString()}</span></div>
          <div class="c-tags"><span class="tag">${c.region}</span><span class="tag">${c.iso}</span></div>
        </div>
      </article>
    `).join('');

    document.querySelectorAll('.c-card').forEach(card => {
      card.addEventListener('click', () => {
        const c = countries.find(x => x.name === card.dataset.name);
        if (c) openInspector(c);
      });
    });
  }

  function utcOffsetMs(tzStr) {
    const m = String(tzStr || '').match(/UTC([+-])(\d+)(?::(\d+))?/);
    if (!m) return 0;
    const sign = m[1] === '-' ? -1 : 1;
    return sign * ((+m[2]) * 60 + (+(m[3] || 0))) * 60000;
  }

  function openInspector(c) {
    clearInterval(clockTimer);
    const borders = (NEIGHBORS[c.iso] || countries.filter(x => x.subregion === c.subregion && x.iso !== c.iso).slice(0, 4).map(x => x.iso));
    $('#drawerBody').innerHTML = `
      <img src="${flagUrl(c.iso)}" alt="${c.name}" style="width:100%;height:155px;object-fit:cover;border-radius:10px;border:1px solid var(--border);margin-bottom:12px;">
      <h2 style="font-size:1.4rem;font-weight:800;">${c.name}</h2>
      <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:10px;">${c.official}</div>

      <div class="prop-grid">
        <div class="prop-cell"><span>Live Local Time</span><strong id="liveClock">--:--:--</strong></div>
        <div class="prop-cell"><span>Capital</span><strong>${c.capital || '—'}</strong></div>
        <div class="prop-cell"><span>Population</span><strong>${c.pop.toLocaleString()}</strong></div>
        <div class="prop-cell"><span>Area</span><strong>${c.area.toLocaleString()} km²</strong></div>
        <div class="prop-cell"><span>Calling / TLD</span><strong>${c.calling} / ${c.tld}</strong></div>
        <div class="prop-cell"><span>Driving Side</span><strong>${c.drive}</strong></div>
        <div class="prop-cell" style="grid-column:1/-1;"><span>Languages</span><strong>${c.languages}</strong></div>
      </div>

      <div class="prop-cell" style="margin-bottom:10px;">
        <span>Live Currency Converter (USD → ${c.currCode})</span>
        <div style="display:flex;gap:8px;align-items:center;margin-top:6px;">
          <input id="fxAmt" class="input mono" type="number" value="100" style="width:90px;padding:5px 8px;">
          <span style="color:var(--text-muted)">USD =</span>
          <strong id="fxOut" style="color:#6ee7b7;">Loading...</strong>
        </div>
      </div>

      <div style="margin-bottom:8px;">
        <span style="font-size:0.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700;">Nearby / Neighboring Countries</span>
        <div class="chip-row">
          ${borders.map(code => {
            const nb = countries.find(x => x.iso === code);
            return nb ? `<button class="border-chip" data-nb="${nb.name}" type="button">${nb.name}</button>` : '';
          }).join('')}
        </div>
      </div>
      <div id="miniMap"></div>
    `;

    const offMs = utcOffsetMs(c.tz);
    const tick = () => {
      const local = new Date(Date.now() + offMs);
      const el = $('#liveClock');
      if (el) el.textContent = local.toISOString().slice(11, 19) + ' ' + (c.tz.split(' ')[0] || 'UTC');
    };
    tick();
    clockTimer = setInterval(tick, 1000);

    // Live Frankfurter FX fetch
    let fxRate = c.currCode === 'USD' ? 1 : null;
    const updateFx = () => {
      const amt = parseFloat($('#fxAmt')?.value) || 0;
      const out = $('#fxOut');
      if (!out) return;
      out.textContent = fxRate ? `${(amt * fxRate).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${c.currCode}` : `Unavailable offline (${c.currCode})`;
    };
    if (fxRate) updateFx();
    else {
      fetch(`https://api.frankfurter.app/latest?from=USD&to=${c.currCode}`)
        .then(r => r.json())
        .then(d => { fxRate = d?.rates?.[c.currCode] || null; updateFx(); })
        .catch(() => updateFx());
    }
    $('#fxAmt')?.addEventListener('input', updateFx);

    document.querySelectorAll('.border-chip').forEach(btn => btn.addEventListener('click', () => {
      const nb = countries.find(x => x.name === btn.dataset.nb);
      if (nb) openInspector(nb);
    }));

    $('#drawerBackdrop').classList.add('open');
    $('#countryDrawer').classList.add('open');

    setTimeout(() => {
      if (typeof L === 'undefined') return;
      if (miniMap) { miniMap.remove(); miniMap = null; }
      miniMap = L.map('miniMap', { zoomControl: false, attributionControl: false }).setView([c.lat, c.lon], 4);
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png').addTo(miniMap);
      L.circleMarker([c.lat, c.lon], { radius: 7, color: '#8b5cf6', fillColor: '#38bdf8', fillOpacity: 0.9 }).addTo(miniMap);
    }, 100);
  }

  function closeDrawer() {
    clearInterval(clockTimer);
    $('#drawerBackdrop').classList.remove('open');
    $('#countryDrawer').classList.remove('open');
  }

  // --- SVG Choropleth World Map ---
  function renderChoropleth() {
    const svg = $('#worldSvg');
    const metric = $('#mapMetric').value;
    const maxPop = Math.max(1, ...countries.map(c => c.pop));
    const maxArea = Math.max(1, ...countries.map(c => c.area));
    const regCol = { Africa: '#f59e0b', Americas: '#38bdf8', Asia: '#8b5cf6', Europe: '#10b981', Oceania: '#ec4899' };

    let out = `<rect width="1000" height="500" fill="#080a12"/>`;
    // Equator & meridian grid
    for (let x = 100; x < 1000; x += 100) out += `<line x1="${x}" y1="0" x2="${x}" y2="500" stroke="rgba(255,255,255,0.04)"/>`;
    for (let y = 50; y < 500; y += 50) out += `<line x1="0" y1="${y}" x2="1000" y2="${y}" stroke="rgba(255,255,255,0.04)"/>`;

    countries.forEach(c => {
      const x = ((c.lon + 180) / 360) * 960 + 20;
      const y = ((90 - c.lat) / 180) * 460 + 20;
      const r = Math.max(4.5, Math.min(18, Math.sqrt(c.area) / 220 + 4));
      let fill = regCol[c.region] || '#8b5cf6';
      if (metric === 'pop') {
        const t = Math.pow(c.pop / maxPop, 0.35);
        fill = `hsl(${220 - t * 200}, 80%, 52%)`;
      } else if (metric === 'area') {
        const t = Math.pow(c.area / maxArea, 0.35);
        fill = `hsl(${220 - t * 200}, 80%, 52%)`;
      }
      out += `<circle class="map-node" data-name="${c.name}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${fill}" fill-opacity="0.78" stroke="#0b0d14" stroke-width="1" style="cursor:pointer;"/>`;
    });
    svg.innerHTML = out;

    const tip = $('#mapTooltip');
    svg.querySelectorAll('.map-node').forEach(node => {
      const c = countries.find(x => x.name === node.dataset.name);
      node.addEventListener('mousemove', e => {
        tip.style.display = 'block';
        tip.style.left = `${e.clientX + 12}px`;
        tip.style.top = `${e.clientY + 12}px`;
        tip.innerHTML = `<strong>${c.name}</strong><br>Pop: ${c.pop.toLocaleString()} · Area: ${c.area.toLocaleString()} km²`;
      });
      node.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
      node.addEventListener('click', () => openInspector(c));
    });
  }

  // --- Timed Flag & Capital Quiz ---
  let qScore = 0, qIdx = 0, qTimer = null, qLeft = 60, qMode = 'classic', qCur = null, qLocked = false;
  $('#quizBest').textContent = localStorage.getItem(QUIZ_KEY) || '0';

  function startQuiz(mode) {
    clearInterval(qTimer);
    qMode = mode; qScore = 0; qIdx = 0; qLeft = 60;
    if (mode === 'blitz') {
      qTimer = setInterval(() => {
        qLeft--;
        const tEl = $('#qTimeLbl');
        if (tEl) tEl.textContent = `${qLeft}s`;
        if (qLeft <= 0) endQuiz();
      }, 1000);
    }
    nextQuizQ();
  }

  function nextQuizQ() {
    if (qMode === 'classic' && qIdx >= 10) return endQuiz();
    qLocked = false;
    const pool = countries.filter(c => c.capital && c.iso);
    const target = pool[Math.floor(Math.random() * pool.length)];
    const distractors = [];
    while (distractors.length < 3) {
      const d = pool[Math.floor(Math.random() * pool.length)];
      if (d.name !== target.name && !distractors.includes(d)) distractors.push(d);
    }
    const opts = [target, ...distractors].sort(() => Math.random() - 0.5);
    qCur = { target, opts };
    $('#quizStage').innerHTML = `
      <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:0.8rem;color:var(--text-muted);margin-bottom:10px;">
        <span>Q ${qIdx + 1}${qMode === 'classic' ? '/10' : ''}</span>
        <span>Score: <strong style="color:#6ee7b7">${qScore}</strong></span>
        ${qMode === 'blitz' ? `<span id="qTimeLbl" style="color:#fcd34d">${qLeft}s</span>` : ''}
      </div>
      <img src="${flagUrl(target.iso)}" alt="Flag" style="height:120px;border-radius:10px;border:1px solid var(--border);margin-bottom:10px;">
      <div style="font-size:1.05rem;font-weight:700;">Which country has capital <em>${target.capital}</em>?</div>
      <div class="quiz-opts">
        ${opts.map((o, i) => `<button class="quiz-opt" data-i="${i}" type="button">${i + 1}. ${o.name}</button>`).join('')}
      </div>
    `;
    document.querySelectorAll('.quiz-opt').forEach(b => b.addEventListener('click', () => answerQuiz(+b.dataset.i)));
  }

  function answerQuiz(i) {
    if (qLocked || !qCur) return;
    qLocked = true;
    const picked = qCur.opts[i];
    const btns = document.querySelectorAll('.quiz-opt');
    btns.forEach((b, idx) => {
      if (qCur.opts[idx].name === qCur.target.name) b.classList.add('ok');
      else if (idx === i) b.classList.add('bad');
    });
    if (picked.name === qCur.target.name) qScore += 100;
    qIdx++;
    setTimeout(nextQuizQ, 700);
  }

  function endQuiz() {
    clearInterval(qTimer);
    const best = Math.max(Number(localStorage.getItem(QUIZ_KEY) || 0), qScore);
    localStorage.setItem(QUIZ_KEY, String(best));
    $('#quizBest').textContent = best;
    $('#quizStage').innerHTML = `<div style="padding:20px;"><div style="font-size:2.2rem;font-weight:800;color:#c4b5fd;" class="mono">${qScore}</div><p style="color:var(--text-muted);margin-top:6px;">Challenge finished! Best score: ${best}</p></div>`;
  }

  document.addEventListener('keydown', e => {
    if ($('#view-quiz').classList.contains('active') && /^[1-4]$/.test(e.key)) answerQuiz(+e.key - 1);
  });

  // Navigation & Exports
  document.querySelectorAll('.nav-btn[data-view]').forEach(btn => btn.addEventListener('click', () => {
    const v = btn.dataset.view;
    document.querySelectorAll('.nav-btn[data-view]').forEach(b => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.view-section').forEach(s => s.classList.toggle('active', s.id === `view-${v}`));
    if (v === 'map') renderChoropleth();
  }));
  $('#searchInput').addEventListener('input', renderGrid);
  $('#regionFilter').addEventListener('change', renderGrid);
  $('#sortBy').addEventListener('change', renderGrid);
  $('#mapMetric').addEventListener('change', renderChoropleth);
  $('#startClassicQuiz').addEventListener('click', () => startQuiz('classic'));
  $('#startBlitzQuiz').addEventListener('click', () => startQuiz('blitz'));
  $('#drawerBackdrop').addEventListener('click', closeDrawer);
  $('#closeDrawerBtn').addEventListener('click', closeDrawer);
  $('#exportCsvBtn').addEventListener('click', () => {
    const csv = ['Name,Capital,Region,Population,Area,Currency', ...countries.map(c => `"${c.name}","${c.capital}","${c.region}",${c.pop},${c.area},${c.currCode}`)].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'countries.csv'; a.click();
    showToast('Exported countries.csv', 'success');
  });
  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));

  renderGrid();
})();
