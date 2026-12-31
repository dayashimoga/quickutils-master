(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const $$ = s => document.querySelectorAll(s);
  const STATS_KEY = 'qu_quiz_stats';
  const CUSTOM_KEY = 'qu_quiz_custom';

  const CATEGORIES = [
    { id: 'Science', name: 'Science', icon: 'i-atom' },
    { id: 'Technology', name: 'Technology', icon: 'i-cpu' },
    { id: 'History', name: 'History', icon: 'i-landmark' },
    { id: 'Geography', name: 'Geography', icon: 'i-globe' },
    { id: 'Coding & CS', name: 'Coding & CS', icon: 'i-code' },
    { id: 'Mixed Bag', name: 'Mixed Bag', icon: 'i-shuffle' }
  ];

  let bank = [];
  let customBank = [];
  let selectedCat = 'Mixed Bag';
  let selectedDiff = 'all';
  let selectedMode = 'classic';

  let sessionQs = [];
  let qIdx = 0;
  let score = 0;
  let streak = 0;
  let maxStreak = 0;
  let lives = 3;
  let timerSec = 60;
  let timerId = null;
  let answered = false;
  let used5050 = false;
  let usedHint = false;
  let history = [];
  let toastTimer = null;

  function showToast(msg, type = 'info') {
    const el = $('#quToast');
    el.textContent = msg;
    el.className = `qu-toast show ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  // Mulberry32 deterministic PRNG for Daily Challenge
  function mulberry32(seed) {
    return function() {
      let t = seed += 0x6D2B79F5;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function dateSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  function shuffle(arr, rng = Math.random) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function loadStats() {
    try { return JSON.parse(localStorage.getItem(STATS_KEY)) || { highScore: 0, bestStreak: 0, cats: {} }; }
    catch { return { highScore: 0, bestStreak: 0, cats: {} }; }
  }
  function saveStats(st) {
    try { localStorage.setItem(STATS_KEY, JSON.stringify(st)); } catch {}
  }
  function loadCustom() {
    try { customBank = JSON.parse(localStorage.getItem(CUSTOM_KEY)) || []; }
    catch { customBank = []; }
    $('#customCountInfo').textContent = `${customBank.length} custom question${customBank.length === 1 ? '' : 's'} saved locally.`;
  }

  function allQuestions() { return [...bank, ...customBank]; }

  function renderCategories() {
    const all = allQuestions();
    $('#categoryGrid').innerHTML = CATEGORIES.map(c => {
      const count = c.id === 'Mixed Bag' ? all.length : all.filter(q => q.category === c.id).length;
      return `
        <button class="category-card ${selectedCat === c.id ? 'active' : ''}" data-cat="${c.id}" type="button">
          <span class="cat-icon"><svg class="icon"><use href="#${c.icon}"/></svg></span>
          <span class="cat-title">${c.name}</span>
          <span class="cat-meta">${count} Qs</span>
        </button>
      `;
    }).join('');
    $$('.category-card').forEach(el => {
      el.addEventListener('click', () => {
        selectedCat = el.dataset.cat;
        $$('.category-card').forEach(c => c.classList.toggle('active', c.dataset.cat === selectedCat));
      });
    });
  }

  function renderStats() {
    const st = loadStats();
    const cards = [
      { label: 'High Score', val: st.highScore || 0 },
      { label: 'Best Streak', val: st.bestStreak || 0 }
    ];
    CATEGORIES.slice(0, 5).forEach(c => {
      const cs = st.cats[c.id] || { right: 0, total: 0 };
      const acc = cs.total ? `${Math.round((cs.right / cs.total) * 100)}%` : '—';
      cards.push({ label: c.name, val: acc });
    });
    $('#statsGrid').innerHTML = cards.map(x => `<div class="stat-mini"><span>${x.label}</span><strong>${x.val}</strong></div>`).join('');
  }

  function buildPool() {
    const all = allQuestions();
    if (selectedMode === 'daily') {
      const today = new Date().toISOString().slice(0, 10);
      return shuffle(all, mulberry32(dateSeed(today))).slice(0, 10);
    }
    let pool = selectedCat === 'Mixed Bag' ? all : all.filter(q => q.category === selectedCat);
    if (selectedDiff !== 'all') pool = pool.filter(q => q.difficulty === selectedDiff);
    if (!pool.length) pool = all;
    const shuf = shuffle(pool);
    return selectedMode === 'classic' ? shuf.slice(0, 10) : shuf;
  }

  function startQuiz() {
    if (!allQuestions().length) return showToast('Question bank still loading', 'error');
    clearInterval(timerId);
    sessionQs = buildPool();
    qIdx = 0; score = 0; streak = 0; maxStreak = 0; lives = 3; timerSec = 60;
    used5050 = false; usedHint = false; history = [];
    $('#lifeline5050').disabled = false;
    $('#lifelineHint').disabled = false;
    $('#setupCard').style.display = 'none';
    $('#resultCard').style.display = 'none';
    $('#questionCard').style.display = 'block';
    if (selectedMode === 'blitz') {
      $('#statusHudLbl').textContent = 'Time Left';
      $('#statusHud').textContent = `${timerSec}s`;
      timerId = setInterval(() => {
        timerSec--;
        $('#statusHud').textContent = `${Math.max(0, timerSec)}s`;
        if (timerSec <= 0) finishQuiz();
      }, 1000);
    } else if (selectedMode === 'survival') {
      $('#statusHudLbl').textContent = 'Lives';
      $('#statusHud').textContent = `${lives} / 3`;
    } else if (selectedMode === 'daily') {
      $('#statusHudLbl').textContent = 'Daily';
      $('#statusHud').textContent = new Date().toISOString().slice(5, 10);
    } else {
      $('#statusHudLbl').textContent = 'Mode';
      $('#statusHud').textContent = 'Classic';
    }
    loadQuestion();
  }

  function updateHud() {
    $('#scoreNum').textContent = score;
    $('#streakNum').textContent = streak;
    const total = selectedMode === 'classic' || selectedMode === 'daily' ? sessionQs.length : `${history.length} done`;
    $('#questionNum').textContent = (selectedMode === 'classic' || selectedMode === 'daily') ? `${Math.min(qIdx + 1, sessionQs.length)}/${sessionQs.length}` : total;
    if (selectedMode === 'survival') $('#statusHud').textContent = `${lives} / 3`;
    const pct = (selectedMode === 'classic' || selectedMode === 'daily')
      ? ((qIdx) / Math.max(1, sessionQs.length)) * 100
      : selectedMode === 'blitz' ? ((60 - timerSec) / 60) * 100 : (lives / 3) * 100;
    $('#quizProgress').style.width = `${Math.min(100, Math.max(0, pct))}%`;
  }

  function loadQuestion() {
    if (qIdx >= sessionQs.length) return finishQuiz();
    const q = sessionQs[qIdx];
    answered = false;
    used5050 = false;
    usedHint = false;
    $('#lifeline5050').disabled = false;
    $('#lifelineHint').disabled = false;
    $('#qNumber').textContent = (selectedMode === 'classic' || selectedMode === 'daily')
      ? `Question ${qIdx + 1} of ${sessionQs.length}`
      : `Question ${qIdx + 1}`;
    $('#qCatBadge').textContent = q.category;
    $('#qDiffBadge').textContent = q.difficulty;
    $('#qDiffBadge').className = `badge ${q.difficulty}`;
    $('#qText').textContent = q.question;
    $('#hintBox').classList.remove('show');
    $('#hintBox').textContent = '';
    $('#explainBox').classList.remove('show');
    $('#explainBox').textContent = '';
    $('#nextBtn').style.display = 'none';

    $('#optionsGrid').innerHTML = q.options.map((opt, i) => `
      <button class="option-btn" data-idx="${i}" type="button">
        <span class="key">${i + 1}</span>
        <span>${opt}</span>
      </button>
    `).join('');
    $$('.option-btn').forEach(btn => btn.addEventListener('click', () => pickAnswer(+btn.dataset.idx)));
    updateHud();
  }

  function pickAnswer(idx) {
    if (answered) return;
    answered = true;
    const q = sessionQs[qIdx];
    const ok = idx === q.answerIndex;
    const btns = $$('.option-btn');
    btns.forEach((b, i) => {
      b.disabled = true;
      if (i === q.answerIndex) b.classList.add('correct');
      else if (i === idx && !ok) b.classList.add('wrong');
    });

    const st = loadStats();
    st.cats[q.category] = st.cats[q.category] || { right: 0, total: 0 };
    st.cats[q.category].total++;
    if (ok) {
      st.cats[q.category].right++;
      const bonus = q.difficulty === 'hard' ? 150 : q.difficulty === 'medium' ? 120 : 100;
      score += bonus + streak * 15;
      streak++;
      maxStreak = Math.max(maxStreak, streak);
    } else {
      streak = 0;
      if (selectedMode === 'survival') lives--;
    }
    st.highScore = Math.max(st.highScore || 0, score);
    st.bestStreak = Math.max(st.bestStreak || 0, maxStreak);
    saveStats(st);

    history.push({ q, chosen: idx, ok });
    $('#explainBox').textContent = q.explanation || '';
    $('#explainBox').classList.add('show');
    $('#nextBtn').style.display = 'inline-flex';
    updateHud();

    if (selectedMode === 'survival' && lives <= 0) {
      setTimeout(finishQuiz, 900);
    }
  }

  function finishQuiz() {
    clearInterval(timerId);
    $('#questionCard').style.display = 'none';
    $('#resultCard').style.display = 'block';
    $('#quizProgress').style.width = '100%';
    $('#finalScore').textContent = score;
    const rightCount = history.filter(h => h.ok).length;
    const acc = history.length ? Math.round((rightCount / history.length) * 100) : 0;
    $('#resultAccuracy').textContent = `Accuracy: ${acc}% (${rightCount}/${history.length})`;
    $('#resultStreak').textContent = `Best Streak: ${maxStreak}`;
    $('#resultMsg').textContent = acc >= 80
      ? 'Outstanding recall! You dominated this round.'
      : acc >= 50
        ? 'Solid run! Review the explanations below to sharpen your edge.'
        : 'Good warm-up! Try Easy or use hints to build momentum.';

    $('#reviewList').innerHTML = history.map((h, i) => `
      <details class="review-item ${h.ok ? 'ok' : 'bad'}">
        <summary>
          <span>${i + 1}. ${h.q.question}</span>
          <span class="badge ${h.ok ? 'easy' : 'hard'}">${h.ok ? 'Correct' : 'Missed'}</span>
        </summary>
        <div class="review-body">
          <div><strong>Your answer:</strong> ${h.q.options[h.chosen] || '—'}</div>
          <div><strong>Correct answer:</strong> ${h.q.options[h.q.answerIndex]}</div>
          <div style="margin-top:4px;color:#cbd5e1;">${h.q.explanation}</div>
        </div>
      </details>
    `).join('');
    renderStats();
  }

  // Lifelines
  $('#lifeline5050').addEventListener('click', () => {
    if (answered || used5050) return;
    used5050 = true;
    $('#lifeline5050').disabled = true;
    const q = sessionQs[qIdx];
    const wrongIdxs = shuffle([0, 1, 2, 3].filter(i => i !== q.answerIndex)).slice(0, 2);
    const btns = $$('.option-btn');
    wrongIdxs.forEach(i => { btns[i].classList.add('eliminated'); btns[i].disabled = true; });
    showToast('Two wrong options eliminated', 'info');
  });
  $('#lifelineHint').addEventListener('click', () => {
    if (answered || usedHint) return;
    usedHint = true;
    $('#lifelineHint').disabled = true;
    const q = sessionQs[qIdx];
    $('#hintBox').textContent = `Hint: ${q.hint || 'Eliminate unlikely options first.'}`;
    $('#hintBox').classList.add('show');
  });

  // Setup pills
  $$('#difficultyRow .pill').forEach(p => p.addEventListener('click', () => {
    selectedDiff = p.dataset.diff;
    $$('#difficultyRow .pill').forEach(x => x.classList.toggle('active', x === p));
  }));
  $$('#modeRow .pill').forEach(p => p.addEventListener('click', () => {
    selectedMode = p.dataset.mode;
    $$('#modeRow .pill').forEach(x => x.classList.toggle('active', x === p));
  }));

  $('#startQuizBtn').addEventListener('click', startQuiz);
  $('#nextBtn').addEventListener('click', () => { qIdx++; loadQuestion(); });
  $('#retryBtn').addEventListener('click', startQuiz);
  $('#homeBtn').addEventListener('click', () => {
    clearInterval(timerId);
    $('#resultCard').style.display = 'none';
    $('#setupCard').style.display = 'block';
    $('#quizProgress').style.width = '0%';
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', e => {
    if ($('#questionCard').style.display !== 'block') return;
    if (/^[1-4]$/.test(e.key) && !answered) pickAnswer(parseInt(e.key, 10) - 1);
    if (e.key === 'Enter' && answered) { qIdx++; loadQuestion(); }
  });

  // Switcher & Custom Quiz Modal
  $('#switcherBtn').addEventListener('click', e => { e.stopPropagation(); $('#switcherMenu').classList.toggle('open'); });
  document.addEventListener('click', () => $('#switcherMenu').classList.remove('open'));
  $('#openCustomBtn').addEventListener('click', () => $('#customModal').classList.add('open'));
  $('#closeCustomBtn').addEventListener('click', () => $('#customModal').classList.remove('open'));

  $('#customForm').addEventListener('submit', e => {
    e.preventDefault();
    customBank.push({
      id: `custom-${Date.now()}`,
      category: 'Mixed Bag',
      difficulty: $('#cDiff').value,
      question: $('#cQ').value.trim(),
      options: [$('#cO0').value.trim(), $('#cO1').value.trim(), $('#cO2').value.trim(), $('#cO3').value.trim()],
      answerIndex: +$('#cAns').value,
      hint: $('#cHint').value.trim() || 'Custom question hint.',
      explanation: $('#cExp').value.trim() || 'Added via Custom Quiz Builder.'
    });
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(customBank));
    e.target.reset();
    loadCustom();
    renderCategories();
    showToast('Custom question saved!', 'success');
  });

  $('#exportCustomBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(customBank, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'custom-quiz.json'; a.click();
    showToast('Exported custom-quiz.json', 'success');
  });
  $('#importCustomFile').addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (Array.isArray(data)) {
        customBank = customBank.concat(data.filter(q => q.question && Array.isArray(q.options) && q.options.length === 4));
        localStorage.setItem(CUSTOM_KEY, JSON.stringify(customBank));
        loadCustom(); renderCategories();
        showToast('Imported custom questions', 'success');
      }
    } catch { showToast('Invalid JSON file', 'error'); }
  });

  // Load 200+ local question bank
  loadCustom();
  renderStats();
  fetch('data/questions.json?v=2')
    .then(r => r.json())
    .then(data => {
      bank = Array.isArray(data) ? data : [];
      $('#bankSubtitle').textContent = `${bank.length}+ verified questions across 6 categories — Classic, Timed Blitz, Survival & Daily Challenge`;
      renderCategories();
    })
    .catch(() => {
      showToast('Failed to load question bank', 'error');
      renderCategories();
    });
})();
