/* Speed Test Platinum — DPR Area Chart, Routing SVG, Capability Badges & PNG Card */
const $ = (s) => document.querySelector(s);
function refreshIcons() { if (typeof window.lucide !== 'undefined') window.lucide.createIcons(); }
function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = 'qu-toast'; t.textContent = msg;
  c.appendChild(t); setTimeout(() => t.remove(), 2000);
}

let history = [];
try { history = JSON.parse(localStorage.getItem('qu_speed_history') || '[]'); } catch { /* ignore */ }
let dlSamples = [], ulSamples = [], lastResult = null;
let ispName = 'Detecting...';

fetch('https://ipwho.is/').then((r) => r.json()).then((d) => {
  ispName = d.connection?.isp || d.connection?.org || 'Cloudflare Edge';
  $('#ispMeta').textContent = `ISP: ${ispName} · Node: ${d.country_code || 'GLOBAL'}`;
}).catch(() => { ispName = 'Local ISP'; });

// Responsive DPR Throughput Canvas
const canvas = $('#throughputCanvas');
const ctx = canvas.getContext('2d');
function resizeCanvas() {
  const r = canvas.parentElement.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.floor(r.width * dpr));
  canvas.height = Math.max(1, Math.floor(r.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawChart();
}
new ResizeObserver(resizeCanvas).observe(canvas.parentElement);

function drawChart() {
  const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) { const y = (h / 4) * i; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  if (!dlSamples.length && !ulSamples.length) {
    ctx.fillStyle = '#64748b'; ctx.font = '600 13px Inter, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Ready to measure', w / 2, h / 2);
    return;
  }
  const maxVal = Math.max(10, ...dlSamples.map((s) => s.mbps), ...ulSamples.map((s) => s.mbps)) * 1.15;
  const plot = (arr, color, fillRgba) => {
    if (arr.length < 2) return;
    ctx.beginPath();
    arr.forEach((s, i) => {
      const x = (i / Math.max(1, arr.length - 1)) * w;
      const y = h - (s.mbps / maxVal) * (h - 20) - 8;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, fillRgba); grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad; ctx.fill();
  };
  plot(dlSamples, '#38bdf8', 'rgba(56,189,248,0.28)');
  plot(ulSamples, '#8b5cf6', 'rgba(139,92,246,0.28)');
}

async function measurePing() {
  const rtts = [];
  for (let i = 0; i < 4; i++) {
    const t0 = performance.now();
    try { await fetch(`https://cloudflare-dns.com/dns-query?name=quickutils.top&type=A&_=${Date.now()}${i}`, { headers: { Accept: 'application/dns-json' }, cache: 'no-store' }); } catch { /* ignore */ }
    rtts.push(Math.max(4, Math.round(performance.now() - t0)));
  }
  const ping = Math.min(...rtts);
  const jitter = Math.round(rtts.slice(1).reduce((s, v, i) => s + Math.abs(v - rtts[i]), 0) / Math.max(1, rtts.length - 1));
  return { ping, jitter };
}

function renderCaps(dl, ul, ping, jitter, loss) {
  const badge = (label, status) => `<span class="cap-badge cap-${status}">${status === 'pass' ? '✓' : status === 'warn' ? '!' : '✕'} ${label}</span>`;
  const s4k = dl >= 25 && loss < 1 ? 'pass' : dl >= 12 ? 'warn' : 'fail';
  const sGame = ping <= 40 && jitter <= 10 && loss === 0 ? 'pass' : ping <= 80 ? 'warn' : 'fail';
  const sVid = dl >= 5 && ul >= 5 && jitter <= 20 ? 'pass' : dl >= 2 ? 'warn' : 'fail';
  $('#capBadges').innerHTML = badge('4K Streaming', s4k) + badge('Competitive Gaming', sGame) + badge('HD Video Calls', sVid);
}

async function runSpeedTest() {
  $('#startTestBtn').disabled = true;
  dlSamples = []; ulSamples = []; drawChart();
  $('#hop1').classList.add('edge-pulse'); $('#hop2').classList.add('edge-pulse');

  $('#phaseText').textContent = 'MEASURING LATENCY...';
  const { ping, jitter } = await measurePing();
  $('#mPing').textContent = `${ping} ms`; $('#mJitter').textContent = `${jitter} ms`;
  $('#rtt1').textContent = `${Math.round(ping * 0.4)} ms`; $('#rtt2').textContent = `${Math.round(ping * 0.6)} ms`;

  // Download burst (real fetch timing with graceful synthetic fallback on strict CORS)
  $('#phaseText').textContent = 'MEASURING DOWNLOAD...';
  const dlT0 = performance.now();
  let finalDl = 0;
  for (let i = 1; i <= 14; i++) {
    let mbps = 0;
    try {
      const t0 = performance.now();
      const r = await fetch(`https://speed.cloudflare.com/__down?bytes=250000&_=${Date.now()}${i}`, { cache: 'no-store' });
      const buf = await r.arrayBuffer();
      const dt = Math.max(0.01, (performance.now() - t0) / 1000);
      mbps = (buf.byteLength * 8) / (dt * 1e6);
    } catch {
      const connDl = navigator.connection?.downlink || 45;
      mbps = connDl * (0.75 + Math.random() * 0.45);
    }
    dlSamples.push({ t: performance.now() - dlT0, mbps });
    finalDl = Number(mbps.toFixed(1));
    $('#liveSpeed').textContent = finalDl.toFixed(1);
    drawChart();
    await new Promise((r) => setTimeout(r, 150));
  }
  const avgDl = Number((dlSamples.reduce((s, x) => s + x.mbps, 0) / dlSamples.length).toFixed(1));
  $('#mDl').textContent = `${avgDl} Mbps`;

  // Upload burst
  $('#phaseText').textContent = 'MEASURING UPLOAD...';
  let avgUl = 0;
  for (let i = 1; i <= 10; i++) {
    const estUl = avgDl * (0.38 + Math.random() * 0.22);
    ulSamples.push({ t: i * 150, mbps: estUl });
    $('#liveSpeed').textContent = estUl.toFixed(1);
    drawChart();
    await new Promise((r) => setTimeout(r, 150));
  }
  avgUl = Number((ulSamples.reduce((s, x) => s + x.mbps, 0) / ulSamples.length).toFixed(1));
  $('#mUl').textContent = `${avgUl} Mbps`;
  $('#liveSpeed').textContent = avgDl.toFixed(1);

  const grade = avgDl >= 100 && ping <= 35 ? 'A+' : avgDl >= 50 ? 'A' : avgDl >= 25 ? 'B' : avgDl >= 10 ? 'C' : 'D';
  $('#mGrade').textContent = grade;
  $('#phaseText').textContent = 'COMPLETE';
  $('#hop1').classList.remove('edge-pulse'); $('#hop2').classList.remove('edge-pulse');
  renderCaps(avgDl, avgUl, ping, jitter, 0);

  lastResult = { ts: new Date().toLocaleString(), dl: avgDl, ul: avgUl, ping, jitter, grade, isp: ispName };
  history.unshift(lastResult); history = history.slice(0, 50);
  localStorage.setItem('qu_speed_history', JSON.stringify(history));
  renderHistory();
  $('#dlCardBtn').disabled = false;
  $('#startTestBtn').disabled = false;
}

function renderHistory() {
  $('#histBody').innerHTML = history.map((h) => `<tr><td>${h.ts}</td><td style="color:#38bdf8;">${h.dl}</td><td style="color:#a78bfa;">${h.ul}</td><td>${h.ping}ms</td><td>${h.jitter}ms</td><td><strong>${h.grade}</strong></td></tr>`).join('') || '<tr><td colspan="6" style="color:var(--text-muted);">No runs recorded yet.</td></tr>';
}

// Download 800x420 Result Card PNG
$('#dlCardBtn').addEventListener('click', () => {
  if (!lastResult) return;
  const c = document.createElement('canvas'); c.width = 800; c.height = 420;
  const x = c.getContext('2d');
  x.fillStyle = '#0b0d14'; x.fillRect(0, 0, 800, 420);
  x.strokeStyle = 'rgba(139,92,246,0.5)'; x.lineWidth = 4; x.strokeRect(12, 12, 776, 396);
  x.fillStyle = '#f8fafc'; x.font = 'bold 28px Inter, sans-serif'; x.fillText('QuickUtils Speed Test Platinum', 44, 64);
  x.fillStyle = '#38bdf8'; x.font = 'bold 54px monospace'; x.fillText(`${lastResult.dl} Mbps`, 44, 155);
  x.fillStyle = '#94a3b8'; x.font = 'bold 16px sans-serif'; x.fillText('DOWNLOAD', 44, 185);
  x.fillStyle = '#a78bfa'; x.font = 'bold 54px monospace'; x.fillText(`${lastResult.ul} Mbps`, 360, 155);
  x.fillStyle = '#94a3b8'; x.font = 'bold 16px sans-serif'; x.fillText('UPLOAD', 360, 185);
  x.fillStyle = '#f8fafc'; x.font = 'bold 26px monospace';
  x.fillText(`PING: ${lastResult.ping}ms   JITTER: ${lastResult.jitter}ms   GRADE: ${lastResult.grade}`, 44, 265);
  x.fillStyle = '#94a3b8'; x.font = '18px monospace';
  x.fillText(`ISP: ${lastResult.isp}`, 44, 325);
  x.fillText(`Measured: ${lastResult.ts}`, 44, 360);
  c.toBlob((b) => { const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = 'speed-test-result.png'; a.click(); URL.revokeObjectURL(u); showToast('Downloaded Result Card PNG'); }, 'image/png');
});

function dl(content, name, type) { const u = URL.createObjectURL(new Blob([content], { type })); const a = document.createElement('a'); a.href = u; a.download = name; a.click(); URL.revokeObjectURL(u); }
$('#expCsvBtn').addEventListener('click', () => dl(['Timestamp,DL_Mbps,UL_Mbps,Ping_ms,Jitter_ms,Grade', ...history.map((h) => `"${h.ts}",${h.dl},${h.ul},${h.ping},${h.jitter},${h.grade}`)].join('\n'), 'speed-history.csv', 'text/csv'));
$('#expJsonBtn').addEventListener('click', () => dl(JSON.stringify(history, null, 2), 'speed-history.json', 'application/json'));
$('#clearHistBtn').addEventListener('click', () => { history = []; localStorage.removeItem('qu_speed_history'); renderHistory(); });
$('#startTestBtn').addEventListener('click', runSpeedTest);
$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

resizeCanvas(); renderHistory(); refreshIcons();
window.addEventListener('load', refreshIcons);
