(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const FAV_KEY = 'qu_cron_favs_v2';
  const PRESETS = [
    ['Every minute', '* * * * *'],
    ['Every 5 minutes', '*/5 * * * *'],
    ['Every 15 minutes', '*/15 * * * *'],
    ['Hourly at :00', '0 * * * *'],
    ['Weekdays at 9:00 AM', '0 9 * * 1-5'],
    ['Daily at midnight', '0 0 * * *'],
    ['9 AM & 5 PM daily', '0 9,17 * * *'],
    ['1st of every month', '0 0 1 * *']
  ];

  let activeSnip = 'gha';
  let debounceTimer = null;
  let toastTimer = null;

  function showToast(msg) {
    const el = $('#quToast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  function matchField(field, val, min, max) {
    if (!field || field === '*' || field === '?') return true;
    const parts = String(field).split(',');
    for (const part of parts) {
      if (part.startsWith('*/')) {
        const step = parseInt(part.slice(2), 10);
        if (step > 0 && val % step === 0) return true;
      } else if (part.includes('-')) {
        const [a, b] = part.split('-').map(Number);
        if (val >= a && val <= b) return true;
      } else {
        if (parseInt(part, 10) === val) return true;
      }
    }
    return false;
  }

  function extractBase5(raw) {
    let s = raw.trim();
    if (/^cron\(/i.test(s)) s = s.replace(/^cron\(|\)$/gi, '').trim();
    const fields = s.split(/\s+/);
    if (fields.length === 5) return fields;
    if (fields.length >= 6) return fields.slice(1, 6);
    return null;
  }

  function formatExprForDialect(f5, dialect) {
    if (dialect === 'quartz') return `0 ${f5.slice(0, 4).join(' ')} ?`;
    if (dialect === 'aws') return `cron(${f5.slice(0, 4).join(' ')} ? *)`;
    return f5.join(' ');
  }

  function describe(f5) {
    const [m, h, dom, mon, dow] = f5;
    const mStr = m === '*' ? 'every minute' : m.startsWith('*/') ? `every ${m.slice(2)} min` : `minute ${m}`;
    const hStr = h === '*' ? 'of every hour' : h.startsWith('*/') ? `every ${h.slice(2)} hours` : `at ${h}:00`;
    const dStr = dow === '1-5' ? ', Mon–Fri' : dow === '0,6' ? ', weekends' : dow !== '*' && dow !== '?' ? `, DOW ${dow}` : '';
    const domStr = dom !== '*' && dom !== '?' ? `, day ${dom}` : '';
    return `Runs ${mStr} ${hStr}${domStr}${dStr}`;
  }

  function computeNextRuns(f5, limit = 15) {
    const [m, h, dom, mon, dow] = f5;
    const runs = [];
    const cur = new Date();
    cur.setSeconds(0, 0);
    cur.setMinutes(cur.getMinutes() + 1);
    const maxIter = 60 * 24 * 35; // 35 days scan
    for (let i = 0; i < maxIter && runs.length < limit; i++) {
      if (matchField(mon, cur.getMonth() + 1, 1, 12) &&
          matchField(dom, cur.getDate(), 1, 31) &&
          matchField(dow, cur.getDay(), 0, 6) &&
          matchField(h, cur.getHours(), 0, 23) &&
          matchField(m, cur.getMinutes(), 0, 59)) {
        runs.push(new Date(cur.getTime()));
      }
      cur.setMinutes(cur.getMinutes() + 1);
    }
    return runs;
  }

  function formatInTz(date, tz) {
    const opts = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' };
    if (tz && tz !== 'local') opts.timeZone = tz;
    return new Intl.DateTimeFormat('en-US', opts).format(date);
  }

  function renderSnippets(f5) {
    const expr5 = f5.join(' ');
    const snips = {
      gha: `on:\n  schedule:\n    - cron: '${expr5}'`,
      k8s: `apiVersion: batch/v1\nkind: CronJob\nmetadata:\n  name: quickutils-job\nspec:\n  schedule: "${expr5}"\n  jobTemplate:\n    spec:\n      template:\n        spec:\n          containers:\n            - name: runner\n              image: alpine:latest\n              command: ["sh", "-c", "echo running"]\n          restartPolicy: OnFailure`,
      linux: `# Edit via: crontab -e\n${expr5} /usr/local/bin/my-script.sh >> /var/log/cron.log 2>&1`,
      node: `import cron from 'node-cron';\n\ncron.schedule('${expr5}', () => {\n  console.log('Scheduled task executed');\n});`
    };
    $('#snippetOut').textContent = snips[activeSnip];
  }

  function updateAll() {
    const f5 = extractBase5($('#exprInput').value);
    const desc = $('#humanDesc');
    if (!f5) {
      desc.textContent = 'Invalid cron expression (expect 5 or 6 fields)';
      desc.classList.add('err');
      return;
    }
    desc.classList.remove('err');
    desc.textContent = describe(f5);
    const tz = $('#tzSel').value;
    $('#tzBadge').textContent = tz === 'local' ? Intl.DateTimeFormat().resolvedOptions().timeZone : tz;

    const runs = computeNextRuns(f5, 15);
    $('#execList').innerHTML = runs.length
      ? runs.map((d, i) => {
          const str = formatInTz(d, tz);
          const dow = str.slice(0, 3);
          return `<div class="exec-row"><span class="exec-idx">#${i+1}</span><span class="exec-dow">${dow}</span><span>${str.slice(5)}</span></div>`;
        }).join('')
      : '<div style="color:var(--text-muted);font-size:0.8rem;padding:12px;">No executions found in next 35 days.</div>';

    // Calendar Heatmap (28 days aligned to Sunday)
    const hitCounts = {};
    const scan = new Date(); scan.setHours(0, 0, 0, 0);
    const startSun = new Date(scan.getTime() - scan.getDay() * 86400000);
    const calRuns = computeNextRuns(f5, 400);
    calRuns.forEach(d => {
      const k = d.toISOString().slice(0, 10);
      hitCounts[k] = (hitCounts[k] || 0) + 1;
    });
    let gridHtml = '';
    for (let i = 0; i < 28; i++) {
      const d = new Date(startSun.getTime() + i * 86400000);
      const k = d.toISOString().slice(0, 10);
      const cnt = hitCounts[k] || 0;
      const cls = cnt >= 10 ? 'cal-cell heavy' : cnt > 0 ? 'cal-cell hit' : 'cal-cell';
      gridHtml += `<div class="${cls}" title="${k} · ${cnt} run${cnt === 1 ? '' : 's'}">${d.getDate()}</div>`;
    }
    $('#calGrid').innerHTML = gridHtml;
    renderSnippets(f5);
  }

  function syncFromBuilder() {
    const f5 = [$('#bMin').value, $('#bHour').value, $('#bDom').value, $('#bMon').value, $('#bDow').value];
    $('#exprInput').value = formatExprForDialect(f5, $('#dialectSel').value);
    updateAll();
  }

  // English-to-Cron rule parser
  function parseNaturalLanguage(text) {
    const t = text.toLowerCase().trim();
    if (/every minute/.test(t)) return '* * * * *';
    const minM = t.match(/every (\d+) min/);
    if (minM) return `*/${minM[1]} * * * *`;
    const hrM = t.match(/every (\d+) hour/);
    if (hrM) return `0 */${hrM[1]} * * *`;
    const timeM = t.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
    let hh = 9, mm = 0;
    if (timeM) {
      hh = +timeM[1]; mm = +(timeM[2] || 0);
      if (timeM[3] === 'pm' && hh < 12) hh += 12;
      if (timeM[3] === 'am' && hh === 12) hh = 0;
    }
    if (/weekday|mon.*fri/.test(t)) return `${mm} ${hh} * * 1-5`;
    if (/weekend|sat.*sun/.test(t)) return `${mm} ${hh} * * 0,6`;
    if (/midnight/.test(t)) return '0 0 * * *';
    if (/daily|every day/.test(t)) return `${mm} ${hh} * * *`;
    return null;
  }

  function renderPresetsAndFavs() {
    $('#presetsList').innerHTML = PRESETS.map(([lbl, ex]) =>
      `<div class="preset-row" data-ex="${ex}"><span>${lbl}</span><code>${ex}</code></div>`
    ).join('');
    document.querySelectorAll('#presetsList .preset-row').forEach(r => r.addEventListener('click', () => {
      $('#exprInput').value = formatExprForDialect(r.dataset.ex.split(' '), $('#dialectSel').value);
      updateAll();
    }));

    const favs = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
    $('#favsList').innerHTML = favs.map(ex =>
      `<div class="preset-row" data-ex="${ex}"><span>Saved</span><code>${ex}</code></div>`
    ).join('');
    document.querySelectorAll('#favsList .preset-row').forEach(r => r.addEventListener('click', () => {
      $('#exprInput').value = r.dataset.ex; updateAll();
    }));
  }

  // Wiring (live 100ms debounce)
  $('#exprInput').addEventListener('input', () => { clearTimeout(debounceTimer); debounceTimer = setTimeout(updateAll, 100); });
  ['#bMin','#bHour','#bDom','#bMon','#bDow'].forEach(id => $(id).addEventListener('change', syncFromBuilder));
  $('#dialectSel').addEventListener('change', () => {
    const f5 = extractBase5($('#exprInput').value) || ['0','9','*','*','1-5'];
    $('#exprInput').value = formatExprForDialect(f5, $('#dialectSel').value);
    updateAll();
  });
  $('#tzSel').addEventListener('change', updateAll);
  $('#nlParseBtn').addEventListener('click', () => {
    const res = parseNaturalLanguage($('#nlInput').value);
    if (!res) return showToast('Try: "every weekday at 9:30 AM" or "every 15 minutes"');
    $('#exprInput').value = formatExprForDialect(res.split(' '), $('#dialectSel').value);
    updateAll();
    showToast(`Parsed → ${res}`);
  });
  $('#saveFavBtn').addEventListener('click', () => {
    const favs = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
    const cur = $('#exprInput').value.trim();
    if (!favs.includes(cur)) favs.unshift(cur);
    localStorage.setItem(FAV_KEY, JSON.stringify(favs.slice(0, 8)));
    renderPresetsAndFavs();
    showToast('Saved to Favorites');
  });
  $('#copyExprBtn').addEventListener('click', () => navigator.clipboard.writeText($('#exprInput').value).then(() => showToast('Expression copied!')));
  $('#copySnippetBtn').addEventListener('click', () => navigator.clipboard.writeText($('#snippetOut').textContent).then(() => showToast('Snippet copied!')));
  document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => {
    activeSnip = b.dataset.snip;
    document.querySelectorAll('.tab-btn').forEach(x => x.classList.toggle('active', x === b));
    updateAll();
  }));
  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));

  renderPresetsAndFavs();
  updateAll();
})();
