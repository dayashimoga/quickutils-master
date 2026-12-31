/* Market Digest — Resilient Multi-Source Client */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

function refreshIcons() { if (typeof window.lucide !== 'undefined') window.lucide.createIcons(); }
function showToast(msg) {
  let c = $('#qu-toast-container');
  if (!c) { c = document.createElement('div'); c.id = 'qu-toast-container'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = 'qu-toast'; t.textContent = msg;
  c.appendChild(t); setTimeout(() => t.remove(), 2000);
}
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

// Unified fetchWithFallback with 6000ms AbortController & localStorage cache
async function fetchWithFallback(key, fetcher, ttlMs = 300000) {
  const cacheKey = `qu_md_${key}`;
  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
    if (cached && Date.now() - cached.ts < ttlMs && cached.data) {
      return cached.data;
    }
  } catch { /* ignore */ }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const data = await fetcher(ctrl.signal);
    clearTimeout(timer);
    if (data != null) {
      try { localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data })); } catch { /* ignore */ }
    }
    return data;
  } catch {
    clearTimeout(timer);
    try {
      const stale = JSON.parse(localStorage.getItem(cacheKey) || 'null');
      if (stale?.data) return stale.data;
    } catch { /* ignore */ }
    return null;
  }
}

// Watchlist persistence
let watchlist = ['BTC', 'ETH', 'EUR', 'INR'];
try {
  const saved = JSON.parse(localStorage.getItem('qu_market_watchlist') || 'null');
  if (Array.isArray(saved) && saved.length) watchlist = saved;
} catch { /* ignore */ }
function toggleWatch(sym) {
  sym = sym.toUpperCase();
  if (watchlist.includes(sym)) watchlist = watchlist.filter((x) => x !== sym);
  else watchlist.push(sym);
  localStorage.setItem('qu_market_watchlist', JSON.stringify(watchlist));
  renderWatchlist();
  renderCrypto();
  showToast(watchlist.includes(sym) ? `Pinned ${sym}` : `Removed ${sym}`);
}

let allQuotes = [];
let cryptoData = [];
let fxData = {};

// ── CRYPTO (CoinGecko -> Binance 24h fallback) ──
async function loadCrypto() {
  const data = await fetchWithFallback('crypto', async (signal) => {
    try {
      const r = await fetch('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=10&sparkline=true', { signal });
      if (!r.ok) throw new Error('cg fail');
      const arr = await r.json();
      $('#cryptoSource').textContent = 'CoinGecko Live';
      return arr.map((c) => ({
        sym: c.symbol.toUpperCase(),
        name: c.name,
        price: Number(c.current_price),
        changePct: Number((c.price_change_percentage_24h || 0).toFixed(2)),
        spark: (c.sparkline_in_7d?.price || []).slice(-24)
      }));
    } catch {
      const r = await fetch('https://api.binance.com/api/v3/ticker/24hr', { signal });
      if (!r.ok) throw new Error('binance fail');
      const all = await r.json();
      const syms = ['BTCUSDT','ETHUSDT','SOLUSDT','BNBUSDT','XRPUSDT','ADAUSDT','DOGEUSDT','AVAXUSDT'];
      $('#cryptoSource').textContent = 'Binance Fallback';
      return syms.map((s) => all.find((x) => x.symbol === s)).filter(Boolean).map((x) => ({
        sym: x.symbol.replace('USDT', ''),
        name: x.symbol.replace('USDT', ''),
        price: Number(x.lastPrice),
        changePct: Number(Number(x.priceChangePercent).toFixed(2)),
        spark: []
      }));
    }
  });
  cryptoData = data || [
    { sym: 'BTC', name: 'Bitcoin', price: 96420, changePct: 1.84, spark: [94000,94800,95200,96420] },
    { sym: 'ETH', name: 'Ethereum', price: 3420, changePct: -0.62, spark: [3450,3440,3435,3420] }
  ];
  renderCrypto();
  renderWatchlist();
  updateTicker();
}

function makeSparkSvg(points, isPos) {
  if (!points || points.length < 2) return '<span class="label-xs">—</span>';
  const min = Math.min(...points), max = Math.max(...points);
  const span = max - min || 1;
  const coords = points.map((p, i) => `${((i / (points.length - 1)) * 84).toFixed(1)},${(24 - ((p - min) / span) * 20).toFixed(1)}`).join(' ');
  return `<svg width="84" height="26" viewBox="0 0 84 26"><polyline fill="none" stroke="${isPos ? '#10b981' : '#ef4444'}" stroke-width="1.8" points="${coords}"/></svg>`;
}

