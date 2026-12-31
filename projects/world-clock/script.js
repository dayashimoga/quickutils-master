/* World Clock v2 — SVG Analog Clocks, Time Travel, 24h Meeting Planner & Drag-Drop */
(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const CLOCKS_KEY = 'qu_clocks';

  const POPULAR_ZONES = [
    { label: 'New York', tz: 'America/New_York' },
    { label: 'London', tz: 'Europe/London' },
    { label: 'Tokyo', tz: 'Asia/Tokyo' },
    { label: 'Sydney', tz: 'Australia/Sydney' },
    { label: 'Bengaluru', tz: 'Asia/Kolkata' },
    { label: 'San Francisco', tz: 'America/Los_Angeles' },
    { label: 'Chicago', tz: 'America/Chicago' },
    { label: 'Toronto', tz: 'America/Toronto' },
    { label: 'São Paulo', tz: 'America/Sao_Paulo' },
    { label: 'Paris', tz: 'Europe/Paris' },
    { label: 'Berlin', tz: 'Europe/Berlin' },
    { label: 'Amsterdam', tz: 'Europe/Amsterdam' },
    { label: 'Zurich', tz: 'Europe/Zurich' },
    { label: 'Dubai', tz: 'Asia/Dubai' },
    { label: 'Singapore', tz: 'Asia/Singapore' },
    { label: 'Hong Kong', tz: 'Asia/Hong_Kong' },
    { label: 'Seoul', tz: 'Asia/Seoul' },
    { label: 'Auckland', tz: 'Pacific/Auckland' },
  ];

  const DEFAULT_CLOCKS = [
    { label: 'New York', tz: 'America/New_York' },
    { label: 'London', tz: 'Europe/London' },
    { label: 'Tokyo', tz: 'Asia/Tokyo' },
    { label: 'Sydney', tz: 'Australia/Sydney' },
  ];

  let clocks = (() => {
    try {
      const m = (window.location.hash || '').match(/clocks=([A-Za-z0-9\-_]+)/);
      if (m) {
        const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
        const parsed = JSON.parse(atob(b64));
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch {}
    try {
      const saved = JSON.parse(localStorage.getItem(CLOCKS_KEY) || 'null');
      if (Array.isArray(saved) && saved.length) return saved;
    } catch {}
    return DEFAULT_CLOCKS.slice();
  })();

  let use24h = true;
  let smoothSweep = true;
  let offsetMinutes = 0;
  let dragIdx = null;
  let rafId = null;
  let tickTimer = null;

  function icons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
  }
  function toast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    $('#toastStack').appendChild(el);
    setTimeout(() => el.remove(), 2500);
  }
  function saveClocks() {
    localStorage.setItem(CLOCKS_KEY, JSON.stringify(clocks));
  }

  // App Switcher
  $('#switcherBtn').addEventListener('click', e => {
    e.stopPropagation();
    $('#switcherMenu').classList.toggle('hidden');
  });
  document.addEventListener('click', () => $('#switcherMenu').classList.add('hidden'));

  // Helper: get parts in target IANA timezone
  function getParts(date, tz) {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric', month: 'numeric', day: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(date).map(p => [p.type, p.value]));
    const h = Number(parts.hour) % 24;
    return {
      y: Number(parts.year),
      mo: Number(parts.month),
      d: Number(parts.day),
      h,
      mi: Number(parts.minute),
      s: Number(parts.second),
    };
  }

  function getRelativeContext(date, tz) {
    const local = getParts(date, Intl.DateTimeFormat().resolvedOptions().timeZone);
    const target = getParts(date, tz);
    const localUtc = Date.UTC(local.y, local.mo - 1, local.d, local.h, local.mi);
    const targetUtc = Date.UTC(target.y, target.mo - 1, target.d, target.h, target.mi);
    const diffHrs = Math.round(((targetUtc - localUtc) / 3600000) * 2) / 2;
    const localDay = new Date(local.y, local.mo - 1, local.d).getTime();
    const targetDay = new Date(target.y, target.mo - 1, target.d).getTime();
    const dayLabel = targetDay > localDay ? 'Tomorrow' : targetDay < localDay ? 'Yesterday' : 'Today';
    const diffStr = diffHrs === 0 ? 'Same time' : `${diffHrs > 0 ? '+' : ''}${diffHrs} hrs`;
    return `${dayLabel} · ${diffStr}`;
  }

  function buildClockSvg() {
    let ticks = '';
    for (let i = 0; i < 12; i++) {
      const ang = (i * 30 * Math.PI) / 180;
      const major = i % 3 === 0;
      const r1 = major ? 44 : 47;
      const r2 = 53;
      const x1 = (60 + Math.sin(ang) * r1).toFixed(1);
      const y1 = (60 - Math.cos(ang) * r1).toFixed(1);
      const x2 = (60 + Math.sin(ang) * r2).toFixed(1);
      const y2 = (60 - Math.cos(ang) * r2).toFixed(1);
      ticks += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${major ? '#e2e8f0' : 'rgba(148,163,184,0.45)'}" stroke-width="${major ? 2.5 : 1}" stroke-linecap="round"/>`;
    }
    return `<svg class="clock-svg" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="56" fill="#0e101a" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>
      ${ticks}
      <line class="hand-hr" x1="60" y1="60" x2="60" y2="33" stroke="#f8fafc" stroke-width="4" stroke-linecap="round"/>
      <line class="hand-min" x1="60" y1="60" x2="60" y2="21" stroke="#a78bfa" stroke-width="2.8" stroke-linecap="round"/>
      <line class="hand-sec" x1="60" y1="68" x2="60" y2="16" stroke="#f43f5e" stroke-width="1.5" stroke-linecap="round"/>
      <circle cx="60" cy="60" r="4" fill="#8b5cf6" stroke="#fff" stroke-width="1.5"/>
    </svg>`;
  }

  function renderClockCards() {
    const grid = $('#clocksGrid');
    grid.innerHTML = '';
    clocks.forEach((c, idx) => {
      const card = document.createElement('div');
      card.className = 'clock-card';
      card.draggable = true;
      card.dataset.idx = String(idx);
      card.innerHTML = `
        <div class="clock-top">
          <input class="clock-label-input" type="text" value="${c.label.replace(/"/g, '&quot;')}" aria-label="Custom label for ${c.tz}">
          <button class="clock-rm" type="button" aria-label="Remove ${c.label}"><i data-lucide="x" class="icon-sm"></i></button>
        </div>
        ${buildClockSvg()}
        <div class="digital-time">--:--</div>
        <div class="clock-date">—</div>
        <div class="clock-badges">
          <span class="ctx-badge rel-badge">—</span>
          <span class="ctx-badge day-badge"><i data-lucide="sun" class="icon-sm"></i><span>—</span></span>
        </div>`;

      card.querySelector('.clock-label-input').addEventListener('input', e => {
        clocks[idx].label = e.target.value;
        saveClocks();
        renderMeetingPlanner();
      });
      card.querySelector('.clock-rm').addEventListener('click', () => {
        clocks.splice(idx, 1);
        saveClocks();
        renderClockCards();
        renderMeetingPlanner();
      });

      // Drag and drop reordering
      card.addEventListener('dragstart', () => { dragIdx = idx; card.classList.add('dragging'); });
      card.addEventListener('dragend', () => { dragIdx = null; card.classList.remove('dragging'); });
      card.addEventListener('dragover', e => e.preventDefault());
      card.addEventListener('drop', e => {
        e.preventDefault();
        if (dragIdx === null || dragIdx === idx) return;
        const [moved] = clocks.splice(dragIdx, 1);
        clocks.splice(idx, 0, moved);
        saveClocks();
        renderClockCards();
        renderMeetingPlanner();
      });

      grid.appendChild(card);
    });
    icons();
    updateAllClocks();
  }

  function updateAllClocks() {
    const now = new Date(Date.now() + offsetMinutes * 60000);
    const ms = now.getMilliseconds();
    const cards = $('#clocksGrid').querySelectorAll('.clock-card');

    cards.forEach((card, idx) => {
      const c = clocks[idx];
      if (!c) return;
      const p = getParts(now, c.tz);
      const secVal = smoothSweep ? p.s + ms / 1000 : p.s;
      const secDeg = secVal * 6;
      const minDeg = (p.mi + secVal / 60) * 6;
      const hrDeg = ((p.h % 12) + p.mi / 60) * 30;

      card.querySelector('.hand-hr').setAttribute('transform', `rotate(${hrDeg} 60 60)`);
      card.querySelector('.hand-min').setAttribute('transform', `rotate(${minDeg} 60 60)`);
      card.querySelector('.hand-sec').setAttribute('transform', `rotate(${secDeg} 60 60)`);

      const timeStr = new Intl.DateTimeFormat('en-US', {
        timeZone: c.tz,
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        hour12: !use24h,
      }).format(now);
      const dateStr = new Intl.DateTimeFormat('en-US', {
        timeZone: c.tz, weekday: 'short', month: 'short', day: 'numeric',
      }).format(now);

      card.querySelector('.digital-time').textContent = timeStr;
      card.querySelector('.clock-date').textContent = dateStr;
      card.querySelector('.rel-badge').textContent = getRelativeContext(now, c.tz);

      const isDay = p.h >= 6 && p.h < 18;
      const isBiz = p.h >= 9 && p.h < 17;
      card.classList.toggle('is-day', isDay);
      card.classList.toggle('is-night', !isDay);

      const dayBadge = card.querySelector('.day-badge');
      dayBadge.innerHTML = `${isBiz ? '<span class="biz-dot" title="Business hours"></span>' : ''}<i data-lucide="${isDay ? 'sun' : 'moon'}" class="icon-sm"></i><span>${isBiz ? 'Business hrs' : isDay ? 'Day' : 'Night'}</span>`;
    });
    icons();
  }

  function startLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    if (tickTimer) clearInterval(tickTimer);
    if (smoothSweep) {
      const step = () => { updateAllClocks(); rafId = requestAnimationFrame(step); };
      rafId = requestAnimationFrame(step);
    } else {
      updateAllClocks();
      tickTimer = setInterval(updateAllClocks, 1000);
    }
  }

  // 24-Hour Visual Meeting Planner
  function renderMeetingPlanner() {
    const grid = $('#meetingGrid');
    if (!clocks.length) {
      grid.innerHTML = '<p style="color:var(--text-muted);font-size:0.84rem;">Add at least one city to view the meeting planner.</p>';
      return;
    }

    const baseDate = new Date();
    baseDate.setUTCMinutes(0, 0, 0);

    // Precompute hours matrix & overlap columns
    const hoursMatrix = clocks.map(c => Array.from({ length: 24 }, (_, h) => {
      const dt = new Date(baseDate.getTime() + h * 3600000);
      return getParts(dt, c.tz).h;
    }));
    const overlapCols = Array.from({ length: 24 }, (_, h) =>
      hoursMatrix.every(row => row[h] >= 9 && row[h] < 17)
    );

    let html = '';
    clocks.forEach((c, rIdx) => {
      html += `<div class="planner-row"><div class="planner-city">${c.label.replace(/</g, '&lt;')}</div>`;
      for (let h = 0; h < 24; h++) {
        const lh = hoursMatrix[rIdx][h];
        const cls = lh <= 5 ? 'hr-night' : lh <= 8 ? 'hr-morning' : lh <= 17 ? 'hr-biz' : 'hr-evening';
        html += `<div class="hr-cell ${cls} ${overlapCols[h] ? 'hr-overlap' : ''}" data-col="${h}" title="Click to copy invite for this hour">${String(lh).padStart(2, '0')}</div>`;
      }
      html += '</div>';
    });
    grid.innerHTML = html;

    grid.querySelectorAll('.hr-cell').forEach(cell => {
      cell.addEventListener('click', () => {
        const col = Number(cell.dataset.col);
        const dt = new Date(baseDate.getTime() + col * 3600000);
        const lines = clocks.map(c => {
          const t = new Intl.DateTimeFormat('en-US', { timeZone: c.tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: !use24h }).format(dt);
          return `- ${c.label}: ${t}`;
        });
        const summary = `Meeting Time Options:\n${lines.join('\n')}`;
        navigator.clipboard.writeText(summary).then(() => toast('Copied multi-timezone invite!')).catch(() => toast('Copy failed'));
      });
    });
  }

  // Controls
  $('#fmtToggleBtn').addEventListener('click', () => {
    use24h = !use24h;
    $('#fmtToggleBtn').textContent = use24h ? '24h' : '12h';
    updateAllClocks();
    renderMeetingPlanner();
  });
  $('#sweepToggleBtn').addEventListener('click', () => {
    smoothSweep = !smoothSweep;
    $('#sweepToggleBtn').textContent = smoothSweep ? 'Smooth' : '1s Tick';
    startLoop();
  });
  $('#timeScrubber').addEventListener('input', e => {
    offsetMinutes = Number(e.target.value);
    if (offsetMinutes === 0) $('#offsetLabel').textContent = 'LIVE';
    else {
      const sign = offsetMinutes > 0 ? '+' : '-';
      const abs = Math.abs(offsetMinutes);
      $('#offsetLabel').textContent = `${sign}${Math.floor(abs / 60)}h ${abs % 60}m`;
    }
    updateAllClocks();
  });
  $('#resetLiveBtn').addEventListener('click', () => {
    offsetMinutes = 0;
    $('#timeScrubber').value = '0';
    $('#offsetLabel').textContent = 'LIVE';
    updateAllClocks();
  });
  $('#shareBoardBtn').addEventListener('click', () => {
    const b64 = btoa(JSON.stringify(clocks)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const url = `${window.location.origin}${window.location.pathname}#clocks=${b64}`;
    window.history.replaceState(null, '', `#clocks=${b64}`);
    navigator.clipboard.writeText(url).then(() => toast('Shareable board URL copied!')).catch(() => toast('URL updated'));
  });

  // Add Clock Modal
  function renderTzList(query = '') {
    const q = query.toLowerCase();
    const list = POPULAR_ZONES.filter(z => z.label.toLowerCase().includes(q) || z.tz.toLowerCase().includes(q));
    $('#tzList').innerHTML = list.map(z => `<button class="tz-item" type="button" data-tz="${z.tz}" data-label="${z.label}"><span>${z.label}</span><span style="color:var(--text-muted);font-size:0.76rem;">${z.tz}</span></button>`).join('');
    $('#tzList').querySelectorAll('.tz-item').forEach(btn => btn.addEventListener('click', () => {
      clocks.push({ label: btn.dataset.label, tz: btn.dataset.tz });
      saveClocks();
      renderClockCards();
      renderMeetingPlanner();
      $('#addModal').classList.add('hidden');
      toast(`Added ${btn.dataset.label}`);
    }));
  }
  $('#addClockBtn').addEventListener('click', () => { renderTzList(''); $('#addModal').classList.remove('hidden'); $('#tzSearch').focus(); });
  $('#closeAddBtn').addEventListener('click', () => $('#addModal').classList.add('hidden'));
  $('#tzSearch').addEventListener('input', e => renderTzList(e.target.value));

  // Init
  renderClockCards();
  renderMeetingPlanner();
  startLoop();
  icons();
})();
