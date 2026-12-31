/* meme-generator — Zero-Watermark Canvas Meme Studio */
'use strict';

(function () {
  const $ = s => document.querySelector(s);
  if (typeof QU !== 'undefined') QU.init({ kofi: true, discover: true });

  const canvas = $('#memeCanvas');
  const ctx = canvas.getContext('2d');
  let uploadedImg = null;

  const RATIOS = { '1:1': [800, 800], '16:9': [960, 540], '4:5': [800, 1000] };

  function drawPreset(preset, w, h) {
    if (preset === 'split') {
      ctx.fillStyle = '#1e1b4b'; ctx.fillRect(0, 0, w / 2, h);
      ctx.fillStyle = '#064e3b'; ctx.fillRect(w / 2, 0, w / 2, h);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();
      return;
    }
    const g = ctx.createLinearGradient(0, 0, w, h);
    if (preset === 'sunset') { g.addColorStop(0, '#f97316'); g.addColorStop(1, '#db2777'); }
    else if (preset === 'terminal') { g.addColorStop(0, '#052e16'); g.addColorStop(1, '#0f172a'); }
    else if (preset === 'classic') { g.addColorStop(0, '#18181b'); g.addColorStop(1, '#27272a'); }
    else { g.addColorStop(0, '#312e81'); g.addColorStop(0.5, '#6366f1'); g.addColorStop(1, '#0f172a'); }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function wrapLines(text, maxWidth) {
    const words = text.toUpperCase().split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (const word of words) {
      const test = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && cur) {
        lines.push(cur); cur = word;
      } else cur = test;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function render() {
    const [w, h] = RATIOS[$('#aspectRatio').value] || [800, 800];
    canvas.width = w; canvas.height = h;
    ctx.clearRect(0, 0, w, h);

    if (uploadedImg) {
      const scale = Math.max(w / uploadedImg.width, h / uploadedImg.height);
      const dw = uploadedImg.width * scale, dh = uploadedImg.height * scale;
      ctx.drawImage(uploadedImg, (w - dw) / 2, (h - dh) / 2, dw, dh);
    } else {
      drawPreset($('#bgPreset').value, w, h);
    }

    const size = parseInt($('#fontSize').value, 10) || 52;
    $('#fontSizeVal').textContent = size;
    ctx.font = `900 ${size}px Impact, "Arial Black", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = Math.max(4, Math.round(size / 8));
    ctx.lineJoin = 'round';

    const maxW = w * 0.9;
    const topLines = wrapLines($('#topText').value, maxW);
    topLines.forEach((line, i) => {
      const y = size + 20 + i * (size * 1.12);
      ctx.strokeText(line, w / 2, y);
      ctx.fillText(line, w / 2, y);
    });

    const botLines = wrapLines($('#bottomText').value, maxW);
    botLines.forEach((line, i) => {
      const y = h - 24 - (botLines.length - 1 - i) * (size * 1.12);
      ctx.strokeText(line, w / 2, y);
      ctx.fillText(line, w / 2, y);
    });
  }

  $('#imgUpload').addEventListener('change', e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { uploadedImg = img; render(); URL.revokeObjectURL(url); };
    img.src = url;
  });

  $('#bgPreset').addEventListener('change', () => { uploadedImg = null; render(); });
  ['#aspectRatio', '#topText', '#bottomText', '#fontSize'].forEach(s => $(s).addEventListener('input', render));

  $('#downloadBtn').addEventListener('click', () => {
    const a = document.createElement('a');
    a.download = `quickutils-meme-${Date.now()}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  });

  $('#copyImgBtn').addEventListener('click', () => {
    canvas.toBlob(async blob => {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        if (typeof QU !== 'undefined') QU.showToast('Meme image copied to clipboard!', 'success');
      } catch {
        if (typeof QU !== 'undefined') QU.showToast('Clipboard image copy not supported — use Download PNG.', 'info');
      }
    });
  });

  render();
})();
