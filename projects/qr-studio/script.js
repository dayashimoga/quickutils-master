/* QR Studio v2 — Client-Side Engine, Bulk ZIP/PDF, Scanner & Persistence */
(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const $$ = s => document.querySelectorAll(s);

  const HISTORY_KEY = 'qr_studio_history_v2';
  const PRESETS_KEY = 'qr_studio_presets_v2';
  const MAX_HISTORY = 20;

  const CURATED_PRESETS = [
    { name: 'Classic', fg: '#111827', fg2: '#111827', bg: '#ffffff', grad: 'solid', dot: 'square', corner: 'square', pupil: 'square', angle: 0 },
    { name: 'Indigo', fg: '#312e81', fg2: '#7c5cff', bg: '#ffffff', grad: 'linear', dot: 'rounded', corner: 'extra-rounded', pupil: 'dot', angle: 45 },
    { name: 'Emerald', fg: '#064e3b', fg2: '#10b981', bg: '#ffffff', grad: 'linear', dot: 'classy-rounded', corner: 'extra-rounded', pupil: 'dot', angle: 135 },
    { name: 'Ocean', fg: '#0f172a', fg2: '#2563eb', bg: '#f8fafc', grad: 'radial', dot: 'dots', corner: 'dot', pupil: 'dot', angle: 0 },
    { name: 'Sunset', fg: '#9a3412', fg2: '#db2777', bg: '#fffaf5', grad: 'linear', dot: 'rounded', corner: 'extra-rounded', pupil: 'dot', angle: 45 },
  ];

  // State
  let currentType = 'url';
  let currentEcc = 'M';
  let currentGrad = 'solid';
  let logoDataUrl = null;
  let qrInstance = null;
  let renderTimer = null;
  let bulkItems = [];
  let scanStream = null;
  let scanRaf = null;
  let barcodeDetector = null;

  // ── Icons & Toasts ──
  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function showToast(msg, kind = 'ok') {
    const stack = $('#toastStack');
    const el = document.createElement('div');
    el.className = `qr-toast ${kind}`;
    const iconName = kind === 'err' ? 'alert-circle' : kind === 'info' ? 'info' : 'check-circle-2';
    el.innerHTML = `<i data-lucide="${iconName}" class="icon-sm"></i><span></span>`;
    el.querySelector('span').textContent = msg;
    stack.appendChild(el);
    refreshIcons();
    setTimeout(() => { el.remove(); }, 3000);
  }

  // ── Theme Toggle ──
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('qu_theme', theme);
    const btn = $('#themeBtn');
    if (btn) {
      btn.innerHTML = `<i data-lucide="${theme === 'light' ? 'moon' : 'sun'}" class="icon"></i>`;
      refreshIcons();
    }
  }
  applyTheme(localStorage.getItem('qu_theme') === 'light' ? 'light' : 'dark');
  $('#themeBtn').addEventListener('click', () => {
    applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  });

  // ── Workspace Tabs (Create / Bulk / Scan) ──
  $$('.main-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const view = tab.dataset.view;
      $$('.main-tab').forEach(t => {
        t.classList.toggle('active', t === tab);
        t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
      });
      $$('.view-pane').forEach(p => p.classList.toggle('active', p.id === `view-${view}`));
      if (view !== 'scan') stopCamera();
    });
  });

  // ── Content Type Tabs ──
  $$('.type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      $$('.type-btn').forEach(b => b.classList.toggle('active', b === btn));
      $$('.type-panel').forEach(p => p.classList.toggle('active', p.id === `type-${btn.dataset.type}`));
      currentType = btn.dataset.type;
      scheduleRender();
    });
  });

  // ── Payload Builder ──
  function getPayload() {
    const enc = window.QREncoders.encoders;
    switch (currentType) {
      case 'url': return enc.url({ url: $('#qrUrl').value });
      case 'text': return enc.text({ text: $('#qrText').value });
      case 'wifi': return enc.wifi({ ssid: $('#wifiSsid').value, pass: $('#wifiPass').value, enc: $('#wifiEnc').value, hidden: $('#wifiHidden').checked });
      case 'vcard': return enc.vcard({ name: $('#vcName').value, org: $('#vcOrg').value, title: $('#vcTitle').value, phone: $('#vcPhone').value, email: $('#vcEmail').value, url: $('#vcUrl').value });
      case 'email': return enc.email({ addr: $('#emailAddr').value, subj: $('#emailSubj').value, body: $('#emailBody').value });
      case 'phone': return enc.phone({ num: $('#phoneNum').value });
      case 'upi': return enc.upi({ pa: $('#upiPa').value, pn: $('#upiPn').value, am: $('#upiAm').value, cu: $('#upiCu').value, tn: $('#upiTn').value });
      case 'calendar': return enc.calendar({ summary: $('#calSummary').value, start: $('#calStart').value, end: $('#calEnd').value, location: $('#calLocation').value, desc: $('#calDesc').value });
      case 'sms': return enc.sms({ channel: $('#smsChannel').value, num: $('#smsNum').value, msg: $('#smsMsg').value });
      case 'geo': return enc.geo({ lat: $('#geoLat').value, lng: $('#geoLng').value, label: $('#geoLabel').value });
      default: return enc.url({ url: 'https://quickutils.top' });
    }
  }

  // ── Style Options Builder ──
  function getFrameText() {
    const preset = $('#framePreset').value;
    if (preset === 'custom') return ($('#frameCustomText').value || 'SCAN ME').trim().toUpperCase();
    return preset;
  }

  function buildQrOptions(data, sizeOverride) {
    const size = sizeOverride || parseInt($('#qrSize').value, 10) || 512;
    const margin = parseInt($('#qrMargin').value, 10) || 16;
    const fg = normalizeHex($('#qrFgHex').value, '#111827');
    const fg2 = normalizeHex($('#qrFg2Hex').value, '#6366f1');
    const bg = normalizeHex($('#qrBgHex').value, '#ffffff');
    const transparent = $('#transparentBg').checked;
    const angle = parseInt($('#gradAngle').value, 10) || 45;

    const dotsOptions = { type: $('#dotStyle').value };
    if (currentGrad === 'solid') {
      dotsOptions.color = fg;
    } else {
      dotsOptions.gradient = {
        type: currentGrad,
        rotation: (angle * Math.PI) / 180,
        colorStops: [
          { offset: 0, color: fg },
          { offset: 1, color: fg2 },
        ],
      };
    }

    return {
      width: size,
      height: size,
      type: 'canvas',
      data,
      margin,
      qrOptions: { errorCorrectionLevel: currentEcc },
      dotsOptions,
      cornersSquareOptions: { type: $('#cornerSquareStyle').value, color: fg },
      cornersDotOptions: { type: $('#cornerDotStyle').value, color: fg },
      backgroundOptions: { color: transparent ? 'transparent' : bg },
      image: logoDataUrl || undefined,
      imageOptions: {
        crossOrigin: 'anonymous',
        margin: 6,
        imageSize: 0.36,
        hideBackgroundDots: true,
      },
    };
  }

  function normalizeHex(val, fallback) {
    const s = String(val || '').trim();
    if (/^#[0-9a-f]{6}$/i.test(s)) return s;
    if (/^[0-9a-f]{6}$/i.test(s)) return '#' + s;
    return fallback;
  }

  // ── Contrast Validator UI ──
  function updateContrastBadge() {
    const fg = normalizeHex($('#qrFgHex').value, '#111827');
    const bg = normalizeHex($('#qrBgHex').value, '#ffffff');
    const transparent = $('#transparentBg').checked;
    const res = window.QREncoders.evaluateScannability(fg, bg, transparent);

    const badge = $('#scanBadge');
    badge.className = `scan-badge ${res.status}`;
    const iconName = res.status === 'ok' ? 'shield-check' : res.status === 'warn' ? 'alert-triangle' : 'shield-alert';
    badge.innerHTML = `<i data-lucide="${iconName}" class="icon-sm"></i><span>${res.label}</span>`;

    const warnBox = $('#scanWarnings');
    if (res.warnings.length > 0) {
      warnBox.className = `scan-warnings visible ${res.status === 'error' ? 'error' : ''}`;
      warnBox.innerHTML = res.warnings.map(w => `• ${w}`).join('<br>');
    } else {
      warnBox.className = 'scan-warnings';
      warnBox.innerHTML = '';
    }
    refreshIcons();
  }

  // ── Live Debounced Render (150ms) ──
  function renderNow() {
    if (typeof window.QRCodeStyling !== 'function') {
      $('#qrDataInfo').textContent = 'QR engine failed to load. Check network connection.';
      return;
    }

    const data = getPayload();
    const size = parseInt($('#qrSize').value, 10) || 512;
    const margin = parseInt($('#qrMargin').value, 10) || 16;
    $('#qrSizeVal').textContent = `${size}px`;
    $('#qrMarginVal').textContent = `${margin}px`;
    $('#gradAngleVal').textContent = `${$('#gradAngle').value}°`;

    const opts = buildQrOptions(data, 512);
    if (!qrInstance) {
      qrInstance = new window.QRCodeStyling(opts);
      const mount = $('#qrMount');
      mount.innerHTML = '';
      qrInstance.append(mount);
    } else {
      qrInstance.update(opts);
    }

    // Update Frame Preview
    const frameText = getFrameText();
    const shell = $('#frameShell');
    const framePos = $('#framePos').value;
    shell.classList.toggle('has-frame', Boolean(frameText));
    shell.classList.toggle('frame-top', framePos === 'top');
    $('#frameLabel').textContent = frameText || '';

    $('#qrDataInfo').textContent = `${currentType.toUpperCase()} · ${data.length} chars · ${size}px · ECC ${currentEcc}`;
    updateContrastBadge();
  }

  function scheduleRender() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(renderNow, 150);
  }

  // Bind all form inputs for real-time preview
  $$('#view-create input, #view-create select, #view-create textarea').forEach(el => {
    if (el.id === 'logoInput') return;
    el.addEventListener('input', () => {
      if (el.id === 'qrFg') $('#qrFgHex').value = el.value;
      if (el.id === 'qrFgHex' && /^#[0-9a-f]{6}$/i.test(el.value)) $('#qrFg').value = el.value;
      if (el.id === 'qrBg') $('#qrBgHex').value = el.value;
      if (el.id === 'qrBgHex' && /^#[0-9a-f]{6}$/i.test(el.value)) $('#qrBg').value = el.value;
      if (el.id === 'qrFg2') $('#qrFg2Hex').value = el.value;
      if (el.id === 'qrFg2Hex' && /^#[0-9a-f]{6}$/i.test(el.value)) $('#qrFg2').value = el.value;
      if (el.id === 'framePreset') $('#frameCustomWrap').classList.toggle('hidden', el.value !== 'custom');
      scheduleRender();
    });
    el.addEventListener('change', scheduleRender);
  });

  // Swap colors
  $('#swapColorsBtn').addEventListener('click', () => {
    const fg = $('#qrFgHex').value;
    const bg = $('#qrBgHex').value;
    $('#qrFg').value = $('#qrFgHex').value = normalizeHex(bg, '#ffffff');
    $('#qrBg').value = $('#qrBgHex').value = normalizeHex(fg, '#111827');
    scheduleRender();
  });

  // Gradient mode segmented bar
  $$('#gradModeBar .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      $$('#gradModeBar .seg-btn').forEach(b => b.classList.toggle('active', b === btn));
      currentGrad = btn.dataset.grad;
      $('#gradEndRow').classList.toggle('hidden', currentGrad === 'solid');
      scheduleRender();
    });
  });

  // ECC segmented pill bar
  function setEcc(level, autoNote) {
    currentEcc = level;
    $$('#eccBar .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.ecc === level));
    $('#eccAutoHint').textContent = autoNote || '';
  }
  $$('#eccBar .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      setEcc(btn.dataset.ecc, '');
      scheduleRender();
    });
  });

  // ── Drag-and-Drop Logo Overlay ──
  const dropzone = $('#logoDropzone');
  const logoInput = $('#logoInput');

  function handleLogoFile(file) {
    if (!file) return;
    if (!/^image\/(png|svg\+xml|jpeg|webp)$/i.test(file.type)) {
      showToast('Please upload a PNG, SVG, JPG, or WebP logo.', 'err');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      logoDataUrl = reader.result;
      $('#logoThumb').src = logoDataUrl;
      $('#logoName').textContent = file.name;
      $('#logoPreviewBar').classList.remove('hidden');
      setEcc('H', 'Auto-bumped to H for logo');
      showToast('Logo added — ECC bumped to H (30%).', 'ok');
      renderNow();
    };
    reader.readAsDataURL(file);
  }

  dropzone.addEventListener('click', () => logoInput.click());
  dropzone.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') logoInput.click(); });
  logoInput.addEventListener('change', e => handleLogoFile(e.target.files[0]));
  dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('dragover'); });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', e => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) handleLogoFile(e.dataTransfer.files[0]);
  });
  $('#removeLogoBtn').addEventListener('click', () => {
    logoDataUrl = null;
    logoInput.value = '';
    $('#logoPreviewBar').classList.add('hidden');
    $('#eccAutoHint').textContent = '';
    renderNow();
  });

  // ── Presets (Curated + Custom Saved) ──
  function loadCustomPresets() {
    try { return JSON.parse(localStorage.getItem(PRESETS_KEY) || '[]'); } catch { return []; }
  }
  function applyPreset(p) {
    $('#qrFg').value = $('#qrFgHex').value = p.fg;
    $('#qrFg2').value = $('#qrFg2Hex').value = p.fg2 || p.fg;
    $('#qrBg').value = $('#qrBgHex').value = p.bg;
    $('#dotStyle').value = p.dot;
    $('#cornerSquareStyle').value = p.corner;
    $('#cornerDotStyle').value = p.pupil;
    $('#gradAngle').value = p.angle || 45;
    currentGrad = p.grad || 'solid';
    $$('#gradModeBar .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.grad === currentGrad));
    $('#gradEndRow').classList.toggle('hidden', currentGrad === 'solid');
    renderNow();
  }
  function renderPresets() {
    const all = [...CURATED_PRESETS, ...loadCustomPresets()];
    const row = $('#presetRow');
    row.innerHTML = '';
    all.forEach(p => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'preset-chip';
      const swatch = p.grad === 'solid' ? p.fg : `linear-gradient(135deg, ${p.fg}, ${p.fg2 || p.fg})`;
      chip.innerHTML = `<span class="preset-dot" style="background:${swatch}"></span><span></span>`;
      chip.querySelector('span:last-child').textContent = p.name;
      chip.addEventListener('click', () => { applyPreset(p); showToast(`Applied "${p.name}" preset`, 'info'); });
      row.appendChild(chip);
    });
  }
  $('#savePresetBtn').addEventListener('click', () => {
    const name = prompt('Name this custom style preset:', 'My Brand');
    if (!name || !name.trim()) return;
    const custom = loadCustomPresets();
    custom.push({
      name: name.trim().slice(0, 18),
      fg: normalizeHex($('#qrFgHex').value, '#111827'),
      fg2: normalizeHex($('#qrFg2Hex').value, '#6366f1'),
      bg: normalizeHex($('#qrBgHex').value, '#ffffff'),
      grad: currentGrad,
      dot: $('#dotStyle').value,
      corner: $('#cornerSquareStyle').value,
      pupil: $('#cornerDotStyle').value,
      angle: parseInt($('#gradAngle').value, 10) || 45,
    });
    localStorage.setItem(PRESETS_KEY, JSON.stringify(custom.slice(-8)));
    renderPresets();
    showToast(`Saved preset "${name.trim()}"`, 'ok');
  });

  // ── Export Compositor (Supports Optional CTA Frame) ──
  async function renderExportCanvas(data, size) {
    const temp = new window.QRCodeStyling(buildQrOptions(data, size));
    const blob = await temp.getRawData('png');
    const frameText = getFrameText();
    if (!frameText) {
      const img = await blobToImage(blob);
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      c.getContext('2d').drawImage(img, 0, 0, size, size);
      return c;
    }

    const img = await blobToImage(blob);
    const pad = Math.round(size * 0.05);
    const bannerH = Math.round(size * 0.14);
    const c = document.createElement('canvas');
    c.width = size + pad * 2;
    c.height = size + pad * 2 + bannerH;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#11121a';
    roundRect(ctx, 0, 0, c.width, c.height, Math.round(size * 0.05));
    ctx.fill();
    ctx.strokeStyle = '#7c5cff';
    ctx.lineWidth = Math.max(4, Math.round(size * 0.01));
    roundRect(ctx, 2, 2, c.width - 4, c.height - 4, Math.round(size * 0.05));
    ctx.stroke();

    const isTop = $('#framePos').value === 'top';
    const qrY = isTop ? bannerH + pad : pad;
    const textY = isTop ? bannerH * 0.62 : size + pad + bannerH * 0.62;
    ctx.drawImage(img, pad, qrY, size, size);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(size * 0.075)}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(frameText, c.width / 2, textY);
    return c;
  }

  function blobToImage(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = err => { URL.revokeObjectURL(url); reject(err); };
      img.src = url;
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  $('#downloadPng').addEventListener('click', async () => {
    try {
      const data = getPayload();
      const size = parseInt($('#qrSize').value, 10) || 512;
      const canvas = await renderExportCanvas(data, size);
      const a = document.createElement('a');
      a.download = `qr-${window.QREncoders.sanitizeFilename(data)}.png`;
      a.href = canvas.toDataURL('image/png');
      a.click();
      saveToHistory(currentType, data);
      showToast('PNG downloaded!', 'ok');
    } catch (e) {
      showToast('Failed to export PNG.', 'err');
    }
  });

  $('#downloadSvg').addEventListener('click', async () => {
    try {
      const data = getPayload();
      const size = parseInt($('#qrSize').value, 10) || 512;
      const svgOpts = { ...buildQrOptions(data, size), type: 'svg' };
      const temp = new window.QRCodeStyling(svgOpts);
      const blob = await temp.getRawData('svg');
      const a = document.createElement('a');
      a.download = `qr-${window.QREncoders.sanitizeFilename(data)}.svg`;
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      saveToHistory(currentType, data);
      showToast('SVG downloaded!', 'ok');
    } catch (e) {
      showToast('Failed to export SVG.', 'err');
    }
  });

  $('#copyQr').addEventListener('click', async () => {
    try {
      const canvas = await renderExportCanvas(getPayload(), 512);
      canvas.toBlob(async blob => {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          showToast('QR image copied to clipboard!', 'ok');
        } catch {
          showToast('Clipboard image copy blocked by browser — use Download PNG.', 'info');
        }
      });
    } catch {
      showToast('Could not copy QR image.', 'err');
    }
  });

  // ── History Persistence (Last 20) ──
  function loadHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; }
  }
  function saveToHistory(type, data) {
    const list = loadHistory().filter(item => item.data !== data);
    list.unshift({
      type,
      data,
      fg: normalizeHex($('#qrFgHex').value, '#111827'),
      bg: normalizeHex($('#qrBgHex').value, '#ffffff'),
      ts: new Date().toLocaleDateString(),
    });
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, MAX_HISTORY)));
    renderHistory();
  }
  function renderHistory() {
    const list = loadHistory();
    const grid = $('#historyGrid');
    if (!list.length) {
      grid.innerHTML = '<p style="color:var(--qr-muted);font-size:0.83rem;margin:0;">Click "Save to Recent History" or download a QR code to keep your last 20 codes here offline.</p>';
      return;
    }
    grid.innerHTML = '';
    list.forEach(item => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'history-item';
      el.innerHTML = `<strong></strong><span></span><small></small>`;
      el.querySelector('strong').textContent = item.type;
      el.querySelector('span').textContent = item.data;
      el.querySelector('small').textContent = `Saved ${item.ts}`;
      el.addEventListener('click', () => {
        $$('.type-btn').forEach(b => b.classList.toggle('active', b.dataset.type === 'text'));
        $$('.type-panel').forEach(p => p.classList.toggle('active', p.id === 'type-text'));
        currentType = 'text';
        $('#qrText').value = item.data;
        renderNow();
        showToast('Loaded code from history.', 'info');
      });
      grid.appendChild(el);
    });
  }
  $('#saveHistoryBtn').addEventListener('click', () => {
    saveToHistory(currentType, getPayload());
    showToast('Saved to recent history.', 'ok');
  });
  $('#clearHistoryBtn').addEventListener('click', () => {
    localStorage.removeItem(HISTORY_KEY);
    renderHistory();
    showToast('History cleared.', 'info');
  });

  // ── Bulk Generator + CSV + ZIP + Printable PDF ──
  $('#bulkCsvInput').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      $('#bulkInput').value = reader.result;
      showToast(`Loaded ${file.name}`, 'info');
    };
    reader.readAsText(file);
  });

  $('#bulkBtn').addEventListener('click', async () => {
    const parsed = window.QREncoders.parseBulkText($('#bulkInput').value);
    if (!parsed.length) {
      showToast('Paste at least one line or upload a CSV first.', 'err');
      return;
    }
    const container = $('#bulkResults');
    container.innerHTML = '';
    $('#bulkStatus').textContent = `Generating ${parsed.length} QR codes…`;
    bulkItems = [];

    for (const item of parsed) {
      const temp = new window.QRCodeStyling(buildQrOptions(item.data, 384));
      const blob = await temp.getRawData('png');
      const dataUrl = await blobToDataUrl(blob);
      bulkItems.push({ ...item, blob, dataUrl });

      const card = document.createElement('div');
      card.className = 'bulk-item';
      const img = document.createElement('img');
      img.src = dataUrl;
      img.alt = item.label;
      const p = document.createElement('p');
      p.textContent = item.label;
      card.appendChild(img);
      card.appendChild(p);
      container.appendChild(card);
    }

    $('#bulkZipBtn').disabled = false;
    $('#bulkPdfBtn').disabled = false;
    $('#bulkStatus').textContent = `Generated ${bulkItems.length} scannable QR codes.`;
    showToast(`Generated ${bulkItems.length} QR codes!`, 'ok');
  });

  function blobToDataUrl(blob) {
    return new Promise(resolve => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.readAsDataURL(blob);
    });
  }

  $('#bulkZipBtn').addEventListener('click', async () => {
    if (!bulkItems.length || !window.JSZip) return;
    const zip = new window.JSZip();
    const seen = new Map();
    bulkItems.forEach(item => {
      const count = seen.get(item.filename) || 0;
      seen.set(item.filename, count + 1);
      const uniqueName = count === 0 ? item.filename : `${item.filename}-${count + 1}`;
      zip.file(`${uniqueName}.png`, item.blob);
    });
    const out = await zip.generateAsync({ type: 'blob' });
    const a = document.createElement('a');
    a.download = `qr-studio-bulk-${Date.now()}.zip`;
    a.href = URL.createObjectURL(out);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    showToast(`Downloaded ZIP with ${bulkItems.length} QR codes.`, 'ok');
  });

  $('#bulkPdfBtn').addEventListener('click', () => {
    if (!bulkItems.length || !window.jspdf) return;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const cols = 3, rows = 4;
    const cellW = 58, cellH = 62, marginX = 18, marginY = 18;
    const qrSizeMm = 44;

    bulkItems.forEach((item, idx) => {
      if (idx > 0 && idx % (cols * rows) === 0) doc.addPage();
      const pageIdx = idx % (cols * rows);
      const col = pageIdx % cols;
      const row = Math.floor(pageIdx / cols);
      const x = marginX + col * cellW;
      const y = marginY + row * cellH;
      doc.setDrawColor(225);
      doc.rect(x, y, 52, 56);
      doc.addImage(item.dataUrl, 'PNG', x + 4, y + 3, qrSizeMm, qrSizeMm);
      doc.setFontSize(8);
      doc.text(item.label.slice(0, 26), x + 26, y + 52, { align: 'center' });
    });

    doc.save(`qr-studio-sheet-${Date.now()}.pdf`);
    showToast('Printable PDF sheet exported!', 'ok');
  });

  // ── Scanner / Verifier (BarcodeDetector + jsQR fallback) ──
  if ('BarcodeDetector' in window) {
    try {
      barcodeDetector = new window.BarcodeDetector({ formats: ['qr_code'] });
      $('#scannerEngineBadge').textContent = 'Native BarcodeDetector';
      $('#scannerEngineBadge').className = 'scan-badge ok';
    } catch {
      barcodeDetector = null;
    }
  }
  if (!barcodeDetector) {
    $('#scannerEngineBadge').textContent = 'jsQR Fallback Engine';
    $('#scannerEngineBadge').className = 'scan-badge ok';
  }

  async function decodeCanvas(canvas) {
    if (barcodeDetector) {
      try {
        const codes = await barcodeDetector.detect(canvas);
        if (codes && codes.length > 0) return codes[0].rawValue;
      } catch { /* fall through to jsQR */ }
    }
    if (window.jsQR) {
      const ctx = canvas.getContext('2d');
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const found = window.jsQR(imgData.data, imgData.width, imgData.height);
      if (found) return found.data;
    }
    return null;
  }

  function showDecodedResult(text, sourceLabel) {
    const out = $('#scanResult');
    if (!text) {
      out.textContent = `No QR code detected (${sourceLabel}). Try higher contrast, larger margin, or ECC H.`;
      $('#copyScanBtn').disabled = true;
      $('#openScanUrlBtn').classList.add('hidden');
      return;
    }
    out.textContent = text;
    $('#copyScanBtn').disabled = false;
    const isUrl = /^https?:\/\//i.test(text);
    $('#openScanUrlBtn').classList.toggle('hidden', !isUrl);
    if (isUrl) $('#openScanUrlBtn').href = text;
    showToast(`Decoded successfully (${sourceLabel})!`, 'ok');
  }

  async function verifyCurrentCreatedQr() {
    try {
      const canvas = await renderExportCanvas(getPayload(), 512);
      const decoded = await decodeCanvas(canvas);
      // Switch to Scan tab to show result cleanly
      const scanTab = $('.main-tab[data-view="scan"]');
      if (scanTab && !scanTab.classList.contains('active')) scanTab.click();
      showDecodedResult(decoded, 'Self-Verify');
      if (decoded && decoded === getPayload()) {
        $('#verifyNote').textContent = 'Verified: Decoded payload matches your input byte-for-byte.';
      }
    } catch {
      showToast('Self-verification failed.', 'err');
    }
  }
  $('#selfVerifyBtn').addEventListener('click', verifyCurrentCreatedQr);
  $('#verifyCurrentBtn').addEventListener('click', verifyCurrentCreatedQr);

  $('#scanFileInput').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    const img = await blobToImage(file);
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    const decoded = await decodeCanvas(c);
    showDecodedResult(decoded, file.name);
  });

  $('#copyScanBtn').addEventListener('click', () => {
    navigator.clipboard.writeText($('#scanResult').textContent || '').then(() => {
      showToast('Decoded text copied!', 'ok');
    }).catch(() => showToast('Copy failed.', 'err'));
  });

  function stopCamera() {
    if (scanRaf) { cancelAnimationFrame(scanRaf); scanRaf = null; }
    if (scanStream) { scanStream.getTracks().forEach(t => t.stop()); scanStream = null; }
    $('#scanVideo').classList.add('hidden');
    $('#scanPlaceholder').classList.remove('hidden');
    $('#startCamBtn').disabled = false;
    $('#stopCamBtn').disabled = true;
  }

  $('#startCamBtn').addEventListener('click', async () => {
    try {
      scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const video = $('#scanVideo');
      video.srcObject = scanStream;
      video.classList.remove('hidden');
      $('#scanPlaceholder').classList.add('hidden');
      $('#startCamBtn').disabled = true;
      $('#stopCamBtn').disabled = false;

      const tmp = document.createElement('canvas');
      const loop = async () => {
        if (!scanStream) return;
        if (video.readyState >= 2) {
          tmp.width = video.videoWidth;
          tmp.height = video.videoHeight;
          tmp.getContext('2d').drawImage(video, 0, 0);
          const decoded = await decodeCanvas(tmp);
          if (decoded) {
            showDecodedResult(decoded, 'Webcam');
            stopCamera();
            return;
          }
        }
        scanRaf = requestAnimationFrame(loop);
      };
      scanRaf = requestAnimationFrame(loop);
    } catch {
      showToast('Camera access denied or unavailable.', 'err');
    }
  });
  $('#stopCamBtn').addEventListener('click', stopCamera);

  // ── Service Worker (Offline PWA) ──
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // ── Init ──
  refreshIcons();
  renderPresets();
  renderHistory();
  renderNow();
})();
