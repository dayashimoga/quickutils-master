/* IP Lookup v2 — Resilient Multi-Provider Geolocation, Dark Matter Map, DNS/CIDR/Bulk */
import { validateIpv4, validateIpv6, parseCidrRange, ipToInt, intToIp, reverseDns } from './ip-lookup-utils.js';

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
const HISTORY_KEY = 'qu_ip_history';

let currentResult = null;
let map = null;
let marker = null;
let circle = null;
let dnsRecords = [];
let dnsSort = { key: 'type', asc: true };
let bulkResults = [];

function icons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
}
function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  $('#toastStack').appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

// App Switcher Dropdown
$('#switcherBtn').addEventListener('click', e => {
  e.stopPropagation();
  const menu = $('#switcherMenu');
  menu.classList.toggle('hidden');
  $('#switcherBtn').setAttribute('aria-expanded', String(!menu.classList.contains('hidden')));
});
document.addEventListener('click', () => { $('#switcherMenu').classList.add('hidden'); });

// Tabs
$$('.qu-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    $$('.qu-tab').forEach(t => t.classList.toggle('active', t === tab));
    $$('.tab-pane').forEach(p => p.classList.toggle('active', p.id === `tab-${tab.dataset.tab}`));
    if (tab.dataset.tab === 'overview' && map) setTimeout(() => map.invalidateSize(), 120);
  });
});

