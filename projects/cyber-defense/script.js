/* Cyber Defense — OVERSEER_OS Interactive CLI, Attack Waves, Sparkline & Forensics */
const $ = (s) => document.querySelector(s);
function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = 'qu-toast'; t.textContent = msg;
  c.appendChild(t); setTimeout(() => t.remove(), 2000);
}

let muted = false, audioCtx = null;
function beep(freq = 420, dur = 0.06, type = 'square') {
  if (muted) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.05, audioCtx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + dur + 0.01);
  } catch { /* ignore */ }
}

const NODES = {
  INTERNET: { x: 80, y: 190, label: 'INTERNET', color: '#ef4444', integrity: 100, isolated: false, cpu: 0, conns: 0, rect: true },
  AUTH_GW:  { x: 320, y: 80, label: 'AUTH_GW', color: '#22c55e', integrity: 100, isolated: false, cpu: 18, conns: 12 },
  WEB_SVR:  { x: 320, y: 300, label: 'WEB_SVR', color: '#22c55e', integrity: 100, isolated: false, cpu: 24, conns: 34 },
  CORE_DB:  { x: 540, y: 190, label: 'CORE_DB', color: '#22c55e', integrity: 100, isolated: false, cpu: 14, conns: 8 }
};
const EDGES = [['INTERNET','AUTH_GW'],['INTERNET','WEB_SVR'],['AUTH_GW','CORE_DB'],['WEB_SVR','CORE_DB']];

let running = false, rateLimit = false, deepInspect = false;
let blockedIps = new Set();
let packets = [];
let selectedNode = null;
let sysIntegrity = 100, neutralized = 0, falsePos = 0, waveNum = 0, mitSum = 0;
let sparkBenign = new Array(40).fill(0), sparkMal = new Array(40).fill(0);
let cliHist = [], cliIdx = -1, spawnTimer = null, sparkTimer = null;

function logTerm(msg, color = '#22c55e') {
  const el = $('#termLog');
  const line = document.createElement('div');
  line.style.color = color;
  line.textContent = `[${new Date().toISOString().slice(11, 23)}] ${msg}`;
  el.appendChild(line);
  if (el.children.length > 90) el.removeChild(el.firstChild);
  el.scrollTop = el.scrollHeight;
}

function renderTopology() {
  const svg = $('#topoSvg');
  const eHtml = EDGES.map(([a, b]) => {
    const na = NODES[a], nb = NODES[b];
    const severed = na.isolated || nb.isolated;
    return `<line x1="${na.x}" y1="${na.y}" x2="${nb.x}" y2="${nb.y}" stroke="${severed ? '#475569' : '#22c55e'}" stroke-width="1.6" stroke-dasharray="${severed ? '2 8' : '5 5'}" opacity="${severed ? 0.35 : 0.7}"/>`;
  }).join('');
  const pHtml = packets.map((p) => {
    const a = NODES[p.from], b = NODES[p.to];
    const x = a.x + (b.x - a.x) * p.t, y = a.y + (b.y - a.y) * p.t;
    return `<circle cx="${x}" cy="${y}" r="${p.kind === 'benign' ? 4 : 5.5}" fill="${p.color}"/>`;
  }).join('');
  const nHtml = Object.entries(NODES).map(([id, n]) => {
    const col = n.isolated ? '#64748b' : n.integrity < 50 ? '#ef4444' : n.color;
    return `<g class="topo-node" data-nid="${id}" transform="translate(${n.x},${n.y})" style="cursor:pointer;">
      ${n.rect
        ? `<rect x="-46" y="-22" width="92" height="44" rx="4" fill="#061209" stroke="${col}" stroke-width="2"/>`
        : `<circle r="34" fill="#061209" stroke="${col}" stroke-width="2"/>`}
      <text text-anchor="middle" y="4" fill="${col}" font-size="11" font-weight="800">${n.label}</text>
      ${id !== 'INTERNET' ? `<text text-anchor="middle" y="48" fill="#94a3b8" font-size="9">${n.isolated ? 'ISOLATED' : n.integrity + '% HP'}</text>` : ''}
    </g>`;
  }).join('');
  svg.innerHTML = eHtml + pHtml + nHtml;
  svg.querySelectorAll('.topo-node').forEach((g) => g.addEventListener('click', () => {
    const id = g.dataset.nid; if (id === 'INTERNET') return;
    selectedNode = id; renderInspector();
  }));
}

