/* travel-builder — Safe Day-by-Day Itinerary, Budget, Persistent Packing & Markdown Export */
'use strict';

(function () {
  const $ = s => document.querySelector(s);
  if (typeof QU !== 'undefined') QU.init({ kofi: true, discover: true });

  const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const DEFAULT_PACK = [
    { item: 'Passport & ID', done: false },
    { item: 'Phone charger & power bank', done: false },
    { item: 'Weather-appropriate clothes', done: false },
    { item: 'Toiletries & sunscreen', done: false },
    { item: 'Medications & travel insurance', done: false }
  ];

  function loadPack() {
    try {
      const raw = JSON.parse(localStorage.getItem('qu_travel_pack') || 'null');
      if (!Array.isArray(raw)) return DEFAULT_PACK;
      return raw.map(p => typeof p === 'string' ? { item: p, done: false } : p);
    } catch { return DEFAULT_PACK; }
  }

  function loadActs() {
    try {
      const raw = JSON.parse(localStorage.getItem('qu_travel_acts') || '[]');
      return raw.map((a, i) => typeof a === 'string' ? { day: i + 1, text: a } : a);
    } catch { return []; }
  }

  let tripName = localStorage.getItem('qu_travel_name') || '';
  let activities = loadActs();
  let expenses = JSON.parse(localStorage.getItem('qu_travel_exp') || '[]');
  let packing = loadPack();

  if (typeof QU !== 'undefined' && QU.loadSharedState) {
    const s = QU.loadSharedState();
    if (s && Array.isArray(s.activities)) {
      tripName = s.tripName || '';
      activities = s.activities;
      expenses = s.expenses || [];
      packing = s.packing || DEFAULT_PACK;
    }
  }

  $('#tripName').value = tripName;

  function save() {
    localStorage.setItem('qu_travel_name', tripName);
    localStorage.setItem('qu_travel_acts', JSON.stringify(activities));
    localStorage.setItem('qu_travel_exp', JSON.stringify(expenses));
    localStorage.setItem('qu_travel_pack', JSON.stringify(packing));
  }

  function renderAll() {
    const sorted = activities.map((a, idx) => ({ ...a, idx })).sort((a, b) => a.day - b.day);
    $('#itinerary').innerHTML = sorted.map(a => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;margin:4px 0;background:rgba(255,255,255,0.04);border-radius:8px;border-left:3px solid #6366f1;">
        <span><strong>Day ${a.day}:</strong> ${esc(a.text)}</span>
        <button onclick="QU_T.rmA(${a.idx})" aria-label="Remove activity" style="background:none;border:none;color:#ef4444;cursor:pointer;">✕</button>
      </div>`).join('') || '<p class="text-muted">No activities yet — add one or load a preset above.</p>';

    let total = 0;
    $('#expenses').innerHTML = expenses.map((e, i) => {
      total += Number(e.amt) || 0;
      return `<div style="display:flex;justify-content:space-between;padding:8px 10px;margin:4px 0;background:rgba(255,255,255,0.04);border-radius:8px;">
        <span>${esc(e.name)}</span>
        <span>$${(Number(e.amt) || 0).toFixed(2)} <button onclick="QU_T.rmE(${i})" aria-label="Remove expense" style="background:none;border:none;color:#ef4444;cursor:pointer;">✕</button></span>
      </div>`;
    }).join('') || '<p class="text-muted">No expenses logged yet.</p>';
    $('#totalBudget').textContent = total.toFixed(2);

    const packedCount = packing.filter(p => p.done).length;
    $('#packProgress').textContent = `${packedCount} / ${packing.length} packed`;
    $('#packList').innerHTML = packing.map((p, i) => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 8px;border-bottom:1px solid rgba(255,255,255,0.05);">
        <label style="cursor:pointer;display:flex;align-items:center;gap:8px;text-decoration:${p.done ? 'line-through' : 'none'};opacity:${p.done ? 0.6 : 1};">
          <input type="checkbox" ${p.done ? 'checked' : ''} onchange="QU_T.toggleP(${i})"> ${esc(p.item)}
        </label>
        <button onclick="QU_T.rmP(${i})" aria-label="Remove packing item" style="background:none;border:none;color:#ef4444;cursor:pointer;font-size:0.85rem;">✕</button>
      </div>`).join('');
  }

  window.QU_T = {
    rmA: i => { activities.splice(i, 1); save(); renderAll(); },
    rmE: i => { expenses.splice(i, 1); save(); renderAll(); },
    rmP: i => { packing.splice(i, 1); save(); renderAll(); },
    toggleP: i => { packing[i].done = !packing[i].done; save(); renderAll(); }
  };

  $('#tripName').addEventListener('input', e => { tripName = e.target.value; save(); });
  $('#addAct').addEventListener('click', () => {
    const v = $('#actInput').value.trim();
    const d = Math.max(1, parseInt($('#dayInput').value, 10) || 1);
    if (v) { activities.push({ day: d, text: v }); $('#actInput').value = ''; save(); renderAll(); }
  });
  $('#addExp').addEventListener('click', () => {
    const n = $('#expName').value.trim(), a = parseFloat($('#expAmt').value);
    if (n && !isNaN(a) && a >= 0) { expenses.push({ name: n, amt: a }); $('#expName').value = ''; $('#expAmt').value = ''; save(); renderAll(); }
  });
  $('#addPack').addEventListener('click', () => {
    const v = $('#packItem').value.trim();
    if (v) { packing.push({ item: v, done: false }); $('#packItem').value = ''; save(); renderAll(); }
  });

  $('#presetTokyo').addEventListener('click', () => {
    tripName = 'Tokyo 3-Day Explorer';
    $('#tripName').value = tripName;
    activities = [
      { day: 1, text: 'Senso-ji Temple & Asakusa street food' },
      { day: 1, text: 'Shibuya Crossing & Meiji Shrine at sunset' },
      { day: 2, text: 'Tsukiji Outer Market breakfast & teamLab Planets' },
      { day: 3, text: 'Akihabara tech district & Shinjuku Gyoen Park' }
    ];
    expenses = [{ name: 'Flights', amt: 850 }, { name: 'Hotel (3 nights)', amt: 420 }, { name: 'Suica Transit & Food', amt: 240 }];
    save(); renderAll();
  });

  $('#presetGoa').addEventListener('click', () => {
    tripName = 'Goa Relaxing Weekend';
    $('#tripName').value = tripName;
    activities = [
      { day: 1, text: 'Fontainhas Latin Quarter walk & sunset at Miramar' },
      { day: 2, text: 'Palolem Beach kayaking & spice plantation tour' },
      { day: 3, text: 'Chapora Fort morning views & local seafood lunch' }
    ];
    expenses = [{ name: 'Resort Stay (2 nights)', amt: 180 }, { name: 'Scooter Rental & Fuel', amt: 25 }, { name: 'Dining & Activities', amt: 120 }];
    save(); renderAll();
  });

  $('#exportMdBtn').addEventListener('click', () => {
    const total = expenses.reduce((s, e) => s + (Number(e.amt) || 0), 0);
    const md = [
      `# ${tripName || 'My Trip Plan'}`,
      '',
      '## Itinerary',
      ...activities.sort((a, b) => a.day - b.day).map(a => `- **Day ${a.day}:** ${a.text}`),
      '',
      `## Budget (Total: $${total.toFixed(2)})`,
      ...expenses.map(e => `- ${e.name}: $${(Number(e.amt) || 0).toFixed(2)}`),
      '',
      '## Packing Checklist',
      ...packing.map(p => `- [${p.done ? 'x' : ' '}] ${p.item}`)
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'trip-plan.md'; a.click();
    URL.revokeObjectURL(url);
  });

  $('#shareTripBtn').addEventListener('click', () => {
    if (typeof QU !== 'undefined' && QU.shareState) {
      QU.shareState({ tripName, activities, expenses, packing });
    }
  });

  renderAll();
})();