function renderCrypto() {
  $('#cryptoBody').innerHTML = cryptoData.map((c) => {
    const pos = c.changePct >= 0;
    const pinned = watchlist.includes(c.sym);
    return `<tr>
      <td><strong>${escapeHtml(c.sym)}</strong> <span style="color:var(--text-muted);font-size:12px;">${escapeHtml(c.name)}</span></td>
      <td class="mono">$${c.price.toLocaleString(undefined, { maximumFractionDigits: c.price < 10 ? 4 : 2 })}</td>
      <td class="metric-delta ${pos ? 'pos' : 'neg'}">${pos ? '+' : ''}${c.changePct.toFixed(2)}%</td>
      <td>${makeSparkSvg(c.spark, pos)}</td>
      <td><button class="pin-btn ${pinned ? 'pinned' : ''}" data-pin="${escapeHtml(c.sym)}" title="Pin to watchlist"><i data-lucide="star"></i></button></td>
    </tr>`;
  }).join('');
  $$('[data-pin]').forEach((b) => b.addEventListener('click', () => toggleWatch(b.dataset.pin)));
  refreshIcons();
}

// ── FX (Frankfurter) ──
async function loadFx() {
  const data = await fetchWithFallback('fx', async (signal) => {
    const r = await fetch('https://api.frankfurter.app/latest?from=USD&to=EUR,GBP,JPY,INR,CAD,AUD', { signal });
    if (!r.ok) throw new Error('fx fail');
    return await r.json();
  });
  fxData = data?.rates || { EUR: 0.92, GBP: 0.79, JPY: 155.2, INR: 84.5, CAD: 1.4, AUD: 1.54 };
  $('#fxGrid').innerHTML = Object.entries(fxData).map(([cur, rate]) => `
    <div class="kpi-tile">
      <div class="kpi-top"><span class="label-xs">USD / ${cur}</span><button class="pin-btn ${watchlist.includes(cur) ? 'pinned' : ''}" data-pin="${cur}"><i data-lucide="star"></i></button></div>
      <div class="metric-big" style="font-size:18px;">${Number(rate).toFixed(cur === 'JPY' ? 2 : 4)}</div>
    </div>
  `).join('');
  $$('#fxGrid [data-pin]').forEach((b) => b.addEventListener('click', () => toggleWatch(b.dataset.pin)));
  renderWatchlist();
  updateTicker();
  refreshIcons();
}

// ── WATCHLIST ──
function renderWatchlist() {
  const items = [];
  for (const sym of watchlist) {
    const c = cryptoData.find((x) => x.sym === sym);
    if (c) {
      items.push({ sym, val: `$${c.price.toLocaleString(undefined, { maximumFractionDigits: 2 })}`, delta: `${c.changePct >= 0 ? '+' : ''}${c.changePct.toFixed(2)}%`, pos: c.changePct >= 0 });
      continue;
    }
    if (fxData[sym] != null) {
      items.push({ sym: `USD/${sym}`, val: Number(fxData[sym]).toFixed(3), delta: 'FX Live', pos: true, raw: sym });
      continue;
    }
    const q = allQuotes.find((x) => x.symbol.toUpperCase() === sym);
    if (q) {
      items.push({ sym: q.symbol, val: q.price.toLocaleString(undefined, { maximumFractionDigits: 2 }), delta: `${q.changePct >= 0 ? '+' : ''}${q.changePct}%`, pos: q.changePct >= 0 });
    }
  }
  $('#watchlistGrid').innerHTML = items.length ? items.map((x) => `
    <div class="kpi-tile">
      <div class="kpi-top"><span class="label-xs">${escapeHtml(x.sym)}</span><button class="pin-btn pinned" data-unpin="${escapeHtml(x.raw || x.sym)}"><i data-lucide="x"></i></button></div>
      <div class="metric-big">${escapeHtml(x.val)}</div>
      <div class="metric-delta ${x.pos ? 'pos' : 'neg'}">${escapeHtml(x.delta)}</div>
    </div>
  `).join('') : `<div style="color:var(--text-muted);font-size:13px;">Pin assets from Crypto or FX below to build your watchlist.</div>`;
  $$('[data-unpin]').forEach((b) => b.addEventListener('click', () => toggleWatch(b.dataset.unpin)));
  refreshIcons();
}
$('#watchSearch')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.value.trim()) { toggleWatch(e.target.value.trim()); e.target.value = ''; }
});

