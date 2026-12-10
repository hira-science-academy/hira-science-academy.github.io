'use strict';
/* Credit Card Payoff Calculator. Needs fin-kit.js. */
FinKit.tool('credit_card_payoff_calculator', function (K) {
  const bal0 = K.num('balance', 'the balance', { gt: true });
  const apr = K.num('apr', 'the APR', { max: 100 });
  const minPct = K.num('minpct', 'the minimum %', { optional: true, max: 100 });
  const floor = K.num('minfloor', 'the minimum floor', { optional: true });
  const mode = K.val('mode'), r = apr / 1200;
  let pay;
  if (mode === 'pay') { pay = K.num('payment', 'the monthly payment', { gt: true }); }
  else { const n = K.num('months', 'the number of months', { gt: true, max: 600 }); if (K.ok) pay = FinKit.pmt(bal0, apr, Math.round(n)); }
  if (!K.ok) return;
  if (pay <= bal0 * r) { K.fail(mode === 'pay' ? 'payment' : 'months', 'This payment does not cover the monthly interest of ' + K.money(bal0 * r) + ', so the balance would never fall.'); return; }
  const sim = function (fixed) {
    let b = bal0, m = 0, int = 0; const rows = [];
    while (b > 0.005 && m < 1200) {
      const i = b * r, p = fixed ? Math.min(pay, b + i) : Math.min(Math.max(i + b * minPct / 100, floor), b + i);
      b = b + i - p; int += i; m++;
      if (m % 12 === 0 || b <= 0.005) rows.push([m, b < 0.005 ? 0 : b, int]);
    }
    return { months: m, interest: int, rows: rows };
  };
  const a = sim(true), mn = sim(false);
  const d = new Date(); d.setMonth(d.getMonth() + a.months);
  const when = d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const yrs = (m) => m >= 12 ? Math.floor(m / 12) + ' yr ' + (m % 12) + ' mo' : m + ' months';
  K.publish(
    K.answer(mode === 'pay' ? 'Debt-free in' : 'Monthly payment needed', mode === 'pay' ? a.months + ' months' : K.money(pay), mode === 'pay' ? 'Paid off in ' + a.months + ' months, interest ' + K.money(a.interest) : 'Pay ' + K.money(pay) + ' a month for ' + a.months + ' months',
      'Paid off around ' + when + ' · total interest ' + K.money(a.interest)) +
    K.banner('Paying only the minimum would take <strong>' + (mn.months >= 1200 ? 'over 100 years' : yrs(mn.months)) + '</strong> and cost <strong>' + K.money(mn.interest, 0) + '</strong> in interest. Your plan saves ' + K.money(Math.max(0, mn.interest - a.interest), 0) + '.', 'ok') +
    K.summary([['Monthly payment', K.money(pay)], ['Months to pay off', a.months], ['Total interest', K.money(a.interest)], ['Total paid', K.money(bal0 + a.interest)]]) +
    K.split([['Balance', bal0, '#2563eb'], ['Interest', a.interest, '#dc2626']]) +
    K.table('Balance by year', ['After', 'Balance left', 'Interest so far'], a.rows.map((x) => [yrs(x[0]), K.money(x[1]), K.money(x[2])])) +
    K.context(['In the first month ' + K.money(bal0 * r) + ' of your payment goes to interest and ' + K.money(pay - bal0 * r) + ' reduces the balance.']),
    'Paid off in ' + a.months + ' months');
}, { visible: function (K) { const p = K.val('mode') === 'pay'; return { payment: p, months: !p }; } });
