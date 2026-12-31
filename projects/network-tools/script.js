import {
  ipToInt, intToIp, isValidIp, getIpClass, classifyIp, isPrivateIp,
  calcSubnet, splitSubnet, gradeSecurityHeaders,
  expandIPv6, compressIPv6, isValidIPv6, getIPv6Type,
  lookupMac, calcBandwidth, formatTime
} from './network-tools-utils.js?v=2';

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

function refreshIcons() {
  if (typeof window.lucide !== 'undefined') {
    window.lucide.createIcons();
  }
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function showToast(message) {
  let container = $('#qu-toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'qu-toast-container';
    document.body.appendChild(container);
  }
  const el = document.createElement('div');
  el.className = 'qu-toast';
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 2000);
}

async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(String(text));
    showToast('Copied to clipboard');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = String(text);
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast('Copied to clipboard');
  }
}
window.copyToClipboard = copyToClipboard;

// ── SIDEBAR, APP SWITCHER & COMMAND PALETTE ──
const TOOLS = [
  { id: 'ipinfo', label: 'IP Info', icon: 'search' },
  { id: 'subnet', label: 'Subnet Calculator', icon: 'git-branch' },
  { id: 'cidr', label: 'CIDR Visualizer', icon: 'sliders-horizontal' },
  { id: 'dns', label: 'DNS (DoH)', icon: 'server' },
  { id: 'headers', label: 'Security Headers', icon: 'shield-check' },
  { id: 'ports', label: 'Ports Scanner', icon: 'door-open' },
  { id: 'ipv6', label: 'IPv6 Analyzer', icon: 'globe' },
  { id: 'mac', label: 'MAC Lookup', icon: 'cpu' },
  { id: 'bandwidth', label: 'Bandwidth Calc', icon: 'gauge' },
  { id: 'latency', label: 'Latency Monitor', icon: 'activity' },
  { id: 'terminal', label: 'Network Terminal', icon: 'terminal' }
];

function switchTool(toolId) {
  $$('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tool === toolId));
  $$('.tool-panel').forEach((p) => p.classList.toggle('hidden', p.id !== `panel-${toolId}`));
  $('#sidebar')?.classList.remove('mobile-open');
  $('#mobileBackdrop')?.classList.add('hidden');
  refreshIcons();
}

$$('.tab-btn').forEach((btn) => btn.addEventListener('click', () => switchTool(btn.dataset.tool)));

$('#sidebarToggle')?.addEventListener('click', () => {
  const sb = $('#sidebar');
  if (window.innerWidth <= 900) {
    sb.classList.toggle('mobile-open');
    $('#mobileBackdrop').classList.toggle('hidden', !sb.classList.contains('mobile-open'));
  } else {
    sb.classList.toggle('collapsed');
  }
});
$('#mobileBackdrop')?.addEventListener('click', () => {
  $('#sidebar').classList.remove('mobile-open');
  $('#mobileBackdrop').classList.add('hidden');
});

// App switcher dropdown
$('#appSwitcherBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  const menu = $('#appSwitcherMenu');
  menu.classList.toggle('hidden');
  $('#appSwitcherBtn').setAttribute('aria-expanded', String(!menu.classList.contains('hidden')));
});
document.addEventListener('click', () => $('#appSwitcherMenu')?.classList.add('hidden'));

// Command palette (Ctrl+K / Cmd+K)
function openCmdPalette() {
  $('#cmdOverlay').classList.remove('hidden');
  $('#cmdInput').value = '';
  renderCmdList('');
  setTimeout(() => $('#cmdInput').focus(), 20);
}
function closeCmdPalette() {
  $('#cmdOverlay').classList.add('hidden');
}
function renderCmdList(query) {
  const q = query.trim().toLowerCase();
  const matches = TOOLS.filter((t) => t.label.toLowerCase().includes(q) || t.id.includes(q));
  $('#cmdList').innerHTML = matches.map((t) => `
    <button class="cmd-item" data-id="${t.id}">
      <span class="cmd-item-left"><i data-lucide="${t.icon}"></i>${escapeHtml(t.label)}</span>
      <span class="mono" style="font-size:0.7rem;color:var(--text-muted);">${t.id}</span>
    </button>
  `).join('');
  $$('#cmdList .cmd-item').forEach((item) => {
    item.addEventListener('click', () => {
      switchTool(item.dataset.id);
      closeCmdPalette();
    });
  });
  refreshIcons();
}
$('#cmdPaletteBtn')?.addEventListener('click', openCmdPalette);
$('#cmdInput')?.addEventListener('input', (e) => renderCmdList(e.target.value));
$('#cmdOverlay')?.addEventListener('click', (e) => { if (e.target.id === 'cmdOverlay') closeCmdPalette(); });
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if ($('#cmdOverlay').classList.contains('hidden')) openCmdPalette();
    else closeCmdPalette();
  } else if (e.key === 'Escape') {
    closeCmdPalette();
    $('#appSwitcherMenu')?.classList.add('hidden');
  }
});

