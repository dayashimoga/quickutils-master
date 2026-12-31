/* Algorithm Visualizer — Deterministic TraceFrame Engine, Race Mode, Weighted A* & BST */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
function refreshIcons() { if (typeof window.lucide !== 'undefined') window.lucide.createIcons(); }
function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = 'qu-toast'; t.textContent = msg;
  c.appendChild(t); setTimeout(() => t.remove(), 2000);
}

// Audio
let muted = false, audioCtx = null;
function playTone(val, maxVal) {
  if (muted) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'triangle';
    o.frequency.value = 200 + (val / Math.max(1, maxVal)) * 700;
    g.gain.setValueAtTime(0.06, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.04);
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + 0.045);
  } catch { /* ignore */ }
}

const PSEUDOCODE = {
  bubble: ['for i = 0 to n-1', '  for j = 0 to n-i-2', '    if a[j] > a[j+1]', '      swap(a[j], a[j+1])', 'mark n-1-i sorted'],
  selection: ['for i = 0 to n-1', '  min = i', '  for j = i+1 to n-1', '    if a[j] < a[min]: min = j', '  swap(a[i], a[min])'],
  insertion: ['for i = 1 to n-1', '  key = a[i]; j = i-1', '  while j >= 0 and a[j] > key', '    a[j+1] = a[j]; j--', '  a[j+1] = key'],
  merge: ['mergeSort(a, l, r)', '  if l >= r: return', '  m = (l + r) / 2', '  merge(l, m, r)', '  copy back sorted range'],
  quick: ['quickSort(a, l, r)', '  pivot = a[r]', '  for j = l to r-1', '    if a[j] < pivot: swap', '  place pivot at i+1'],
  heap: ['buildMaxHeap(a)', 'for end = n-1 down to 1', '  swap(a[0], a[end])', '  siftDown(0, end)', 'mark end sorted'],
  shell: ['for gap = n/2; gap > 0; gap /= 2', '  for i = gap to n-1', '    while j >= gap and a[j-gap] > temp', '      shift a[j-gap] to a[j]', '    insert temp'],
  radix: ['for exp = 1; max/exp > 0; exp *= 10', '  count digits (0..9)', '  prefix sums', '  build output array', '  copy back to a']
};

