/**
 * qr-encoders.js — Pure client-side QR payload builders, WCAG contrast validator,
 * and CSV bulk parser for QR Studio. Zero external dependencies.
 */
(function (root) {
  'use strict';

  function escWifi(val) {
    return String(val || '').replace(/([\\;,:"])/g, '\\$1');
  }

  function formatIcsDate(val) {
    if (!val) return '';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return '';
    return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  }

  function sanitizeFilename(raw, fallback) {
    const clean = String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/https?:\/\//g, '')
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    return clean || fallback || 'qr-code';
  }

  const encoders = {
    url(v) {
      const raw = String(v.url || '').trim();
      if (!raw) return 'https://quickutils.top';
      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) return raw;
      return 'https://' + raw;
    },
    text(v) {
      return String(v.text || '').trim() || 'Hello from QR Studio';
    },
    wifi(v) {
      const enc = v.enc || 'nopass';
      const ssid = escWifi(v.ssid || '');
      const pass = enc === 'nopass' ? '' : escWifi(v.pass || '');
      const hidden = v.hidden ? 'H:true;' : '';
      return `WIFI:T:${enc};S:${ssid};P:${pass};${hidden};`;
    },
    vcard(v) {
      const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
      if (v.name) lines.push(`FN:${v.name.trim()}`);
      if (v.org) lines.push(`ORG:${v.org.trim()}`);
      if (v.title) lines.push(`TITLE:${v.title.trim()}`);
      if (v.phone) lines.push(`TEL:${v.phone.trim()}`);
      if (v.email) lines.push(`EMAIL:${v.email.trim()}`);
      if (v.url) lines.push(`URL:${v.url.trim()}`);
      lines.push('END:VCARD');
      return lines.join('\n');
    },
    email(v) {
      const addr = String(v.addr || '').trim();
      const params = [];
      if (v.subj) params.push(`subject=${encodeURIComponent(v.subj.trim())}`);
      if (v.body) params.push(`body=${encodeURIComponent(v.body.trim())}`);
      return `mailto:${addr}${params.length ? '?' + params.join('&') : ''}`;
    },
    phone(v) {
      const num = String(v.num || '').trim().replace(/[^\d+]/g, '');
      return `tel:${num}`;
    },
    upi(v) {
      const pa = String(v.pa || '').trim();
      const params = [`pa=${encodeURIComponent(pa)}`];
      if (v.pn) params.push(`pn=${encodeURIComponent(v.pn.trim())}`);
      if (v.am && Number(v.am) > 0) params.push(`am=${encodeURIComponent(String(Number(v.am).toFixed(2)))}`);
      params.push(`cu=${encodeURIComponent((v.cu || 'INR').trim().toUpperCase())}`);
      if (v.tn) params.push(`tn=${encodeURIComponent(v.tn.trim())}`);
      return `upi://pay?${params.join('&')}`;
    },
    calendar(v) {
      const start = formatIcsDate(v.start);
      const end = formatIcsDate(v.end) || start;
      const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'BEGIN:VEVENT',
        `SUMMARY:${String(v.summary || 'Event').trim()}`,
      ];
      if (start) lines.push(`DTSTART:${start}`);
      if (end) lines.push(`DTEND:${end}`);
      if (v.location) lines.push(`LOCATION:${String(v.location).trim()}`);
      if (v.desc) lines.push(`DESCRIPTION:${String(v.desc).trim().replace(/\n/g, '\\n')}`);
      lines.push('END:VEVENT', 'END:VCALENDAR');
      return lines.join('\n');
    },
    sms(v) {
      const num = String(v.num || '').trim().replace(/[^\d+]/g, '');
      const msg = String(v.msg || '').trim();
      if (v.channel === 'whatsapp') {
        const waNum = num.replace(/^\+/, '');
        return `https://wa.me/${waNum}${msg ? `?text=${encodeURIComponent(msg)}` : ''}`;
      }
      return `SMSTO:${num}:${msg}`;
    },
    geo(v) {
      const lat = Number(v.lat);
      const lng = Number(v.lng);
      const safeLat = Number.isFinite(lat) ? lat.toFixed(6) : '0';
      const safeLng = Number.isFinite(lng) ? lng.toFixed(6) : '0';
      const label = String(v.label || '').trim();
      return label
        ? `geo:${safeLat},${safeLng}?q=${safeLat},${safeLng}(${encodeURIComponent(label)})`
        : `geo:${safeLat},${safeLng}`;
    },
  };

  // ── WCAG 2.1 Color Contrast Utilities ──
  function hexToRgb(hex) {
    const clean = String(hex || '').replace('#', '').trim();
    if (/^[0-9a-f]{3}$/i.test(clean)) {
      return {
        r: parseInt(clean[0] + clean[0], 16),
        g: parseInt(clean[1] + clean[1], 16),
        b: parseInt(clean[2] + clean[2], 16),
      };
    }
    if (/^[0-9a-f]{6}$/i.test(clean)) {
      return {
        r: parseInt(clean.slice(0, 2), 16),
        g: parseInt(clean.slice(2, 4), 16),
        b: parseInt(clean.slice(4, 6), 16),
      };
    }
    return { r: 0, g: 0, b: 0 };
  }

  function relativeLuminance(hex) {
    const { r, g, b } = hexToRgb(hex);
    const toLin = c => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
  }

  function contrastRatio(hexA, hexB) {
    const l1 = relativeLuminance(hexA);
    const l2 = relativeLuminance(hexB);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function evaluateScannability(fgHex, bgHex, transparentBg) {
    const effectiveBg = transparentBg ? '#ffffff' : bgHex;
    const fgLum = relativeLuminance(fgHex);
    const bgLum = relativeLuminance(effectiveBg);
    const ratio = contrastRatio(fgHex, effectiveBg);
    const inverted = !transparentBg && fgLum > bgLum + 0.08;

    let status = 'ok';
    let label = `Contrast ${ratio.toFixed(1)}:1 · Excellent`;
    const warnings = [];

    if (ratio < 3.0) {
      status = 'error';
      label = `Contrast ${ratio.toFixed(1)}:1 · Too Low`;
      warnings.push('Contrast ratio is below 3.0:1. Many phone cameras will fail to scan this QR code.');
    } else if (ratio < 4.5) {
      status = 'warn';
      label = `Contrast ${ratio.toFixed(1)}:1 · Marginal`;
      warnings.push('Contrast is below 4.5:1. Darken the foreground or lighten the background for reliable scanning.');
    }

    if (inverted) {
      if (status === 'ok') status = 'warn';
      warnings.push('Inverted colors (light modules on dark background). Some older scanners fail on inverted QR codes.');
    }

    if (transparentBg) {
      warnings.push('Transparent background: place on a bright, uncluttered surface when printing or sharing.');
    }

    return { ratio, status, label, inverted, warnings };
  }

  // ── Bulk CSV / Multiline Parser ──
  function parseBulkText(text) {
    const lines = String(text || '')
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);

    const items = [];
    lines.forEach((line, idx) => {
      // Skip optional CSV header row
      if (idx === 0 && /^filename\s*,\s*data$/i.test(line)) return;

      // Support quoted CSV: "my-file","https://example.com?a=1,2"
      const m = line.match(/^(?:"([^"]*)"|([^,]+))\s*,\s*(?:"([^"]*)"|(.+))$/);
      if (m) {
        const rawName = (m[1] !== undefined ? m[1] : m[2]).trim();
        const rawData = (m[3] !== undefined ? m[3] : m[4]).trim();
        if (rawData) {
          items.push({
            filename: sanitizeFilename(rawName, `qr-${idx + 1}`),
            label: rawName || rawData.slice(0, 32),
            data: rawData,
          });
          return;
        }
      }

      items.push({
        filename: sanitizeFilename(line, `qr-${idx + 1}`),
        label: line.length > 36 ? line.slice(0, 35) + '…' : line,
        data: line,
      });
    });

    return items;
  }

  const api = {
    encoders,
    hexToRgb,
    relativeLuminance,
    contrastRatio,
    evaluateScannability,
    parseBulkText,
    sanitizeFilename,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.QREncoders = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
