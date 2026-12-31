import { Chess } from 'https://cdn.jsdelivr.net/npm/chess.js@1.0.0-beta.8/+esm';

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

function refreshIcons() {
  if (typeof window.lucide !== 'undefined') window.lucide.createIcons();
}

function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div');
  t.className = 'qu-toast';
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), 2000);
}

async function copyToClipboard(text) {
  try { await navigator.clipboard.writeText(String(text)); } catch {
    const ta = document.createElement('textarea'); ta.value = String(text); document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  showToast('Copied to clipboard');
}
window.copyToClipboard = copyToClipboard;

// ── PREFERENCES ──
const BOARD_THEMES = {
  slate: { light: '#475569', dark: '#1e293b' },
  walnut: { light: '#d7b899', dark: '#8b5e3c' },
  green: { light: '#eeeed2', dark: '#769656' }
};
const PIECE_SET_URLS = {
  neo: 'https://cdn.jsdelivr.net/gh/lichess-org/lila@master/public/piece/cburnett',
  alpha: 'https://cdn.jsdelivr.net/gh/lichess-org/lila@master/public/piece/alpha',
  merida: 'https://cdn.jsdelivr.net/gh/lichess-org/lila@master/public/piece/merida'
};
const PIECE_UNICODE = {
  wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙',
  bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟'
};
const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

let prefs = { theme: 'slate', pieceSet: 'neo', sound: true };
try {
  prefs = { ...prefs, ...JSON.parse(localStorage.getItem('qu_chess_prefs') || '{}') };
} catch { /* ignore */ }
function savePrefs() {
  localStorage.setItem('qu_chess_prefs', JSON.stringify(prefs));
}
function applyBoardTheme() {
  const t = BOARD_THEMES[prefs.theme] || BOARD_THEMES.slate;
  document.documentElement.style.setProperty('--sq-light', t.light);
  document.documentElement.style.setProperty('--sq-dark', t.dark);
}

// ── WEB AUDIO API SOUNDS ──
let audioCtx = null;
function playSound(kind) {
  if (!prefs.sound) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    const now = audioCtx.currentTime;
    if (kind === 'capture') {
      osc.type = 'triangle'; osc.frequency.setValueAtTime(220, now); osc.frequency.exponentialRampToValueAtTime(95, now + 0.09);
      gain.gain.setValueAtTime(0.22, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    } else if (kind === 'check') {
      osc.type = 'sawtooth'; osc.frequency.setValueAtTime(520, now); osc.frequency.exponentialRampToValueAtTime(360, now + 0.14);
      gain.gain.setValueAtTime(0.14, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    } else if (kind === 'castle') {
      osc.type = 'sine'; osc.frequency.setValueAtTime(320, now); osc.frequency.setValueAtTime(420, now + 0.06);
      gain.gain.setValueAtTime(0.16, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    } else if (kind === 'gameOver') {
      osc.type = 'triangle'; osc.frequency.setValueAtTime(330, now); osc.frequency.setValueAtTime(260, now + 0.15);
      gain.gain.setValueAtTime(0.2, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    } else {
      osc.type = 'sine'; osc.frequency.setValueAtTime(300, now); osc.frequency.exponentialRampToValueAtTime(160, now + 0.06);
      gain.gain.setValueAtTime(0.16, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    }
    osc.start(now); osc.stop(now + 0.42);
  } catch { /* ignore */ }
}

// ── RESILIENT STOCKFISH ENGINE MANAGER ──
class EngineManager {
  constructor(onStatus, onEval, onBestMove) {
    this.onStatus = onStatus;
    this.onEval = onEval;
    this.onBestMove = onBestMove;
    this.worker = null;
    this.ready = false;
    this.fallbackMode = false;
    this.uciTimer = null;
    this.pendingResolve = null;
  }

  init() {
    this.onStatus('loading', 'Engine Loading...');
    const canMulti = Boolean(window.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined');
    const url = canMulti
      ? 'https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js'
      : 'https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js';

    this.spawnWorker(url, !canMulti);
    this.uciTimer = setTimeout(() => {
      if (!this.ready) {
        this.terminate();
        this.fallbackMode = true;
        this.ready = true;
        this.onStatus('fallback', 'Fallback Engine');
      }
    }, 4000);
  }

  spawnWorker(cdnUrl, isSingle) {
    try {
      const code = `importScripts("${cdnUrl}");`;
      const blob = new Blob([code], { type: 'application/javascript' });
      this.worker = new Worker(URL.createObjectURL(blob));
      this.worker.onmessage = (e) => this.handleMessage(String(e.data || ''));
      this.worker.onerror = () => {
        if (!this.ready) {
          this.terminate();
          this.fallbackMode = true;
          this.ready = true;
          this.onStatus('fallback', 'Fallback Engine');
        }
      };
      this.worker.postMessage('uci');
      this.isSingle = isSingle;
    } catch {
      this.fallbackMode = true;
      this.ready = true;
      this.onStatus('fallback', 'Fallback Engine');
    }
  }

  terminate() {
    clearTimeout(this.uciTimer);
    if (this.worker) { try { this.worker.terminate(); } catch { /* ignore */ } this.worker = null; }
  }

  handleMessage(line) {
    if (line === 'uciok') {
      clearTimeout(this.uciTimer);
      this.ready = true;
      this.onStatus(this.isSingle ? 'fallback' : 'ready', this.isSingle ? 'Fallback Engine' : 'Stockfish Ready');
      this.worker?.postMessage('isready');
      return;
    }
    if (line === 'readyok') {
      this.onStatus('ready', 'Stockfish Ready');
      return;
    }
    if (line.startsWith('info ')) {
      const cpMatch = line.match(/score cp (-?\d+)/);
      const mateMatch = line.match(/score mate (-?\d+)/);
      if (mateMatch) {
        const m = parseInt(mateMatch[1], 10);
        this.onEval({ type: 'mate', value: m });
      } else if (cpMatch) {
        this.onEval({ type: 'cp', value: parseInt(cpMatch[1], 10) });
      }
      return;
    }
    if (line.startsWith('bestmove ')) {
      const m = line.match(/^bestmove\s+([a-h][1-8][a-h][1-8][qrbn]?)/);
      const uci = m ? m[1] : null;
      if (this.pendingResolve) {
        const fn = this.pendingResolve;
        this.pendingResolve = null;
        fn(uci);
      } else if (uci) {
        this.onBestMove(uci);
      }
    }
  }

  configureElo(elo) {
    if (!this.worker || this.fallbackMode) return;
    this.worker.postMessage('setoption name UCI_LimitStrength value true');
    this.worker.postMessage(`setoption name UCI_Elo value ${elo}`);
  }

  goMove(fen, elo, movetimeMs = 900) {
    if (this.fallbackMode || !this.worker) {
      // Pure JS material-heuristic fallback engine
      const tmp = new Chess(fen);
      const moves = tmp.moves({ verbose: true });
      if (!moves.length) return;
      moves.sort((a, b) => (PIECE_VALUES[b.captured] || 0) - (PIECE_VALUES[a.captured] || 0) + (Math.random() - 0.5) * 0.4);
      const pick = moves[0];
      setTimeout(() => this.onBestMove(pick.from + pick.to + (pick.promotion || '')), 350);
      return;
    }
    this.configureElo(elo);
    this.worker.postMessage(`position fen ${fen}`);
    this.worker.postMessage(`go movetime ${movetimeMs}`);
  }

  evaluateFen(fen, movetimeMs = 280) {
    return new Promise((resolve) => {
      if (this.fallbackMode || !this.worker) {
        resolve({ cp: estimateMaterialCp(fen) });
        return;
      }
      let latestCp = 0;
      const prevEval = this.onEval;
      this.onEval = (ev) => {
        if (ev.type === 'mate') latestCp = ev.value > 0 ? 1500 : -1500;
        else latestCp = ev.value;
      };
      this.pendingResolve = () => {
        this.onEval = prevEval;
        resolve({ cp: latestCp });
      };
      this.worker.postMessage(`position fen ${fen}`);
      this.worker.postMessage(`go movetime ${movetimeMs}`);
      setTimeout(() => {
        if (this.pendingResolve) {
          const fn = this.pendingResolve;
          this.pendingResolve = null;
          fn(null);
        }
      }, movetimeMs + 900);
    });
  }
}

function estimateMaterialCp(fen) {
  const c = new Chess(fen);
  let score = 0;
  for (const row of c.board()) {
    for (const p of row) {
      if (!p) continue;
      const v = (PIECE_VALUES[p.type] || 0) * 100;
      score += p.color === 'w' ? v : -v;
    }
  }
  return score;
}

// ── STATE ──
let chess = new Chess();
let flipped = false;
let mode = 'play';
let playerColor = 'w';
let selectedSq = null;
let legalMoves = [];
let lastMove = null;
let premove = null;
let rightHighlights = new Map(); // sq -> 'hl-red' | 'hl-green'
let arrows = []; // [{from, to}]
let dragState = null;
let rightDragStart = null;
let moveHistory = []; // [{san, from, to, fen, cp?, label?}]
let viewIdx = -1;
let gameStarted = false;
let ecoDict = [];
let puzzles = [];
let activePuzzle = null;
let puzzleIdx = 0;
let clockWhite = 600, clockBlack = 600, clockInc = 0, clockActive = false, clockTimer = null;

// Load bundled JSON dictionaries asynchronously (non-blocking)
fetch('./data/eco-openings.json').then((r) => r.json()).then((d) => { ecoDict = d; updateOpening(); }).catch(() => {});
fetch('./data/puzzles.json').then((r) => r.json()).then((d) => { puzzles = Array.isArray(d) ? d : (d.puzzles || []); }).catch(() => {});

// ── EVAL BAR ──
function updateEvalBar(ev) {
  let cp = 0;
  let label = '0.0';
  const turnSign = chess.turn() === 'w' ? 1 : -1;
  if (ev.type === 'mate') {
    const m = ev.value * turnSign;
    cp = m > 0 ? 2000 : -2000;
    label = `M${Math.abs(ev.value)}`;
  } else {
    cp = ev.value * turnSign;
    label = (cp >= 0 ? '+' : '') + (cp / 100).toFixed(1);
  }
  const pct = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  $('#evalFill').style.height = `${Math.max(4, Math.min(96, pct))}%`;
  $('#evalScore').textContent = label;
}

const engine = new EngineManager(
  (cls, txt) => {
    const pill = $('#engineStatusPill');
    pill.className = `engine-pill ${cls}`;
    $('#engineStatusText').textContent = txt;
  },
  updateEvalBar,
  (uci) => {
    if (mode !== 'play' || chess.turn() === playerColor || chess.isGameOver()) return;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci[4] || undefined;
    executeMove(from, to, promotion);
    if (premove) {
      const pm = premove;
      premove = null;
      const legal = chess.moves({ verbose: true }).some((m) => m.from === pm.from && m.to === pm.to);
      if (legal) executeMove(pm.from, pm.to, pm.promotion);
      renderBoard();
    }
  }
);

// ── BOARD RENDERING (IMMEDIATE & DECOUPLED) ──
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
function sqIndexToCoord(sq) {
  const f = FILES.indexOf(sq[0]);
  const r = 8 - parseInt(sq[1], 10);
  const col = flipped ? 7 - f : f;
  const row = flipped ? 7 - r : r;
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

function renderArrows() {
  const svg = $('#arrowSvg');
  if (!svg) return;
  const defs = svg.querySelector('defs').outerHTML;
  const lines = arrows.map((a) => {
    const p1 = sqIndexToCoord(a.from);
    const p2 = sqIndexToCoord(a.to);
    return `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="rgba(16,185,129,0.82)" stroke-width="14" stroke-linecap="round" marker-end="url(#arr-green)" />`;
  }).join('');
  svg.innerHTML = defs + lines;
}

function renderBoard() {
  const grid = $('#boardGrid');
  if (!grid) return;
  const b = chess.board();
  const inCheck = chess.inCheck();
  const turn = chess.turn();
  const legalMap = new Map(legalMoves.map((m) => [m.to, m]));
  const baseUrl = PIECE_SET_URLS[prefs.pieceSet] || PIECE_SET_URLS.neo;

  let html = '';
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const r = flipped ? 7 - row : row;
      const f = flipped ? 7 - col : col;
      const sq = `${FILES[f]}${8 - r}`;
      const isLight = (r + f) % 2 === 0;
      const piece = b[r][f];
      const classes = ['sq', isLight ? 'light' : 'dark'];
      if (lastMove && (sq === lastMove.from || sq === lastMove.to)) classes.push('last-move');
      if (selectedSq === sq) classes.push('selected');
      if (premove && (sq === premove.from || sq === premove.to)) classes.push('premove');
      if (inCheck && piece && piece.type === 'k' && piece.color === turn) classes.push('in-check');
      const rhl = rightHighlights.get(sq);
      if (rhl) classes.push(rhl);

      const showRank = col === 0 ? `<span class="coord-rank">${8 - r}</span>` : '';
      const showFile = row === 7 ? `<span class="coord-file">${FILES[f]}</span>` : '';
      let marker = '';
      if (legalMap.has(sq)) {
        marker = piece ? `<div class="legal-ring"></div>` : `<div class="legal-dot"></div>`;
      }
      const pieceHtml = piece
        ? `<div class="piece-el"><img src="${baseUrl}/${piece.color}${piece.type.toUpperCase()}.svg" alt="${piece.color}${piece.type}" draggable="false" onerror="this.replaceWith(document.createTextNode('${PIECE_UNICODE[piece.color + piece.type]}'))"></div>`
        : '';
      html += `<div class="${classes.join(' ')}" data-sq="${sq}">${showRank}${showFile}${marker}${pieceHtml}</div>`;
    }
  }
  grid.innerHTML = html;
  renderArrows();
  updateCaptured();
}

function updateCaptured() {
  const start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const wCount = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  const bCount = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  for (const row of chess.board()) {
    for (const p of row) {
      if (!p || p.type === 'k') continue;
      if (p.color === 'w') wCount[p.type]++;
      else bCount[p.type]++;
    }
  }
  let wMat = 0, bMat = 0;
  let capW = '', capB = '';
  for (const t of ['q', 'r', 'b', 'n', 'p']) {
    const missingB = Math.max(0, start[t] - bCount[t]);
    const missingW = Math.max(0, start[t] - wCount[t]);
    capW += PIECE_UNICODE['b' + t].repeat(missingB);
    capB += PIECE_UNICODE['w' + t].repeat(missingW);
    wMat += wCount[t] * PIECE_VALUES[t];
    bMat += bCount[t] * PIECE_VALUES[t];
  }
  const diff = wMat - bMat;
  $('#capturedByWhite').innerHTML = `${capW}${diff > 0 ? `<span class="mat-adv">+${diff}</span>` : ''}`;
  $('#capturedByBlack').innerHTML = `${capB}${diff < 0 ? `<span class="mat-adv">+${Math.abs(diff)}</span>` : ''}`;
}

function updateOpening() {
  if (!ecoDict.length || !moveHistory.length) {
    $('#openingBadge').textContent = 'Starting Position';
    return;
  }
  const played = moveHistory.map((m) => m.san).join(' ');
  let best = null;
  for (const o of ecoDict) {
    if (played.startsWith(o.moves) && (!best || o.moves.length > best.moves.length)) best = o;
  }
  $('#openingBadge').textContent = best ? `${best.eco} · ${best.name}` : 'Opening';
}

function renderMovesTable() {
  const tbl = $('#movesTable');
  let html = '';
  for (let i = 0; i < moveHistory.length; i += 2) {
    const w = moveHistory[i];
    const b = moveHistory[i + 1];
    html += `<tr>
      <td style="color:var(--text-muted);width:32px;">${i / 2 + 1}.</td>
      <td class="move-cell ${viewIdx === i ? 'active' : ''}" data-idx="${i}">${w.san}${w.tagHtml || ''}</td>
      <td class="move-cell ${b && viewIdx === i + 1 ? 'active' : ''}" data-idx="${i + 1}">${b ? b.san + (b.tagHtml || '') : ''}</td>
    </tr>`;
  }
  tbl.innerHTML = html || `<tr><td style="color:var(--text-muted);padding:0.5rem;">No moves yet.</td></tr>`;
  $$('#movesTable .move-cell[data-idx]').forEach((td) => {
    td.addEventListener('click', () => {
      const idx = parseInt(td.dataset.idx, 10);
      if (!isNaN(idx) && moveHistory[idx]) jumpToMove(idx);
    });
  });
}

function jumpToMove(idx) {
  viewIdx = idx;
  if (idx < 0) chess.reset();
  else chess.load(moveHistory[idx].fen);
  lastMove = idx >= 0 ? { from: moveHistory[idx].from, to: moveHistory[idx].to } : null;
  renderBoard();
  renderMovesTable();
  updateOpening();
}

function collapseSetupIfStarted() {
  if (!gameStarted) return;
  $('#setupForm').classList.add('hidden');
  $('#setupSummary').classList.remove('hidden');
  const tc = $('#timeControl').value;
  $('#summaryText').textContent = `${$('#aiElo').value} Elo · ${playerColor === 'w' ? 'White' : 'Black'} · ${tc}`;
}

function executeMove(from, to, promotion) {
  const move = chess.move({ from, to, promotion });
  if (!move) return false;
  if (!gameStarted && mode === 'play') {
    gameStarted = true;
    collapseSetupIfStarted();
    startClock();
  }
  if (clockActive) {
    if (move.color === 'w') clockWhite += clockInc;
    else clockBlack += clockInc;
  }
  if (viewIdx < moveHistory.length - 1) moveHistory = moveHistory.slice(0, viewIdx + 1);
  moveHistory.push({ san: move.san, from: move.from, to: move.to, fen: chess.fen() });
  viewIdx = moveHistory.length - 1;
  lastMove = { from: move.from, to: move.to };
  selectedSq = null; legalMoves = []; rightHighlights.clear(); arrows = [];

  if (chess.isGameOver()) playSound('gameOver');
  else if (chess.inCheck()) playSound('check');
  else if (move.flags.includes('k') || move.flags.includes('q')) playSound('castle');
  else if (move.captured) playSound('capture');
  else playSound('move');

  renderBoard();
  renderMovesTable();
  updateOpening();
  updateGameStatusText();

  if (mode === 'play' && !chess.isGameOver() && chess.turn() !== playerColor) {
    engine.goMove(chess.fen(), parseInt($('#aiElo').value, 10), 750);
  }
  return true;
}

function updateGameStatusText() {
  const el = $('#coachText');
  if (chess.isCheckmate()) { el.textContent = `Checkmate! ${chess.turn() === 'w' ? 'Black' : 'White'} wins.`; stopClock(); }
  else if (chess.isDraw()) { el.textContent = 'Draw! Game over.'; stopClock(); }
  else if (chess.inCheck()) el.textContent = `${chess.turn() === 'w' ? 'White' : 'Black'} is in check!`;
  else el.textContent = `${chess.turn() === 'w' ? 'White' : 'Black'} to move.`;
}

function promptPromotion(from, to) {
  const color = chess.turn();
  const modal = $('#promoModal');
  const box = $('#promoChoices');
  box.innerHTML = ['q', 'r', 'b', 'n'].map((p) => `<button class="promo-btn" data-p="${p}">${PIECE_UNICODE[color + p]}</button>`).join('');
  modal.classList.remove('hidden');
  box.querySelectorAll('.promo-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      modal.classList.add('hidden');
      executeMove(from, to, btn.dataset.p);
    });
  });
}

function tryUserMove(from, to) {
  if (mode === 'play' && chess.turn() !== playerColor && !chess.isGameOver()) {
    premove = { from, to, promotion: 'q' };
    selectedSq = null; legalMoves = [];
    renderBoard();
    showToast(`Premove queued: ${from}→${to}`);
    return;
  }
  const piece = chess.get(from);
  const isPromo = piece && piece.type === 'p' && ((piece.color === 'w' && to[1] === '8') || (piece.color === 'b' && to[1] === '1'));
  if (isPromo) { promptPromotion(from, to); return; }
  executeMove(from, to);
}

// Pointer & Click & Right-Click Handling
const boardGrid = $('#boardGrid');
boardGrid.addEventListener('contextmenu', (e) => e.preventDefault());
boardGrid.addEventListener('pointerdown', (e) => {
  const sqEl = e.target.closest('.sq');
  if (!sqEl) return;
  const sq = sqEl.dataset.sq;
  if (e.button === 2) { rightDragStart = sq; return; }
  if (selectedSq && legalMoves.some((m) => m.to === sq)) {
    tryUserMove(selectedSq, sq);
    return;
  }
  const piece = chess.get(sq);
  if (piece && (mode !== 'play' || piece.color === playerColor || piece.color === chess.turn())) {
    selectedSq = sq;
    legalMoves = chess.moves({ square: sq, verbose: true });
    dragState = { from: sq };
    renderBoard();
  } else {
    selectedSq = null; legalMoves = []; rightHighlights.clear(); arrows = [];
    renderBoard();
  }
});
boardGrid.addEventListener('pointerup', (e) => {
  const sqEl = e.target.closest('.sq');
  if (!sqEl) return;
  const sq = sqEl.dataset.sq;
  if (e.button === 2 && rightDragStart) {
    if (rightDragStart === sq) {
      const cur = rightHighlights.get(sq);
      if (!cur) rightHighlights.set(sq, 'hl-red');
      else if (cur === 'hl-red') rightHighlights.set(sq, 'hl-green');
      else rightHighlights.delete(sq);
    } else {
      arrows.push({ from: rightDragStart, to: sq });
    }
    rightDragStart = null;
    renderBoard();
    return;
  }
  if (dragState && dragState.from !== sq && legalMoves.some((m) => m.to === sq)) {
    tryUserMove(dragState.from, sq);
  }
  dragState = null;
});

// ── CLOCKS ──
function fmtClock(s) {
  const m = Math.floor(Math.max(0, s) / 60);
  const sec = Math.floor(Math.max(0, s) % 60);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
function renderClocks() {
  $('#clockWhite').textContent = fmtClock(clockWhite);
  $('#clockBlack').textContent = fmtClock(clockBlack);
  $('#clockWhite').classList.toggle('active', chess.turn() === 'w');
  $('#clockBlack').classList.toggle('active', chess.turn() === 'b');
}
function startClock() {
  stopClock();
  const tc = $('#timeControl').value;
  if (tc === 'none') { clockActive = false; return; }
  clockActive = true;
  clockTimer = setInterval(() => {
    if (chess.isGameOver()) { stopClock(); return; }
    if (chess.turn() === 'w') clockWhite = Math.max(0, clockWhite - 1);
    else clockBlack = Math.max(0, clockBlack - 1);
    renderClocks();
  }, 1000);
}
function stopClock() { clearInterval(clockTimer); clockTimer = null; clockActive = false; }

// ── NEW GAME & UI CONTROLS ──
function startNewGame() {
  chess.reset();
  moveHistory = []; viewIdx = -1; lastMove = null; premove = null;
  selectedSq = null; legalMoves = []; arrows = []; rightHighlights.clear();
  const selColor = $('#playAs').value;
  playerColor = selColor === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : selColor;
  flipped = playerColor === 'b';
  const tc = $('#timeControl').value;
  if (tc !== 'none') {
    const [m, inc] = tc.split('+').map(Number);
    clockWhite = m * 60; clockBlack = m * 60; clockInc = inc || 0;
  }
  gameStarted = true;
  collapseSetupIfStarted();
  renderBoard(); renderMovesTable(); renderClocks(); updateOpening(); updateGameStatusText();
  if (playerColor === 'b') engine.goMove(chess.fen(), parseInt($('#aiElo').value, 10), 750);
  startClock();
}

$('#newGameBtn').addEventListener('click', startNewGame);
$('#expandSetupBtn').addEventListener('click', () => {
  $('#setupForm').classList.toggle('hidden');
});
$('#flipBoardBtn').addEventListener('click', () => { flipped = !flipped; renderBoard(); });
$('#undoBtn').addEventListener('click', () => {
  if (moveHistory.length > 0) jumpToMove(Math.max(-1, viewIdx - 1));
});
$('#soundToggleBtn').addEventListener('click', () => {
  prefs.sound = !prefs.sound; savePrefs();
  $('#soundToggleBtn').innerHTML = `<i data-lucide="${prefs.sound ? 'volume-2' : 'volume-x'}"></i>`;
  refreshIcons();
});
$('#boardTheme').value = prefs.theme;
$('#boardTheme').addEventListener('change', (e) => { prefs.theme = e.target.value; savePrefs(); applyBoardTheme(); renderBoard(); });
$('#pieceSet').value = prefs.pieceSet;
$('#pieceSet').addEventListener('change', (e) => { prefs.pieceSet = e.target.value; savePrefs(); renderBoard(); });

$('#navStartBtn').addEventListener('click', () => jumpToMove(-1));
$('#navPrevBtn').addEventListener('click', () => jumpToMove(Math.max(-1, viewIdx - 1)));
$('#navNextBtn').addEventListener('click', () => jumpToMove(Math.min(moveHistory.length - 1, viewIdx + 1)));
$('#navEndBtn').addEventListener('click', () => jumpToMove(moveHistory.length - 1));
$('#copyPgnBtn').addEventListener('click', () => copyToClipboard(chess.pgn()));
$('#copyFenBtn').addEventListener('click', () => copyToClipboard(chess.fen()));

// App Switcher
$('#appSwitcherBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  const menu = $('#appSwitcherMenu');
  menu.classList.toggle('hidden');
  $('#appSwitcherBtn').setAttribute('aria-expanded', String(!menu.classList.contains('hidden')));
});
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

// Mode Tabs
$$('#modeTabs .mode-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    $$('#modeTabs .mode-tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    mode = tab.dataset.mode;
    $('#analyzeControls').classList.toggle('hidden', mode !== 'analyze');
    $('#puzzleControls').classList.toggle('hidden', mode !== 'puzzles');
  });
});

