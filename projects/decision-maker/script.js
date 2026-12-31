/* decision-maker — Weighted Decision Matrix + Animated Wheel Spinner + Crypto Coin Flip */
'use strict';

(function () {
  const $ = s => document.querySelector(s);
  if (typeof QU !== 'undefined') QU.init({ kofi: true, discover: true });

  let state = {
    options: ['Option A (Remote Role)', 'Option B (Hybrid Startup)', 'Option C (Enterprise)'],
    criteria: [
      { name: 'Compensation', weight: 8 },
      { name: 'Work-Life Balance', weight: 9 },
      { name: 'Career Growth', weight: 7 }
    ],
    scores: [
      [8, 9, 7],
      [7, 6, 9],
      [9, 7, 6]
    ]
  };

  if (typeof QU !== 'undefined' && QU.loadSharedState) {
    const shared = QU.loadSharedState();
    if (shared && Array.isArray(shared.options) && Array.isArray(shared.criteria)) state = shared;
  }

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }

  function renderMatrix() {
    let html = '<table class="matrix-table"><thead><tr><th>Criterion</th><th>Weight (1-10)</th>';
    state.options.forEach((opt, oi) => {
      html += `<th><input type="text" data-opt="${oi}" value="${esc(opt)}" style="width:130px;padding:0.25rem 0.4rem;border-radius:6px;border:1px solid rgba(255,255,255,0.15);background:#16161d;color:#e8e8ef;"></th>`;
    });
    html += '</tr></thead><tbody>';

    state.criteria.forEach((c, ci) => {
      html += `<tr>
        <td><input type="text" data-cname="${ci}" value="${esc(c.name)}" style="width:130px;padding:0.25rem 0.4rem;border-radius:6px;border:1px solid rgba(255,255,255,0.15);background:#16161d;color:#e8e8ef;"></td>
        <td><input type="number" min="1" max="10" data-cweight="${ci}" value="${c.weight}"></td>`;
      state.options.forEach((_, oi) => {
        const val = (state.scores[oi] && state.scores[oi][ci]) || 5;
        html += `<td><input type="number" min="1" max="10" data-score="${oi}:${ci}" value="${val}"></td>`;
      });
      html += '</tr>';
    });
    html += '</tbody></table>';
    $('#matrixWrap').innerHTML = html;

    $('#matrixWrap').querySelectorAll('input').forEach(inp => {
      inp.addEventListener('input', e => {
        const el = e.target;
        if (el.dataset.opt !== undefined) state.options[+el.dataset.opt] = el.value;
        if (el.dataset.cname !== undefined) state.criteria[+el.dataset.cname].name = el.value;
        if (el.dataset.cweight !== undefined) state.criteria[+el.dataset.cweight].weight = Math.max(1, Math.min(10, +el.value || 1));
        if (el.dataset.score !== undefined) {
          const [oi, ci] = el.dataset.score.split(':').map(Number);
          state.scores[oi][ci] = Math.max(1, Math.min(10, +el.value || 1));
        }
        renderRanking();
        drawWheel(wheelAngle);
      });
    });

    renderRanking();
    drawWheel(wheelAngle);
  }

  function renderRanking() {
    const maxPossible = state.criteria.reduce((s, c) => s + c.weight * 10, 0) || 1;
    const ranked = state.options.map((name, oi) => {
      const total = state.criteria.reduce((s, c, ci) => s + c.weight * ((state.scores[oi] && state.scores[oi][ci]) || 5), 0);
      return { name: name || `Option ${oi + 1}`, total, pct: Math.round((total / maxPossible) * 100) };
    }).sort((a, b) => b.total - a.total);

    $('#rankResults').innerHTML = ranked.map((r, i) => `
      <div style="margin-bottom:0.65rem;">
        <div style="display:flex;justify-content:space-between;font-size:0.9rem;">
          <span>${i === 0 ? '🏆 ' : `${i + 1}. `}<strong>${esc(r.name)}</strong></span>
          <span>${r.total} pts (${r.pct}%)</span>
        </div>
        <div class="score-bar"><div class="score-fill" style="width:${r.pct}%;"></div></div>
      </div>`).join('');
  }

  // Wheel Spinner
  const wCanvas = $('#wheelCanvas');
  const wCtx = wCanvas.getContext('2d');
  const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#3b82f6', '#8b5cf6', '#14b8a6'];
  let wheelAngle = 0;

  function drawWheel(angle) {
    const n = Math.max(1, state.options.length);
    const r = 125, cx = 140, cy = 140;
    wCtx.clearRect(0, 0, 280, 280);
    const slice = (Math.PI * 2) / n;
    for (let i = 0; i < n; i++) {
      wCtx.beginPath();
      wCtx.moveTo(cx, cy);
      wCtx.arc(cx, cy, r, angle + i * slice, angle + (i + 1) * slice);
      wCtx.closePath();
      wCtx.fillStyle = COLORS[i % COLORS.length];
      wCtx.fill();
      wCtx.save();
      wCtx.translate(cx, cy);
      wCtx.rotate(angle + (i + 0.5) * slice);
      wCtx.fillStyle = '#fff';
      wCtx.font = 'bold 12px Inter, sans-serif';
      wCtx.textAlign = 'right';
      wCtx.fillText((state.options[i] || `Opt ${i + 1}`).slice(0, 14), r - 10, 4);
      wCtx.restore();
    }
    // Pointer at top
    wCtx.fillStyle = '#fff';
    wCtx.beginPath(); wCtx.moveTo(cx - 8, 6); wCtx.lineTo(cx + 8, 6); wCtx.lineTo(cx, 22); wCtx.closePath(); wCtx.fill();
  }

  $('#spinBtn').addEventListener('click', () => {
    const targetDelta = Math.PI * 6 + Math.random() * Math.PI * 4;
    const start = wheelAngle, duration = 1800, t0 = performance.now();
    function step(now) {
      const p = Math.min(1, (now - t0) / duration);
      const ease = 1 - Math.pow(1 - p, 3);
      wheelAngle = start + targetDelta * ease;
      drawWheel(wheelAngle);
      if (p < 1) requestAnimationFrame(step);
      else {
        const n = state.options.length;
        const norm = (Math.PI * 1.5 - (wheelAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const idx = Math.floor(norm / ((Math.PI * 2) / n)) % n;
        $('#wheelResult').textContent = `Selected: ${state.options[idx]}`;
      }
    }
    requestAnimationFrame(step);
  });

  $('#flipBtn').addEventListener('click', () => {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const heads = (buf[0] % 2) === 0;
    $('#coinFace').textContent = heads ? '👑' : '🦅';
    $('#coinResult').textContent = heads ? 'HEADS!' : 'TAILS!';
  });

  $('#addOptBtn').addEventListener('click', () => {
    state.options.push(`Option ${String.fromCharCode(65 + state.options.length)}`);
    state.scores.push(state.criteria.map(() => 5));
    renderMatrix();
  });

  $('#addCritBtn').addEventListener('click', () => {
    state.criteria.push({ name: `Factor ${state.criteria.length + 1}`, weight: 5 });
    state.scores.forEach(row => row.push(5));
    renderMatrix();
  });

  $('#shareBtn').addEventListener('click', () => {
    if (typeof QU !== 'undefined' && QU.shareState) QU.shareState(state);
  });

  renderMatrix();
})();
