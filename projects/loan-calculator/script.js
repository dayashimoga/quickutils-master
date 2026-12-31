/* loan-calculator — Amortization Schedule & Extra-Payment Savings Engine */
'use strict';

(function () {
  const $ = s => document.querySelector(s);
  if (typeof QU !== 'undefined') QU.init({ kofi: true, discover: true });

  let monthlyRows = [];

  function money(v) {
    return '$' + Math.round(v).toLocaleString();
  }

  function simulate(principal, annualRate, years, extraMonthly) {
    const r = annualRate / 100 / 12;
    const n = years * 12;
    const basePayment = r === 0 ? principal / n : principal * (r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    let bal = principal;
    let totalInterest = 0;
    let month = 0;
    const rows = [];

    while (bal > 0.01 && month < n + 120) {
      month++;
      const interest = bal * r;
      let principalPaid = Math.min(bal, basePayment - interest);
      const extraPaid = Math.min(Math.max(0, bal - principalPaid), extraMonthly);
      bal = Math.max(0, bal - principalPaid - extraPaid);
      totalInterest += interest;
      rows.push({ month, year: Math.ceil(month / 12), payment: principalPaid + interest + extraPaid, principalPaid, interest, extraPaid, balance: bal });
    }
    return { basePayment, totalInterest, totalPaid: principal + totalInterest, months: month, rows };
  }

  function render() {
    const P = Math.max(100, parseFloat($('#amount').value) || 250000);
    const rate = Math.max(0, parseFloat($('#rate').value) || 6.5);
    const years = Math.max(1, parseInt($('#years').value, 10) || 30);
    const extra = Math.max(0, parseFloat($('#extra').value) || 0);

    const base = simulate(P, rate, years, 0);
    const withExtra = simulate(P, rate, years, extra);
    monthlyRows = withExtra.rows;

    const pPct = Math.round((P / withExtra.totalPaid) * 100);
    const iPct = 100 - pPct;
    $('#barP').style.width = pPct + '%';
    $('#barI').style.width = iPct + '%';
    $('#barLegend').textContent = `Principal: ${pPct}% (${money(P)}) · Total Interest: ${iPct}% (${money(withExtra.totalInterest)})`;

    $('#kpiRow').innerHTML = `
      <div class="kpi"><div class="kpi-lbl">Monthly P&amp;I</div><div class="kpi-val" style="color:#818cf8;">${money(withExtra.basePayment)}</div></div>
      <div class="kpi"><div class="kpi-lbl">Total Interest</div><div class="kpi-val" style="color:#f59e0b;">${money(withExtra.totalInterest)}</div></div>
      <div class="kpi"><div class="kpi-lbl">Total Cost</div><div class="kpi-val">${money(withExtra.totalPaid)}</div></div>
      <div class="kpi"><div class="kpi-lbl">Payoff Time</div><div class="kpi-val" style="color:#4ade80;">${Math.floor(withExtra.months / 12)}y ${withExtra.months % 12}m</div></div>`;

    const savedInterest = Math.max(0, base.totalInterest - withExtra.totalInterest);
    const savedMonths = Math.max(0, base.months - withExtra.months);
    $('#extraSavingsBox').innerHTML = extra > 0
      ? `🎉 Adding <strong>${money(extra)}/mo</strong> extra saves <strong>${money(savedInterest)}</strong> in interest and cuts <strong>${Math.floor(savedMonths / 12)} yrs ${savedMonths % 12} mos</strong> off your loan!`
      : `💡 Tip: Enter an extra monthly payment above to see how much interest and time you can save.`;

    // Group by year
    const byYear = new Map();
    for (const row of withExtra.rows) {
      if (!byYear.has(row.year)) byYear.set(row.year, { year: row.year, p: 0, i: 0, e: 0, bal: row.balance });
      const y = byYear.get(row.year);
      y.p += row.principalPaid; y.i += row.interest; y.e += row.extraPaid; y.bal = row.balance;
    }

    $('#amortBody').innerHTML = Array.from(byYear.values()).map(y => `
      <tr>
        <td>Year ${y.year}</td>
        <td>${money(y.p)}</td>
        <td>${money(y.i)}</td>
        <td>${money(y.e)}</td>
        <td>${money(y.bal)}</td>
      </tr>`).join('');
  }

  $('#exportCsvBtn').addEventListener('click', () => {
    const csv = ['Month,Year,Total_Payment,Principal,Interest,Extra_Principal,Ending_Balance']
      .concat(monthlyRows.map(r => `${r.month},${r.year},${r.payment.toFixed(2)},${r.principalPaid.toFixed(2)},${r.interest.toFixed(2)},${r.extraPaid.toFixed(2)},${r.balance.toFixed(2)}`))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'loan-amortization.csv'; a.click();
    URL.revokeObjectURL(url);
  });

  $('#shareBtn').addEventListener('click', () => {
    if (typeof QU !== 'undefined' && QU.shareState) {
      QU.shareState({ amount: $('#amount').value, rate: $('#rate').value, years: $('#years').value, extra: $('#extra').value });
    }
  });

  $('#calcBtn').addEventListener('click', render);
  ['#amount', '#rate', '#years', '#extra'].forEach(s => $(s).addEventListener('input', render));

  if (typeof QU !== 'undefined' && QU.loadSharedState) {
    const s = QU.loadSharedState();
    if (s) {
      if (s.amount) $('#amount').value = s.amount;
      if (s.rate) $('#rate').value = s.rate;
      if (s.years) $('#years').value = s.years;
      if (s.extra !== undefined) $('#extra').value = s.extra;
    }
  }
  render();
})();
