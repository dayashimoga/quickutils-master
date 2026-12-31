/* Network Tools Utilities — Pure Functions Module */

export function ipToInt(ip) {
    return ip.split('.').reduce((a, o) => ((a << 8) + parseInt(o, 10)) >>> 0, 0) >>> 0;
}

export function intToIp(n) {
    return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

export function isValidIp(ip) {
    if (!ip || typeof ip !== 'string') return false;
    const p = ip.trim().split('.');
    if (p.length !== 4) return false;
    return p.every((o) => {
        const n = parseInt(o, 10);
        return !isNaN(n) && n >= 0 && n <= 255 && o === String(n);
    });
}

export function getIpClass(ip) {
    const f = parseInt(ip.split('.')[0], 10);
    if (f < 128) return { cls: 'A', range: '1.0.0.0 - 126.255.255.255', defaultMask: '/8' };
    if (f < 192) return { cls: 'B', range: '128.0.0.0 - 191.255.255.255', defaultMask: '/16' };
    if (f < 224) return { cls: 'C', range: '192.0.0.0 - 223.255.255.255', defaultMask: '/24' };
    if (f < 240) return { cls: 'D', range: '224.0.0.0 - 239.255.255.255', defaultMask: 'N/A' };
    return { cls: 'E', range: '240.0.0.0 - 255.255.255.255', defaultMask: 'N/A' };
}

export function classifyIp(ip) {
    const n = ipToInt(ip);
    // 127.0.0.0/8 Loopback
    if ((n & 0xff000000) >>> 0 === 0x7f000000) {
        return { label: 'Loopback (127.0.0.0/8)', kind: 'loopback', isPrivate: true };
    }
    // 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16 Private (RFC 1918)
    if (
        (n & 0xff000000) >>> 0 === 0x0a000000 ||
        (n & 0xfff00000) >>> 0 === 0xac100000 ||
        (n & 0xffff0000) >>> 0 === 0xc0a80000
    ) {
        return { label: 'Private (RFC 1918)', kind: 'private', isPrivate: true };
    }
    // 100.64.0.0/10 CGNAT
    if ((n & 0xffc00000) >>> 0 === 0x64400000) {
        return { label: 'CGNAT (100.64.0.0/10)', kind: 'cgnat', isPrivate: true };
    }
    // 169.254.0.0/16 Link-Local
    if ((n & 0xffff0000) >>> 0 === 0xa9fe0000) {
        return { label: 'Link-Local (169.254.0.0/16)', kind: 'linklocal', isPrivate: true };
    }
    // 224.0.0.0/4 Multicast
    if ((n & 0xf0000000) >>> 0 === 0xe0000000) {
        return { label: 'Multicast (224.0.0.0/4)', kind: 'multicast', isPrivate: false };
    }
    return { label: 'Public', kind: 'public', isPrivate: false };
}

export function isPrivateIp(ip) {
    return classifyIp(ip).isPrivate;
}

export function calcSubnet(ip, prefix) {
    const p = Math.max(0, Math.min(32, parseInt(prefix, 10) || 0));
    const mask = p === 0 ? 0 : ((~0 << (32 - p)) >>> 0);
    const ipInt = ipToInt(ip);
    const network = (ipInt & mask) >>> 0;
    const wildcard = (~mask) >>> 0;
    const broadcast = (network | wildcard) >>> 0;
    const total = Math.pow(2, 32 - p);
    const usableHosts = p >= 31 ? (p === 32 ? 1 : 2) : Math.max(0, total - 2);
    const firstHost = p >= 31 ? network : (network + 1) >>> 0;
    const lastHost = p >= 31 ? broadcast : (broadcast - 1) >>> 0;
    return {
        prefix: p,
        ipInt,
        networkInt: network,
        broadcastInt: broadcast,
        maskInt: mask,
        wildcardInt: wildcard,
        network: intToIp(network),
        broadcast: intToIp(broadcast),
        mask: intToIp(mask),
        wildcard: intToIp(wildcard),
        firstHost: intToIp(firstHost),
        lastHost: intToIp(lastHost),
        totalHosts: total,
        usableHosts
    };
}

export function splitSubnet(ip, prefix) {
    const p = Math.max(0, Math.min(32, parseInt(prefix, 10) || 0));
    if (p >= 32) return [];
    const base = calcSubnet(ip, p);
    const nextPrefix = p + 1;
    const halfSize = Math.pow(2, 32 - nextPrefix);
    const firstNet = intToIp(base.networkInt);
    const secondNet = intToIp((base.networkInt + halfSize) >>> 0);
    return [calcSubnet(firstNet, nextPrefix), calcSubnet(secondNet, nextPrefix)];
}

export function gradeSecurityHeaders(rawText) {
    const parsed = {};
    const lines = String(rawText || '').split(/\r?\n/);
    for (const line of lines) {
        const idx = line.indexOf(':');
        if (idx <= 0) continue;
        const key = line.slice(0, idx).trim().toLowerCase();
        const val = line.slice(idx + 1).trim();
        if (!key) continue;
        parsed[key] = parsed[key] ? `${parsed[key]}; ${val}` : val;
    }

    const checks = [
        {
            name: 'Strict-Transport-Security',
            key: 'strict-transport-security',
            weight: 20,
            evaluate: (v) => {
                if (!v) return { score: 0, status: 'fail', hint: 'Add: Strict-Transport-Security: max-age=31536000; includeSubDomains; preload' };
                const m = v.match(/max-age=(\d+)/i);
                const age = m ? parseInt(m[1], 10) : 0;
                if (age >= 31536000 && /includesubdomains/i.test(v)) return { score: 20, status: 'pass', hint: 'Strong HSTS policy configured.' };
                if (age >= 15768000) return { score: 14, status: 'warn', hint: 'Increase max-age to >= 31536000 and add includeSubDomains.' };
                return { score: 8, status: 'warn', hint: 'max-age is too short; recommend 31536000 (1 year).' };
            }
        },
        {
            name: 'Content-Security-Policy',
            key: 'content-security-policy',
            weight: 25,
            evaluate: (v) => {
                if (!v) return { score: 0, status: 'fail', hint: "Add a strict CSP, e.g., default-src 'self'; object-src 'none'; frame-ancestors 'none'" };
                if (/unsafe-inline|unsafe-eval/i.test(v)) return { score: 14, status: 'warn', hint: "Remove 'unsafe-inline' or 'unsafe-eval' where possible using nonces or hashes." };
                return { score: 25, status: 'pass', hint: 'Content-Security-Policy is present without unsafe directives.' };
            }
        },
        {
            name: 'X-Content-Type-Options',
            key: 'x-content-type-options',
            weight: 15,
            evaluate: (v) => {
                if (v && /nosniff/i.test(v)) return { score: 15, status: 'pass', hint: 'MIME-sniffing protection enabled.' };
                return { score: 0, status: 'fail', hint: 'Add: X-Content-Type-Options: nosniff' };
            }
        },
        {
            name: 'X-Frame-Options',
            key: 'x-frame-options',
            weight: 15,
            evaluate: (v) => {
                if (v && /^(deny|sameorigin)$/i.test(v.trim())) return { score: 15, status: 'pass', hint: 'Clickjacking protection enabled.' };
                if (parsed['content-security-policy'] && /frame-ancestors/i.test(parsed['content-security-policy'])) {
                    return { score: 15, status: 'pass', hint: 'Covered by CSP frame-ancestors directive.' };
                }
                return { score: 0, status: 'fail', hint: 'Add: X-Frame-Options: DENY (or SAMEORIGIN) or CSP frame-ancestors.' };
            }
        },
        {
            name: 'Referrer-Policy',
            key: 'referrer-policy',
            weight: 15,
            evaluate: (v) => {
                if (!v) return { score: 0, status: 'fail', hint: 'Add: Referrer-Policy: strict-origin-when-cross-origin' };
                if (/no-referrer|strict-origin/i.test(v)) return { score: 15, status: 'pass', hint: 'Privacy-preserving Referrer-Policy set.' };
                return { score: 8, status: 'warn', hint: 'Prefer strict-origin-when-cross-origin or no-referrer.' };
            }
        },
        {
            name: 'Permissions-Policy',
            key: 'permissions-policy',
            weight: 10,
            evaluate: (v) => {
                if (v) return { score: 10, status: 'pass', hint: 'Browser feature permissions restricted.' };
                return { score: 0, status: 'fail', hint: 'Add: Permissions-Policy: camera=(), microphone=(), geolocation=()' };
            }
        }
    ];

    let totalScore = 0;
    const items = checks.map((c) => {
        const value = parsed[c.key] || '';
        const res = c.evaluate(value);
        totalScore += res.score;
        return { name: c.name, value: value || '(missing)', weight: c.weight, ...res };
    });

    let grade = 'F';
    if (totalScore >= 95) grade = 'A+';
    else if (totalScore >= 85) grade = 'A';
    else if (totalScore >= 75) grade = 'B';
    else if (totalScore >= 60) grade = 'C';
    else if (totalScore >= 40) grade = 'D';

    return { score: totalScore, grade, items, parsed };
}

export function expandIPv6(addr) {
    const g = addr.split('::');
    const l = g[0] ? g[0].split(':') : [];
    const r = g.length > 1 && g[1] ? g[1].split(':') : [];
    const m = Array(Math.max(0, 8 - l.length - r.length)).fill('0000');
    return [...l, ...m, ...r].map((x) => x.padStart(4, '0')).slice(0, 8).join(':');
}

export function compressIPv6(full) {
    const groups = full.split(':').map((g) => g.replace(/^0+/, '') || '0');
    let best = { start: -1, len: 0 };
    let cur = { start: -1, len: 0 };
    groups.forEach((g, i) => {
        if (g === '0') {
            if (cur.start < 0) cur.start = i;
            cur.len++;
        } else {
            if (cur.len > best.len) best = { ...cur };
            cur = { start: -1, len: 0 };
        }
    });
    if (cur.len > best.len) best = { ...cur };
    if (best.len < 2) return groups.join(':');
    const left = groups.slice(0, best.start);
    const right = groups.slice(best.start + best.len);
    return (left.length ? left.join(':') : '') + '::' + (right.length ? right.join(':') : '');
}

export function isValidIPv6(addr) {
    if (!addr || typeof addr !== 'string') return false;
    return /^([0-9a-f]{4}:){7}[0-9a-f]{4}$/i.test(expandIPv6(addr));
}

export function getIPv6Type(addr) {
    const exp = expandIPv6(addr).toLowerCase();
    if (exp.startsWith('fe80')) return 'Link-Local';
    if (exp.startsWith('fc') || exp.startsWith('fd')) return 'Unique Local';
    if (exp.startsWith('ff')) return 'Multicast';
    if (exp === '0000:0000:0000:0000:0000:0000:0000:0001') return 'Loopback';
    if (exp === '0000:0000:0000:0000:0000:0000:0000:0000') return 'Unspecified';
    return 'Global Unicast';
}

const OUI_DB = {
    '00:50:56': 'VMware', '00:0C:29': 'VMware', '00:1A:11': 'Google', '3C:22:FB': 'Apple',
    'A4:83:E7': 'Apple', 'F8:FF:C2': 'Apple', '00:15:5D': 'Microsoft Hyper-V',
    '00:1B:21': 'Intel', '00:1E:67': 'Intel', 'B4:96:91': 'Intel',
    'DC:A6:32': 'Raspberry Pi', 'B8:27:EB': 'Raspberry Pi',
    '00:1A:2B': 'Ayecom', 'F0:DE:F1': 'Samsung', '00:26:37': 'Samsung',
    'B8:AE:ED': 'Intel', '2C:F0:5D': 'Micro-Star', 'D8:BB:C1': 'Micro-Star',
    '04:D4:C4': 'ASUSTek', 'AC:22:0B': 'ASUSTek', 'E4:5F:01': 'Raspberry Pi',
    '00:E0:4C': 'Realtek', '74:DA:38': 'Edimax', '50:C7:BF': 'TP-Link'
};

export function lookupMac(mac) {
    if (!mac || typeof mac !== 'string') return null;
    const clean = mac.replace(/[-.:]/g, ':').toUpperCase();
    const parts = clean.split(':');
    if (parts.length !== 6 || !parts.every((p) => /^[0-9A-F]{2}$/.test(p))) return { valid: false };
    const prefix = parts.slice(0, 3).join(':');
    return { valid: true, prefix, vendor: OUI_DB[prefix] || 'Unknown Vendor', formatted: parts.join(':') };
}

export function formatBandwidth(bits) {
    if (bits >= 1e12) return (bits / 1e12).toFixed(2) + ' Tbps';
    if (bits >= 1e9) return (bits / 1e9).toFixed(2) + ' Gbps';
    if (bits >= 1e6) return (bits / 1e6).toFixed(2) + ' Mbps';
    if (bits >= 1e3) return (bits / 1e3).toFixed(2) + ' Kbps';
    return bits + ' bps';
}

export function calcBandwidth(fileSize, fileSizeUnit, speed, speedUnit) {
    const sizeMultipliers = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 };
    const speedMultipliers = { Kbps: 1e3, Mbps: 1e6, Gbps: 1e9 };
    const bytes = fileSize * (sizeMultipliers[fileSizeUnit] || 1);
    const bps = speed * (speedMultipliers[speedUnit] || 1e6);
    if (bps <= 0) return null;
    return { bps, totalBits: bytes * 8, seconds: (bytes * 8) / bps };
}

export const PORT_REFERENCE = {
    21: 'FTP', 22: 'SSH', 23: 'Telnet', 25: 'SMTP', 53: 'DNS', 80: 'HTTP', 110: 'POP3',
    143: 'IMAP', 443: 'HTTPS', 993: 'IMAPS', 995: 'POP3S', 3306: 'MySQL',
    5432: 'PostgreSQL', 6379: 'Redis', 8080: 'HTTP-Alt', 27017: 'MongoDB'
};

export function lookupPort(port) {
    const p = parseInt(port, 10);
    if (isNaN(p) || p < 0 || p > 65535) return null;
    return { port: p, service: PORT_REFERENCE[p] || 'Unknown', range: p < 1024 ? 'Well-known' : p < 49152 ? 'Registered' : 'Dynamic' };
}

export function formatTime(seconds) {
    if (seconds < 60) return `${seconds.toFixed(1)}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
    return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}