function renderInspector() {
  const el = $('#nodeInspector');
  if (!selectedNode || !NODES[selectedNode]) { el.classList.add('hidden'); return; }
  const n = NODES[selectedNode];
  el.classList.remove('hidden');
  el.innerHTML = `
    <div style="font-size:0.75rem;"><strong>${n.label}</strong> · CPU: ${n.cpu}% · Conns: ${n.conns} · Integrity: ${n.integrity}%</div>
    <div style="display:flex;gap:0.35rem;">
      <button class="soc-btn" id="niIso">${n.isolated ? 'RESTORE' : 'ISOLATE'}</button>
      <button class="soc-btn" id="niPatch">PATCH</button>
      <button class="soc-btn" id="niClose">✕</button>
    </div>`;
  $('#niIso').addEventListener('click', () => { n.isolated = !n.isolated; logTerm(`${n.label} ${n.isolated ? 'ISOLATED' : 'RESTORED'}`, '#f59e0b'); renderInspector(); renderTopology(); });
  $('#niPatch').addEventListener('click', () => patchNode(selectedNode));
  $('#niClose').addEventListener('click', () => { selectedNode = null; renderInspector(); });
}

function patchNode(id) {
  const n = NODES[id]; if (!n || id === 'INTERNET') return;
  logTerm(`Patching ${id} (3s)...`, '#38bdf8');
  setTimeout(() => { n.integrity = Math.min(100, n.integrity + 30); logTerm(`${id} patched → ${n.integrity}% integrity`, '#22c55e'); beep(620, 0.1, 'sine'); renderInspector(); renderTopology(); }, 3000);
}

const WAVES = [
  { name: 'DDoS Flood', kind: 'ddos', color: '#ef4444', target: 'WEB_SVR' },
  { name: 'SQL Injection', kind: 'sqli', color: '#f59e0b', target: 'CORE_DB' },
  { name: 'Credential Stuffing', kind: 'cred', color: '#a855f7', target: 'AUTH_GW' },
  { name: 'Ransomware Lateral', kind: 'ransom', color: '#dc2626', target: 'CORE_DB' }
];
function spawnPacket() {
  if (!running) return;
  const w = WAVES[waveNum % WAVES.length];
  const isMal = Math.random() < (0.42 + ($('#scenarioSel').value === 'blitz' ? 0.18 : $('#scenarioSel').value === 'zeroday' ? 0.25 : 0));
  const ip = isMal ? `185.220.${Math.floor(Math.random() * 5)}.${Math.floor(Math.random() * 20) + 1}` : `10.0.1.${Math.floor(Math.random() * 90) + 10}`;
  const firstHop = w.target === 'AUTH_GW' ? 'AUTH_GW' : 'WEB_SVR';
  if (blockedIps.has(ip)) {
    if (isMal) { neutralized++; mitSum += 1.2; $('#stKilled').textContent = neutralized; }
    else falsePos++;
    return;
  }
  if (isMal && deepInspect && Math.random() < 0.55) { neutralized++; $('#stKilled').textContent = neutralized; beep(520, 0.04, 'triangle'); return; }
  if (isMal && rateLimit && w.kind === 'ddos' && Math.random() < 0.65) { neutralized++; $('#stKilled').textContent = neutralized; return; }
  packets.push({ ip, from: 'INTERNET', to: firstHop, next: w.target === 'CORE_DB' ? 'CORE_DB' : null, t: 0, speed: isMal ? 0.022 : 0.014, kind: isMal ? w.kind : 'benign', color: isMal ? w.color : '#22c55e' });
  if (isMal) { logTerm(`ALERT ${w.name} from ${ip} -> ${w.target}`, w.color); $('#threatBox').textContent = `THREAT: ${w.name} (${ip})`; }
}