// ── CARD HELPER WITH COPY BUTTON ──
function renderCard({ label, value, copyValue, htmlValue, hl = false }) {
  const safeCopy = escapeHtml(copyValue ?? value ?? '');
  return `
    <div class="result-card">
      <button class="card-copy-btn" data-copy="${safeCopy}" title="Copy ${escapeHtml(label)}" aria-label="Copy ${escapeHtml(label)}">
        <i data-lucide="copy"></i>
      </button>
      <div class="rc-label">${escapeHtml(label)}</div>
      <div class="rc-value${hl ? ' highlight' : ''}">${htmlValue ?? escapeHtml(value)}</div>
    </div>
  `;
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('.card-copy-btn');
  if (btn) copyToClipboard(btn.dataset.copy || '');
});

// ── IP INFO ──
function lookupIp(ip) {
  ip = ip.trim();
  if (!isValidIp(ip)) {
    showToast('Invalid IPv4 address');
    return;
  }
  const info = getIpClass(ip);
  const clsInfo = classifyIp(ip);
  const octets = ip.split('.');
  const binaryPlain = octets.map((o) => parseInt(o, 10).toString(2).padStart(8, '0')).join('.');
  const binaryPills = `<div class="binary-pills">${octets.map((o) => `<span class="octet-pill">${parseInt(o, 10).toString(2).padStart(8, '0')}</span>`).join('')}</div>`;
  const hex = '0x' + octets.map((o) => parseInt(o, 10).toString(16).padStart(2, '0')).join(':');
  const intVal = ipToInt(ip).toString();
  const revDns = octets.slice().reverse().join('.') + '.in-addr.arpa';

  $('#ipClassBadge').innerHTML = `<span class="ip-badge ${clsInfo.kind}">${escapeHtml(clsInfo.label)}</span>`;

  const cards = [
    { label: 'IP Address', value: ip, hl: true },
    { label: 'Class', value: info.cls },
    { label: 'Class Range', value: info.range },
    { label: 'Default Mask', value: info.defaultMask },
    { label: 'Classification', htmlValue: `<span class="ip-badge ${clsInfo.kind}">${escapeHtml(clsInfo.label)}</span>`, copyValue: clsInfo.label },
    { label: 'Binary', htmlValue: binaryPills, copyValue: binaryPlain },
    { label: 'Hex', value: hex },
    { label: 'Integer', value: intVal },
    { label: 'Reverse DNS', value: revDns }
  ];
  $('#ipResults').innerHTML = cards.map(renderCard).join('');
  refreshIcons();
}

$('#ipLookupBtn')?.addEventListener('click', () => lookupIp($('#ipInput').value));
$('#ipInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') lookupIp($('#ipInput').value); });

// ── LIVE CONNECTION DIAGNOSTICS ──
async function fetchVisitorGeo() {
  const providers = [
    async () => {
      const r = await fetch('https://api.ippriv.com/api/geo');
      if (!r.ok) throw new Error('ippriv failed');
      const d = await r.json();
      return {
        ip: d.ip || d.query || 'N/A',
        asn: d.asn || d.as || 'N/A',
        isp: d.isp || d.org || d.organization || 'N/A',
        location: [d.city, d.region, d.country || d.country_name].filter(Boolean).join(', ') || 'Unknown',
        source: 'ippriv.com'
      };
    },
    async () => {
      const r = await fetch('https://ipwho.is/');
      if (!r.ok) throw new Error('ipwho failed');
      const d = await r.json();
      if (d.success === false) throw new Error('ipwho rejected');
      return {
        ip: d.ip || 'N/A',
        asn: d.connection?.asn ? `AS${d.connection.asn}` : 'N/A',
        isp: d.connection?.isp || d.connection?.org || 'N/A',
        location: [d.city, d.region, d.country].filter(Boolean).join(', ') || 'Unknown',
        source: 'ipwho.is'
      };
    }
  ];
  for (const fn of providers) {
    try { return await fn(); } catch { /* fallback */ }
  }
  return { ip: 'Unavailable', asn: 'N/A', isp: 'Blocked or offline', location: 'N/A', source: 'fallback' };
}

async function renderConnectionInfo() {
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const baseCards = [
    { label: 'Public IP', value: 'Loading...', hl: true },
    { label: 'ISP / ASN', value: 'Loading...' },
    { label: 'Location', value: 'Loading...' },
    { label: 'Connection Type', value: conn?.effectiveType ? conn.effectiveType.toUpperCase() : 'Unsupported' },
    { label: 'Downlink', value: conn?.downlink != null ? `${conn.downlink} Mbps` : 'Unsupported' },
    { label: 'RTT', value: conn?.rtt != null ? `${conn.rtt} ms` : 'Unsupported' },
    { label: 'Online', value: navigator.onLine ? 'Yes' : 'No' },
    { label: 'Language', value: navigator.language || 'N/A' }
  ];
  $('#myIpInfo').innerHTML = baseCards.map(renderCard).join('');
  refreshIcons();

  const geo = await fetchVisitorGeo();
  baseCards[0] = { label: `Public IP (${geo.source})`, value: geo.ip, hl: true };
  baseCards[1] = { label: 'ISP / ASN', value: `${geo.isp} (${geo.asn})` };
  baseCards[2] = { label: 'Location', value: geo.location };
  $('#myIpInfo').innerHTML = baseCards.map(renderCard).join('');
  refreshIcons();
}

