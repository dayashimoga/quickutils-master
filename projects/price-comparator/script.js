/* Smart Price & AI Product Comparator — Live Deep-Links, AI Copilot, TCO Calculator & Spec Matrix */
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
function fmtInr(n) { return '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN'); }

const SHOPPING_STORES = [
  { name: 'Amazon India', tag: 'Prime · Bank Offers', build: (q) => `https://www.amazon.in/s?k=${encodeURIComponent(q)}` },
  { name: 'Flipkart', tag: 'Open-Box · Exchange', build: (q) => `https://www.flipkart.com/search?q=${encodeURIComponent(q)}` },
  { name: 'Croma', tag: 'Tata · Store Pickup', build: (q) => `https://www.croma.com/searchB?q=${encodeURIComponent(q)}` },
  { name: 'Reliance Digital', tag: 'Electronics · EMI', build: (q) => `https://www.reliancedigital.in/search?q=${encodeURIComponent(q)}` },
  { name: 'Vijay Sales', tag: 'Instant Card Offers', build: (q) => `https://www.vijaysales.com/search/${encodeURIComponent(q)}` },
  { name: 'Tata CLiQ', tag: 'Verified Brands', build: (q) => `https://www.tatacliq.com/search/?searchCategory=all&text=${encodeURIComponent(q)}` },
  { name: 'JioMart', tag: 'Electronics & Daily', build: (q) => `https://www.jiomart.com/search/${encodeURIComponent(q)}` },
  { name: 'Blinkit', tag: '10–20 min Quick', build: (q) => `https://blinkit.com/s/?q=${encodeURIComponent(q)}` },
  { name: 'Zepto', tag: 'Quick Commerce', build: (q) => `https://www.zeptonow.com/search?query=${encodeURIComponent(q)}` },
  { name: 'Myntra', tag: 'Lifestyle & Audio', build: (q) => `https://www.myntra.com/${encodeURIComponent(q.toLowerCase().replace(/\s+/g, '-'))}` }
];

const COMPARATOR_SITES = [
  { name: 'BuyHatke', tag: 'Price Graph & Coupons', build: (q) => `https://compare.buyhatke.com/search?q=${encodeURIComponent(q)}` },
  { name: 'PriceHistoryApp', tag: 'Historical Low Tracker', build: (q) => `https://pricehistoryapp.com/search?q=${encodeURIComponent(q)}` },
  { name: 'Smartprix', tag: 'Spec-by-Spec Compare', build: (q) => `https://www.smartprix.com/products/?q=${encodeURIComponent(q)}` },
  { name: '91mobiles', tag: 'India Price & Benchmarks', build: (q) => `https://www.91mobiles.com/search_page.php?q=${encodeURIComponent(q)}` },
  { name: 'GSMArena', tag: 'Lab Battery & Camera Tests', build: (q) => `https://www.gsmarena.com/res.php3?sSearch=${encodeURIComponent(q)}` }
];

let catalog = [];
let watchlist = [];
try { watchlist = JSON.parse(localStorage.getItem('qu_price_watchlist') || '[]'); } catch { /* ignore */ }
function saveWatchlist() { localStorage.setItem('qu_price_watchlist', JSON.stringify(watchlist)); }

// Extract readable product name if user pastes an Amazon/Flipkart URL
function normalizeQuery(raw) {
  let q = String(raw || '').trim();
  if (/^https?:\/\//i.test(q)) {
    try {
      const u = new URL(q);
      const segs = u.pathname.split('/').filter((s) => s && s.length > 4 && !/^(dp|gp|p|product|itm|s)$/i.test(s));
      if (segs[0]) q = decodeURIComponent(segs[0]).replace(/[-_]+/g, ' ');
    } catch { /* keep raw */ }
  }
  return q || 'Apple iPhone 16 Pro 256GB';
}

function findCatalogMatch(q) {
  const low = q.toLowerCase();
  return catalog.find((p) => p.name.toLowerCase().includes(low) || low.includes(p.id.replace(/-/g, ' ')) || low.split(/\s+/).filter((w) => w.length > 2).every((w) => p.name.toLowerCase().includes(w)))
    || catalog.find((p) => p.name.toLowerCase().split(/\s+/).some((w) => w.length > 3 && low.includes(w)));
}