function generateTrace(algo, inputArr) {
  const a = inputArr.slice();
  const n = a.length;
  const frames = [];
  let comparisons = 0, swaps = 0;
  const sorted = new Set();
  const snap = (comparing = null, swapping = null, activeLine = 0) => {
    frames.push({ array: a.slice(), comparing, swapping, sorted: [...sorted], activeLine, comparisons, swaps });
  };
  snap(null, null, 0);

  if (algo === 'bubble') {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n - i - 1; j++) {
        comparisons++; snap([j, j + 1], null, 2);
        if (a[j] > a[j + 1]) { [a[j], a[j + 1]] = [a[j + 1], a[j]]; swaps++; snap(null, [j, j + 1], 3); }
      }
      sorted.add(n - 1 - i); snap(null, null, 4);
    }
  } else if (algo === 'selection') {
    for (let i = 0; i < n; i++) {
      let min = i;
      for (let j = i + 1; j < n; j++) {
        comparisons++; snap([min, j], null, 3);
        if (a[j] < a[min]) min = j;
      }
      if (min !== i) { [a[i], a[min]] = [a[min], a[i]]; swaps++; snap(null, [i, min], 4); }
      sorted.add(i);
    }
  } else if (algo === 'insertion') {
    sorted.add(0);
    for (let i = 1; i < n; i++) {
      let j = i;
      while (j > 0) {
        comparisons++; snap([j - 1, j], null, 2);
        if (a[j - 1] > a[j]) { [a[j - 1], a[j]] = [a[j], a[j - 1]]; swaps++; snap(null, [j - 1, j], 3); j--; }
        else break;
      }
      sorted.add(i);
    }
  } else if (algo === 'quick') {
    const qs = (l, r) => {
      if (l >= r) { if (l === r) sorted.add(l); return; }
      const pivot = a[r]; let i = l - 1;
      for (let j = l; j < r; j++) {
        comparisons++; snap([j, r], null, 3);
        if (a[j] < pivot) { i++; [a[i], a[j]] = [a[j], a[i]]; swaps++; snap(null, [i, j], 3); }
      }
      [a[i + 1], a[r]] = [a[r], a[i + 1]]; swaps++; sorted.add(i + 1); snap(null, [i + 1, r], 4);
      qs(l, i); qs(i + 2, r);
    };
    qs(0, n - 1);
  } else if (algo === 'merge') {
    const ms = (l, r) => {
      if (l >= r) return;
      const m = (l + r) >> 1;
      ms(l, m); ms(m + 1, r);
      const tmp = []; let i = l, j = m + 1;
      while (i <= m && j <= r) {
        comparisons++; snap([i, j], null, 3);
        if (a[i] <= a[j]) tmp.push(a[i++]); else tmp.push(a[j++]);
      }
      while (i <= m) tmp.push(a[i++]);
      while (j <= r) tmp.push(a[j++]);
      for (let k = 0; k < tmp.length; k++) { a[l + k] = tmp[k]; swaps++; snap(null, [l + k, l + k], 4); }
    };
    ms(0, n - 1);
  } else if (algo === 'heap') {
    const sift = (root, end) => {
      while (root * 2 + 1 <= end) {
        let child = root * 2 + 1;
        if (child + 1 <= end) { comparisons++; if (a[child] < a[child + 1]) child++; }
        comparisons++; snap([root, child], null, 3);
        if (a[root] < a[child]) { [a[root], a[child]] = [a[child], a[root]]; swaps++; snap(null, [root, child], 3); root = child; }
        else break;
      }
    };
    for (let i = (n >> 1) - 1; i >= 0; i--) sift(i, n - 1);
    for (let end = n - 1; end > 0; end--) { [a[0], a[end]] = [a[end], a[0]]; swaps++; sorted.add(end); snap(null, [0, end], 2); sift(0, end - 1); }
  } else if (algo === 'shell') {
    for (let gap = n >> 1; gap > 0; gap >>= 1) {
      for (let i = gap; i < n; i++) {
        let j = i;
        while (j >= gap) {
          comparisons++; snap([j - gap, j], null, 2);
          if (a[j - gap] > a[j]) { [a[j - gap], a[j]] = [a[j], a[j - gap]]; swaps++; snap(null, [j - gap, j], 3); j -= gap; }
          else break;
        }
      }
    }
  } else if (algo === 'radix') {
    const max = Math.max(...a);
    for (let exp = 1; Math.floor(max / exp) > 0; exp *= 10) {
      const out = new Array(n).fill(0), cnt = new Array(10).fill(0);
      for (let i = 0; i < n; i++) cnt[Math.floor(a[i] / exp) % 10]++;
      for (let i = 1; i < 10; i++) cnt[i] += cnt[i - 1];
      for (let i = n - 1; i >= 0; i--) { const d = Math.floor(a[i] / exp) % 10; out[--cnt[d]] = a[i]; }
      for (let i = 0; i < n; i++) { a[i] = out[i]; swaps++; snap(null, [i, i], 4); }
    }
  }
  for (let i = 0; i < n; i++) sorted.add(i);
  snap(null, null, 0);
  return frames;
}