$('#refreshConnBtn')?.addEventListener('click', renderConnectionInfo);

$('#webrtcCheckBtn')?.addEventListener('click', async () => {
  const out = $('#webrtcResult');
  out.innerHTML = `<div class="mono" style="font-size:0.8rem;color:var(--text-muted);">Gathering local ICE candidates...</div>`;
  try {
    const pc = new RTCPeerConnection({ iceServers: [] });
    const ips = new Set();
    pc.createDataChannel('qu-local-check');
    pc.onicecandidate = (evt) => {
      if (!evt || !evt.candidate) return;
      const matches = evt.candidate.candidate.match(/(?:\d{1,3}\.){3}\d{1,3}|[a-f0-9:]+:[a-f0-9:]+/gi) || [];
      matches.forEach((ip) => ips.add(ip));
    };
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await new Promise((r) => setTimeout(r, 1200));
    pc.close();
    const list = [...ips];
    if (!list.length) {
      out.innerHTML = renderCard({
        label: 'Browser-Local WebRTC Check',
        value: 'No raw local IPs exposed (browser mDNS privacy active)'
      });
    } else {
      out.innerHTML = renderCard({
        label: 'Browser-Local WebRTC IPs (ICE Candidates)',
        value: list.join(', ')
      });
    }
    refreshIcons();
  } catch (err) {
    out.innerHTML = renderCard({ label: 'Browser-Local WebRTC Check', value: `Unavailable: ${err.message}` });
    refreshIcons();
  }
});

