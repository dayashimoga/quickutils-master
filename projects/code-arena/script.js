/* CodeArena — Local Bank, Daily Selector & Sandboxed Web Worker Runner (3000ms timeout) */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
function refreshIcons() { if (typeof window.lucide !== 'undefined') window.lucide.createIcons(); }
function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = 'qu-toast'; t.textContent = msg;
  c.appendChild(t); setTimeout(() => t.remove(), 2000);
}
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])); }

let challenges = [];
let activeId = null;
let stats = { solved: [], points: 0, streak: 0 };
try { stats = { ...stats, ...JSON.parse(localStorage.getItem('qu_codearena_stats') || '{}') }; } catch { /* ignore */ }
function saveStats() { localStorage.setItem('qu_codearena_stats', JSON.stringify(stats)); }

function syncGutter() {
  const n = $('#codeInput').value.split('\n').length;
  $('#gutter').textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n');
}
$('#codeInput').addEventListener('input', syncGutter);
$('#codeInput').addEventListener('scroll', () => { $('#gutter').scrollTop = $('#codeInput').scrollTop; });
$('#codeInput').addEventListener('keydown', (e) => {
  if (e.key === 'Tab') {
    e.preventDefault();
    const s = e.target.selectionStart, end = e.target.selectionEnd;
    e.target.value = e.target.value.slice(0, s) + '  ' + e.target.value.slice(end);
    e.target.selectionStart = e.target.selectionEnd = s + 2;
    syncGutter();
  }
});

function renderStats() {
  $('#stSolved').textContent = stats.solved.length;
  $('#stPoints').textContent = stats.points;
  $('#stStreak').textContent = stats.streak;
}

function renderList() {
  const df = $('#diffFilter').value;
  const list = challenges.filter((c) => df === 'all' || c.difficulty === df);
  $('#chList').innerHTML = list.map((c) => `<button class="ch-pill ${c.id === activeId ? 'active' : ''} ${stats.solved.includes(c.id) ? 'solved' : ''}" data-id="${c.id}">${esc(c.title)}</button>`).join('');
  $$('#chList .ch-pill').forEach((b) => b.addEventListener('click', () => selectChallenge(b.dataset.id)));
}

function selectChallenge(id) {
  const c = challenges.find((x) => x.id === id); if (!c) return;
  activeId = id;
  $('#stActiveMeta').textContent = `${c.category} · ${c.difficulty} · ${c.points} pts`;
  $('#codeInput').value = c.starterCode;
  syncGutter();
  $('#problemDetail').innerHTML = `
    <h1 style="font-size:1.25rem;margin-bottom:0.35rem;">${esc(c.title)}</h1>
    <div style="font-size:0.76rem;color:#c4b5fd;margin-bottom:0.75rem;">${c.difficulty} · ${c.category} · ${c.points} pts · Time ${c.timeComplexity} · Space ${c.spaceComplexity}</div>
    <p style="font-size:0.9rem;line-height:1.6;margin-bottom:0.9rem;">${esc(c.description)}</p>
    <div style="font-size:0.76rem;color:var(--text-muted);font-weight:700;text-transform:uppercase;margin-bottom:0.35rem;">Examples</div>
    ${c.examples.map((ex) => `<pre class="mono" style="background:var(--bg-card);border:1px solid var(--border);border-radius:8px;padding:0.65rem;font-size:0.78rem;margin-bottom:0.5rem;">Input: ${esc(ex.input)}\nOutput: ${esc(ex.output)}</pre>`).join('')}
    <div style="font-size:0.76rem;color:var(--text-muted);font-weight:700;text-transform:uppercase;margin:0.75rem 0 0.35rem;">Constraints</div>
    <ul style="padding-left:1.2rem;font-size:0.82rem;color:var(--text-muted);">${c.constraints.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    <details style="margin-top:0.9rem;padding:0.6rem;background:var(--bg-card);border:1px solid var(--border);border-radius:8px;">
      <summary style="cursor:pointer;font-size:0.82rem;font-weight:700;">Solution Hint</summary>
      <p style="font-size:0.82rem;color:var(--text-muted);margin-top:0.35rem;">${esc(c.solution)}</p>
    </details>`;
  renderList();
}