let baseArray = [], framesA = [], framesB = [], step = 0, timer = null, raceMode = false;
function renderBars(el, frame) {
  if (!frame) return;
  const max = Math.max(...frame.array, 1);
  const sSet = new Set(frame.sorted);
  el.innerHTML = frame.array.map((v, i) => {
    const cls = frame.swapping?.includes(i) ? 'swp' : frame.comparing?.includes(i) ? 'cmp' : sSet.has(i) ? 'srt' : '';
    return `<div class="bar ${cls}" style="height:${Math.round((v / max) * 100)}%;"></div>`;
  }).join('');
}
function renderPseudo(algo, line) {
  const lines = PSEUDOCODE[algo] || [];
  $('#pseudoBox').innerHTML = lines.map((l, i) => `<div class="pseudo-line ${i === line ? 'active' : ''}">${l}</div>`).join('');
}
function renderStep() {
  const fa = framesA[Math.min(step, framesA.length - 1)];
  if (!fa) return;
  if (raceMode) {
    const fb = framesB[Math.min(step, framesB.length - 1)];
    renderBars($('#raceBarsA'), fa);
    renderBars($('#raceBarsB'), fb);
    $('#raceStatsA').textContent = `Step ${Math.min(step, framesA.length - 1)}/${framesA.length - 1} · Cmp ${fa.comparisons} · Swp ${fa.swaps}`;
    $('#raceStatsB').textContent = `Step ${Math.min(step, framesB.length - 1)}/${framesB.length - 1} · Cmp ${fb.comparisons} · Swp ${fb.swaps}`;
  } else {
    renderBars($('#barsA'), fa);
    renderPseudo($('#algoA').value, fa.activeLine);
    $('#statsA').textContent = `Step ${step}/${framesA.length - 1} · Comparisons: ${fa.comparisons} · Swaps: ${fa.swaps}`;
    $('#scrubber').value = step;
  }
  if (fa.comparing) playTone(fa.array[fa.comparing[0]], 100);
}
function rebuildSort() {
  stopSort();
  const sz = parseInt($('#sizeSlider').value, 10);
  if (baseArray.length !== sz) baseArray = Array.from({ length: sz }, () => Math.floor(Math.random() * 95) + 5);
  framesA = generateTrace($('#algoA').value, baseArray);
  framesB = generateTrace($('#algoB').value, baseArray);
  step = 0;
  $('#scrubber').max = Math.max(0, framesA.length - 1);
  $('#raceTitleA').textContent = $('#algoA').selectedOptions[0].text;
  $('#raceTitleB').textContent = $('#algoB').selectedOptions[0].text;
  renderStep();
}
function stopSort() { clearInterval(timer); timer = null; $('#playSortBtn').innerHTML = '<i data-lucide="play"></i> Play'; refreshIcons(); }
function togglePlay() {
  if (timer) { stopSort(); return; }
  const maxStep = raceMode ? Math.max(framesA.length, framesB.length) - 1 : framesA.length - 1;
  if (step >= maxStep) step = 0;
  $('#playSortBtn').innerHTML = '<i data-lucide="pause"></i> Pause'; refreshIcons();
  timer = setInterval(() => {
    if (step >= maxStep) { stopSort(); return; }
    step++; renderStep();
  }, parseInt($('#speedSlider').value, 10));
}

$('#playSortBtn').addEventListener('click', togglePlay);
$('#stepFwdBtn').addEventListener('click', () => { stopSort(); step = Math.min(framesA.length - 1, step + 1); renderStep(); });
$('#stepBackBtn').addEventListener('click', () => { stopSort(); step = Math.max(0, step - 1); renderStep(); });
$('#scrubber').addEventListener('input', (e) => { stopSort(); step = parseInt(e.target.value, 10); renderStep(); });
$('#shuffleBtn').addEventListener('click', () => { baseArray = []; rebuildSort(); });
$('#sizeSlider').addEventListener('input', () => { baseArray = []; rebuildSort(); });
$('#algoA').addEventListener('change', rebuildSort);
$('#algoB').addEventListener('change', rebuildSort);
$('#raceToggleBtn').addEventListener('click', () => {
  raceMode = !raceMode;
  $('#raceToggleBtn').classList.toggle('active', raceMode);
  $('#algoB').classList.toggle('hidden', !raceMode);
  $('#singleSortWrap').classList.toggle('hidden', raceMode);
  $('#raceWrap').classList.toggle('hidden', !raceMode);
  rebuildSort();
});
$('#muteBtn').addEventListener('click', () => {
  muted = !muted;
  $('#muteBtn').innerHTML = `<i data-lucide="${muted ? 'volume-x' : 'volume-2'}"></i>`; refreshIcons();
});