function tickFrame() {
  requestAnimationFrame(tickFrame);
  if (!running) return;
  const next = [];
  for (const p of packets) {
    if (NODES[p.to].isolated) { if (p.kind !== 'benign') { neutralized++; $('#stKilled').textContent = neutralized; } continue; }
    p.t += p.speed;
    if (p.t >= 1) {
      if (p.next && p.to !== p.next) { p.from = p.to; p.to = p.next; p.next = null; p.t = 0; next.push(p); continue; }
      if (p.kind !== 'benign') {
        const dmg = $('#scenarioSel').value === 'zeroday' ? 9 : 5;
        NODES[p.to].integrity = Math.max(0, NODES[p.to].integrity - dmg);
        sysIntegrity = Math.max(0, Math.round((NODES.AUTH_GW.integrity + NODES.WEB_SVR.integrity + NODES.CORE_DB.integrity) / 3));
        $('#integrityTxt').textContent = `${sysIntegrity}%`;
        $('#defconTxt').textContent = sysIntegrity < 40 ? 'DEFCON 1' : sysIntegrity < 70 ? 'DEFCON 2' : 'DEFCON 3';
        beep(180, 0.08, 'sawtooth');
        if (sysIntegrity <= 0) openReport();
      }
      continue;
    }
    next.push(p);
  }
  packets = next;
  renderTopology();
}

function drawSpark() {
  const ben = packets.filter((p) => p.kind === 'benign').length;
  const mal = packets.length - ben;
  sparkBenign.push(ben); sparkBenign.shift();
  sparkMal.push(mal); sparkMal.shift();
  const c = $('#sparkCanvas'), x = c.getContext('2d');
  x.clearRect(0, 0, c.width, c.height);
  const max = Math.max(5, ...sparkBenign, ...sparkMal);
  const plot = (arr, col) => {
    x.strokeStyle = col; x.lineWidth = 1.8; x.beginPath();
    arr.forEach((v, i) => { const px = (i / (arr.length - 1)) * c.width, py = c.height - (v / max) * (c.height - 6) - 3; if (i === 0) x.moveTo(px, py); else x.lineTo(px, py); });
    x.stroke();
  };
  plot(sparkBenign, '#22c55e'); plot(sparkMal, '#ef4444');
}

function openReport() {
  running = false; clearInterval(spawnTimer); clearInterval(sparkTimer);
  const mttm = neutralized ? (mitSum / neutralized).toFixed(1) : '0.0';
  const grade = sysIntegrity >= 90 ? 'S' : sysIntegrity >= 75 ? 'A' : sysIntegrity >= 55 ? 'B' : sysIntegrity >= 35 ? 'C' : 'F';
  $('#reportBody').innerHTML = `Threats Neutralized: <strong>${neutralized}</strong><br>Mean Time to Mitigate: <strong>${mttm}s</strong><br>False Positives: <strong>${falsePos}</strong><br>Final Integrity: <strong>${sysIntegrity}%</strong><br>SOC Grade: <strong style="font-size:1.3rem;">${grade}</strong>`;
  $('#reportModal').classList.remove('hidden');
}