// ── Normalized Multi-Provider Geolocation Fallback Chain ──
function toFiniteCoord(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function normalizeProvider(source, raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (source === 'ippriv') {
    const ip = raw.ip || raw.query;
    if (!ip) return null;
    return {
      ip,
      version: validateIpv6(ip) ? 'IPv6' : 'IPv4',
      city: raw.city || 'Unknown',
      region: raw.region || raw.regionName || '',
      country: raw.country_name || raw.country || 'Unknown',
      countryCode: (raw.country_code || raw.countryCode || '').toUpperCase(),
      lat: toFiniteCoord(raw.latitude ?? raw.lat),
      lon: toFiniteCoord(raw.longitude ?? raw.lon ?? raw.lng),
      isp: raw.isp || raw.org || '—',
      asn: raw.asn || '—',
      org: raw.org || raw.isp || '—',
      timezone: typeof raw.timezone === 'object' ? (raw.timezone?.id || '—') : (raw.timezone || '—'),
      security: {
        vpn: Boolean(raw.security?.vpn || raw.vpn),
        proxy: Boolean(raw.security?.proxy || raw.proxy),
        tor: Boolean(raw.security?.tor || raw.tor),
        hosting: Boolean(raw.security?.hosting || raw.hosting),
      },
      provider: 'ippriv.com',
    };
  }
  if (source === 'freeipapi') {
    const ip = raw.ipAddress;
    if (!ip) return null;
    return {
      ip,
      version: raw.ipVersion === 6 || validateIpv6(ip) ? 'IPv6' : 'IPv4',
      city: raw.cityName || 'Unknown',
      region: raw.regionName || '',
      country: raw.countryName || 'Unknown',
      countryCode: (raw.countryCode || '').toUpperCase(),
      lat: toFiniteCoord(raw.latitude),
      lon: toFiniteCoord(raw.longitude),
      isp: raw.asnOrganization || '—',
      asn: raw.asn ? `AS${String(raw.asn).replace(/^AS/i, '')}` : '—',
      org: raw.asnOrganization || '—',
      timezone: Array.isArray(raw.timeZones) ? (raw.timeZones[0] || '—') : (raw.timeZone || '—'),
      security: {
        vpn: Boolean(raw.isVpn),
        proxy: Boolean(raw.isProxy),
        tor: Boolean(raw.isTor),
        hosting: Boolean(raw.isHosting),
      },
      provider: 'freeipapi.com',
    };
  }
  if (source === 'ipwhois') {
    if (raw.success === false || !raw.ip) return null;
    return {
      ip: raw.ip,
      version: raw.type || (validateIpv6(raw.ip) ? 'IPv6' : 'IPv4'),
      city: raw.city || 'Unknown',
      region: raw.region || '',
      country: raw.country || 'Unknown',
      countryCode: (raw.country_code || '').toUpperCase(),
      lat: toFiniteCoord(raw.latitude),
      lon: toFiniteCoord(raw.longitude),
      isp: raw.connection?.isp || '—',
      asn: raw.connection?.asn ? `AS${raw.connection.asn}` : '—',
      org: raw.connection?.org || raw.connection?.isp || '—',
      timezone: raw.timezone?.id || '—',
      security: {
        vpn: Boolean(raw.security?.vpn),
        proxy: Boolean(raw.security?.proxy),
        tor: Boolean(raw.security?.tor),
        hosting: Boolean(raw.security?.hosting),
      },
      provider: 'ipwho.is',
    };
  }
  return null;
}

async function fetchJsonWithTimeout(url, ms = 6000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

async function lookupIp(rawIp = '') {
  const ip = String(rawIp || '').trim();
  const providers = [
    { name: 'ippriv', url: ip ? `https://api.ippriv.com/api/geo/${encodeURIComponent(ip)}` : 'https://api.ippriv.com/api/geo/' },
    { name: 'freeipapi', url: ip ? `https://free.freeipapi.com/api/v1/json/${encodeURIComponent(ip)}` : 'https://free.freeipapi.com/api/v1/json' },
    { name: 'ipwhois', url: ip ? `https://ipwho.is/${encodeURIComponent(ip)}` : 'https://ipwho.is/' },
  ];

  let lastErr = null;
  for (const p of providers) {
    try {
      const json = await fetchJsonWithTimeout(p.url);
      const norm = normalizeProvider(p.name, json);
      if (norm) return norm;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('All geolocation providers failed.');
}

// ── Strict Coordinate Validation + CartoDB Dark Matter Leaflet Map ──
function updateMap(lat, lon, label) {
  const mapEl = $('#mapFrame');
  const fallback = $('#mapFallback');
  const valid = Number.isFinite(Number(lat)) && Number.isFinite(Number(lon))
    && Math.abs(Number(lat)) <= 90 && Math.abs(Number(lon)) <= 180;

  if (!valid || typeof window.L === 'undefined') {
    mapEl.classList.add('hidden');
    fallback.classList.remove('hidden');
    $('#mapCoordsBadge').textContent = 'Coordinates unavailable';
    return;
  }

  const latNum = Number(lat);
  const lonNum = Number(lon);
  mapEl.classList.remove('hidden');
  fallback.classList.add('hidden');
  $('#mapCoordsBadge').textContent = `${latNum.toFixed(4)}, ${lonNum.toFixed(4)} · Approximate radius`;

  if (!map) {
    map = window.L.map('mapFrame', { zoomControl: true }).setView([latNum, lonNum], 10);
    window.L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 19,
    }).addTo(map);
  } else {
    map.flyTo([latNum, lonNum], 11, { duration: 1.1 });
  }

  const icon = window.L.divIcon({
    className: '',
    html: '<div class="pulse-marker"></div>',
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });

  if (marker) map.removeLayer(marker);
  if (circle) map.removeLayer(circle);
  marker = window.L.marker([latNum, lonNum], { icon }).addTo(map).bindPopup(label || `${latNum}, ${lonNum}`);
  circle = window.L.circle([latNum, lonNum], {
    radius: 6500,
    color: '#8b5cf6',
    fillColor: '#8b5cf6',
    fillOpacity: 0.14,
    weight: 1.5,
  }).addTo(map);
}

// ── Render IP Result ──
function renderResult(res) {
  currentResult = res;
  $('#errorMsg').classList.add('hidden');
  $('#resLocation').textContent = res.city || 'Unknown';
  $('#resRegion').textContent = res.region || '—';
  $('#resCountry').textContent = `${res.country}${res.countryCode ? ` (${res.countryCode})` : ''}`;
  const flag = $('#countryFlag');
  if (res.countryCode && /^[A-Z]{2}$/.test(res.countryCode)) {
    flag.src = `https://flagcdn.com/w40/${res.countryCode.toLowerCase()}.png`;
    flag.style.display = 'block';
  } else {
    flag.style.display = 'none';
  }

  $('#resTimezone').textContent = res.timezone || '—';
  const hasCoords = Number.isFinite(res.lat) && Number.isFinite(res.lon);
  $('#resCoords').textContent = hasCoords ? `${res.lat.toFixed(4)}, ${res.lon.toFixed(4)}` : 'Unavailable';

  $('#resIp').textContent = res.ip;
  $('#resProvider').textContent = `Source: ${res.provider}`;
  $('#resVersion').textContent = res.version;
  $('#resIsp').textContent = res.isp || '—';
  $('#resAsn').textContent = res.asn || '—';
  $('#resOrg').textContent = res.org || '—';
  $('#resPtr').textContent = validateIpv4(res.ip) ? reverseDns(res.ip) : 'IPv6 PTR';

  const secEntries = [
    ['VPN', res.security.vpn],
    ['Proxy', res.security.proxy],
    ['Tor', res.security.tor],
    ['Hosting', res.security.hosting],
  ];
  $('#securityBadges').innerHTML = secEntries.map(([name, flagOn]) =>
    `<div class="sec-badge ${flagOn ? 'risk' : 'safe'}"><span>${name}</span><strong>${flagOn ? 'Detected' : 'Clear'}</strong></div>`
  ).join('');

  updateMap(res.lat, res.lon, `${res.ip} · ${res.city}`);
  saveHistory(res.ip);
}

// ── History (Last 15) ──
function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; }
}
function saveHistory(ip) {
  if (!ip) return;
  const list = loadHistory().filter(x => x !== ip);
  list.unshift(ip);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 15)));
  renderHistory();
}
function renderHistory() {
  const list = loadHistory();
  $('#historyChips').innerHTML = list.map(ip => `<button class="hist-chip" type="button" data-ip="${ip}">${ip}</button>`).join('');
  $$('#historyChips .hist-chip').forEach(ch => ch.addEventListener('click', () => {
    $('#ipInput').value = ch.dataset.ip;
    runLookup(ch.dataset.ip);
  }));
}

