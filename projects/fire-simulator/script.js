/* fire-simulator — Inflation-Adjusted FIRE, Coast-FIRE & Barista-FIRE Engine */
'use strict';

(function () {
  const $ = s => document.querySelector(s);
  if (typeof QU !== 'undefined') QU.init({ kofi: true, discover: true });

  const canvas = $('#fireChart');
  const ctx = canvas.getContext('2d');
  let lastRows = [];

  function fmt(n) {
    return '$' + Math.round(n).toLocaleString();
  }

  function calc() {
    const currentAge = Math.max(18, parseInt($('#currentAge').value, 10) || 30);
    const savings = Math.max(0, parseFloat($('#savings').value) || 0);
    const income = Math.max(0, parseFloat($('#income').value) || 0);
    const expenses = Math.max(1000, parseFloat($('#expenses').value) || 40000);
    const nominalRoi = (parseFloat($('#roi').value) || 7.5) / 100;
    const inflation = (parseFloat($('#inflation').value) || 2.5) / 100;
    const wr = Math.max(0.01, (parseFloat($('#withdraw').value) || 4) / 100);
    const useReal = $('#useRealReturn').checked;

    const effectiveRoi = useReal ? ((1 + nominalRoi) / (1 + inflation) - 1) : nominalRoi;
    const annualSave = income - expenses;
    const savingsRate = income > 0 ? Math.max(0, Math.round((annualSave / income) * 100)) : 0;

    const fireNumber = expenses / wr;
    const baristaNumber = fireNumber * 0.5;
    const yearsTo65 = Math.max(1, 65 - currentAge);
    const coastNumber = fireNumber / Math.pow(1 + Math.max(0.005, effectiveRoi), yearsTo65);

    let bal = savings;
    let years = 0;
    let coastYear = bal >= coastNumber ? 0 : null;
    let baristaYear = bal >= baristaNumber ? 0 : null;
    const data = [Math.round(bal)];
    lastRows = [{ year: 0, age: currentAge, balance: Math.round(bal), contribution: 0, growth: 0 }];

    while (bal < fireNumber && years < 60) {
      years++;
      const growth = bal * effectiveRoi;
      bal = Math.max(0, bal + growth + annualSave);
      if (coastYear === null && bal >= coastNumber) coastYear = years;
      if (baristaYear === null && bal >= baristaNumber) baristaYear = years;
      data.push(Math.round(bal));
      lastRows.push({
        year: years,
        age: currentAge + years,
        balance: Math.round(bal),
        contribution: Math.round(annualSave),
        growth: Math.round(growth)
      });
    }

    const w = canvas.width = Math.max(300, canvas.parentElement.clientWidth - 16);
    const h = 300;
    ctx.clearRect(0, 0, w, h);

    const max = Math.max(...data, fireNumber, 1);
    const padY = h * 0.08;
    const plotH = h - padY * 2;
    const toY = v => h - padY - (v / max) * plotH;

    // FIRE target dashed line
    const fy = toY(fireNumber);
    ctx.strokeStyle = 'rgba(239,68,68,0.65)';
    ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(0, fy); ctx.lineTo(w, fy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#f87171';
    ctx.font = '12px Inter, sans-serif';
    ctx.fillText('Full FIRE: ' + fmt(fireNumber), 8, Math.max(14, fy - 6));

    // Coast-FIRE dashed line
    const cy = toY(coastNumber);
    ctx.strokeStyle = 'rgba(129,140,248,0.5)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(w, cy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#818cf8';
    ctx.fillText('Coast-FIRE: ' + fmt(coastNumber), 8, Math.max(28, cy - 6));

    // Portfolio growth curve
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    data.forEach((d, i) => {
      const x = data.length > 1 ? (i / (data.length - 1)) * w : w;
      const y = toY(d);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.lineTo(w, h); ctx.lineTo(0, h);
    ctx.fillStyle = 'rgba(34,197,94,0.12)';
    ctx.fill();

    const reached = bal >= fireNumber;
    const color = reached ? '#22c55e' : '#f87171';
    $('#fireResult').innerHTML = `
      <div style="font-size:0.85rem;color:var(--text-muted,#888);">Full FIRE Target (${(wr * 100).toFixed(2)}% SWR)</div>
      <div style="font-size:2.35rem;font-weight:800;color:${color};">${fmt(fireNumber)}</div>
      <div style="font-size:1.05rem;margin-top:6px;">
        ${reached ? `🎉 Reach FIRE in <strong>${years} years</strong> (Age ${currentAge + years})` : '⚠️ Exceeds 60-year horizon — increase savings rate or return'}
      </div>
      <div class="text-muted mt-1" style="font-size:0.85rem;">
        Saving ${fmt(annualSave)}/yr (${savingsRate}% savings rate) · Effective ${useReal ? 'real' : 'nominal'} return: ${(effectiveRoi * 100).toFixed(2)}%
      </div>`;

    $('#milestoneGrid').innerHTML = `
      <div class="milestone-card">
        <div class="milestone-label">Coast-FIRE (by 65)</div>
        <div class="milestone-val">${fmt(coastNumber)}</div>
        <div class="milestone-sub">${coastYear !== null ? (coastYear === 0 ? 'Already reached!' : `In ${coastYear} yrs (Age ${currentAge + coastYear})`) : '60+ yrs'}</div>
      </div>
      <div class="milestone-card">
        <div class="milestone-label">Barista-FIRE (50%)</div>
        <div class="milestone-val">${fmt(baristaNumber)}</div>
        <div class="milestone-sub">${baristaYear !== null ? (baristaYear === 0 ? 'Already reached!' : `In ${baristaYear} yrs (Age ${currentAge + baristaYear})`) : '60+ yrs'}</div>
      </div>
      <div class="milestone-card">
        <div class="milestone-label">Monthly Passive</div>
        <div class="milestone-val">${fmt((fireNumber * wr) / 12)}/mo</div>
        <div class="milestone-sub">At ${(wr * 100).toFixed(2)}% SWR</div>
      </div>`;
  }

  $('#exportCsvBtn').addEventListener('click', () => {
    const csv = ['Year,Age,Portfolio_USD,Annual_Contribution_USD,Annual_Growth_USD']
      .concat(lastRows.map(r => `${r.year},${r.age},${r.balance},${r.contribution},${r.growth}`))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'fire-projection.csv'; a.click();
    URL.revokeObjectURL(url);
  });

  $('#shareBtn').addEventListener('click', () => {
    if (typeof QU !== 'undefined' && QU.shareState) {
      QU.shareState({
        age: $('#currentAge').value,
        savings: $('#savings').value,
        income: $('#income').value,
        expenses: $('#expenses').value,
        roi: $('#roi').value,
        inflation: $('#inflation').value,
        withdraw: $('#withdraw').value,
        real: $('#useRealReturn').checked
      });
    }
  });

  $('#calcBtn').addEventListener('click', calc);
  ['#currentAge', '#savings', '#income', '#expenses', '#roi', '#inflation', '#withdraw', '#useRealReturn']
    .forEach(s => $(s).addEventListener('input', calc));

  if (typeof QU !== 'undefined' && QU.loadSharedState) {
    const s = QU.loadSharedState();
    if (s) {
      if (s.age) $('#currentAge').value = s.age;
      if (s.savings) $('#savings').value = s.savings;
      if (s.income) $('#income').value = s.income;
      if (s.expenses) $('#expenses').value = s.expenses;
      if (s.roi) $('#roi').value = s.roi;
      if (s.inflation) $('#inflation').value = s.inflation;
      if (s.withdraw) $('#withdraw').value = s.withdraw;
      if (typeof s.real === 'boolean') $('#useRealReturn').checked = s.real;
    }
  }

  calc();
})();