function runInWorker(code, fnName, allTests) {
  return new Promise((resolve) => {
    const workerSrc = `
      self.onmessage = function(e) {
        const { code, fnName, tests } = e.data;
        const logs = [];
        const console = { log: (...a) => logs.push(a.map(x => String(x)).join(' ')) };
        try {
          const fn = new Function('console', code + '; return typeof ' + fnName + ' === "function" ? ' + fnName + ' : null;')(console);
          if (!fn) return self.postMessage({ error: 'Function "' + fnName + '" not found.' });
          const results = tests.map((tc, i) => {
            const t0 = performance.now();
            const actual = fn(...JSON.parse(JSON.stringify(tc.args)));
            const ms = (performance.now() - t0).toFixed(2);
            const pass = JSON.stringify(actual) === JSON.stringify(tc.expected);
            return { idx: i + 1, pass, args: tc.args, expected: tc.expected, actual, ms, hidden: Boolean(tc.hidden) };
          });
          self.postMessage({ results, logs });
        } catch (err) {
          self.postMessage({ error: err.message });
        }
      };
    `;
    const blob = new Blob([workerSrc], { type: 'application/javascript' });
    const worker = new Worker(URL.createObjectURL(blob));
    const timer = setTimeout(() => { worker.terminate(); resolve({ error: 'Time Limit Exceeded (3000ms)' }); }, 3000);
    worker.onmessage = (ev) => { clearTimeout(timer); worker.terminate(); resolve(ev.data); };
    worker.onerror = (err) => { clearTimeout(timer); worker.terminate(); resolve({ error: err.message }); };
    worker.postMessage({ code, fnName, tests: allTests });
  });
}

$('#runTestsBtn').addEventListener('click', async () => {
  const c = challenges.find((x) => x.id === activeId); if (!c) return;
  const cons = $('#testConsole');
  cons.innerHTML = '<div class="mono" style="color:var(--text-muted);">Executing in sandboxed Web Worker...</div>';
  const allTests = [...c.tests.map((t) => ({ ...t, hidden: false })), ...(c.hiddenTests || []).map((t) => ({ ...t, hidden: true }))];
  const res = await runInWorker($('#codeInput').value, c.fnName, allTests);
  if (res.error) {
    cons.innerHTML = `<div class="case-card case-fail"><strong>Runtime Error:</strong> ${esc(res.error)}</div>`;
    return;
  }
  const allPass = res.results.every((r) => r.pass);
  if (allPass && !stats.solved.includes(c.id)) {
    stats.solved.push(c.id); stats.points += c.points; stats.streak++; saveStats(); renderStats(); renderList();
    showToast(`Accepted! +${c.points} pts`);
  }
  cons.innerHTML = `
    <div style="font-weight:700;font-size:0.84rem;margin-bottom:0.5rem;color:${allPass ? '#34d399' : '#fca5a5'};">${allPass ? '✓ All Test Cases Passed' : '✕ Some Tests Failed'}</div>
    ${res.results.map((r) => `<div class="case-card ${r.pass ? 'case-pass' : 'case-fail'}">
      <strong>Case ${r.idx}${r.hidden ? ' (Hidden)' : ''}: ${r.pass ? 'PASS' : 'FAIL'}</strong> (${r.ms}ms)<br>
      Input: ${esc(JSON.stringify(r.args))} | Expected: ${esc(JSON.stringify(r.expected))} | Actual: ${esc(JSON.stringify(r.actual))}
    </div>`).join('')}
    ${res.logs?.length ? `<pre class="mono" style="font-size:0.72rem;color:var(--text-muted);margin-top:0.35rem;">Logs:\n${esc(res.logs.join('\n'))}</pre>` : ''}`;
});

$('#dailyBtn').addEventListener('click', () => {
  if (!challenges.length) return;
  const ds = new Date().toISOString().slice(0, 10);
  const hash = ds.split('').reduce((s, ch) => s + ch.charCodeAt(0), 0);
  selectChallenge(challenges[hash % challenges.length].id);
  showToast(`Loaded Daily Challenge (${ds})`);
});
$('#diffFilter').addEventListener('change', renderList);
$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

fetch('./data/challenges.json').then((r) => r.json()).then((d) => {
  challenges = d;
  renderStats();
  selectChallenge(challenges[0].id);
});
refreshIcons();
window.addEventListener('load', refreshIcons);
