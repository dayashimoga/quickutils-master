(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  let viewMode = 'split';
  let ignoreWs = false;
  let ignoreCase = false;
  let wrap = true;
  let changeIndices = [];
  let curChange = -1;
  let lastOps = [];
  let toastTimer = null;

  function showToast(msg) {
    const el = $('#quToast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  function norm(s) {
    let r = s;
    if (ignoreWs) r = r.trim().replace(/\s+/g, ' ');
    if (ignoreCase) r = r.toLowerCase();
    return r;
  }

  // LCS-based line diff
  function diffLines(aArr, bArr) {
    const n = aArr.length, m = bArr.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        if (norm(aArr[i]) === norm(bArr[j])) dp[i][j] = dp[i + 1][j + 1] + 1;
        else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const ops = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (norm(aArr[i]) === norm(bArr[j])) {
        ops.push({ type: 'eq', l: aArr[i], r: bArr[j], ln: i + 1, rn: j + 1 });
        i++; j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ type: 'del', l: aArr[i], ln: i + 1 });
        i++;
      } else {
        ops.push({ type: 'add', r: bArr[j], rn: j + 1 });
        j++;
      }
    }
    while (i < n) { ops.push({ type: 'del', l: aArr[i], ln: i + 1 }); i++; }
    while (j < m) { ops.push({ type: 'add', r: bArr[j], rn: j + 1 }); j++; }
    return ops;
  }

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function render() {
    const left = $('#leftInput').value.split('\n');
    const right = $('#rightInput').value.split('\n');
    const ops = diffLines(left, right);
    lastOps = ops;
    const adds = ops.filter(o => o.type === 'add').length;
    const dels = ops.filter(o => o.type === 'del').length;
    changeIndices = ops.map((o, idx) => o.type !== 'eq' ? idx : -1).filter(i => i >= 0);

    $('#statAdd').textContent = `+${adds} additions`;
    $('#statDel').textContent = `-${dels} deletions`;
    $('#statChunks').textContent = `${changeIndices.length} changed lines`;

    const out = $('#diffOutput');
    out.classList.toggle('wrap', wrap);

    if (viewMode === 'unified') {
      out.innerHTML = ops.map((o, idx) => {
        if (o.type === 'eq') return `<div class="d-row d-eq" data-i="${idx}"><span class="d-ln">${o.ln}</span><span class="d-text">  ${esc(o.l)}</span></div>`;
        if (o.type === 'del') return `<div class="d-row d-del" data-i="${idx}"><span class="d-ln">${o.ln}</span><span class="d-text">- ${esc(o.l)}</span></div>`;
        return `<div class="d-row d-add" data-i="${idx}"><span class="d-ln">${o.rn}</span><span class="d-text">+ ${esc(o.r)}</span></div>`;
      }).join('');
    } else {
      out.innerHTML = ops.map((o, idx) => {
        if (o.type === 'eq') return `<div class="d-row split d-eq" data-i="${idx}"><span class="d-ln">${o.ln}</span><span class="d-text">${esc(o.l)}</span><span class="d-ln">${o.rn}</span><span class="d-text">${esc(o.r)}</span></div>`;
        if (o.type === 'del') return `<div class="d-row split" data-i="${idx}"><span class="d-ln">${o.ln}</span><span class="d-text d-del">${esc(o.l)}</span><span class="d-ln d-empty"></span><span class="d-text d-empty"></span></div>`;
        return `<div class="d-row split" data-i="${idx}"><span class="d-ln d-empty"></span><span class="d-text d-empty"></span><span class="d-ln">${o.rn}</span><span class="d-text d-add">${esc(o.r)}</span></div>`;
      }).join('');
    }
  }

  function jumpChange(dir) {
    if (!changeIndices.length) return;
    curChange = (curChange + dir + changeIndices.length) % changeIndices.length;
    const targetIdx = changeIndices[curChange];
    document.querySelectorAll('.d-row').forEach(r => r.classList.remove('d-chunk-focus'));
    const el = document.querySelector(`.d-row[data-i="${targetIdx}"]`);
    if (el) { el.classList.add('d-chunk-focus'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  }

  // Drag & drop files onto either pane
  function bindDrop(el) {
    ['dragenter', 'dragover'].forEach(ev => el.addEventListener(ev, e => { e.preventDefault(); el.classList.add('dragover'); }));
    ['dragleave', 'drop'].forEach(ev => el.addEventListener(ev, e => { e.preventDefault(); el.classList.remove('dragover'); }));
    el.addEventListener('drop', async e => {
      const f = e.dataTransfer.files[0];
      if (f) { el.value = await f.text(); render(); showToast(`Loaded ${f.name}`); }
    });
  }
  bindDrop($('#leftInput')); bindDrop($('#rightInput'));

  // Wiring
  $('#leftInput').addEventListener('input', render);
  $('#rightInput').addEventListener('input', render);
  $('#modeSplit').addEventListener('click', () => { viewMode = 'split'; $('#modeSplit').classList.add('active'); $('#modeUnified').classList.remove('active'); render(); });
  $('#modeUnified').addEventListener('click', () => { viewMode = 'unified'; $('#modeUnified').classList.add('active'); $('#modeSplit').classList.remove('active'); render(); });
  $('#optWs').addEventListener('click', e => { ignoreWs = !ignoreWs; e.target.classList.toggle('active', ignoreWs); render(); });
  $('#optCase').addEventListener('click', e => { ignoreCase = !ignoreCase; e.target.classList.toggle('active', ignoreCase); render(); });
  $('#optWrap').addEventListener('click', e => { wrap = !wrap; e.target.classList.toggle('active', wrap); render(); });
  $('#swapBtn').addEventListener('click', () => { const t = $('#leftInput').value; $('#leftInput').value = $('#rightInput').value; $('#rightInput').value = t; render(); });
  $('#clearLeft').addEventListener('click', () => { $('#leftInput').value = ''; render(); });
  $('#clearRight').addEventListener('click', () => { $('#rightInput').value = ''; render(); });
  $('#formatBtn').addEventListener('click', () => {
    try {
      $('#leftInput').value = JSON.stringify(JSON.parse($('#leftInput').value), null, 2);
      $('#rightInput').value = JSON.stringify(JSON.parse($('#rightInput').value), null, 2);
      render(); showToast('Formatted both panes as JSON');
    } catch { showToast('One or both panes are not valid JSON'); }
  });
  $('#prevChunk').addEventListener('click', () => jumpChange(-1));
  $('#nextChunk').addEventListener('click', () => jumpChange(1));
  $('#exportPatchBtn').addEventListener('click', () => {
    const patch = ['--- original', '+++ modified', ...lastOps.map(o => o.type === 'eq' ? ` ${o.l}` : o.type === 'del' ? `-${o.l}` : `+${o.r}`)].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([patch], { type: 'text/plain' })); a.download = 'changes.patch'; a.click();
    showToast('Exported changes.patch');
  });
  $('#shareBtn').addEventListener('click', () => {
    const payload = btoa(unescape(encodeURIComponent(JSON.stringify({ l: $('#leftInput').value, r: $('#rightInput').value }))));
    navigator.clipboard.writeText(`${location.origin}${location.pathname}#diff=${payload}`).then(() => showToast('Shareable Diff URL copied!'));
  });
  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));

  // Hydrate from URL hash or starter sample
  if (location.hash.startsWith('#diff=')) {
    try {
      const d = JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(6)))));
      $('#leftInput').value = d.l || '';
      $('#rightInput').value = d.r || '';
    } catch {}
  } else {
    $('#leftInput').value = `function greet(name) {\n  const msg = "Hello, " + name;\n  console.log(msg);\n  return msg;\n}`;
    $('#rightInput').value = `function greet(name = "World") {\n  const msg = \`Hello, \${name}!\`;\n  console.info(msg);\n  return msg;\n}`;
  }
  render();
})();
