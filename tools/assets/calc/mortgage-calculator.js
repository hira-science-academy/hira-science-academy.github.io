'use strict';
/* Mortgage Payment Calculator. Needs fin-kit.js. */
FinKit.tool('mortgage_calculator', function (K) {
  const price = K.num('price', 'the home price', { gt: true });
  const down = K.num('down', 'the down payment', { optional: true });
  const rate = K.num('rate', 'the interest rate', { max: 30 });
  const taxPct = K.num('tax', 'the property tax rate', { optional: true, max: 10 });
  const ins = K.num('ins', 'the insurance cost', { optional: true });
  const pmiPct = K.num('pmi', 'the PMI rate', { optional: true, max: 5 });
  const hoa = K.num('hoa', 'the HOA fee', { optional: true });
  if (!K.ok) return;
  if (down >= price) { K.fail('down', 'The down payment must be less than the home price.'); return; }
  const n = Number(K.val('term')) * 12, loan = price - down;
  const pi = FinKit.pmt(loan, rate, n);
  const tax = price * taxPct / 1200, insM = ins / 12, pmi = loan > price * 0.8 ? loan * pmiPct / 1200 : 0;
  const total = pi + tax + insM + pmi + hoa;
  let pmiMonths = 0;
  if (pmi > 0) { let b = loan; const r = rate / 1200; while (b > price * 0.8 && pmiMonths < n) { b -= pi - b * r; pmiMonths++; } }
  const rows = FinKit.amortYears(loan, rate, n, pi);
  const interest = pi * n - loan;
  const pickRows = rows.length <= 15 ? rows : rows.filter((r, i) => i < 5 || r[0] % 5 === 0 || i === rows.length - 1);
  K.publish(
    K.answer('Total monthly payment', K.money(total), 'Monthly mortgage payment: ' + K.money(total), 'Principal and interest ' + K.money(pi) + ' + taxes, insurance' + (pmi ? ', PMI' : '') + (hoa ? ' and HOA' : '') + '.') +
    K.summary([['Loan amount', K.money(loan, 0)], ['Down payment', K.pct(down / price * 100, 1)], ['Total interest', K.money(interest, 0)], ['Total of all P&I payments', K.money(pi * n, 0)]]) +
    K.split([['Principal & interest', pi, '#2563eb'], ['Property tax', tax, '#ea580c'], ['Insurance', insM, '#7c3aed'], ['PMI', pmi, '#dc2626'], ['HOA', hoa, '#64748b']]) +
    K.table('Monthly payment breakdown', ['Item', 'Monthly', 'Yearly'], [['Principal & interest', K.money(pi), K.money(pi * 12)], ['Property tax', K.money(tax), K.money(tax * 12)], ['Homeowners insurance', K.money(insM), K.money(ins)],
      ['PMI', K.money(pmi), K.money(pmi * 12)], ['HOA', K.money(hoa), K.money(hoa * 12)], ['Total', K.money(total), K.money(total * 12)]]) +
    K.details('Amortization by year', K.table('Loan balance by year', ['Year', 'Interest', 'Principal', 'Balance'], pickRows.map((r) => ['Year ' + r[0], K.money(r[1], 0), K.money(r[2], 0), K.money(r[3], 0)]))) +
    K.context([pmi > 0 ? 'Your down payment is under 20%, so PMI of about ' + K.money(pmi) + ' a month applies. At this rate the balance reaches 80% of the price after about ' + pmiMonths + ' months (' + (pmiMonths / 12).toFixed(1) + ' years), when you can ask the lender to remove it.' : 'With 20% or more down, no PMI is charged.',
      'In the first year about ' + K.pct(rows[0][1] / (rows[0][1] + rows[0][2]) * 100, 0) + ' of your principal and interest goes to interest.']),
    'Monthly payment ' + K.money(total));
});