async function runLookup(target) {
  $('#searchBtn').disabled = true;
  $('#errorMsg').classList.add('hidden');
  try {
    const res = await lookupIp(target);
    renderResult(res);
  } catch (e) {
    $('#errorMsg').textContent = `Lookup failed: ${e.message || 'Unable to reach geolocation providers.'}`;
    $('#errorMsg').classList.remove('hidden');
  } finally {
    $('#searchBtn').disabled = false;
  }
}

$('#searchBtn').addEventListener('click', () => runLookup($('#ipInput').value));
$('#ipInput').addEventListener('keydown', e => { if (e.key === 'Enter') runLookup($('#ipInput').value); });
$('#copyIpBtn').addEventListener('click', () => {
  if (!currentResult) return;
  navigator.clipboard.writeText(currentResult.ip).then(() => toast(`Copied ${currentResult.ip}`)).catch(() => toast('Copy failed'));
});
$('#exportBtn').addEventListener('click', () => {
  if (!currentResult) { toast('Run a lookup first'); return; }
  const blob = new Blob([JSON.stringify(currentResult, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ip-${currentResult.ip.replace(/:/g, '_')}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  toast('Exported JSON');
});

// ── DNS Lookup (Cloudflare DoH) ──
const DNS_TYPE_MAP = { 1: 'A', 2: 'NS', 5: 'CNAME', 15: 'MX', 16: 'TXT', 28: 'AAAA' };
function renderDnsTable() {
  const sorted = dnsRecords.slice().sort((a, b) => {
    const av = a[dnsSort.key], bv = b[dnsSort.key];
    return dnsSort.asc ? String(av).localeCompare(String(bv), undefined, { numeric: true }) : String(bv).localeCompare(String(av), undefined, { numeric: true });
  });
  $('#dnsBody').innerHTML = sorted.length
    ? sorted.map(r => `<tr><td class="mono">${r.name}</td><td><strong>${DNS_TYPE_MAP[r.type] || r.type}</strong></td><td class="mono">${r.TTL}</td><td class="mono">${String(r.data).replace(/</g, '&lt;')}</td></tr>`).join('')
    : '<tr><td colspan="4" style="color:var(--text-muted);">No records found for this query.</td></tr>';
}
async function runDns() {
  const domain = $('#dnsDomain').value.trim();
  const type = $('#dnsType').value;
  if (!domain) return;
  $('#dnsBody').innerHTML = '<tr><td colspan="4" style="color:var(--text-muted);">Querying Cloudflare DoH…</td></tr>';
  try {
    const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${encodeURIComponent(type)}`, {
      headers: { Accept: 'application/dns-json' },
    });
    const json = await r.json();
    dnsRecords = json.Answer || [];
    renderDnsTable();
  } catch (e) {
    $('#dnsBody').innerHTML = `<tr><td colspan="4" class="text-danger">DNS query failed: ${e.message}</td></tr>`;
  }
}
$('#dnsBtn').addEventListener('click', runDns);
$$('#tab-dns th[data-sort]').forEach(th => th.addEventListener('click', () => {
  const key = th.dataset.sort;
  dnsSort = { key, asc: dnsSort.key === key ? !dnsSort.asc : true };
  renderDnsTable();
}));

// ── Subnet / CIDR Calculator ──
function runCidr() {
  const parsed = parseCidrRange($('#cidrInput').value.trim());
  const box = $('#cidrResults');
  if (!parsed) {
    box.innerHTML = '<div class="card span-12 text-danger">Enter a valid IPv4 CIDR (e.g. 192.168.1.0/24).</div>';
    return;
  }
  const wildcard = intToIp((~ipToInt(parsed.mask)) >>> 0);
  const items = [
    ['Network Address', parsed.network],
    ['Broadcast Address', parsed.broadcast],
    ['First Usable Host', parsed.prefix >= 31 ? parsed.network : parsed.firstHost],
    ['Last Usable Host', parsed.prefix >= 31 ? parsed.broadcast : parsed.lastHost],
    ['Subnet Mask', parsed.mask],
    ['Wildcard Mask', wildcard],
    ['Total Addresses', parsed.totalHosts.toLocaleString()],
    ['Usable Hosts', parsed.usableHosts.toLocaleString()],
  ];
  box.innerHTML = items.map(([k, v]) => `
    <div class="card span-4" style="padding:0.9rem 1rem;">
      <div style="font-size:0.75rem;color:var(--text-muted);text-transform:uppercase;">${k}</div>
      <div class="mono" style="font-size:1.1rem;font-weight:700;margin-top:0.25rem;">${v}</div>
    </div>`).join('');
}
$('#cidrBtn').addEventListener('click', runCidr);
$('#cidrInput').addEventListener('keydown', e => { if (e.key === 'Enter') runCidr(); });

// ── Bulk Lookup (Max 3 Concurrent) ──
async function runBulk() {
  const raw = $('#bulkInput').value.split(/[\r\n,;\s]+/).map(s => s.trim()).filter(Boolean);
  const unique = [...new Set(raw)].filter(x => validateIpv4(x) || validateIpv6(x));
  if (!unique.length) { toast('Enter at least one valid IPv4/IPv6 address'); return; }
  bulkResults = [];
  $('#bulkCsvBtn').disabled = true;
  $('#bulkJsonBtn').disabled = true;
  $('#bulkBody').innerHTML = '';
  $('#bulkStatus').textContent = `Looking up 0 / ${unique.length}…`;

  let nextIdx = 0, done = 0;
  async function worker() {
    while (nextIdx < unique.length) {
      const ip = unique[nextIdx++];
      try {
        const res = await lookupIp(ip);
        bulkResults.push(res);
        const tr = document.createElement('tr');
        tr.innerHTML = `<td class="mono">${res.ip}</td><td>${res.city}</td><td>${res.country}</td><td>${res.isp} (${res.asn})</td><td class="mono">${Number.isFinite(res.lat) ? `${res.lat.toFixed(2)}, ${res.lon.toFixed(2)}` : '—'}</td><td>${res.provider}</td>`;
        $('#bulkBody').appendChild(tr);
      } catch {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td class="mono">${ip}</td><td colspan="5" class="text-danger">Failed</td>`;
        $('#bulkBody').appendChild(tr);
      }
      done++;
      $('#bulkStatus').textContent = `Completed ${done} / ${unique.length}`;
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  $('#bulkCsvBtn').disabled = bulkResults.length === 0;
  $('#bulkJsonBtn').disabled = bulkResults.length === 0;
  toast(`Bulk lookup done (${bulkResults.length} resolved)`);
}
$('#bulkRunBtn').addEventListener('click', runBulk);
$('#bulkCsvBtn').addEventListener('click', () => {
  const header = 'ip,version,city,region,country,countryCode,lat,lon,isp,asn,org,timezone,provider';
  const rows = bulkResults.map(r => [r.ip, r.version, r.city, r.region, r.country, r.countryCode, r.lat ?? '', r.lon ?? '', r.isp, r.asn, r.org, r.timezone, r.provider]
    .map(v => `"${String(v).replace(/"/g, '""')}"`).join(','));
  const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'bulk-ip-lookup.csv'; a.click();
});
$('#bulkJsonBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(bulkResults, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'bulk-ip-lookup.json'; a.click();
});

// Init
icons();
renderHistory();
runCidr();
runLookup('');