function renderStoreLinks(query) {
  $('#activeQueryTag').textContent = `Query: "${query}"`;
  $('#shoppingStoresGrid').innerHTML = SHOPPING_STORES.map((s) => `
    <a class="store-card" href="${s.build(query)}" target="_blank" rel="sponsored noopener noreferrer">
      <div class="store-name"><span>${s.name}</span><i data-lucide="external-link" style="width:13px;height:13px;color:var(--accent);"></i></div>
      <div class="store-tag">${s.tag}</div>
    </a>`).join('');
  $('#comparatorStoresGrid').innerHTML = COMPARATOR_SITES.map((s) => `
    <a class="store-card" href="${s.build(query)}" target="_blank" rel="noopener noreferrer">
      <div class="store-name"><span>${s.name}</span><i data-lucide="arrow-up-right" style="width:13px;height:13px;color:var(--cyan);"></i></div>
      <div class="store-tag">${s.tag}</div>
    </a>`).join('');
  refreshIcons();
}

function renderAlternatives(match) {
  const list = match && match.alternatives
    ? match.alternatives.map((id) => catalog.find((p) => p.id === id)).filter(Boolean)
    : catalog.slice(0, 3);
  $('#alternativesGrid').innerHTML = list.map((p) => `
    <div class="spec-card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.4rem;">
        <div><strong style="font-size:0.92rem;">${esc(p.name)}</strong><div style="font-size:0.74rem;color:var(--text-muted);">${p.category}</div></div>
        <span class="mono" style="font-size:0.84rem;color:#34d399;font-weight:700;">~${fmtInr(p.typicalStreetInr)}</span>
      </div>
      <div style="font-size:0.8rem;color:var(--text-muted);line-height:1.45;">${esc(p.verdict)}</div>
      <div class="score-row"><span style="width:52px;">Value</span><div class="score-bar"><div class="score-fill" style="width:${p.scores.value}%;background:#10b981;"></div></div><span class="mono">${p.scores.value}</span></div>
      <div style="display:flex;gap:0.4rem;margin-top:0.25rem;">
        <button class="btn btn-sm" data-pick="${esc(p.name)}" style="flex:1;">Inspect</button>
        <a class="btn btn-sm" href="${SHOPPING_STORES[0].build(p.name)}" target="_blank" rel="sponsored noopener noreferrer">Amazon</a>
        <a class="btn btn-sm" href="${SHOPPING_STORES[1].build(p.name)}" target="_blank" rel="sponsored noopener noreferrer">Flipkart</a>
      </div>
    </div>`).join('');
  $$('[data-pick]').forEach((b) => b.addEventListener('click', () => { $('#productQuery').value = b.dataset.pick; runSearch(); }));
}