// ── PATHFINDING GRID ──
const ROWS = 16, COLS = 32;
let startPos = [8, 4], endPos = [8, 27], brush = 'wall', pfPainting = false;
let pfGridData = [];
function initPfGrid() {
  pfGridData = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) => ({
    row: r, col: c, isWall: false, weight: 1,
    state: (r === startPos[0] && c === startPos[1]) ? 'start' : (r === endPos[0] && c === endPos[1]) ? 'end' : 'idle'
  })));
  renderPfGrid();
}
function renderPfGrid() {
  const g = $('#pfGrid');
  g.style.gridTemplateColumns = `repeat(${COLS}, 1fr)`;
  g.innerHTML = pfGridData.flat().map((cell) => {
    const cls = cell.state === 'start' ? 'start' : cell.state === 'end' ? 'end' : cell.state === 'path' ? 'path' : cell.state === 'visited' ? 'visited' : cell.isWall ? 'wall' : cell.weight > 1 ? 'weight' : '';
    return `<div class="pf-cell ${cls}" data-r="${cell.row}" data-c="${cell.col}"></div>`;
  }).join('');
}
$('#pfGrid').addEventListener('pointerdown', (e) => { pfPainting = true; paintCell(e); });
$('#pfGrid').addEventListener('pointermove', (e) => { if (pfPainting) paintCell(e); });
window.addEventListener('pointerup', () => { pfPainting = false; });
function paintCell(e) {
  const el = e.target.closest('.pf-cell'); if (!el) return;
  const r = parseInt(el.dataset.r, 10), c = parseInt(el.dataset.c, 10);
  const cell = pfGridData[r][c];
  if (cell.state === 'start' || cell.state === 'end') return;
  if (brush === 'wall') { cell.isWall = !cell.isWall; cell.weight = 1; }
  else { cell.weight = cell.weight === 5 ? 1 : 5; cell.isWall = false; }
  renderPfGrid();
}
$('#brushWallBtn').addEventListener('click', () => { brush = 'wall'; $('#brushWallBtn').classList.add('active'); $('#brushWeightBtn').classList.remove('active'); });
$('#brushWeightBtn').addEventListener('click', () => { brush = 'weight'; $('#brushWeightBtn').classList.add('active'); $('#brushWallBtn').classList.remove('active'); });
$('#clearPfBtn').addEventListener('click', initPfGrid);
$('#mazeDivBtn').addEventListener('click', () => {
  initPfGrid();
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (pfGridData[r][c].state === 'idle' && (r % 2 === 0 && c % 3 !== 0 && Math.random() < 0.6)) pfGridData[r][c].isWall = true;
  }
  renderPfGrid();
});
$('#mazePrimBtn').addEventListener('click', () => {
  initPfGrid();
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (pfGridData[r][c].state === 'idle' && Math.random() < 0.28) pfGridData[r][c].isWall = true;
  }
  renderPfGrid();
});
$('#runPfBtn').addEventListener('click', () => {
  pfGridData.flat().forEach((c) => { if (c.state === 'visited' || c.state === 'path') c.state = 'idle'; });
  const algo = $('#pfAlgo').value, diag = $('#diagCheck').checked;
  const dirs = [[0,1],[1,0],[0,-1],[-1,0], ...(diag ? [[1,1],[1,-1],[-1,1],[-1,-1]] : [])];
  const key = (r, c) => `${r},${c}`;
  const heur = (r, c) => {
    const dr = Math.abs(r - endPos[0]), dc = Math.abs(c - endPos[1]);
    return diag ? (dr + dc) + (Math.SQRT2 - 2) * Math.min(dr, dc) : dr + dc;
  };
  const open = [{ r: startPos[0], c: startPos[1], g: 0, f: heur(startPos[0], startPos[1]) }];
  const dist = { [key(...startPos)]: 0 }, prev = {}, visited = [];
  let found = false;
  while (open.length) {
    if (algo !== 'bfs') open.sort((a, b) => a.f - b.f);
    const cur = open.shift();
    if (cur.r === endPos[0] && cur.c === endPos[1]) { found = true; break; }
    for (const [dr, dc] of dirs) {
      const nr = cur.r + dr, nc = cur.c + dc;
      if (nr < 0 || nc < 0 || nr >= ROWS || nc >= COLS || pfGridData[nr][nc].isWall) continue;
      const ng = cur.g + pfGridData[nr][nc].weight;
      const k = key(nr, nc);
      if (dist[k] == null || ng < dist[k]) {
        dist[k] = ng; prev[k] = [cur.r, cur.c];
        const f = algo === 'dijkstra' ? ng : algo === 'greedy' ? heur(nr, nc) : ng + heur(nr, nc);
        open.push({ r: nr, c: nc, g: ng, f });
        if (pfGridData[nr][nc].state === 'idle') visited.push(pfGridData[nr][nc]);
      }
    }
  }
  visited.forEach((cell) => { cell.state = 'visited'; });
  let pathLen = 0;
  if (found) {
    let cur = prev[key(...endPos)];
    while (cur && key(...cur) !== key(...startPos)) {
      pfGridData[cur[0]][cur[1]].state = 'path'; pathLen++; cur = prev[key(...cur)];
    }
  }
  renderPfGrid();
  $('#pfStats').textContent = found ? `Found path! Length: ${pathLen} · Visited: ${visited.length} cells` : 'No path found!';
});

