(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const HIST_KEY = 'qu_unit_history_v2';
  const FX_CACHE_KEY = 'qu_unit_fx_v2';

  const CATS = {
    Length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 },
    Mass: { kg: 1, g: 0.001, mg: 1e-6, lb: 0.45359237, oz: 0.0283495, t: 1000 },
    Temperature: { C: 'C', F: 'F', K: 'K' },
    Speed: { 'm/s': 1, 'km/h': 1 / 3.6, mph: 0.44704, knot: 0.514444 },
    'Data Storage': { B: 1, KB: 1024, MB: 1024**2, GB: 1024**3, TB: 1024**4 },
    'Data Transfer': { bps: 1, Kbps: 1e3, Mbps: 1e6, Gbps: 1e9, 'MB/s': 8e6, 'GB/s': 8e9 },
    'Fuel Economy': { mpg: 'mpg', 'L/100km': 'L/100km', 'km/L': 'km/L' },
    Cooking: { mL: 'vol:1', tsp: 'vol:4.9289', tbsp: 'vol:14.7868', cup: 'vol:236.588', g: 'mass:1', oz: 'mass:28.3495' },
    'CSS Units': { px: 1, rem: 16, em: 16, pt: 1.333333, vw: 14.4 },
    Currency: { USD: 1, EUR: 0.92, GBP: 0.79, INR: 84.0, JPY: 154.0, CAD: 1.39, AUD: 1.54 }
  };

  let curCat = 'Length';
  let batchRows = [];
  let toastTimer = null;

  function showToast(msg) {
    const el = $('#quToast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  // Safe recursive-descent math expression evaluator (NO eval!)
  function evalMath(expr) {
    const tokens = String(expr || '').replace(/,/g, '').match(/\d*\.?\d+|[+\-*/()]/g);
    if (!tokens || !tokens.length) return NaN;
    let pos = 0;
    function parseExpr() {
      let left = parseTerm();
      while (tokens[pos] === '+' || tokens[pos] === '-') {
        const op = tokens[pos++];
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }
    function parseTerm() {
      let left = parseFactor();
      while (tokens[pos] === '*' || tokens[pos] === '/') {
        const op = tokens[pos++];
        const right = parseFactor();
        left = op === '*' ? left * right : left / right;
      }
      return left;
    }
    function parseFactor() {
      if (tokens[pos] === '+') { pos++; return parseFactor(); }
      if (tokens[pos] === '-') { pos++; return -parseFactor(); }
      if (tokens[pos] === '(') {
        pos++;
        const v = parseExpr();
        if (tokens[pos] === ')') pos++;
        return v;
      }
      const n = parseFloat(tokens[pos++]);
      return Number.isFinite(n) ? n : NaN;
    }
    const res = parseExpr();
    return Number.isFinite(res) ? res : NaN;
  }

  function convertVal(val, from, to, cat) {
    if (!Number.isFinite(val)) return { out: NaN, formula: 'Enter a valid number or math expression' };
    if (cat === 'Temperature') {
      let c = from === 'C' ? val : from === 'F' ? (val - 32) * 5 / 9 : val - 273.15;
      let out = to === 'C' ? c : to === 'F' ? (c * 9 / 5) + 32 : c + 273.15;
      let formula = `${val} ${from} → ${out.toFixed(2)} ${to}`;
      if (from === 'F' && to === 'C') formula = `(${val}°F − 32) × 5/9 = ${out.toFixed(2)}°C`;
      else if (from === 'C' && to === 'F') formula = `(${val}°C × 9/5) + 32 = ${out.toFixed(2)}°F`;
      return { out, formula };
    }
    if (cat === 'Fuel Economy') {
      const kml = from === 'km/L' ? val : from === 'mpg' ? val * 0.425144 : (val > 0 ? 100 / val : 0);
      const out = to === 'km/L' ? kml : to === 'mpg' ? kml / 0.425144 : (kml > 0 ? 100 / kml : 0);
      return { out, formula: `${val} ${from} ≈ ${out.toFixed(3)} ${to} (inverse L/100km)` };
    }
    if (cat === 'Cooking') {
      const dens = parseFloat($('#ingredientSel').value) || 1.0;
      const [ft, fk] = CATS.Cooking[from].split(':');
      const [tt, tk] = CATS.Cooking[to].split(':');
      const grams = ft === 'mass' ? val * +fk : val * +fk * dens;
      const out = tt === 'mass' ? grams / +tk : grams / (dens * +tk);
      return { out, formula: `${val} ${from} × density ${dens} g/mL → ${out.toFixed(3)} ${to}` };
    }
    if (cat === 'Currency') {
      const usd = val / CATS.Currency[from];
      const out = usd * CATS.Currency[to];
      return { out, formula: `${val} ${from} × (${(CATS.Currency[to] / CATS.Currency[from]).toFixed(4)}) = ${out.toFixed(2)} ${to}` };
    }
    const base = val * CATS[cat][from];
    const out = base / CATS[cat][to];
    const ratio = CATS[cat][from] / CATS[cat][to];
    return { out, formula: `${val} ${from} × ${ratio.toPrecision(5)} = ${out.toPrecision(6)} ${to}` };
  }

  function formatNum(n) {
    if (!Number.isFinite(n)) return '—';
    const p = $('#precSel').value;
    if (p === 'sci') return n.toExponential(4);
    return Number(n.toFixed(+p)).toString();
  }

  function renderPills() {
    $('#catPills').innerHTML = Object.keys(CATS).map(c =>
      `<button class="pill ${c === curCat ? 'active' : ''}" data-cat="${c}" type="button">${c}</button>`
    ).join('');
    document.querySelectorAll('#catPills .pill').forEach(b => b.addEventListener('click', () => {
      curCat = b.dataset.cat;
      renderPills();
      populateUnits();
      update();
    }));
  }

  function populateUnits() {
    const keys = Object.keys(CATS[curCat]);
    $('#fromSel').innerHTML = keys.map(k => `<option value="${k}">${k}</option>`).join('');
    $('#toSel').innerHTML = keys.map((k, i) => `<option value="${k}" ${i === 1 ? 'selected' : ''}>${k}</option>`).join('');
    $('#cookingRow').style.display = curCat === 'Cooking' ? 'block' : 'none';
  }

  function update() {
    const val = evalMath($('#valInput').value);
    const from = $('#fromSel').value;
    const to = $('#toSel').value;
    const { out, formula } = convertVal(val, from, to, curCat);
    $('#resultBig').textContent = `${formatNum(out)} ${to}`;
    $('#formulaBox').textContent = formula;

    // Quick Reference
    const keys = Object.keys(CATS[curCat]).filter(k => k !== from);
    $('#refGrid').innerHTML = keys.map(k => {
      const r = convertVal(val, from, k, curCat);
      const txt = `${formatNum(r.out)} ${k}`;
      return `<div class="ref-card" data-copy="${txt}">${formatNum(val)} ${from} =<strong>${txt}</strong></div>`;
    }).join('');
    document.querySelectorAll('.ref-card').forEach(c => c.addEventListener('click', () => {
      navigator.clipboard.writeText(c.dataset.copy).then(() => showToast(`Copied ${c.dataset.copy}`));
    }));
  }

  // Omnibar natural-language parser
  $('#omnibar').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const q = e.target.value.trim();
    const m = q.match(/^(?<val>[\d.+\-*/()\s]+)\s*(?<from>[a-zA-Z°/%²³]+)\s+(?:to|in)\s+(?<to>[a-zA-Z°/%²³]+)$/i);
    if (!m) return showToast('Try format: 125 km/h to mph or 68 F to C');
    const norm = u => u.replace(/^°/, '').toLowerCase();
    const fNorm = norm(m.groups.from), tNorm = norm(m.groups.to);
    for (const [cat, units] of Object.entries(CATS)) {
      const keys = Object.keys(units);
      const fKey = keys.find(k => norm(k) === fNorm);
      const tKey = keys.find(k => norm(k) === tNorm);
      if (fKey && tKey) {
        curCat = cat; renderPills(); populateUnits();
        $('#valInput').value = m.groups.val.trim();
        $('#fromSel').value = fKey;
        $('#toSel').value = tKey;
        update();
        showToast(`Parsed ${cat}: ${fKey} → ${tKey}`);
        return;
      }
    }
    showToast('Units not recognized in same category');
  });

  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#omnibar').focus(); $('#omnibar').select(); }
  });

  // Live Currency fetch with 6-hour localStorage cache
  async function loadLiveFX() {
    try {
      const cached = JSON.parse(localStorage.getItem(FX_CACHE_KEY) || 'null');
      if (cached && Date.now() - cached.ts < 6 * 3600000) {
        Object.assign(CATS.Currency, cached.rates);
        return;
      }
      const res = await fetch('https://api.frankfurter.app/latest?from=USD');
      if (res.ok) {
        const d = await res.json();
        if (d.rates) {
          CATS.Currency = { USD: 1, ...d.rates };
          localStorage.setItem(FX_CACHE_KEY, JSON.stringify({ ts: Date.now(), rates: CATS.Currency }));
        }
      }
    } catch {}
  }

  // History
  function renderHistory() {
    const arr = JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
    $('#histList').innerHTML = arr.length
      ? arr.map(h => `<div class="hist-item"><span>${h.text}</span><span style="color:var(--text-muted)">${h.cat}</span></div>`).join('')
      : '<div style="color:var(--text-muted);font-size:0.8rem;">No saved conversions yet.</div>';
  }
  $('#saveFavBtn').addEventListener('click', () => {
    const arr = JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
    arr.unshift({ cat: curCat, text: `${$('#valInput').value} ${$('#fromSel').value} = ${$('#resultBig').textContent}` });
    localStorage.setItem(HIST_KEY, JSON.stringify(arr.slice(0, 15)));
    renderHistory(); showToast('Saved to history');
  });
  $('#clearHistBtn').addEventListener('click', () => { localStorage.removeItem(HIST_KEY); renderHistory(); });

  // Batch Convert
  $('#runBatchBtn').addEventListener('click', () => {
    const vals = $('#batchInput').value.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
    const from = $('#fromSel').value, to = $('#toSel').value;
    batchRows = vals.map(raw => {
      const n = evalMath(raw);
      const { out } = convertVal(n, from, to, curCat);
      return { raw, out: formatNum(out), from, to };
    });
    $('#batchOutput').textContent = batchRows.map(r => `${r.raw} ${r.from} → ${r.out} ${r.to}`).join('\n');
  });
  $('#exportBatchCsv').addEventListener('click', () => {
    if (!batchRows.length) return showToast('Run a batch conversion first');
    const csv = ['Input,From,Output,To', ...batchRows.map(r => `"${r.raw}",${r.from},${r.out},${r.to}`)].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'unit-batch.csv'; a.click();
    showToast('Exported unit-batch.csv');
  });

  // Wiring
  $('#valInput').addEventListener('input', update);
  $('#fromSel').addEventListener('change', update);
  $('#toSel').addEventListener('change', update);
  $('#precSel').addEventListener('change', update);
  $('#ingredientSel').addEventListener('change', update);
  $('#swapBtn').addEventListener('click', () => {
    const t = $('#fromSel').value;
    $('#fromSel').value = $('#toSel').value;
    $('#toSel').value = t;
    update();
  });
  $('#resultBig').addEventListener('click', () => navigator.clipboard.writeText($('#resultBig').textContent).then(() => showToast('Copied result!')));
  document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
    const m = b.dataset.mode;
    document.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('active', x === b));
    $('#paneSingle').style.display = m === 'single' ? 'block' : 'none';
    $('#paneBatch').style.display = m === 'batch' ? 'block' : 'none';
  }));
  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));

  loadLiveFX();
  renderPills();
  populateUnits();
  renderHistory();
  update();
})();