// ── BIT BAR VISUALIZER ──
function renderBitBar(targetEl, ip, prefix) {
  const res = calcSubnet(ip, prefix);
  const ipBin = res.ipInt.toString(2).padStart(32, '0');
  const cells = ipBin.split('').map((bit, i) => {
    const cls = i < res.prefix ? 'net' : 'host';
    const sep = i === 7 || i === 15 || i === 23 ? ' sep' : '';
    return `<div class="bit-cell ${cls}${sep}" title="Bit ${i + 1} (${i < res.prefix ? 'Network' : 'Host'})">${bit}</div>`;
  }).join('');
  targetEl.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;">
      <strong style="font-size:0.84rem;">32-Bit Network / Host Allocation</strong>
      <span class="mono" style="font-size:0.78rem;color:var(--text-muted);">${res.network}/${res.prefix} → ${res.broadcast}</span>
    </div>
    <div class="bit-grid">${cells}</div>
    <div class="bit-legend">
      <span><span class="dot" style="background:#8b5cf6;"></span>Network Bits (${res.prefix})</span>
      <span><span class="dot" style="background:#10b981;"></span>Host Bits (${32 - res.prefix})</span>
    </div>
  `;
}

function renderSplitOutput(targetEl, ip, prefix) {
  const halves = splitSubnet(ip, prefix);
  if (!halves.length) {
    showToast('Cannot split a /32 subnet further');
    return;
  }
  targetEl.innerHTML = `
    <div style="margin-top:0.85rem;font-size:0.82rem;font-weight:700;color:#c4b5fd;">Split into 2 × /${halves[0].prefix} Subnets</div>
    <div class="split-grid">
      ${halves.map((s, i) => `
        <div class="split-card">
          <div style="font-weight:700;color:#fff;margin-bottom:0.25rem;">Subnet ${i + 1}: ${s.network}/${s.prefix}</div>
          <div>Mask: ${s.mask}</div>
          <div>Range: ${s.firstHost} – ${s.lastHost}</div>
          <div>Broadcast: ${s.broadcast}</div>
          <div>Usable Hosts: ${s.usableHosts.toLocaleString()}</div>
        </div>
      `).join('')}
    </div>
  `;
}

// ── SUBNET CALCULATOR ──
const maskSel = $('#subnetMask');
for (let i = 0; i <= 32; i++) {
  const bits = i === 0 ? 0 : ((~0 << (32 - i)) >>> 0);
  const hosts = i >= 31 ? (i === 32 ? 1 : 2) : Math.pow(2, 32 - i) - 2;
  maskSel.innerHTML += `<option value="${i}">/${i} — ${intToIp(bits)} (${i < 31 ? hosts.toLocaleString() + ' hosts' : i === 31 ? '2 addrs' : '1 addr'})</option>`;
}
maskSel.value = '24';

function updateSubnet() {
  const ip = $('#subnetIp').value.trim();
  const prefix = parseInt($('#subnetSlider').value, 10);
  if (!isValidIp(ip)) return;
  maskSel.value = String(prefix);
  $('#subnetSliderVal').textContent = `/${prefix}`;
  const res = calcSubnet(ip, prefix);
  const clsInfo = classifyIp(res.network);
  const cards = [
    { label: 'Network Address', value: `${res.network}/${res.prefix}`, hl: true },
    { label: 'Broadcast Address', value: res.broadcast },
    { label: 'First Usable Host', value: res.firstHost },
    { label: 'Last Usable Host', value: res.lastHost },
    { label: 'Subnet Mask', value: res.mask },
    { label: 'Wildcard Mask', value: res.wildcard },
    { label: 'Total Addresses', value: res.totalHosts.toLocaleString() },
    { label: 'Usable Hosts', value: res.usableHosts.toLocaleString() },
    { label: 'Classification', htmlValue: `<span class="ip-badge ${clsInfo.kind}">${escapeHtml(clsInfo.label)}</span>`, copyValue: clsInfo.label }
  ];
  $('#subnetResults').innerHTML = cards.map(renderCard).join('');
  renderBitBar($('#subnetVisual'), ip, prefix);
  refreshIcons();
}

$('#subnetIp')?.addEventListener('input', updateSubnet);
$('#subnetMask')?.addEventListener('change', () => { $('#subnetSlider').value = maskSel.value; updateSubnet(); });
$('#subnetSlider')?.addEventListener('input', updateSubnet);
$('#subnetSplitBtn')?.addEventListener('click', () => {
  const ip = $('#subnetIp').value.trim();
  if (!isValidIp(ip)) return showToast('Enter a valid IPv4 address');
  renderSplitOutput($('#subnetSplitResults'), ip, parseInt($('#subnetSlider').value, 10));
});

// ── CIDR CALCULATOR ──
function updateCidr(fromSlider = false) {
  let val = $('#cidrInput').value.trim();
  let m = val.match(/^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/);
  if (!m) {
    if (!fromSlider) showToast('Invalid CIDR notation (e.g. 10.0.0.0/24)');
    return;
  }
  const ip = m[1];
  let prefix = fromSlider ? parseInt($('#cidrSlider').value, 10) : parseInt(m[2], 10);
  if (!isValidIp(ip) || prefix < 0 || prefix > 32) return;
  if (fromSlider) $('#cidrInput').value = `${ip}/${prefix}`;
  else $('#cidrSlider').value = String(prefix);
  $('#cidrSliderVal').textContent = `/${prefix}`;
  const res = calcSubnet(ip, prefix);
  const cards = [
    { label: 'Network Address', value: `${res.network}/${res.prefix}`, hl: true },
    { label: 'Broadcast Address', value: res.broadcast },
    { label: 'First Usable Host', value: res.firstHost },
    { label: 'Last Usable Host', value: res.lastHost },
    { label: 'Subnet Mask', value: res.mask },
    { label: 'Wildcard Mask', value: res.wildcard },
    { label: 'Total Addresses', value: res.totalHosts.toLocaleString() },
    { label: 'Usable Hosts', value: res.usableHosts.toLocaleString() }
  ];
  $('#cidrResults').innerHTML = cards.map(renderCard).join('');
  renderBitBar($('#cidrVisual'), ip, prefix);
  refreshIcons();
}

$('#cidrCalcBtn')?.addEventListener('click', () => updateCidr(false));
$('#cidrInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') updateCidr(false); });
$('#cidrSlider')?.addEventListener('input', () => updateCidr(true));
$('#cidrSplitBtn')?.addEventListener('click', () => {
  const m = $('#cidrInput').value.trim().match(/^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/);
  if (!m || !isValidIp(m[1])) return showToast('Enter a valid CIDR');
  renderSplitOutput($('#cidrSplitResults'), m[1], parseInt($('#cidrSlider').value, 10));
});

// ── LIVE DNS OVER HTTPS (CLOUDFLARE + GOOGLE) ──
const DNS_TYPE_MAP = { 1: 'A', 2: 'NS', 5: 'CNAME', 6: 'SOA', 15: 'MX', 16: 'TXT', 28: 'AAAA' };
let dnsRows = [];
let dnsSort = { key: 'type', dir: 1 };

async function querySingleDoH(provider, domain, type) {
  const url = provider === 'cloudflare'
    ? `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${type}`
    : `https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=${type}`;
  const headers = provider === 'cloudflare' ? { Accept: 'application/dns-json' } : {};
  try {
    const r = await fetch(url, { headers });
    if (!r.ok) return [];
    const data = await r.json();
    return (data.Answer || []).map((a) => ({
      type: DNS_TYPE_MAP[a.type] || type,
      ttl: a.TTL ?? 0,
      value: a.data
    }));
  } catch {
    return [];
  }
}

function renderDnsTable() {
  const out = $('#dnsResults');
  if (!dnsRows.length) {
    out.innerHTML = `<div class="mono" style="color:var(--text-muted);font-size:0.84rem;margin-top:0.75rem;">No DNS records returned.</div>`;
    return;
  }
  const sorted = [...dnsRows].sort((a, b) => {
    const av = a[dnsSort.key];
    const bv = b[dnsSort.key];
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dnsSort.dir;
    return String(av).localeCompare(String(bv)) * dnsSort.dir;
  });
  out.innerHTML = `
    <div class="data-table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th data-sort="type">Type</th>
            <th data-sort="ttl">TTL</th>
            <th data-sort="value">Value</th>
            <th data-sort="match">Propagation</th>
          </tr>
        </thead>
        <tbody>
          ${sorted.map((r) => `
            <tr>
              <td class="mono" style="font-weight:700;color:#c4b5fd;">${escapeHtml(r.type)}</td>
              <td class="mono">${r.ttl}s</td>
              <td class="mono" style="word-break:break-all;">${escapeHtml(r.value)}</td>
              <td><span class="prop-badge ${r.match === 'Match' ? 'prop-match' : 'prop-diff'}">${escapeHtml(r.match)}</span></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
  $$('#dnsResults th[data-sort]').forEach((th) => {
    th.addEventListener('click', () => {
      const k = th.dataset.sort;
      dnsSort = { key: k, dir: dnsSort.key === k ? -dnsSort.dir : 1 };
      renderDnsTable();
    });
  });
}

async function runDnsLookup() {
  let domain = $('#dnsInput').value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!domain) return showToast('Enter a domain name');
  const selType = $('#dnsTypeSelect').value;
  const types = selType === 'ALL' ? ['A', 'AAAA', 'MX', 'TXT', 'NS', 'CNAME', 'SOA'] : [selType];
  $('#dnsResults').innerHTML = `<div class="mono" style="color:var(--text-muted);font-size:0.84rem;margin-top:0.75rem;">Querying Cloudflare &amp; Google DoH for ${escapeHtml(domain)}...</div>`;

  const results = await Promise.all(types.map(async (t) => {
    const [cf, gg] = await Promise.all([
      querySingleDoH('cloudflare', domain, t),
      querySingleDoH('google', domain, t)
    ]);
    const cfSet = new Set(cf.map((x) => `${x.type}:${x.value}`));
    const ggSet = new Set(gg.map((x) => `${x.type}:${x.value}`));
    const merged = new Map();
    for (const row of [...cf, ...gg]) {
      const key = `${row.type}:${row.value}`;
      if (!merged.has(key)) {
        const match = cfSet.has(key) && ggSet.has(key)
          ? 'Match'
          : cfSet.has(key) ? 'Cloudflare only' : 'Google only';
        merged.set(key, { ...row, match });
      }
    }
    return [...merged.values()];
  }));

  dnsRows = results.flat();
  renderDnsTable();
}

$('#dnsLookupBtn')?.addEventListener('click', runDnsLookup);
$('#dnsInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') runDnsLookup(); });

// ── HTTP SECURITY HEADER GRADER & EXPORT ──
let lastHeaderReport = null;

const SAMPLE_HEADERS = `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
Content-Security-Policy: default-src 'self'; object-src 'none'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()`;

function runHeaderGrade() {
  const raw = $('#rawHeadersInput').value;
  if (!raw.trim()) return showToast('Paste raw HTTP headers first');
  lastHeaderReport = gradeSecurityHeaders(raw);
  const gCls = lastHeaderReport.score >= 85 ? 'grade-pass' : lastHeaderReport.score >= 60 ? 'grade-warn' : 'grade-fail';
  $('#headerGradeOutput').innerHTML = `
    <div class="grade-banner">
      <div class="grade-circle ${gCls}">${escapeHtml(lastHeaderReport.grade)}</div>
      <div>
        <div style="font-size:1.05rem;font-weight:700;">Security Score: ${lastHeaderReport.score}/100</div>
        <div style="font-size:0.84rem;color:var(--text-muted);">Evaluated 6 critical HTTP response security headers locally.</div>
      </div>
    </div>
    <div class="data-table-wrap">
      <table class="data-table">
        <thead><tr><th>Header</th><th>Status</th><th>Value</th><th>Remediation / Note</th></tr></thead>
        <tbody>
          ${lastHeaderReport.items.map((item) => `
            <tr>
              <td class="mono" style="font-weight:700;">${escapeHtml(item.name)}</td>
              <td><span class="prop-badge ${item.status === 'pass' ? 'prop-match' : 'prop-diff'}">${item.score}/${item.weight}</span></td>
              <td class="mono" style="word-break:break-all;font-size:0.78rem;">${escapeHtml(item.value)}</td>
              <td style="font-size:0.8rem;color:var(--text-muted);">${escapeHtml(item.hint)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

$('#gradeHeadersBtn')?.addEventListener('click', runHeaderGrade);
$('#loadSampleHeadersBtn')?.addEventListener('click', () => { $('#rawHeadersInput').value = SAMPLE_HEADERS; runHeaderGrade(); });

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

$('#exportHeadersJsonBtn')?.addEventListener('click', () => {
  if (!lastHeaderReport) runHeaderGrade();
  if (!lastHeaderReport) return;
  downloadFile(JSON.stringify(lastHeaderReport, null, 2), 'http-security-headers-report.json', 'application/json');
  showToast('Exported JSON report');
});

$('#exportHeadersMdBtn')?.addEventListener('click', () => {
  if (!lastHeaderReport) runHeaderGrade();
  if (!lastHeaderReport) return;
  const md = [
    `# HTTP Security Header Report`,
    ``,
    `**Grade:** ${lastHeaderReport.grade} (${lastHeaderReport.score}/100)`,
    ``,
    `| Header | Score | Value | Note |`,
    `| --- | --- | --- | --- |`,
    ...lastHeaderReport.items.map((i) => `| ${i.name} | ${i.score}/${i.weight} | \`${i.value.replace(/\|/g, '\\|')}\` | ${i.hint} |`)
  ].join('\n');
  downloadFile(md, 'http-security-headers-report.md', 'text/markdown');
  showToast('Exported Markdown report');
});

const HEADERS = [
  { name: 'Strict-Transport-Security', desc: 'Forces HTTPS connections for a specified duration.', example: 'Strict-Transport-Security: max-age=31536000; includeSubDomains' },
  { name: 'Content-Security-Policy', desc: 'Restricts sources of scripts, styles, and frames to mitigate XSS.', example: "Content-Security-Policy: default-src 'self'" },
  { name: 'X-Content-Type-Options', desc: 'Prevents MIME type sniffing.', example: 'X-Content-Type-Options: nosniff' },
  { name: 'X-Frame-Options', desc: 'Protects against clickjacking in iframes.', example: 'X-Frame-Options: DENY' },
  { name: 'Referrer-Policy', desc: 'Controls how much referrer info is sent on navigation.', example: 'Referrer-Policy: strict-origin-when-cross-origin' },
  { name: 'Permissions-Policy', desc: 'Restricts browser APIs like camera, mic, and geolocation.', example: 'Permissions-Policy: camera=(), microphone=()' },
  { name: 'Cache-Control', desc: 'Directives for browser and CDN caching.', example: 'Cache-Control: public, max-age=3600' },
  { name: 'Access-Control-Allow-Origin', desc: 'Controls cross-origin resource sharing (CORS).', example: 'Access-Control-Allow-Origin: https://quickutils.top' }
];
function renderHeadersRef(search = '') {
  const s = search.toLowerCase();
  const filtered = HEADERS.filter((h) => h.name.toLowerCase().includes(s) || h.desc.toLowerCase().includes(s));
  $('#headerList').innerHTML = filtered.map((h) => `
    <div class="header-item">
      <div class="h-name">${escapeHtml(h.name)}</div>
      <div class="h-desc">${escapeHtml(h.desc)}</div>
      <div class="h-example">${escapeHtml(h.example)}</div>
    </div>
  `).join('');
}
renderHeadersRef();
$('#headerSearch')?.addEventListener('input', (e) => renderHeadersRef(e.target.value));

// ── PORTS ──
const PORTS = [
  { port: 20, service: 'FTP Data', proto: 'TCP', cat: 'file', desc: 'FTP data transfer' },
  { port: 21, service: 'FTP Control', proto: 'TCP', cat: 'file', desc: 'FTP command control' },
  { port: 22, service: 'SSH', proto: 'TCP', cat: 'remote', desc: 'Secure Shell remote login' },
  { port: 23, service: 'Telnet', proto: 'TCP', cat: 'remote', desc: 'Unencrypted remote terminal' },
  { port: 25, service: 'SMTP', proto: 'TCP', cat: 'email', desc: 'Simple Mail Transfer Protocol' },
  { port: 53, service: 'DNS', proto: 'TCP/UDP', cat: 'web', desc: 'Domain Name System' },
  { port: 80, service: 'HTTP', proto: 'TCP', cat: 'web', desc: 'Hypertext Transfer Protocol' },
  { port: 110, service: 'POP3', proto: 'TCP', cat: 'email', desc: 'Post Office Protocol v3' },
  { port: 143, service: 'IMAP', proto: 'TCP', cat: 'email', desc: 'Internet Message Access Protocol' },
  { port: 443, service: 'HTTPS', proto: 'TCP', cat: 'web', desc: 'HTTP over TLS/SSL' },
  { port: 587, service: 'SMTP Submission', proto: 'TCP', cat: 'email', desc: 'Authenticated email submission' },
  { port: 993, service: 'IMAPS', proto: 'TCP', cat: 'email', desc: 'IMAP over TLS' },
  { port: 3306, service: 'MySQL', proto: 'TCP', cat: 'db', desc: 'MySQL Database' },
  { port: 3389, service: 'RDP', proto: 'TCP', cat: 'remote', desc: 'Remote Desktop Protocol' },
  { port: 5432, service: 'PostgreSQL', proto: 'TCP', cat: 'db', desc: 'PostgreSQL Database' },
  { port: 6379, service: 'Redis', proto: 'TCP', cat: 'db', desc: 'Redis Key-Value Store' },
  { port: 8080, service: 'HTTP Alt', proto: 'TCP', cat: 'web', desc: 'Alternate HTTP port' },
  { port: 27017, service: 'MongoDB', proto: 'TCP', cat: 'db', desc: 'MongoDB Database' }
];
function renderPorts(filter = 'all', search = '') {
  const s = search.toLowerCase();
  const filtered = PORTS.filter((p) => (filter === 'all' || p.cat === filter) && (!s || String(p.port).includes(s) || p.service.toLowerCase().includes(s) || p.desc.toLowerCase().includes(s)));
  $('#portTable').innerHTML = `<div class="port-row port-header"><span>Port</span><span>Service</span><span>Proto</span><span class="port-desc">Description</span><span>Status</span></div>` +
    filtered.map((p) => `<div class="port-row"><span class="port-num">${p.port}</span><span>${escapeHtml(p.service)}</span><span class="port-proto">${p.proto}</span><span class="port-desc" style="color:var(--text-muted);">${escapeHtml(p.desc)}</span><span class="mono" id="pstat-${p.port}" style="font-size:0.78rem;color:var(--text-muted);">-</span></div>`).join('');
}
renderPorts();
$$('.filter-btn').forEach((b) => b.addEventListener('click', () => {
  $$('.filter-btn').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  renderPorts(b.dataset.cat, $('#portSearch').value);
}));
$('#portSearch')?.addEventListener('input', () => {
  const active = document.querySelector('.filter-btn.active');
  renderPorts(active ? active.dataset.cat : 'all', $('#portSearch').value);
});

let scanResults = [];
$('#scanPortsBtn')?.addEventListener('click', async () => {
  let target = $('#scanTarget').value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!target) return showToast('Enter a target host');
  scanResults = [];
  $('#scanPortsBtn').disabled = true;
  await Promise.allSettled(PORTS.map(async (p) => {
    const t0 = performance.now();
    const ctrl = new AbortController();
    const id = setTimeout(() => ctrl.abort(), 1400);
    let status = 'Closed';
    try {
      await fetch(`http://${target}:${p.port}`, { mode: 'no-cors', signal: ctrl.signal });
      status = 'Open';
    } catch (e) {
      status = e.name === 'AbortError' ? 'Filtered' : 'Closed';
    }
    clearTimeout(id);
    const ms = Math.round(performance.now() - t0);
    scanResults.push({ port: p.port, status, ms });
    const el = $(`#pstat-${p.port}`);
    if (el) {
      el.textContent = `${status} (${ms}ms)`;
      el.style.color = status === 'Open' ? '#34d399' : status === 'Closed' ? '#fca5a5' : 'var(--text-muted)';
    }
  }));
  $('#scanPortsBtn').disabled = false;
  showToast('Port scan complete');
});
$('#exportScanBtn')?.addEventListener('click', () => {
  if (!scanResults.length) return showToast('No scan results yet');
  downloadFile(JSON.stringify({ target: $('#scanTarget').value.trim(), results: scanResults }, null, 2), 'port-scan.json', 'application/json');
});

// ── IPv6 ──
function analyzeIpv6() {
  const addr = $('#ipv6Input').value.trim();
  if (!addr) return;
  const expanded = expandIPv6(addr);
  const valid = isValidIPv6(addr);
  const compressed = compressIPv6(expanded);
  const type = getIPv6Type(addr);
  const cards = [
    { label: 'Input', value: addr, hl: true },
    { label: 'Valid', value: valid ? 'Yes' : 'No' },
    { label: 'Full Form', value: expanded },
    { label: 'Compressed', value: compressed },
    { label: 'Address Type', value: type },
    { label: 'Prefix (/64)', value: expanded.split(':').slice(0, 4).join(':') + '::' },
    { label: 'Interface ID', value: expanded.split(':').slice(4).join(':') }
  ];
  $('#ipv6Results').innerHTML = cards.map(renderCard).join('');
  refreshIcons();
}
$('#ipv6Btn')?.addEventListener('click', analyzeIpv6);

// ── MAC ──
function uiLookupMac() {
  const res = lookupMac($('#macInput').value.trim());
  if (!res || !res.valid) {
    $('#macResults').innerHTML = renderCard({ label: 'Error', value: 'Invalid MAC address (expected 12 hex digits)' });
    refreshIcons();
    return;
  }
  const clean = res.formatted.replace(/:/g, '');
  const firstByte = parseInt(clean.slice(0, 2), 16);
  const cards = [
    { label: 'MAC Address', value: res.formatted, hl: true },
    { label: 'OUI Prefix', value: res.prefix },
    { label: 'Vendor', value: res.vendor },
    { label: 'Transmission', value: (firstByte & 1) ? 'Multicast' : 'Unicast' },
    { label: 'Administration', value: (firstByte & 2) ? 'Locally Administered' : 'Universally Administered (UAA)' }
  ];
  $('#macResults').innerHTML = cards.map(renderCard).join('');
  refreshIcons();
}
$('#macBtn')?.addEventListener('click', uiLookupMac);

// ── BANDWIDTH ──
function runBandwidth() {
  const size = parseFloat($('#bwSize').value);
  const sizeUnit = $('#bwSizeUnit').value;
  const speed = parseFloat($('#bwSpeed').value);
  const speedUnit = $('#bwSpeedUnit').value;
  if (!(size > 0 && speed > 0)) return;
  const res = calcBandwidth(size, sizeUnit, speed, speedUnit);
  if (!res) return;
  const cards = [
    { label: 'Transfer Time', value: formatTime(res.seconds), hl: true },
    { label: 'File Size', value: `${size} ${sizeUnit}` },
    { label: 'Speed', value: `${speed} ${speedUnit}` },
    { label: 'Total Bits', value: Math.round(res.totalBits).toLocaleString() },
    { label: 'At 10 Mbps', value: formatTime(res.totalBits / 1e7) },
    { label: 'At 100 Mbps', value: formatTime(res.totalBits / 1e8) },
    { label: 'At 1 Gbps', value: formatTime(res.totalBits / 1e9) }
  ];
  $('#bwResults').innerHTML = cards.map(renderCard).join('');
  refreshIcons();
}
$('#bwCalcBtn')?.addEventListener('click', runBandwidth);

// ── LATENCY MONITOR ──
let latencyChartInst = null;
let latencyInterval = null;
const latencyData = { labels: [], values: [] };

async function measureLatency() {
  const t0 = performance.now();
  try {
    await fetch(`https://cloudflare-dns.com/dns-query?name=quickutils.top&type=A&_=${Date.now()}`, {
      headers: { Accept: 'application/dns-json' },
      cache: 'no-store'
    });
  } catch { /* measure elapsed */ }
  const ms = Math.round(performance.now() - t0);
  latencyData.labels.push(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  latencyData.values.push(ms);
  if (latencyData.labels.length > 30) { latencyData.labels.shift(); latencyData.values.shift(); }
  updateLatencyChart();
  const min = Math.min(...latencyData.values);
  const max = Math.max(...latencyData.values);
  const avg = Math.round(latencyData.values.reduce((a, b) => a + b, 0) / latencyData.values.length);
  $('#latencyStats').innerHTML = [
    { label: 'Min Latency', value: `${min} ms`, hl: true },
    { label: 'Average', value: `${avg} ms` },
    { label: 'Max Latency', value: `${max} ms` }
  ].map(renderCard).join('');
  refreshIcons();
}

function updateLatencyChart() {
  const canvas = $('#latencyChart');
  if (!canvas || typeof Chart === 'undefined') return;
  if (latencyChartInst) {
    latencyChartInst.data.labels = latencyData.labels;
    latencyChartInst.data.datasets[0].data = latencyData.values;
    latencyChartInst.update('none');
    return;
  }
  latencyChartInst = new Chart(canvas.getContext('2d'), {
    type: 'line',
    data: {
      labels: latencyData.labels,
      datasets: [{
        label: 'RTT (ms)',
        data: latencyData.values,
        borderColor: '#8b5cf6',
        backgroundColor: 'rgba(139,92,246,0.14)',
        fill: true,
        tension: 0.35,
        pointRadius: 3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, ticks: { color: '#94a3b8' }, grid: { color: 'rgba(255,255,255,0.06)' } },
        x: { ticks: { color: '#94a3b8', maxTicksLimit: 8 }, grid: { display: false } }
      }
    }
  });
}

$('#startLatencyBtn')?.addEventListener('click', () => {
  if (latencyInterval) return;
  $('#startLatencyBtn').disabled = true;
  $('#stopLatencyBtn').disabled = false;
  measureLatency();
  latencyInterval = setInterval(measureLatency, 2000);
});
$('#stopLatencyBtn')?.addEventListener('click', () => {
  clearInterval(latencyInterval);
  latencyInterval = null;
  $('#startLatencyBtn').disabled = false;
  $('#stopLatencyBtn').disabled = true;
});

// ── TERMINAL ──
const termOutput = $('#termOutput');
function printTerm(text, color = '#a5d6ff') {
  const span = document.createElement('span');
  span.style.color = color;
  span.textContent = text;
  termOutput.appendChild(span);
  termOutput.appendChild(document.createElement('br'));
  termOutput.scrollTop = termOutput.scrollHeight;
}
const termCommands = {
  help: () => {
    printTerm('Available commands:');
    printTerm('  help             Show this help');
    printTerm('  clear            Clear output');
    printTerm('  ip <ipv4>        Classify & convert IPv4');
    printTerm('  subnet <ip/cidr> Compute subnet details');
    printTerm('  dns <domain>     Live DoH A-record lookup');
  },
  clear: () => { termOutput.innerHTML = ''; },
  ip: (args) => {
    if (!args[0] || !isValidIp(args[0])) return printTerm('Usage: ip <ipv4>', '#fca5a5');
    const c = classifyIp(args[0]);
    printTerm(`${args[0]}  [${c.label}]  int=${ipToInt(args[0])}`, '#34d399');
  },
  subnet: (args) => {
    const m = (args[0] || '').match(/^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/);
    if (!m || !isValidIp(m[1])) return printTerm('Usage: subnet <ip/cidr>', '#fca5a5');
    const s = calcSubnet(m[1], parseInt(m[2], 10));
    printTerm(`Network: ${s.network}/${s.prefix}  Broadcast: ${s.broadcast}  Usable: ${s.firstHost} - ${s.lastHost} (${s.usableHosts.toLocaleString()})`, '#34d399');
  },
  dns: async (args) => {
    if (!args[0]) return printTerm('Usage: dns <domain>', '#fca5a5');
    printTerm(`Querying Cloudflare DoH for ${args[0]}...`);
    const rows = await querySingleDoH('cloudflare', args[0], 'A');
    if (!rows.length) return printTerm('No A records found.', '#fcd34d');
    rows.forEach((r) => printTerm(`  A  TTL=${r.ttl}s  ${r.value}`, '#34d399'));
  }
};
$('#termInput')?.addEventListener('keydown', async (e) => {
  if (e.key !== 'Enter') return;
  const val = e.target.value.trim();
  e.target.value = '';
  if (!val) return;
  printTerm(`guest@net~$ ${val}`, '#fff');
  const [cmd, ...args] = val.split(/\s+/);
  if (termCommands[cmd]) await termCommands[cmd](args);
  else printTerm(`Command not found: ${cmd}`, '#fca5a5');
});

// ── INIT ──
lookupIp('192.168.1.1');
renderConnectionInfo();
updateSubnet();
updateCidr(false);
analyzeIpv6();
uiLookupMac();
runBandwidth();
refreshIcons();
window.addEventListener('load', refreshIcons);
