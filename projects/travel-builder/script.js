(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const STORAGE_KEY = 'qu_travel_builder_v2';
  const DAY_COLORS = ['#8b5cf6', '#38bdf8', '#10b981', '#f59e0b', '#ec4899', '#ef4444'];
  const CAT_COLORS = { Flights: '#8b5cf6', Stay: '#38bdf8', Food: '#10b981', Transit: '#f59e0b', Activities: '#ec4899' };

  const PACK_PRESETS = {
    beach: ['Swimwear', 'Reef-safe sunscreen', 'Sunglasses', 'Flip-flops', 'Quick-dry towel'],
    winter: ['Thermal base layers', 'Insulated jacket', 'Gloves & beanie', 'Waterproof boots'],
    business: ['Laptop & charger', 'Formal blazer', 'Travel adapter', 'Notebook & pen'],
    intl: ['Passport & visa copies', 'Universal power adapter', 'Travel insurance PDF', 'Local eSIM / roaming']
  };

  let state = {
    tripName: 'My Trip',
    startDate: '2026-10-15',
    currency: '$',
    travelers: 2,
    activities: [], // { id, day, title, placeName, lat, lon }
    expenses: [],   // { id, name, category, amount }
    packing: [
      { id: 1, text: 'Passport & ID', done: false },
      { id: 2, text: 'Phone charger & power bank', done: false },
      { id: 3, text: 'Weather-appropriate clothes', done: false }
    ]
  };

  let map = null, mapLayer = null, dragIdx = null, toastTimer = null;

  function showToast(msg, type = 'info') {
    const el = $('#quToast');
    el.textContent = msg;
    el.className = `qu-toast show ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  function save() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {} }
  function load() {
    if (location.hash.startsWith('#trip=')) {
      try {
        const decoded = JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(6)))));
        if (decoded && decoded.activities) { state = { ...state, ...decoded }; return; }
      } catch {}
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) state = { ...state, ...JSON.parse(raw) };
    } catch {}
  }

  function haversineKm(a, b) {
    const R = 6371;
    const dLat = (b.lat - a.lat) * Math.PI / 180;
    const dLon = (b.lon - a.lon) * Math.PI / 180;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function initMap() {
    if (typeof L === 'undefined') return;
    map = L.map('routeMap', { zoomControl: true }).setView([35.68, 139.76], 5);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 19
    }).addTo(map);
    mapLayer = L.layerGroup().addTo(map);
    map.on('click', e => {
      $('#actPlace').value = `${e.latlng.lat.toFixed(4)}, ${e.latlng.lng.toFixed(4)}`;
      showToast('Coordinates captured for next stop', 'info');
    });
  }

  function updateMap() {
    if (!map || !mapLayer) return;
    mapLayer.clearLayers();
    const pts = state.activities
      .slice()
      .sort((a, b) => a.day - b.day)
      .filter(a => Number.isFinite(a.lat) && Number.isFinite(a.lon));

    let totalKm = 0;
    const coords = [];
    pts.forEach((p, idx) => {
      const col = DAY_COLORS[(p.day - 1) % DAY_COLORS.length];
      const icon = L.divIcon({
        className: '',
        html: `<div class="map-marker" style="background:${col}">${idx + 1}</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      });
      L.marker([p.lat, p.lon], { icon }).bindPopup(`<strong>Day ${p.day}:</strong> ${p.title}`).addTo(mapLayer);
      coords.push([p.lat, p.lon]);
      if (idx > 0) totalKm += haversineKm(pts[idx - 1], p);
    });
    if (coords.length > 1) {
      L.polyline(coords, { color: '#8b5cf6', weight: 3, dashArray: '6 6', opacity: 0.85 }).addTo(mapLayer);
      map.fitBounds(L.latLngBounds(coords).pad(0.25));
    } else if (coords.length === 1) {
      map.setView(coords[0], 11);
    }
    $('#distBadge').textContent = `${totalKm.toFixed(1)} km route`;
  }

  function renderItinerary() {
    $('#tripName').value = state.tripName;
    $('#startDate').value = state.startDate;
    const el = $('#itineraryList');
    if (!state.activities.length) {
      el.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:24px;font-size:0.84rem;">No activities yet — add one above or load a preset!</div>';
      updateMap(); return;
    }
    const grouped = {};
    state.activities.forEach((a, idx) => {
      (grouped[a.day] = grouped[a.day] || []).push({ ...a, _idx: idx });
    });
    el.innerHTML = Object.keys(grouped).sort((a, b) => +a - +b).map(d => `
      <div class="day-group">
        <div class="day-header"><span style="width:10px;height:10px;border-radius:50%;background:${DAY_COLORS[(+d - 1) % DAY_COLORS.length]}"></span>Day ${d}</div>
        ${grouped[d].map(item => `
          <div class="act-item" draggable="true" data-idx="${item._idx}">
            <div>
              <div style="font-weight:600;">${item.title}</div>
              ${item.placeName ? `<div class="act-meta">${item.placeName}</div>` : ''}
            </div>
            <button class="btn btn-sm" data-del-act="${item.id}" type="button">&times;</button>
          </div>
        `).join('')}
      </div>
    `).join('');

    el.querySelectorAll('.act-item').forEach(row => {
      row.addEventListener('dragstart', () => { dragIdx = +row.dataset.idx; });
      row.addEventListener('dragover', e => e.preventDefault());
      row.addEventListener('drop', () => {
        const dropIdx = +row.dataset.idx;
        if (dragIdx === null || dragIdx === dropIdx) return;
        const [moved] = state.activities.splice(dragIdx, 1);
        moved.day = state.activities[dropIdx] ? state.activities[dropIdx].day : moved.day;
        state.activities.splice(dropIdx, 0, moved);
        save(); renderItinerary();
      });
    });
    el.querySelectorAll('[data-del-act]').forEach(b => b.addEventListener('click', () => {
      state.activities = state.activities.filter(a => a.id !== +b.dataset.delAct);
      save(); renderItinerary();
    }));
    updateMap();
  }

  function renderBudget() {
    $('#currencySel').value = state.currency;
    $('#travelerCount').value = state.travelers;
    const total = state.expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const split = total / Math.max(1, state.travelers);
    $('#budgetTotal').textContent = `${state.currency}${total.toFixed(0)}`;
    $('#budgetSplit').textContent = `${state.currency}${split.toFixed(0)}`;

    const byCat = {};
    state.expenses.forEach(e => { byCat[e.category] = (byCat[e.category] || 0) + Number(e.amount || 0); });
    const C = 2 * Math.PI * 44;
    let offset = 0;
    let svg = `<circle cx="60" cy="60" r="44" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="14"/>`;
    const legend = [];
    Object.entries(byCat).forEach(([cat, val]) => {
      if (val <= 0 || total <= 0) return;
      const frac = val / total;
      const dash = frac * C;
      const col = CAT_COLORS[cat] || '#8b5cf6';
      svg += `<circle cx="60" cy="60" r="44" fill="none" stroke="${col}" stroke-width="14" stroke-dasharray="${dash.toFixed(1)} ${(C - dash).toFixed(1)}" stroke-dashoffset="${(-offset).toFixed(1)}" transform="rotate(-90 60 60)"/>`;
      offset += dash;
      legend.push(`<div><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${col};margin-right:6px;"></span>${cat}: <strong>${state.currency}${val.toFixed(0)}</strong></div>`);
    });
    $('#budgetDonut').innerHTML = svg;
    $('#donutLegend').innerHTML = legend.length ? legend.join('') : '<div>Add expenses to see category breakdown</div>';

    $('#expenseList').innerHTML = state.expenses.map(e => `
      <div class="exp-row">
        <span><strong>${e.name}</strong> <small style="color:var(--text-muted)">(${e.category})</small></span>
        <span class="mono">${state.currency}${Number(e.amount).toFixed(0)} <button class="btn btn-sm" data-del-exp="${e.id}" type="button" style="margin-left:6px;">&times;</button></span>
      </div>
    `).join('');
    document.querySelectorAll('[data-del-exp]').forEach(b => b.addEventListener('click', () => {
      state.expenses = state.expenses.filter(e => e.id !== +b.dataset.delExp);
      save(); renderBudget();
    }));
  }

  function renderPacking() {
    $('#packingList').innerHTML = state.packing.map(p => `
      <div class="pack-row ${p.done ? 'done' : ''}">
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;flex:1;">
          <input type="checkbox" data-tog-pack="${p.id}" ${p.done ? 'checked' : ''} style="accent-color:var(--accent);">
          <span>${p.text}</span>
        </label>
        <button class="btn btn-sm" data-del-pack="${p.id}" type="button">&times;</button>
      </div>
    `).join('');
    document.querySelectorAll('[data-tog-pack]').forEach(cb => cb.addEventListener('change', () => {
      const it = state.packing.find(x => x.id === +cb.dataset.togPack);
      if (it) { it.done = cb.checked; save(); renderPacking(); }
    }));
    document.querySelectorAll('[data-del-pack]').forEach(b => b.addEventListener('click', () => {
      state.packing = state.packing.filter(x => x.id !== +b.dataset.delPack);
      save(); renderPacking();
    }));
  }

  // Presets
  $('#presetTokyo').addEventListener('click', () => {
    state.tripName = 'Tokyo 3-Day Sprint';
    state.currency = '¥';
    state.activities = [
      { id: 1, day: 1, title: 'Senso-ji Temple & Asakusa', placeName: 'Asakusa, Tokyo', lat: 35.7148, lon: 139.7967 },
      { id: 2, day: 1, title: 'Tokyo Skytree Sunset', placeName: 'Sumida, Tokyo', lat: 35.7101, lon: 139.8107 },
      { id: 3, day: 2, title: 'Meiji Jingu & Harajuku', placeName: 'Shibuya, Tokyo', lat: 35.6764, lon: 139.6993 },
      { id: 4, day: 2, title: 'Shibuya Crossing & Sky', placeName: 'Shibuya, Tokyo', lat: 35.6595, lon: 139.7004 },
      { id: 5, day: 3, title: 'Tsukiji Outer Market & Ginza', placeName: 'Chuo, Tokyo', lat: 35.6655, lon: 139.7707 }
    ];
    state.expenses = [
      { id: 1, name: 'Roundtrip Flights', category: 'Flights', amount: 110000 },
      { id: 2, name: 'Shinjuku Hotel (3N)', category: 'Stay', amount: 54000 },
      { id: 3, name: 'Ramen & Sushi', category: 'Food', amount: 22000 },
      { id: 4, name: 'Suica Transit Pass', category: 'Transit', amount: 6500 }
    ];
    save(); renderItinerary(); renderBudget();
    showToast('Loaded Tokyo 3-Day Preset', 'success');
  });

  $('#presetGoa').addEventListener('click', () => {
    state.tripName = 'Goa Coastal Weekend';
    state.currency = '₹';
    state.activities = [
      { id: 1, day: 1, title: 'Chapora Fort & Vagator Beach', placeName: 'North Goa', lat: 15.6061, lon: 73.7366 },
      { id: 2, day: 1, title: 'Baga Sunset Shack Dinner', placeName: 'Baga, Goa', lat: 15.5553, lon: 73.7517 },
      { id: 3, day: 2, title: 'Fontainhas Latin Quarter Walk', placeName: 'Panjim, Goa', lat: 15.4979, lon: 73.8304 },
      { id: 4, day: 2, title: 'Palolem Beach Kayaking', placeName: 'South Goa', lat: 15.0100, lon: 74.0232 }
    ];
    state.expenses = [
      { id: 1, name: 'Beach Resort (2N)', category: 'Stay', amount: 14000 },
      { id: 2, name: 'Scooter Rental & Fuel', category: 'Transit', amount: 1500 },
      { id: 3, name: 'Seafood & Cafes', category: 'Food', amount: 4500 }
    ];
    save(); renderItinerary(); renderBudget();
    showToast('Loaded Goa Weekend Preset', 'success');
  });

  // Add controls
  $('#addActBtn').addEventListener('click', () => {
    const title = $('#actTitle').value.trim();
    if (!title) return;
    const placeStr = $('#actPlace').value.trim();
    let lat = null, lon = null;
    const m = placeStr.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    if (m) { lat = parseFloat(m[1]); lon = parseFloat(m[2]); }
    state.activities.push({ id: Date.now(), day: Math.max(1, +$('#actDay').value || 1), title, placeName: placeStr, lat, lon });
    $('#actTitle').value = ''; $('#actPlace').value = '';
    save(); renderItinerary();
  });
  $('#addExpBtn').addEventListener('click', () => {
    const name = $('#expName').value.trim();
    const amount = parseFloat($('#expAmt').value);
    if (!name || !Number.isFinite(amount)) return;
    state.expenses.push({ id: Date.now(), name, category: $('#expCat').value, amount });
    $('#expName').value = ''; $('#expAmt').value = '';
    save(); renderBudget();
  });
  $('#addPackBtn').addEventListener('click', () => {
    const text = $('#packInput').value.trim();
    if (!text) return;
    state.packing.push({ id: Date.now(), text, done: false });
    $('#packInput').value = '';
    save(); renderPacking();
  });
  document.querySelectorAll('.pack-preset').forEach(btn => btn.addEventListener('click', () => {
    (PACK_PRESETS[btn.dataset.p] || []).forEach(t => {
      if (!state.packing.some(x => x.text === t)) state.packing.push({ id: Date.now() + Math.random(), text: t, done: false });
    });
    save(); renderPacking(); showToast('Added packing preset items', 'success');
  }));

  $('#tripName').addEventListener('input', e => { state.tripName = e.target.value; save(); });
  $('#startDate').addEventListener('change', e => { state.startDate = e.target.value; save(); });
  $('#currencySel').addEventListener('change', e => { state.currency = e.target.value; save(); renderBudget(); });
  $('#travelerCount').addEventListener('input', e => { state.travelers = Math.max(1, +e.target.value || 1); save(); renderBudget(); });

  // Exporters
  $('#exportIcsBtn').addEventListener('click', () => {
    const base = new Date((state.startDate || '2026-10-15') + 'T09:00:00Z');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//QuickUtils//TravelBuilder//EN'];
    state.activities.forEach((a, i) => {
      const dt = new Date(base.getTime() + (a.day - 1) * 86400000);
      const ymd = dt.toISOString().slice(0, 10).replace(/-/g, '');
      lines.push('BEGIN:VEVENT', `UID:qu-trip-${a.id}-${i}@quickutils.top`, `DTSTART;VALUE=DATE:${ymd}`, `SUMMARY:Day ${a.day} - ${a.title}`, `LOCATION:${a.placeName || ''}`, 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'trip-itinerary.ics'; a.click();
    showToast('Exported RFC 5545 .ICS calendar', 'success');
  });

  $('#exportMdBtn').addEventListener('click', () => {
    const md = [`# ${state.tripName}`, '', '## Itinerary', ...state.activities.map(a => `- **Day ${a.day}:** ${a.title}${a.placeName ? ' (' + a.placeName + ')' : ''}`), '', '## Packing', ...state.packing.map(p => `- [${p.done ? 'x' : ' '}] ${p.text}`)].join('\n');
    const blob = new Blob([md], { type: 'text/markdown' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'trip-plan.md'; a.click();
    showToast('Exported Markdown', 'success');
  });
  $('#printPdfBtn').addEventListener('click', () => window.print());
  $('#shareUrlBtn').addEventListener('click', () => {
    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(state))));
    const url = `${location.origin}${location.pathname}#trip=${encoded}`;
    navigator.clipboard.writeText(url).then(() => showToast('Shareable Trip URL copied!', 'success'));
  });

  // Tabs & UI
  document.querySelectorAll('.tab-btn').forEach(btn => btn.addEventListener('click', () => {
    const t = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('active', p.id === `pane${t}`));
    if (t === 'Map' && map) setTimeout(() => map.invalidateSize(), 60);
  }));
  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));
  $('#helpBtn').addEventListener('click', () => $('#helpModal').classList.add('open'));
  $('#closeHelpBtn').addEventListener('click', () => $('#helpModal').classList.remove('open'));

  load();
  initMap();
  renderItinerary();
  renderBudget();
  renderPacking();
})();
