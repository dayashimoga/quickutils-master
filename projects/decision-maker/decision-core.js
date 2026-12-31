/**
 * decision-core.js — Pure helpers, palettes, presets, Web Audio synth,
 * and URL-hash share codec for Decision Maker Suite. Zero backend.
 */
(function (root) {
  'use strict';

  const PALETTES = {
    neon: ['#7c5cff', '#06b6d4', '#ec4899', '#10b981', '#f59e0b', '#3b82f6', '#ef4444', '#a855f7'],
    pastel: ['#93c5fd', '#fca5a5', '#86efac', '#fcd34d', '#c4b5fd', '#f9a8d4', '#67e8f9', '#fdba74'],
    sunset: ['#ff5f6d', '#ffc371', '#f97316', '#ec4899', '#fb7185', '#f59e0b', '#db2777', '#e11d48'],
    ocean: ['#0ea5e9', '#0284c7', '#14b8a6', '#0d9488', '#38bdf8', '#6366f1', '#0891b2', '#22d3ee'],
  };

  const WHEEL_PRESETS = {
    eat: {
      title: 'What to Eat',
      palette: 'sunset',
      items: [
        { label: 'Pizza', weight: 1 },
        { label: 'Sushi', weight: 1 },
        { label: 'Tacos', weight: 1 },
        { label: 'Burgers', weight: 1 },
        { label: 'Ramen', weight: 1 },
        { label: 'Salad Bowl', weight: 1 },
      ],
    },
    movie: {
      title: 'Movie Night',
      palette: 'neon',
      items: [
        { label: 'Sci-Fi Thriller', weight: 1 },
        { label: 'Comedy Classic', weight: 1 },
        { label: 'Mystery Drama', weight: 1 },
        { label: 'Action Blockbuster', weight: 1 },
        { label: 'Documentary', weight: 1 },
        { label: 'Animated Film', weight: 1 },
      ],
    },
    yesno: {
      title: 'Yes / No / Maybe',
      palette: 'ocean',
      items: [
        { label: 'Yes', weight: 2 },
        { label: 'No', weight: 2 },
        { label: 'Maybe Later', weight: 1 },
        { label: 'Go For It!', weight: 1 },
      ],
    },
  };

  function cryptoRandom() {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const arr = new Uint32Array(1);
      crypto.getRandomValues(arr);
      return arr[0] / 0x100000000;
    }
    return Math.random();
  }

  function randInt(min, max) {
    const lo = Math.ceil(Math.min(min, max));
    const hi = Math.floor(Math.max(min, max));
    return lo + Math.floor(cryptoRandom() * (hi - lo + 1));
  }

  function shuffleArray(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(cryptoRandom() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function splitIntoTeams(names, teamCount) {
    const clean = names.map(n => String(n || '').trim()).filter(Boolean);
    const k = Math.max(2, Math.min(teamCount, clean.length || 2));
    const shuffled = shuffleArray(clean);
    const teams = Array.from({ length: k }, (_, i) => ({ name: `Team ${i + 1}`, members: [] }));
    shuffled.forEach((person, idx) => {
      teams[idx % k].members.push(person);
    });
    return teams;
  }

  function rollDice(count, sides) {
    const safeCount = Math.max(1, Math.min(6, Math.floor(count) || 1));
    const safeSides = Math.max(2, Math.min(1000, Math.floor(sides) || 6));
    const rolls = [];
    for (let i = 0; i < safeCount; i++) rolls.push(randInt(1, safeSides));
    return { rolls, sum: rolls.reduce((a, b) => a + b, 0), sides: safeSides };
  }

  function scoreProsCons(criteria, scoresByOption) {
    const maxTotal = criteria.reduce((s, c) => s + (Number(c.weight) || 0) * 10, 0) || 1;
    return scoresByOption.map(opt => {
      const total = criteria.reduce((sum, c, idx) => {
        const sc = Number(opt.scores[idx]) || 0;
        return sum + (Number(c.weight) || 0) * sc;
      }, 0);
      return { name: opt.name, total, pct: Math.round((total / maxTotal) * 100) };
    }).sort((a, b) => b.total - a.total);
  }

  // Weighted slice arc computation (radians)
  function computeSliceAngles(items) {
    const totalWeight = items.reduce((s, it) => s + Math.max(1, Number(it.weight) || 1), 0) || 1;
    let cursor = 0;
    return items.map((it, idx) => {
      const w = Math.max(1, Number(it.weight) || 1);
      const span = (w / totalWeight) * Math.PI * 2;
      const start = cursor;
      const end = cursor + span;
      cursor = end;
      return { idx, start, end, span, mid: start + span / 2 };
    });
  }

  function pickWinnerIndex(rotationRad, items) {
    if (!items.length) return -1;
    const angles = computeSliceAngles(items);
    // Pointer sits on the right side (angle 0 rad)
    const twoPi = Math.PI * 2;
    const norm = ((0 - rotationRad) % twoPi + twoPi) % twoPi;
    for (const a of angles) {
      if (norm >= a.start && norm < a.end) return a.idx;
    }
    return angles.length - 1;
  }

  // URL-hash encode/decode (compact base64 JSON, zero backend)
  function encodeShareState(state) {
    try {
      const json = JSON.stringify(state);
      const bytes = new TextEncoder().encode(json);
      let bin = '';
      bytes.forEach(b => { bin += String.fromCharCode(b); });
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch {
      return '';
    }
  }

  function decodeShareState(hashStr) {
    try {
      const m = String(hashStr || '').match(/wheel=([A-Za-z0-9\-_]+)/);
      if (!m) return null;
      const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
      const bin = atob(b64);
      const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return null;
    }
  }

  // Lightweight Web Audio API sound effects
  const AudioFX = (() => {
    let ctx = null;
    let muted = false;

    function ensureCtx() {
      if (muted || typeof window === 'undefined') return null;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }

    function playTone(freq, duration, type = 'triangle', gainPeak = 0.08, endFreq = null) {
      const ac = ensureCtx();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    }

    return {
      setMuted(v) { muted = Boolean(v); },
      isMuted() { return muted; },
      tick() { playTone(680 + Math.random() * 120, 0.032, 'triangle', 0.06, 260); },
      win() {
        playTone(523.25, 0.16, 'sine', 0.09);
        setTimeout(() => playTone(659.25, 0.18, 'sine', 0.09), 90);
        setTimeout(() => playTone(783.99, 0.28, 'sine', 0.1), 190);
      },
      coin() { playTone(1240, 0.18, 'sine', 0.07, 1780); },
      dice() {
        playTone(320, 0.05, 'square', 0.04, 180);
        setTimeout(() => playTone(410, 0.05, 'square', 0.04, 210), 65);
      },
    };
  })();

  const api = {
    PALETTES,
    WHEEL_PRESETS,
    cryptoRandom,
    randInt,
    shuffleArray,
    splitIntoTeams,
    rollDice,
    scoreProsCons,
    computeSliceAngles,
    pickWinnerIndex,
    encodeShareState,
    decodeShareState,
    AudioFX,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.DecisionCore = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
