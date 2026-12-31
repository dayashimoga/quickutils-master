'use strict';
(function () {
  const $ = s => document.querySelector(s);
  const canvas = $('#drawCanvas');
  const ctx = canvas.getContext('2d');

  let isDrawing = false;
  let color = '#6366f1';
  let size = 5;
  let opacity = 1.0;
  let brushType = 'round';
  let lastX = 0, lastY = 0;

  // 30-step Undo/Redo history stack
  const MAX_HISTORY = 30;
  const history = [];
  let historyIdx = -1;

  function pushHistory() {
    history.splice(historyIdx + 1);
    history.push(canvas.toDataURL('image/png'));
    if (history.length > MAX_HISTORY) history.shift();
    historyIdx = history.length - 1;
    if (typeof QU !== 'undefined' && QU.storage) {
      QU.storage.set('qu_drawing_board_autosave', history[historyIdx]);
    }
  }

  function restoreFromDataUrl(dataUrl) {
    const img = new Image();
    img.onload = () => {
      ctx.globalAlpha = 1.0;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = dataUrl;
  }

  function undo() {
    if (historyIdx > 0) {
      historyIdx--;
      restoreFromDataUrl(history[historyIdx]);
    }
  }

  function redo() {
    if (historyIdx < history.length - 1) {
      historyIdx++;
      restoreFromDataUrl(history[historyIdx]);
    }
  }

  function initCanvas() {
    canvas.width = 1200;
    canvas.height = 800;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    pushHistory();

    if (typeof QU !== 'undefined' && QU.storage) {
      QU.storage.get('qu_drawing_board_autosave').then(saved => {
        if (saved) {
          restoreFromDataUrl(saved);
          history[0] = saved;
        }
      });
    }
  }
  initCanvas();

  // Inject Undo / Redo buttons next to Clear button if not present
  const clearBtn = $('#clearBtn');
  if (clearBtn && clearBtn.parentElement && !$('#undoBtn')) {
    const undoBtn = document.createElement('button');
    undoBtn.id = 'undoBtn';
    undoBtn.className = 'btn btn-secondary';
    undoBtn.type = 'button';
    undoBtn.textContent = '↩️ Undo';
    undoBtn.addEventListener('click', undo);

    const redoBtn = document.createElement('button');
    redoBtn.id = 'redoBtn';
    redoBtn.className = 'btn btn-secondary';
    redoBtn.type = 'button';
    redoBtn.textContent = '↪️ Redo';
    redoBtn.addEventListener('click', redo);

    clearBtn.parentElement.insertBefore(undoBtn, clearBtn);
    clearBtn.parentElement.insertBefore(redoBtn, clearBtn);
  }

  const presets = ['#ef4444', '#f97316', '#f59e0b', '#84cc16', '#10b981', '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#d946ef', '#f43f5e', '#000000', '#64748b', '#ffffff'];
  $('#colorPresets').innerHTML = presets.map(c => `<button class="color-btn" style="background:${c}${c === '#ffffff' ? ';border:1px solid #ddd' : ''}" data-c="${c}" aria-label="Color ${c}"></button>`).join('');
  document.querySelectorAll('.color-btn').forEach(b => b.addEventListener('click', e => {
    color = e.target.dataset.c;
    $('#colorPicker').value = color;
    if (brushType === 'eraser') { brushType = 'round'; $('#brushType').value = 'round'; }
  }));

  $('#colorPicker').addEventListener('input', e => { color = e.target.value; if (brushType === 'eraser') brushType = 'round'; });
  $('#sizeSlider').addEventListener('input', e => { size = parseInt(e.target.value, 10); $('#sizeVal').textContent = size; });
  $('#opSlider').addEventListener('input', e => { opacity = parseInt(e.target.value, 10) / 100; $('#opVal').textContent = e.target.value; });
  $('#brushType').addEventListener('change', e => { brushType = e.target.value; });

  function getMousePos(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const pt = e.touches && e.touches[0] ? e.touches[0] : e;
    return { x: (pt.clientX - rect.left) * scaleX, y: (pt.clientY - rect.top) * scaleY };
  }

  function applyDrawSettings() {
    ctx.globalAlpha = brushType === 'eraser' ? 1.0 : opacity;
    ctx.strokeStyle = brushType === 'eraser' ? '#ffffff' : color;
    ctx.lineWidth = size;
    ctx.lineJoin = 'round';
    ctx.lineCap = brushType === 'square' ? 'square' : 'round';
  }

  function startDraw(e) {
    isDrawing = true;
    const pos = getMousePos(e);
    lastX = pos.x; lastY = pos.y;
    ctx.beginPath();
    ctx.moveTo(lastX, lastY);
    ctx.lineTo(lastX, lastY);
    applyDrawSettings();
    ctx.stroke();
    e.preventDefault();
  }

  function draw(e) {
    if (!isDrawing) return;
    const pos = getMousePos(e);
    ctx.beginPath();
    applyDrawSettings();
    ctx.moveTo(lastX, lastY);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    lastX = pos.x; lastY = pos.y;
    e.preventDefault();
  }

  function stopDraw() {
    if (!isDrawing) return;
    isDrawing = false;
    pushHistory();
  }

  canvas.addEventListener('mousedown', startDraw);
  canvas.addEventListener('mousemove', draw);
  window.addEventListener('mouseup', stopDraw);
  canvas.addEventListener('touchstart', startDraw, { passive: false });
  canvas.addEventListener('touchmove', draw, { passive: false });
  window.addEventListener('touchend', stopDraw);

  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
    }
  });

  $('#clearBtn').addEventListener('click', () => {
    ctx.globalAlpha = 1.0;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    pushHistory();
  });

  $('#saveBtn').addEventListener('click', () => {
    const a = document.createElement('a');
    a.download = `quickutils-drawing-${Date.now()}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  });

  if (typeof QU !== 'undefined') QU.init({ kofi: true, discover: true });
})();
