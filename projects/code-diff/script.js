/* code-diff — LCS Line Diff Engine with Unified & Side-by-Side Views */
'use strict';

(function () {
  const $ = s => document.querySelector(s);
  if (typeof QU !== 'undefined') QU.init({ kofi: true, discover: true });

  const SAMPLE_JS_A = `function calculateTotal(items, taxRate) {
  let subtotal = 0;
  for (let i = 0; i < items.length; i++) {
    subtotal += items[i].price;
  }
  const tax = subtotal * taxRate;
  return subtotal + tax;
}`;

  const SAMPLE_JS_B = `function calculateTotal(items, taxRate = 0.1) {
  const subtotal = items.reduce((sum, item) => {
    return sum + item.price * (item.qty || 1);
  }, 0);
  const tax = subtotal * taxRate;
  return Number((subtotal + tax).toFixed(2));
}`;

  const SAMPLE_JSON_A = `{
  "service": "quickutils-api",
  "version": "1.2.0",
  "cacheTtl": 60,
  "features": {
    "darkMode": true,
    "exportPatch": false
  }
}`;

  const SAMPLE_JSON_B = `{
  "service": "quickutils-api",
  "version": "2.0.0",
  "cacheTtl": 300,
  "region": "global-edge",
  "features": {
    "darkMode": true,
    "exportPatch": true
  }
}`;

  let lastPatchText = '';

  function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function normalizeLine(line, ignoreWs, ignoreCase) {
    let out = line;
    if (ignoreWs) out = out.replace(/\s+/g, ' ').trim();
    if (ignoreCase) out = out.toLowerCase();
    return out;
  }

  // True Longest Common Subsequence (LCS) line diff
  function computeDiff(linesA, linesB, ignoreWs, ignoreCase) {
    const m = linesA.length;
    const n = linesB.length;
    const normA = linesA.map(l => normalizeLine(l, ignoreWs, ignoreCase));
    const normB = linesB.map(l => normalizeLine(l, ignoreWs, ignoreCase));

    // Guard very large inputs with simple prefix/suffix trimming + fallback
    if (m * n > 2000000) {
      const ops = [];
      const max = Math.max(m, n);
      for (let i = 0; i < max; i++) {
        if (i < m && i < n && normA[i] === normB[i]) {
          ops.push({ type: 'eq', a: linesA[i], b: linesB[i], lnA: i + 1, lnB: i + 1 });
        } else {
          if (i < m) ops.push({ type: 'del', a: linesA[i], lnA: i + 1 });
          if (i < n) ops.push({ type: 'add', b: linesB[i], lnB: i + 1 });
        }
      }
      return ops;
    }

    const dp = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        dp[i][j] = normA[i] === normB[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }

    const ops = [];
    let i = 0, j = 0;
    while (i < m && j < n) {
      if (normA[i] === normB[j]) {
        ops.push({ type: 'eq', a: linesA[i], b: linesB[j], lnA: i + 1, lnB: j + 1 });
        i++; j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ type: 'del', a: linesA[i], lnA: i + 1 });
        i++;
      } else {
        ops.push({ type: 'add', b: linesB[j], lnB: j + 1 });
        j++;
      }
    }
    while (i < m) { ops.push({ type: 'del', a: linesA[i], lnA: i + 1 }); i++; }
    while (j < n) { ops.push({ type: 'add', b: linesB[j], lnB: j + 1 }); j++; }
    return ops;
  }

  function buildUnifiedPatch(ops) {
    const header = ['--- original', '+++ modified', `@@ -1,${ops.filter(o => o.type !== 'add').length} +1,${ops.filter(o => o.type !== 'del').length} @@`];
    const body = ops.map(o => {
      if (o.type === 'eq') return ' ' + o.a;
      if (o.type === 'del') return '-' + o.a;
      return '+' + o.b;
    });
    return header.concat(body).join('\n');
  }

  function renderDiff() {
    const rawA = $('#textA').value;
    const rawB = $('#textB').value;
    const ignoreWs = $('#ignoreWs').checked;
    const ignoreCase = $('#ignoreCase').checked;
    const mode = $('#viewMode').value;

    const linesA = rawA === '' ? [] : rawA.replace(/\r\n/g, '\n').split('\n');
    const linesB = rawB === '' ? [] : rawB.replace(/\r\n/g, '\n').split('\n');

    const ops = computeDiff(linesA, linesB, ignoreWs, ignoreCase);
    lastPatchText = buildUnifiedPatch(ops);

    const added = ops.filter(o => o.type === 'add').length;
    const removed = ops.filter(o => o.type === 'del').length;
    const unchanged = ops.filter(o => o.type === 'eq').length;
    const total = added + removed + unchanged;
    const similarity = total > 0 ? Math.round((unchanged / total) * 100) : 100;

    $('#diffStats').innerHTML = `
      <span class="stat-add">+${added} added</span>
      <span class="stat-del">-${removed} removed</span>
      <span class="stat-eq">${unchanged} unchanged (${similarity}% similar)</span>`;

    if (ops.length === 0) {
      $('#diffOutput').innerHTML = '<p class="text-muted">Both inputs are empty.</p>';
      return;
    }

    if (mode === 'unified') {
      const rows = ops.map(o => {
        if (o.type === 'eq') {
          return `<tr class="diff-eq"><td class="diff-ln">${o.lnA}</td><td class="diff-ln">${o.lnB}</td><td>  ${escHtml(o.a)}</td></tr>`;
        }
        if (o.type === 'del') {
          return `<tr class="diff-del"><td class="diff-ln">${o.lnA}</td><td class="diff-ln"></td><td>- ${escHtml(o.a)}</td></tr>`;
        }
        return `<tr class="diff-add"><td class="diff-ln"></td><td class="diff-ln">${o.lnB}</td><td>+ ${escHtml(o.b)}</td></tr>`;
      }).join('');
      $('#diffOutput').innerHTML = `<table class="diff-table"><tbody>${rows}</tbody></table>`;
    } else {
      // Pair adjacent deletions and additions for side-by-side layout
      const rows = [];
      let idx = 0;
      while (idx < ops.length) {
        const cur = ops[idx];
        if (cur.type === 'eq') {
          rows.push(`<tr><td class="diff-ln">${cur.lnA}</td><td class="diff-eq">${escHtml(cur.a)}</td><td class="diff-ln">${cur.lnB}</td><td class="diff-eq">${escHtml(cur.b)}</td></tr>`);
          idx++;
        } else {
          const dels = [], adds = [];
          while (idx < ops.length && ops[idx].type !== 'eq') {
            if (ops[idx].type === 'del') dels.push(ops[idx]);
            else adds.push(ops[idx]);
            idx++;
          }
          const span = Math.max(dels.length, adds.length);
          for (let k = 0; k < span; k++) {
            const d = dels[k], a = adds[k];
            rows.push(`<tr>
              <td class="diff-ln">${d ? d.lnA : ''}</td>
              <td class="${d ? 'diff-del' : 'diff-empty'}">${d ? escHtml(d.a) : ''}</td>
              <td class="diff-ln">${a ? a.lnB : ''}</td>
              <td class="${a ? 'diff-add' : 'diff-empty'}">${a ? escHtml(a.b) : ''}</td>
            </tr>`);
          }
        }
      }
      $('#diffOutput').innerHTML = `<table class="diff-table"><tbody>${rows.join('')}</tbody></table>`;
    }
  }

  $('#diffBtn').addEventListener('click', renderDiff);
  $('#viewMode').addEventListener('change', renderDiff);
  $('#ignoreWs').addEventListener('change', renderDiff);
  $('#ignoreCase').addEventListener('change', renderDiff);

  $('#sampleJsBtn').addEventListener('click', () => {
    $('#textA').value = SAMPLE_JS_A;
    $('#textB').value = SAMPLE_JS_B;
    renderDiff();
  });

  $('#sampleJsonBtn').addEventListener('click', () => {
    $('#textA').value = SAMPLE_JSON_A;
    $('#textB').value = SAMPLE_JSON_B;
    renderDiff();
  });

  $('#swapBtn').addEventListener('click', () => {
    const tmp = $('#textA').value;
    $('#textA').value = $('#textB').value;
    $('#textB').value = tmp;
    renderDiff();
  });

  $('#clearBtn').addEventListener('click', () => {
    $('#textA').value = '';
    $('#textB').value = '';
    $('#diffStats').innerHTML = '';
    $('#diffOutput').innerHTML = '<p class="text-muted">Cleared. Paste new text to compare.</p>';
  });

  $('#copyPatchBtn').addEventListener('click', () => {
    if (!lastPatchText) renderDiff();
    if (typeof QU !== 'undefined') QU.copyToClipboard(lastPatchText);
  });

  $('#downloadPatchBtn').addEventListener('click', () => {
    if (!lastPatchText) renderDiff();
    const blob = new Blob([lastPatchText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'changes.patch';
    a.click();
    URL.revokeObjectURL(url);
  });

  $('#shareBtn').addEventListener('click', () => {
    if (typeof QU !== 'undefined' && QU.shareState) {
      QU.shareState({ a: $('#textA').value, b: $('#textB').value, mode: $('#viewMode').value });
    }
  });

  // Restore shared state if present in URL hash
  if (typeof QU !== 'undefined' && QU.loadSharedState) {
    const shared = QU.loadSharedState();
    if (shared && (shared.a || shared.b)) {
      $('#textA').value = shared.a || '';
      $('#textB').value = shared.b || '';
      if (shared.mode) $('#viewMode').value = shared.mode;
      renderDiff();
    }
  }
})();