// ── BST TREE TAB ──
let bstRoot = null;
function bstInsert(val) {
  const ins = (node, v) => {
    if (!node) return { v, l: null, r: null };
    if (v < node.v) node.l = ins(node.l, v); else if (v > node.v) node.r = ins(node.r, v);
    return node;
  };
  bstRoot = ins(bstRoot, val);
  renderBst();
}
function renderBst() {
  const svg = $('#bstSvg');
  if (!bstRoot) { svg.innerHTML = ''; return; }
  const out = [];
  const draw = (n, x, y, dx) => {
    if (n.l) { out.push(`<line x1="${x}" y1="${y}" x2="${x - dx}" y2="${y + 62}" stroke="#475569" stroke-width="2"/>`); draw(n.l, x - dx, y + 62, dx / 2); }
    if (n.r) { out.push(`<line x1="${x}" y1="${y}" x2="${x + dx}" y2="${y + 62}" stroke="#475569" stroke-width="2"/>`); draw(n.r, x + dx, y + 62, dx / 2); }
    out.push(`<circle cx="${x}" cy="${y}" r="18" fill="#8b5cf6" stroke="#f8fafc" stroke-width="1.5"/><text x="${x}" y="${y + 5}" text-anchor="middle" fill="#fff" font-family="JetBrains Mono" font-size="12" font-weight="700">${n.v}</text>`);
  };
  draw(bstRoot, 450, 38, 190);
  svg.innerHTML = out.join('');
}
[50, 30, 70, 20, 40, 60, 80].forEach(bstInsert);
$('#bstInsertBtn').addEventListener('click', () => { const v = parseInt($('#bstInput').value, 10); if (!isNaN(v)) { bstInsert(v); $('#bstInput').value = ''; } });
$('#bstResetBtn').addEventListener('click', () => { bstRoot = null; [50, 30, 70, 20, 40, 60, 80].forEach(bstInsert); $('#bstOutput').textContent = ''; });
$('#bstInorderBtn').addEventListener('click', () => {
  const res = []; const walk = (n) => { if (!n) return; walk(n.l); res.push(n.v); walk(n.r); }; walk(bstRoot);
  $('#bstOutput').textContent = `In-Order: ${res.join(' → ')}`;
});
$('#bstBfsBtn').addEventListener('click', () => {
  const q = bstRoot ? [bstRoot] : [], res = [];
  while (q.length) { const n = q.shift(); res.push(n.v); if (n.l) q.push(n.l); if (n.r) q.push(n.r); }
  $('#bstOutput').textContent = `BFS: ${res.join(' → ')}`;
});

// Tabs & Modals
$$('#mainTabs .btn').forEach((b) => b.addEventListener('click', () => {
  $$('#mainTabs .btn').forEach((x) => x.classList.remove('active')); b.classList.add('active');
  $$('.tab-view').forEach((v) => v.classList.toggle('hidden', v.id !== `tab-${b.dataset.tab}`));
}));
$('#helpBtn').addEventListener('click', () => $('#helpModal').classList.remove('hidden'));
$('#closeHelpBtn').addEventListener('click', () => $('#helpModal').classList.add('hidden'));
$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

rebuildSort(); initPfGrid(); refreshIcons();
window.addEventListener('load', refreshIcons);