// CLI Parser
const CMDS = ['help','status','clear','block','isolate','restore','patch','rate_limit','deep_inspect'];
$('#cliInput').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' && cliHist.length) { cliIdx = Math.min(cliHist.length - 1, cliIdx + 1); e.target.value = cliHist[cliIdx]; return; }
  if (e.key === 'ArrowDown') { cliIdx = Math.max(-1, cliIdx - 1); e.target.value = cliIdx >= 0 ? cliHist[cliIdx] : ''; return; }
  if (e.key === 'Tab') { e.preventDefault(); const m = CMDS.find((c) => c.startsWith(e.target.value)); if (m) e.target.value = m + ' '; return; }
  if (e.key !== 'Enter') return;
  const raw = e.target.value.trim(); e.target.value = ''; if (!raw) return;
  cliHist.unshift(raw); cliIdx = -1; beep(780, 0.02, 'square');
  logTerm(`root@overseer:~# ${raw}`, '#86efac');
  const [cmd, arg] = raw.split(/\s+/);
  if (cmd === 'help') logTerm('Commands: block <ip>, isolate <node>, restore <node>, patch <node>, rate_limit <on|off>, deep_inspect <on|off>, status, clear');
  else if (cmd === 'clear') $('#termLog').innerHTML = '';
  else if (cmd === 'status') logTerm(`Integrity ${sysIntegrity}% | Neutralized ${neutralized} | Blocked IPs: ${blockedIps.size}`);
  else if (cmd === 'block' && arg) { blockedIps.add(arg); $('#stBlocked').textContent = blockedIps.size; packets = packets.filter((p) => p.ip !== arg); logTerm(`Rule added: DROP ${arg}`); }
  else if ((cmd === 'isolate' || cmd === 'restore') && NODES[arg?.toUpperCase()]) { NODES[arg.toUpperCase()].isolated = cmd === 'isolate'; renderTopology(); logTerm(`${arg.toUpperCase()} ${cmd}d`); }
  else if (cmd === 'patch' && NODES[arg?.toUpperCase()]) patchNode(arg.toUpperCase());
  else if (cmd === 'rate_limit') { rateLimit = arg === 'on'; $('#stRate').textContent = rateLimit ? 'ACTIVE' : 'STANDBY'; }
  else if (cmd === 'deep_inspect') { deepInspect = arg === 'on'; $('#stDeep').textContent = deepInspect ? 'ACTIVE' : 'STANDBY'; }
  else logTerm(`Unknown command: ${cmd}`, '#ef4444');
});

$('#startBtn').addEventListener('click', () => {
  running = !running;
  $('#startBtn').textContent = running ? 'PAUSE' : 'RESUME';
  if (running) {
    $('#waveLabel').textContent = `WAVE ${waveNum + 1}: ${WAVES[waveNum % WAVES.length].name}`;
    clearInterval(spawnTimer); clearInterval(sparkTimer);
    spawnTimer = setInterval(spawnPacket, $('#scenarioSel').value === 'blitz' ? 550 : 950);
    sparkTimer = setInterval(drawSpark, 600);
    setInterval(() => { if (running) { waveNum++; $('#waveLabel').textContent = `WAVE ${waveNum + 1}: ${WAVES[waveNum % WAVES.length].name}`; } }, 18000);
  }
});
$('#btnToggleRate').addEventListener('click', () => { rateLimit = !rateLimit; $('#stRate').textContent = rateLimit ? 'ACTIVE' : 'STANDBY'; showToast(`RATE_LIMIT ${rateLimit ? 'ON' : 'OFF'}`); });
$('#btnToggleDeep').addEventListener('click', () => { deepInspect = !deepInspect; $('#stDeep').textContent = deepInspect ? 'ACTIVE' : 'STANDBY'; showToast(`DEEP_INSPECT ${deepInspect ? 'ON' : 'OFF'}`); });
$('#btnEndReport').addEventListener('click', openReport);
$('#closeReportBtn').addEventListener('click', () => location.reload());
$('#muteBtn').addEventListener('click', () => { muted = !muted; $('#muteBtn').textContent = `AUDIO: ${muted ? 'OFF' : 'ON'}`; });
$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

logTerm('Initializing monitoring...');
logTerm('Listening on ext_eth0...');
logTerm('OVERSEER ON-LINE — type "help" or click START');
renderTopology(); tickFrame();