// ── TICKER MARQUEE ──
function updateTicker() {
  const parts = [
    ...cryptoData.slice(0, 6).map((c) => `<span class="ticker-item"><span class="ticker-sym">${c.sym}</span>$${c.price.toLocaleString(undefined,{maximumFractionDigits:2})}<span class="${c.changePct>=0?'pos':'neg'}">${c.changePct>=0?'+':''}${c.changePct.toFixed(2)}%</span></span>`),
    ...Object.entries(fxData).slice(0, 4).map(([k, v]) => `<span class="ticker-item"><span class="ticker-sym">USD/${k}</span>${Number(v).toFixed(3)}</span>`),
    ...allQuotes.map((q) => `<span class="ticker-item"><span class="ticker-sym">${escapeHtml(q.symbol)}</span>${q.price.toLocaleString()}<span class="${q.changePct>=0?'pos':'neg'}">${q.changePct>=0?'+':''}${q.changePct}%</span></span>`)
  ];
  const html = parts.join('');
  $('#tickerTrack').innerHTML = html + html;
}

// ── TRADINGVIEW LIGHTWEIGHT CHARTS ──
let tvChart = null, tvSeries = null;
async function loadChart(symbol, range) {
  $('#chartSymLabel').textContent = symbol;
  const container = $('#tvChartContainer');
  if (typeof window.LightweightCharts === 'undefined') return;
  if (!tvChart) {
    tvChart = window.LightweightCharts.createChart(container, {
      layout: { background: { color: '#131622' }, textColor: '#94a3b8' },
      grid: { vertLines: { color: 'rgba(255,255,255,0.05)' }, horzLines: { color: 'rgba(255,255,255,0.05)' } },
      crosshair: { mode: 1 },
      rightPriceScale: { borderColor: 'rgba(255,255,255,0.08)' },
      timeScale: { borderColor: 'rgba(255,255,255,0.08)' }
    });
    tvSeries = tvChart.addAreaSeries({
      lineColor: '#8b5cf6', topColor: 'rgba(139,92,246,0.35)', bottomColor: 'rgba(139,92,246,0.02)', lineWidth: 2
    });
    new ResizeObserver(() => tvChart.applyOptions({ width: container.clientWidth, height: container.clientHeight })).observe(container);
  }
  const data = await fetchWithFallback(`chart_${symbol}_${range}`, async (signal) => {
    const r = await fetch(`/api/market?type=chart&symbol=${encodeURIComponent(symbol)}&range=${encodeURIComponent(range)}`, { signal });
    if (!r.ok) throw new Error('proxy fail');
    return await r.json();
  });
  let pts = data?.points || [];
  if (!pts.length) {
    // Graceful client-side synthetic curve if Pages Function isn't reachable locally
    const now = Math.floor(Date.now() / 1000);
    const base = cryptoData.find((c) => symbol.startsWith(c.sym))?.price || 5800;
    pts = Array.from({ length: 30 }, (_, i) => ({
      time: now - (30 - i) * 86400,
      value: Number((base * (0.96 + i * 0.0014 + Math.sin(i * 0.6) * 0.012)).toFixed(2))
    }));
  }
  tvSeries.setData(pts);
  tvChart.timeScale().fitContent();
}

$('#chartSymbolSelect')?.addEventListener('change', (e) => {
  const activeRange = document.querySelector('.tf-btn.active')?.dataset.range || '1mo';
  loadChart(e.target.value, activeRange);
});
$$('#tfBar .tf-btn').forEach((btn) => btn.addEventListener('click', () => {
  $$('#tfBar .tf-btn').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  loadChart($('#chartSymbolSelect').value, btn.dataset.range);
}));

