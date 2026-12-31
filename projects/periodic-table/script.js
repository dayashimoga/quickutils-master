(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const elements = (typeof elements_data !== 'undefined' && Array.isArray(elements_data)) ? elements_data : [];
  const bySymbol = {};
  elements.forEach(e => { bySymbol[e.s] = e; });

  const FAMILIES = [
    { key: 'alkali_metal', label: 'Alkali Metal', color: '#f97316' },
    { key: 'alkaline_earth_metal', label: 'Alkaline Earth', color: '#eab308' },
    { key: 'transition_metal', label: 'Transition Metal', color: '#a855f7' },
    { key: 'post_transition_metal', label: 'Post-Transition', color: '#38bdf8' },
    { key: 'metalloid', label: 'Metalloid', color: '#14b8a6' },
    { key: 'diatomic_nonmetal', label: 'Reactive Nonmetal', color: '#22c55e' },
    { key: 'halogen', label: 'Halogen', color: '#ef4444' },
    { key: 'noble_gas', label: 'Noble Gas', color: '#6366f1' },
    { key: 'lanthanide', label: 'Lanthanide', color: '#ec4899' },
    { key: 'actinide', label: 'Actinide', color: '#f43f5e' }
  ];

  function famColor(c) {
    if (!c) return '#64748b';
    const match = FAMILIES.find(f => c.includes(f.key) || (f.key === 'diatomic_nonmetal' && c.includes('nonmetal')));
    return match ? match.color : '#64748b';
  }
  function famMatch(elCat, activeKey) {
    if (!activeKey) return true;
    if (activeKey === 'diatomic_nonmetal') return elCat && elCat.includes('nonmetal');
    if (activeKey === 'halogen') return elCat && (elCat.includes('halogen') || elCat.includes('diatomic_nonmetal'));
    return elCat === activeKey;
  }

  let activeFamily = null;
  let hoveredFamily = null;
  let searchQuery = '';
  let tempK = 298;
  let heatmapProp = '';
  let compareList = [];
  let toastTimer = null;

  function showToast(msg, type = 'info') {
    const el = $('#quToast');
    el.textContent = msg;
    el.className = `qu-toast show ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  function getPhase(el, tK) {
    if (el.melt == null && el.boil == null) return '?';
    if (el.melt != null && tK < el.melt) return 'S';
    if (el.boil != null && tK < el.boil) return 'L';
    if (el.boil != null && tK >= el.boil) return 'G';
    return el.melt != null && tK >= el.melt ? 'L' : '?';
  }

  function getHeatmapRange(prop) {
    if (!prop) return null;
    const vals = elements.map(e => Number(e[prop])).filter(v => Number.isFinite(v));
    if (!vals.length) return null;
    return { min: Math.min(...vals), max: Math.max(...vals) };
  }

  function renderLegend() {
    $('#legendStrip').innerHTML = FAMILIES.map(f => `
      <button class="legend-chip ${activeFamily === f.key ? 'active' : ''}" data-fam="${f.key}" type="button">
        <span class="legend-dot" style="background:${f.color}"></span>
        ${f.label}
      </button>
    `).join('');

    document.querySelectorAll('.legend-chip').forEach(btn => {
      const k = btn.dataset.fam;
      btn.addEventListener('click', () => {
        activeFamily = activeFamily === k ? null : k;
        renderLegend();
        updateTiles();
      });
      btn.addEventListener('mouseenter', () => { hoveredFamily = k; updateTiles(); });
      btn.addEventListener('mouseleave', () => { hoveredFamily = null; updateTiles(); });
    });
  }

  function buildGrid() {
    const grid = $('#periodicGrid');
    grid.innerHTML = '';

    // Main block 7x18 (excluding f-block rows placed below)
    const placed = new Map();
    const lanth = [];
    const actin = [];
    elements.forEach(e => {
      if (e.n >= 57 && e.n <= 71) lanth.push(e);
      else if (e.n >= 89 && e.n <= 103) actin.push(e);
      else placed.set(`${e.period}-${e.group}`, e);
    });

    for (let r = 1; r <= 7; r++) {
      for (let c = 1; c <= 18; c++) {
        if (r === 6 && c === 3) {
          const sp = document.createElement('div');
          sp.className = 'el-tile';
          sp.style.setProperty('--el-col', '#ec4899');
          sp.style.justifyContent = 'center';
          sp.style.alignItems = 'center';
          sp.style.fontSize = '0.68rem';
          sp.style.color = '#f9a8d4';
          sp.textContent = '57–71';
          sp.addEventListener('click', () => { activeFamily = activeFamily === 'lanthanide' ? null : 'lanthanide'; renderLegend(); updateTiles(); });
          grid.appendChild(sp);
          continue;
        }
        if (r === 7 && c === 3) {
          const sp = document.createElement('div');
          sp.className = 'el-tile';
          sp.style.setProperty('--el-col', '#f43f5e');
          sp.style.justifyContent = 'center';
          sp.style.alignItems = 'center';
          sp.style.fontSize = '0.68rem';
          sp.style.color = '#fda4af';
          sp.textContent = '89–103';
          sp.addEventListener('click', () => { activeFamily = activeFamily === 'actinide' ? null : 'actinide'; renderLegend(); updateTiles(); });
          grid.appendChild(sp);
          continue;
        }
        const el = placed.get(`${r}-${c}`);
        if (el) grid.appendChild(createTile(el));
        else {
          const s = document.createElement('div');
          s.className = 'spacer';
          grid.appendChild(s);
        }
      }
    }

    const gap = document.createElement('div');
    gap.className = 'fblock-gap';
    grid.appendChild(gap);

    const addFRow = (arr) => {
      for (let i = 0; i < 3; i++) {
        const s = document.createElement('div'); s.className = 'spacer'; grid.appendChild(s);
      }
      arr.sort((a, b) => a.n - b.n).forEach(el => grid.appendChild(createTile(el)));
    };
    addFRow(lanth);
    addFRow(actin);
    updateTiles();
  }

  function createTile(el) {
    const div = document.createElement('div');
    div.className = 'el-tile';
    div.dataset.n = el.n;
    div.style.setProperty('--el-col', famColor(el.c));
    div.innerHTML = `
      <div class="el-top"><span>${el.n}</span><span class="phase-badge" data-phase></span></div>
      <div class="el-sym">${el.s}</div>
      <div class="el-name">${el.name}</div>
      <div class="el-val" data-val></div>
    `;
    div.addEventListener('click', () => openInspector(el));
    return div;
  }

  function updateTiles() {
    const q = searchQuery.trim().toLowerCase();
    const fam = hoveredFamily || activeFamily;
    const hmRange = getHeatmapRange(heatmapProp);
    const legend = $('#heatmapLegend');
    if (hmRange) {
      legend.classList.add('show');
      $('#hmMin').textContent = hmRange.min.toFixed(2);
      $('#hmMax').textContent = hmRange.max.toFixed(2);
    } else {
      legend.classList.remove('show');
    }

    document.querySelectorAll('.el-tile[data-n]').forEach(tile => {
      const n = +tile.dataset.n;
      const el = elements.find(x => x.n === n);
      if (!el) return;

      const phase = getPhase(el, tempK);
      const pb = tile.querySelector('[data-phase]');
      pb.textContent = phase;
      pb.className = `phase-badge ${phase}`;

      const valEl = tile.querySelector('[data-val]');
      if (hmRange && Number.isFinite(Number(el[heatmapProp]))) {
        const v = Number(el[heatmapProp]);
        const t = (v - hmRange.min) / Math.max(1e-9, hmRange.max - hmRange.min);
        tile.style.background = `hsl(${220 - t * 200}, 75%, 35%)`;
        valEl.textContent = v >= 100 ? Math.round(v) : v.toFixed(1);
      } else {
        tile.style.background = phase === 'L' ? 'rgba(56,189,248,0.1)' : phase === 'G' ? 'rgba(245,158,11,0.08)' : '';
        valEl.textContent = Number.isFinite(Number(el.mass)) ? Number(el.mass).toFixed(1) : '';
      }

      const matchQ = !q || el.name.toLowerCase().includes(q) || el.s.toLowerCase().includes(q) || String(el.n) === q;
      const matchF = !fam || famMatch(el.c, fam);
      tile.classList.toggle('dimmed', !(matchQ && matchF));
      tile.classList.toggle('selected-compare', compareList.includes(el.n));
    });
  }

  // --- SVG Bohr Diagram ---
  function renderBohrSVG(shells, color) {
    const cx = 120, cy = 120;
    const rings = shells || [1];
    const maxR = 102;
    const step = rings.length ? (maxR - 22) / rings.length : 20;
    let svg = `<svg viewBox="0 0 240 240" width="220" height="220" aria-label="Bohr electron shell diagram">`;
    svg += `<circle cx="${cx}" cy="${cy}" r="14" fill="${color}" opacity="0.9"/>`;
    svg += `<text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="#0b0d14" font-size="10" font-weight="800" font-family="JetBrains Mono">${rings.reduce((a,b)=>a+b,0)}</text>`;

    rings.forEach((count, idx) => {
      const r = 24 + (idx + 1) * step;
      svg += `<circle cx="${cx}" cy="${cy}" r="${r.toFixed(1)}" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="1"/>`;
      svg += `<g class="bohr-shell" style="--dur:${8 + idx * 5}s">`;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2;
        const ex = cx + Math.cos(ang) * r;
        const ey = cy + Math.sin(ang) * r;
        svg += `<circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="3.4" fill="#38bdf8"/>`;
      }
      svg += `</g>`;
    });
    svg += `</svg>`;
    return svg;
  }

  function openInspector(el) {
    const col = famColor(el.c);
    const phase = getPhase(el, tempK);
    const phaseName = { S: 'Solid', L: 'Liquid', G: 'Gas', '?': 'Unknown' }[phase];
    const inCmp = compareList.includes(el.n);
    $('#drawerBody').innerHTML = `
      <div class="hero-el">
        <div class="hero-el-box" style="--el-col:${col}">
          <span class="num">${el.n}</span>
          <span class="sym">${el.s}</span>
        </div>
        <div>
          <h2 style="font-size:1.5rem;font-weight:800;">${el.name}</h2>
          <div style="font-size:0.82rem;color:var(--text-muted);margin:2px 0;">${(el.c || '').replace(/_/g, ' ')}</div>
          <span class="phase-badge ${phase}" style="font-size:0.7rem;padding:2px 8px;">${phaseName} at ${tempK} K</span>
        </div>
      </div>
      <div class="bohr-wrap">${renderBohrSVG(el.shells, col)}</div>
      <div class="prop-grid">
        <div class="prop-cell"><span>Atomic Mass</span><strong>${el.mass ?? '—'} u</strong></div>
        <div class="prop-cell"><span>Shells</span><strong>${(el.shells || []).join(', ') || '—'}</strong></div>
        <div class="prop-cell" style="grid-column:1/-1;"><span>Electron Config</span><strong>${el.ec || '—'}</strong></div>
        <div class="prop-cell"><span>Electronegativity</span><strong>${el.electronegativity ?? '—'}</strong></div>
        <div class="prop-cell"><span>1st Ionization</span><strong>${el.first_ionization != null ? el.first_ionization + ' kJ/mol' : '—'}</strong></div>
        <div class="prop-cell"><span>Melting Point</span><strong>${el.melt != null ? el.melt + ' K' : '—'}</strong></div>
        <div class="prop-cell"><span>Boiling Point</span><strong>${el.boil != null ? el.boil + ' K' : '—'}</strong></div>
        <div class="prop-cell"><span>Density</span><strong>${el.density != null ? el.density + ' g/cm³' : '—'}</strong></div>
        <div class="prop-cell"><span>Block / Group</span><strong>${el.block || '—'} / ${el.group || '—'}</strong></div>
      </div>
      <div class="desc-box">${el.desc || 'No description available.'}</div>
      <button class="btn btn-primary" id="toggleCmpBtn" type="button" style="width:100%;">${inCmp ? 'Remove from Compare' : '+ Add to Compare'}</button>
    `;
    $('#toggleCmpBtn').addEventListener('click', () => {
      if (compareList.includes(el.n)) {
        compareList = compareList.filter(x => x !== el.n);
        showToast(`Removed ${el.name}`, 'info');
      } else {
        if (compareList.length >= 4) return showToast('Max 4 elements can be compared', 'error');
        compareList.push(el.n);
        showToast(`Added ${el.name} to Compare`, 'success');
      }
      $('#compareCount').textContent = compareList.length;
      openInspector(el);
      updateTiles();
    });
    $('#drawerBackdrop').classList.add('open');
    $('#inspectorDrawer').classList.add('open');
  }

  function closeInspector() {
    $('#drawerBackdrop').classList.remove('open');
    $('#inspectorDrawer').classList.remove('open');
  }

  // --- Compare Modal ---
  function openCompare() {
    const items = compareList.map(n => elements.find(e => e.n === n)).filter(Boolean);
    if (items.length < 2) {
      showToast('Select at least 2 elements to compare', 'info');
      return;
    }
    const barChart = (label, prop, unit) => {
      const vals = items.map(e => Number(e[prop]) || 0);
      const max = Math.max(1, ...vals);
      return `
        <div class="bar-group">
          <div style="font-size:0.78rem;font-weight:700;margin-bottom:4px;color:#cbd5e1;">${label}</div>
          ${items.map(e => {
            const v = Number(e[prop]);
            const pct = Number.isFinite(v) ? (v / max) * 100 : 0;
            return `<div class="bar-row"><span class="lbl">${e.s}</span><div class="bar-track"><div class="bar-fill" style="width:${pct.toFixed(1)}%"></div></div><span class="mono" style="width:74px;text-align:right;">${Number.isFinite(v) ? v + unit : '—'}</span></div>`;
          }).join('')}
        </div>
      `;
    };
    $('#compareBody').innerHTML = `
      <table class="cmp-table">
        <thead><tr><th>Property</th>${items.map(e => `<th>${e.s} (${e.name})</th>`).join('')}</tr></thead>
        <tbody>
          <tr><td>Atomic #</td>${items.map(e => `<td class="mono">${e.n}</td>`).join('')}</tr>
          <tr><td>Atomic Mass</td>${items.map(e => `<td class="mono">${e.mass ?? '—'} u</td>`).join('')}</tr>
          <tr><td>Electron Config</td>${items.map(e => `<td class="mono">${e.ec || '—'}</td>`).join('')}</tr>
          <tr><td>Phase @ ${tempK}K</td>${items.map(e => `<td>${getPhase(e, tempK)}</td>`).join('')}</tr>
        </tbody>
      </table>
      ${barChart('Electronegativity (Pauling)', 'electronegativity', '')}
      ${barChart('1st Ionization Energy', 'first_ionization', ' kJ')}
      ${barChart('Melting Point', 'melt', ' K')}
      ${barChart('Density', 'density', ' g/cm³')}
    `;
    $('#compareModal').classList.add('open');
  }

  // --- Recursive/Stack Molar Mass Parser ---
  function computeMolarMass(formula) {
    const clean = formula.replace(/\s+/g, '');
    if (!clean) return null;
    let i = 0;
    function parseGroup() {
      let mass = 0;
      while (i < clean.length) {
        const ch = clean[i];
        if (ch === '(' || ch === '[') {
          i++;
          const inner = parseGroup();
          if (inner === null) return null;
          let numStr = '';
          while (i < clean.length && /\d/.test(clean[i])) numStr += clean[i++];
          mass += inner * (numStr ? parseInt(numStr, 10) : 1);
        } else if (ch === ')' || ch === ']') {
          i++;
          return mass;
        } else if (/[A-Z]/.test(ch)) {
          let sym = clean[i++];
          while (i < clean.length && /[a-z]/.test(clean[i])) sym += clean[i++];
          const el = bySymbol[sym];
          if (!el) return null;
          let numStr = '';
          while (i < clean.length && /\d/.test(clean[i])) numStr += clean[i++];
          mass += Number(el.mass) * (numStr ? parseInt(numStr, 10) : 1);
        } else {
          return null;
        }
      }
      return mass;
    }
    const res = parseGroup();
    return Number.isFinite(res) && res > 0 ? res : null;
  }

  // --- Event Listeners ---
  $('#searchInput').addEventListener('input', e => { searchQuery = e.target.value; updateTiles(); });
  $('#tempSlider').addEventListener('input', e => {
    tempK = +e.target.value;
    $('#tempVal').textContent = `${tempK} K (${Math.round(tempK - 273.15)}°C)`;
    updateTiles();
  });
  $('#heatmapSelect').addEventListener('change', e => { heatmapProp = e.target.value; updateTiles(); });
  $('#clearHeatmapBtn').addEventListener('click', () => { heatmapProp = ''; $('#heatmapSelect').value = ''; updateTiles(); });

  $('#formulaInput').addEventListener('input', e => {
    const m = computeMolarMass(e.target.value);
    const out = $('#molarResult');
    if (m === null) { out.textContent = 'Invalid formula'; out.style.color = '#fca5a5'; }
    else { out.textContent = `${m.toFixed(3)} g/mol`; out.style.color = '#6ee7b7'; }
  });

  $('#drawerBackdrop').addEventListener('click', closeInspector);
  $('#closeDrawerBtn').addEventListener('click', closeInspector);
  $('#openCompareBtn').addEventListener('click', openCompare);
  $('#closeCompareBtn').addEventListener('click', () => $('#compareModal').classList.remove('open'));
  $('#clearCompareBtn').addEventListener('click', () => { compareList = []; $('#compareCount').textContent = '0'; $('#compareModal').classList.remove('open'); updateTiles(); });
  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));

  renderLegend();
  buildGrid();
  const initM = computeMolarMass($('#formulaInput').value);
  if (initM !== null) $('#molarResult').textContent = `${initM.toFixed(3)} g/mol`;
})();
