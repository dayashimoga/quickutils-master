/* Shared Retro Arcade Engine: GameLoop, Juice, ChiptuneAudio, ArcadeStore, InputManager */
(() => {
  'use strict';

  const STORE_KEY = 'qu_retro_arcade';

  class ChiptuneAudio {
    constructor() { this.ctx = null; this.muted = false; }
    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    }
    tone(freq = 440, dur = 0.08, type = 'square', vol = 0.06, slideTo = null) {
      const ctx = this.ensure(); if (!ctx) return;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      g.gain.setValueAtTime(vol, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + dur);
    }
    laser() { this.tone(880, 0.1, 'sawtooth', 0.05, 180); }
    hit()   { this.tone(180, 0.12, 'square', 0.07, 65); }
    jump()  { this.tone(260, 0.11, 'triangle', 0.07, 560); }
    score() { this.tone(587, 0.07, 'square', 0.06, 880); }
    over()  { this.tone(300, 0.28, 'sawtooth', 0.07, 90); }
  }

  class Juice {
    constructor() { this.particles = []; this.texts = []; this.shake = 0; }
    burst(x, y, color = '#38bdf8', count = 14) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 140;
        this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.45, max: 0.45, color, r: 2 + Math.random() * 2.5 });
      }
    }
    popup(x, y, text, color = '#fde047') {
      this.texts.push({ x, y, text, color, life: 0.75 });
    }
    triggerShake(px = 6) { this.shake = Math.max(this.shake, px); }
    update(dt) {
      this.shake = Math.max(0, this.shake - dt * 28);
      this.particles = this.particles.filter(p => {
        p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; return p.life > 0;
      });
      this.texts = this.texts.filter(t => {
        t.life -= dt; t.y -= 28 * dt; return t.life > 0;
      });
    }
    draw(ctx) {
      this.particles.forEach(p => {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;
      ctx.font = 'bold 13px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      this.texts.forEach(t => {
        ctx.globalAlpha = Math.max(0, t.life / 0.75);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      });
      ctx.globalAlpha = 1;
    }
  }

  class ArcadeStore {
    load() {
      try { return JSON.parse(localStorage.getItem(STORE_KEY)) || { scores: {}, achievements: [] }; }
      catch { return { scores: {}, achievements: [] }; }
    }
    save(d) { try { localStorage.setItem(STORE_KEY, JSON.stringify(d)); } catch {} }
    best(id) { return this.load().scores[id] || 0; }
    record(id, score) {
      const d = this.load();
      if (score > (d.scores[id] || 0)) { d.scores[id] = score; this.save(d); return true; }
      return false;
    }
    dailyIndex(total) {
      const s = new Date().toISOString().slice(0, 10);
      let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
      return Math.abs(h) % total;
    }
  }

  window.ArcadeEngine = {
    audio: new ChiptuneAudio(),
    juice: new Juice(),
    store: new ArcadeStore(),
    keys: new Set()
  };
})();
