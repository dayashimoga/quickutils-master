(() => {
  'use strict';

  const PROFILE_KEY = 'qu_chessos_profile';
  const defaultProfile = {
    elo: 850,
    xp: 0,
    streak: 1,
    srsDeck: [], // { id, fen, move, interval, easeFactor, repetitions, nextReviewDate }
    updatedAt: new Date().toISOString()
  };

  function loadProfile() {
    try {
      return { ...defaultProfile, ...(JSON.parse(localStorage.getItem(PROFILE_KEY)) || {}) };
    } catch { return { ...defaultProfile }; }
  }
  function saveProfile(p) {
    p.updatedAt = new Date().toISOString();
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch {}
  }

  // Standard Elo K=32 update
  function updateElo(opponentElo, result /* 1 = win, 0.5 = draw, 0 = loss */) {
    const p = loadProfile();
    const expected = 1 / (1 + Math.pow(10, (opponentElo - p.elo) / 400));
    const delta = Math.round(32 * (result - expected));
    p.elo = Math.max(100, p.elo + delta);
    saveProfile(p);
    return { elo: p.elo, delta };
  }

  // SM-2 Spaced Repetition Scheduler
  function reviewSrsItem(item, quality /* 0-5 */) {
    let { interval = 1, easeFactor = 2.5, repetitions = 0 } = item;
    if (quality < 3) {
      repetitions = 0;
      interval = 1;
    } else {
      if (repetitions === 0) interval = 1;
      else if (repetitions === 1) interval = 6;
      else interval = Math.round(interval * easeFactor);
      repetitions += 1;
    }
    easeFactor = Math.max(1.3, easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
    const next = new Date(Date.now() + interval * 86400000).toISOString().slice(0, 10);
    return { ...item, interval, easeFactor, repetitions, nextReviewDate: next };
  }

  function queueSrs(id, fen, move) {
    const p = loadProfile();
    const existing = p.srsDeck.find(x => x.id === id);
    if (!existing) {
      p.srsDeck.push({ id, fen, move, interval: 1, easeFactor: 2.5, repetitions: 0, nextReviewDate: new Date().toISOString().slice(0, 10) });
      saveProfile(p);
    }
  }

  function getDueSrs() {
    const today = new Date().toISOString().slice(0, 10);
    return loadProfile().srsDeck.filter(x => x.nextReviewDate <= today);
  }

  // Resilient Stockfish WASM EngineManager with 4s fallback
  class EngineManager {
    constructor() {
      this.worker = null;
      this.ready = false;
      this.mode = 'idle';
      this.listeners = new Set();
    }
    init(primaryUrl = 'stockfish-multi.js', fallbackUrl = 'https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js') {
      const canMulti = typeof window !== 'undefined' && window.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined';
      this.mode = canMulti ? 'multi-threaded' : 'single-threaded';
      const url = canMulti ? primaryUrl : fallbackUrl;
      return new Promise((resolve) => {
        let settled = false;
        const done = (ok, mode) => {
          if (settled) return;
          settled = true;
          this.ready = ok;
          this.mode = mode;
          resolve({ ok, mode });
        };
        const timer = setTimeout(() => {
          if (!settled && canMulti) {
            try { this.worker && this.worker.terminate(); } catch {}
            this.spawn(fallbackUrl, done, 'fallback-single');
          } else {
            done(false, 'unavailable');
          }
        }, 4000);
        this.spawn(url, (ok, mode) => { clearTimeout(timer); done(ok, mode); }, this.mode);
      });
    }
    spawn(url, done, mode) {
      try {
        this.worker = new Worker(url);
        this.worker.onmessage = (e) => {
          const line = String(e.data || '');
          if (line.includes('uciok')) done(true, mode);
          this.listeners.forEach(fn => fn(line));
        };
        this.worker.onerror = () => done(false, 'error');
        this.worker.postMessage('uci');
      } catch {
        done(false, 'error');
      }
    }
    send(cmd) { if (this.worker) this.worker.postMessage(cmd); }
    onLine(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
    destroy() { try { this.worker && this.worker.terminate(); } catch {} this.worker = null; this.ready = false; }
  }

  // Group flat sidebar into 4 collapsible sections while preserving all buttons & listeners
  function groupSidebar() {
    const nav = document.querySelector('.nav-menu');
    if (!nav || nav.dataset.grouped === '1') return;
    const groups = [
      { label: 'Train', targets: ['home-view', 'journey-view', 'daily-view', 'tactics-view', 'strategy-view', 'endgame-view', 'vis-lab-view'] },
      { label: 'Play', targets: ['play', 'boss-view', 'tournament-view'] },
      { label: 'Analyze', targets: ['review', 'opening-view', 'famous-view', 'coach-view'] },
      { label: 'Progress', targets: ['assessment-view', 'skilltree-view', 'analytics-view', 'deep-analytics-view', 'community-view'] }
    ];
    const items = Array.from(nav.querySelectorAll('.nav-item'));
    const byTarget = new Map(items.map(el => [el.dataset.target, el]));
    nav.innerHTML = '';
    groups.forEach(g => {
      const det = document.createElement('details');
      det.className = 'nav-group';
      det.open = true;
      const sum = document.createElement('summary');
      sum.textContent = g.label;
      const body = document.createElement('div');
      body.className = 'nav-group-body';
      g.targets.forEach(t => {
        const el = byTarget.get(t);
        if (el) { body.appendChild(el); byTarget.delete(t); }
      });
      if (body.children.length) {
        det.appendChild(sum);
        det.appendChild(body);
        nav.appendChild(det);
      }
    });
    // Append any leftover items safely
    byTarget.forEach(el => nav.appendChild(el));
    nav.dataset.grouped = '1';
  }

  // Toast helper
  let toastEl = null, toastTimer = null;
  function showToast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'qu-chess-toast';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2000);
  }

  // Fix mission row footer alignment dynamically
  function fixMissionFooter() {
    const btn = document.getElementById('btnCompleteMission');
    if (btn && btn.parentElement) {
      btn.parentElement.classList.add('mission-footer-row');
    }
  }

  window.ChessOSEngine = new EngineManager();
  window.ChessOSProfile = { loadProfile, saveProfile, updateElo, reviewSrsItem, queueSrs, getDueSrs };
  window.showChessToast = showToast;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { groupSidebar(); fixMissionFooter(); });
  } else {
    groupSidebar();
    fixMissionFooter();
  }
})();