async function runAiCopilot(query, match) {
  const area = $('#aiVerdictArea');
  area.innerHTML = `<div style="color:var(--text-muted);font-size:0.84rem;">Analyzing "${esc(query)}"...</div>`;

  // Try /api/ai-compare Pages Function (Workers AI / BYOK Gemini / Smart Heuristic)
  let advice = null;
  let sourceLabel = 'Catalog Expert';
  try {
    const res = await fetch('/api/ai-compare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query,
        priority: $('#prioritySelect').value,
        geminiKey: sessionStorage.getItem('qu_byok_gemini') || ''
      })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.advice) { advice = data.advice; sourceLabel = data.source; }
    }
  } catch { /* local static fallback */ }

  if (match && (!advice || sourceLabel === 'smart-heuristic')) {
    advice = {
      verdict: `Typical Street: ${fmtInr(match.typicalStreetInr)} (MRP ${fmtInr(match.msrpInr)})`,
      summary: match.verdict,
      latestFeatures: match.highlights,
      watchOuts: match.tradeoffs,
      alternatives: (match.alternatives || []).map((id) => {
        const a = catalog.find((x) => x.id === id);
        return a ? { name: a.name, reason: `~${fmtInr(a.typicalStreetInr)} · Value Score ${a.scores.value}/100` } : null;
      }).filter(Boolean)
    };
    sourceLabel = 'Curated Spec Intelligence';
  } else if (!advice) {
    advice = {
      verdict: 'Verify Bank + Exchange Offers',
      summary: `Compare "${query}" across Amazon, Flipkart, Croma & Reliance Digital below, then check 90-day price history on BuyHatke/PriceHistoryApp before checkout.`,
      latestFeatures: ['Check latest model generation & official Indian warranty', 'Compare storage tier pricing — base tiers often get deeper bank discounts'],
      watchOuts: ['Factor in No-Cost EMI processing fee + 18% GST in the True Price tab', 'Avoid inflated pre-sale MRP illusions'],
      alternatives: [{ name: 'Previous-Gen Model', reason: 'Often 20–30% cheaper with nearly identical everyday performance' }]
    };
  }

  area.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.75rem;">
      <span class="verdict-pill">${esc(advice.verdict)}</span>
      <span class="mono" style="font-size:0.7rem;color:var(--text-muted);">Engine: ${esc(sourceLabel)}</span>
    </div>
    <p style="font-size:0.9rem;margin-bottom:0.85rem;line-height:1.55;">${esc(advice.summary)}</p>
    <div class="ai-grid">
      <div class="ai-box"><h3>Latest Features &amp; Strengths</h3><ul>${(advice.latestFeatures || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <div class="ai-box"><h3>Watch-Outs &amp; Trade-Offs</h3><ul>${(advice.watchOuts || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <div class="ai-box"><h3>Recommended Alternatives</h3><ul>${(advice.alternatives || []).map((a) => `<li><strong>${esc(a.name)}</strong> — ${esc(a.reason)}</li>`).join('')}</ul></div>
    </div>`;
}

// ── TRUE EFFECTIVE PRICE (TCO) CALCULATOR ──
const tcoOffers = [
  { store: 'Amazon India', price: 119900, bank: 5000, coupon: 0, exchange: 0, emiFee: 199, delivery: 0, warranty: 0 },
  { store: 'Flipkart', price: 118999, bank: 4000, coupon: 500, exchange: 0, emiFee: 299, delivery: 99, warranty: 0 },
  { store: 'Croma / Brand Store', price: 121900, bank: 6000, coupon: 1000, exchange: 0, emiFee: 0, delivery: 0, warranty: 0 }
];
function calcTco(o) {
  return Math.max(0, (Number(o.price) || 0) - (Number(o.bank) || 0) - (Number(o.coupon) || 0) - (Number(o.exchange) || 0) + (Number(o.emiFee) || 0) * 1.18 + (Number(o.delivery) || 0) + (Number(o.warranty) || 0));
}
function renderTco() {
  const totals = tcoOffers.map(calcTco);
  const minT = Math.min(...totals);
  $('#tcoGrid').innerHTML = tcoOffers.map((o, i) => {
    const tot = totals[i];
    const win = tot === minT;
    return `<div class="tco-col ${win ? 'winner' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.4rem;">
        <input type="text" data-ti="${i}" data-tk="store" value="${esc(o.store)}" style="font-weight:700;max-width:170px;">
        ${win ? '<span class="verdict-pill" style="font-size:0.68rem;padding:2px 8px;">Best Real Price</span>' : ''}
      </div>
      <label>Listed Price (₹)</label><input type="number" data-ti="${i}" data-tk="price" value="${o.price}">
      <label>Bank / Card Instant Discount (₹)</label><input type="number" data-ti="${i}" data-tk="bank" value="${o.bank}">
      <label>Coupon / Cashback (₹)</label><input type="number" data-ti="${i}" data-tk="coupon" value="${o.coupon}">
      <label>Exchange Bonus (₹)</label><input type="number" data-ti="${i}" data-tk="exchange" value="${o.exchange}">
      <label>EMI Fee (auto +18% GST) (₹)</label><input type="number" data-ti="${i}" data-tk="emiFee" value="${o.emiFee}">
      <label>Delivery + Extended Warranty (₹)</label><input type="number" data-ti="${i}" data-tk="delivery" value="${o.delivery}">
      <div class="tco-total">
        <span style="font-size:0.78rem;color:var(--text-muted);">True Effective Cost</span>
        <span class="mono" style="font-size:1.2rem;font-weight:800;color:${win ? '#34d399' : '#f8fafc'};">${fmtInr(tot)}</span>
      </div>
    </div>`;
  }).join('');
  $$('[data-ti]').forEach((inp) => inp.addEventListener('change', () => {
    const i = parseInt(inp.dataset.ti, 10), k = inp.dataset.tk;
    tcoOffers[i][k] = k === 'store' ? inp.value : parseFloat(inp.value) || 0;
    renderTco();
  }));
}

// ── SPEC MATRIX ──
let matrixIds = ['iphone-16-pro', 'samsung-s24-ultra', 'oneplus-13'];
function renderSpecMatrix() {
  if (!catalog.length) return;
  $('#matrixPickers').innerHTML = matrixIds.map((id, idx) => `
    <select data-msel="${idx}" style="background:var(--bg-input);border:1px solid var(--border);color:var(--text-primary);border-radius:7px;padding:0.28rem 0.5rem;font-size:0.76rem;">
      ${catalog.map((p) => `<option value="${p.id}" ${p.id === id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
    </select>`).join('');
  $$('[data-msel]').forEach((sel) => sel.addEventListener('change', () => { matrixIds[parseInt(sel.dataset.msel, 10)] = sel.value; renderSpecMatrix(); }));

  $('#specMatrixGrid').innerHTML = matrixIds.map((id) => {
    const p = catalog.find((x) => x.id === id) || catalog[0];
    return `<div class="spec-card">
      <strong>${esc(p.name)}</strong>
      <div class="mono" style="color:#34d399;font-size:0.9rem;font-weight:700;">Typical: ${fmtInr(p.typicalStreetInr)} <span style="color:var(--text-muted);font-size:0.74rem;text-decoration:line-through;">${fmtInr(p.msrpInr)}</span></div>
      ${Object.entries(p.scores).map(([k, v]) => `<div class="score-row"><span style="width:76px;text-transform:capitalize;">${k}</span><div class="score-bar"><div class="score-fill" style="width:${v}%;"></div></div><span class="mono">${v}</span></div>`).join('')}
      <ul style="padding-left:1rem;font-size:0.78rem;color:var(--text-muted);line-height:1.5;margin-top:0.25rem;">${p.highlights.slice(0, 3).map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
    </div>`;
  }).join('');
}

// ── WATCHLIST ──
function renderWatchlist() {
  const el = $('#watchlistArea');
  if (!watchlist.length) { el.innerHTML = '<div style="color:var(--text-muted);font-size:0.86rem;">No products saved yet. Click "Watch" in the search bar to pin products &amp; target prices.</div>'; return; }
  el.innerHTML = `<div class="matrix-grid">${watchlist.map((w, i) => `
    <div class="spec-card">
      <strong>${esc(w.query)}</strong>
      <div class="mono" style="font-size:0.8rem;color:#34d399;">Target: ${w.target ? fmtInr(w.target) : 'Any drop'}</div>
      <div style="display:flex;gap:0.4rem;">
        <button class="btn btn-sm" data-wopen="${esc(w.query)}" style="flex:1;">Open Links</button>
        <button class="btn btn-sm" data-wdel="${i}">Remove</button>
      </div>
    </div>`).join('')}</div>`;
  $$('[data-wopen]').forEach((b) => b.addEventListener('click', () => { $('#productQuery').value = b.dataset.wopen; switchTab('hub'); runSearch(); }));
  $$('[data-wdel]').forEach((b) => b.addEventListener('click', () => { watchlist.splice(parseInt(b.dataset.wdel, 10), 1); saveWatchlist(); renderWatchlist(); }));
}

function runSearch() {
  const q = normalizeQuery($('#productQuery').value);
  $('#productQuery').value = q;
  const match = findCatalogMatch(q);
  renderStoreLinks(q);
  renderAlternatives(match);
  runAiCopilot(q, match);
}

function switchTab(id) {
  $$('#mainTabs .btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === id));
  $$('.tab-view').forEach((v) => v.classList.toggle('hidden', v.id !== `tab-${id}`));
}
$$('#mainTabs .btn').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));

$('#searchBtn').addEventListener('click', runSearch);
$('#productQuery').addEventListener('keydown', (e) => { if (e.key === 'Enter') runSearch(); });
$('#prioritySelect').addEventListener('change', runSearch);
$('#byokBtn').addEventListener('click', () => {
  const key = prompt('Optional: Paste your Google Gemini API key (kept in sessionStorage only, never saved to disk):', sessionStorage.getItem('qu_byok_gemini') || '');
  if (key != null) { sessionStorage.setItem('qu_byok_gemini', key.trim()); showToast(key.trim() ? 'Gemini BYOK enabled for session' : 'Cleared BYOK key'); runSearch(); }
});
$('#pinWatchBtn').addEventListener('click', () => {
  const q = normalizeQuery($('#productQuery').value);
  const t = prompt(`Target price (₹) for "${q}" (optional):`, '');
  watchlist.unshift({ query: q, target: parseFloat(t) || 0, addedAt: new Date().toISOString() });
  saveWatchlist(); renderWatchlist(); showToast(`Saved "${q}" to Watchlist`);
});
$('#exportWatchBtn').addEventListener('click', () => {
  const u = URL.createObjectURL(new Blob([JSON.stringify(watchlist, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = u; a.download = 'price-watchlist.json'; a.click(); URL.revokeObjectURL(u);
});
$('#appSwitcherBtn').addEventListener('click', (e) => { e.stopPropagation(); $('#appSwitcherMenu').classList.toggle('hidden'); });
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

// Boot
fetch('./data/products.json').then((r) => r.json()).then((d) => {
  catalog = d;
  $('#quickChips').innerHTML = catalog.slice(0, 6).map((p) => `<button class="q-chip" data-q="${esc(p.name)}">${esc(p.name)}</button>`).join('');
  $$('.q-chip').forEach((c) => c.addEventListener('click', () => { $('#productQuery').value = c.dataset.q; runSearch(); }));
  renderTco(); renderSpecMatrix(); renderWatchlist(); runSearch();
}).catch(() => { renderTco(); renderWatchlist(); runSearch(); });
refreshIcons();
window.addEventListener('load', refreshIcons);