// ── ANALYZE MODE & EVAL CURVE ──
$('#loadPgnBtn').addEventListener('click', () => {
  const txt = $('#pgnInput').value.trim();
  if (!txt) return;
  const loader = new Chess();
  try {
    loader.loadPgn(txt);
    const hist = loader.history({ verbose: true });
    chess.reset(); moveHistory = [];
    for (const h of hist) {
      chess.move(h.san);
      moveHistory.push({ san: h.san, from: h.from, to: h.to, fen: chess.fen() });
    }
    jumpToMove(moveHistory.length - 1);
    showToast(`Loaded ${moveHistory.length} moves`);
  } catch (err) {
    showToast('Invalid PGN');
  }
});

function classifyCpl(cpl) {
  if (cpl <= 15) return { label: 'Best', cls: 'tag-best', sym: '!' };
  if (cpl <= 50) return { label: 'Good', cls: 'tag-good', sym: '' };
  if (cpl <= 100) return { label: 'Inaccuracy', cls: 'tag-inaccuracy', sym: '?!' };
  if (cpl <= 200) return { label: 'Mistake', cls: 'tag-mistake', sym: '?' };
  return { label: 'Blunder', cls: 'tag-blunder', sym: '??' };
}

function renderEvalCurve(points) {
  const svg = $('#evalCurveSvg');
  if (!points.length) { svg.innerHTML = ''; return; }
  const w = 360, h = 92;
  const coords = points.map((cp, i) => {
    const x = (i / Math.max(1, points.length - 1)) * w;
    const clamped = Math.max(-800, Math.min(800, cp));
    const y = h / 2 - (clamped / 800) * (h / 2 - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  svg.innerHTML = `
    <line x1="0" y1="${h / 2}" x2="${w}" y2="${h / 2}" stroke="rgba(255,255,255,0.16)" stroke-dasharray="4 3" />
    <polyline fill="none" stroke="#8b5cf6" stroke-width="2.2" points="${coords}" />
  `;
  svg.onclick = (e) => {
    const r = svg.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const idx = Math.round(frac * (moveHistory.length - 1));
    if (moveHistory[idx]) jumpToMove(idx);
  };
}

$('#runReviewBtn').addEventListener('click', async () => {
  if (!moveHistory.length) return showToast('Load a PGN first');
  $('#coachText').textContent = 'Analyzing game ply by ply...';
  const evals = [];
  let prevCp = 0;
  for (let i = 0; i < moveHistory.length; i++) {
    const res = await engine.evaluateFen(moveHistory[i].fen, 160);
    const cp = res.cp;
    evals.push(cp);
    const isWhite = i % 2 === 0;
    const cpl = Math.max(0, isWhite ? prevCp - cp : cp - prevCp);
    const cls = classifyCpl(cpl);
    moveHistory[i].cp = cp;
    moveHistory[i].tagHtml = cls.sym ? ` <span class="${cls.cls}" title="${cls.label} (${cpl}cp)">${cls.sym}</span>` : '';
    prevCp = cp;
  }
  renderMovesTable();
  renderEvalCurve(evals);
  $('#coachText').textContent = 'Review complete! Click any point on the eval curve or move list to jump.';
});

// ── PUZZLES ──
$('#nextPuzzleBtn').addEventListener('click', () => {
  if (!puzzles.length) return showToast('No puzzles loaded');
  activePuzzle = puzzles[puzzleIdx % puzzles.length];
  puzzleIdx++;
  chess.load(activePuzzle.fen);
  flipped = chess.turn() === 'b';
  selectedSq = null; legalMoves = []; lastMove = null;
  renderBoard();
  $('#puzzlePrompt').textContent = `${activePuzzle.title || 'Tactical Puzzle'} — ${chess.turn() === 'w' ? 'White' : 'Black'} to move.`;
});
$('#puzzleHintBtn').addEventListener('click', () => {
  if (!activePuzzle) return;
  const sol = Array.isArray(activePuzzle.solution) ? activePuzzle.solution[0] : (activePuzzle.moves || '');
  showToast(`Hint: ${sol}`);
});

// ── BOOT (BOARD FIRST, ENGINE SECOND) ──
applyBoardTheme();
renderBoard();
renderMovesTable();
renderClocks();
refreshIcons();
engine.init();
window.addEventListener('load', refreshIcons);