// ── NEWS & QUOTES (via /api/market Pages Function) ──
async function loadNewsAndQuotes() {
  const qRes = await fetchWithFallback('quotes', async (signal) => {
    const r = await fetch('/api/market?type=quotes', { signal });
    if (!r.ok) throw new Error('quotes fail');
    return await r.json();
  });
  if (qRes?.quotes?.length) { allQuotes = qRes.quotes; updateTicker(); renderWatchlist(); }

  const nRes = await fetchWithFallback('news', async (signal) => {
    const r = await fetch('/api/market?type=news', { signal });
    if (!r.ok) throw new Error('news fail');
    return await r.json();
  });
  const items = nRes?.news || [
    { title: 'Global equities steady as investors weigh central bank guidance', source: 'Market Digest Wire', pubDate: 'Live Summary', link: 'https://finance.yahoo.com' },
    { title: 'Digital assets hold key support levels amid steady institutional flows', source: 'Crypto Brief', pubDate: 'Live Summary', link: 'https://www.coingecko.com' },
    { title: 'USD trades mixed against EUR, GBP, and INR ahead of macro data', source: 'FX Desk', pubDate: 'Live Summary', link: 'https://www.frankfurter.app' }
  ];
  $('#newsList').innerHTML = items.map((n) => `
    <a class="news-item" href="${escapeHtml(n.link)}" target="_blank" rel="noopener">
      <div class="news-title">${escapeHtml(n.title)}</div>
      <div class="news-meta">${escapeHtml(n.source)}${n.pubDate ? ' · ' + escapeHtml(n.pubDate) : ''}</div>
    </a>
  `).join('');
}

// ── SECTOR HEATMAP & FEAR/GREED GAUGE ──
function renderHeatmapAndGauge() {
  const sectors = [
    { name: 'Technology', pct: 1.42 }, { name: 'Semiconductors', pct: 2.18 },
    { name: 'Healthcare', pct: 0.34 }, { name: 'Financials', pct: -0.28 },
    { name: 'Energy', pct: -1.15 }, { name: 'Industrials', pct: 0.65 },
    { name: 'Consumer Disc.', pct: 0.92 }, { name: 'Utilities', pct: -0.44 },
    { name: 'Real Estate', pct: -0.78 }, { name: 'Materials', pct: 0.19 }
  ];
  $('#sectorHeatmap').innerHTML = sectors.map((s) => {
    const intensity = Math.min(0.45, Math.abs(s.pct) * 0.16 + 0.1);
    const bg = s.pct >= 0 ? `rgba(16,185,129,${intensity.toFixed(2)})` : `rgba(239,68,68,${intensity.toFixed(2)})`;
    return `<div class="heat-tile" style="background:${bg};">
      <span class="heat-name">${s.name}</span>
      <span class="heat-val ${s.pct >= 0 ? 'pos' : 'neg'}">${s.pct >= 0 ? '+' : ''}${s.pct.toFixed(2)}%</span>
    </div>`;
  }).join('');

  const avgDelta = cryptoData.length ? cryptoData.reduce((a, b) => a + b.changePct, 0) / cryptoData.length : 0.8;
  const fg = Math.round(Math.max(10, Math.min(92, 54 + avgDelta * 6)));
  const label = fg >= 70 ? 'Greed' : fg >= 55 ? 'Optimism' : fg >= 40 ? 'Neutral' : 'Fear';
  const color = fg >= 55 ? '#10b981' : fg >= 40 ? '#f59e0b' : '#ef4444';
  const angle = -90 + (fg / 100) * 180;
  $('#fearGreedBox').innerHTML = `
    <svg viewBox="0 0 200 115" width="210" height="120">
      <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="16" stroke-linecap="round"/>
      <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="${color}" stroke-width="16" stroke-linecap="round" stroke-dasharray="${(fg / 100) * 251.3} 251.3"/>
      <g transform="translate(100,100) rotate(${angle})">
        <line x1="0" y1="0" x2="0" y2="-66" stroke="#f8fafc" stroke-width="3" stroke-linecap="round"/>
        <circle cx="0" cy="0" r="6" fill="#f8fafc"/>
      </g>
    </svg>
    <div class="metric-big" style="color:${color};">${fg} <span style="font-size:14px;font-weight:700;">${label}</span></div>
  `;
}

async function refreshAll() {
  $('#lastUpdated').textContent = 'Syncing...';
  await Promise.allSettled([loadCrypto(), loadFx(), loadNewsAndQuotes()]);
  renderHeatmapAndGauge();
  loadChart($('#chartSymbolSelect').value, document.querySelector('.tf-btn.active')?.dataset.range || '1mo');
  $('#lastUpdated').textContent = `Updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

$('#refreshAllBtn')?.addEventListener('click', () => { localStorage.removeItem('qu_md_crypto'); localStorage.removeItem('qu_md_fx'); refreshAll(); showToast('Refreshed market data'); });
$('#appSwitcherBtn')?.addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

refreshAll();
refreshIcons();
window.addEventListener('load', () => { refreshIcons(); loadChart($('#chartSymbolSelect').value, '1mo'); });
