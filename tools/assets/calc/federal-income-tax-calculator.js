'use strict';
/* US Federal Income Tax Calculator (2026). Needs fin-kit.js and us-tax-2026.js. */
FinKit.tool('federal_income_tax_calculator', function (K) {
  const T = USTax2026, st = K.val('status');
  const income = K.num('income', 'your total income', {});
  const adjust = K.num('adjust', 'your adjustments', { optional: true });
  const itemized = K.num('itemized', 'itemized deductions', { optional: true });
  const credits = K.num('credits', 'tax credits', { optional: true });
  const withheld = K.num('withheld', 'tax withheld', { optional: true });
  let seniors = Number(K.val('seniors'));
  if (!K.ok) return;
  if (seniors === 2 && st !== 'mfj') { K.fail('seniors', 'Two people aged 65+ applies only to a joint return.'); return; }
  const agi = Math.max(0, income - adjust);
  const std = T.std[st] + seniors * T.aged[st];
  const useItem = itemized > std, ded = Math.max(itemized, std);
  const thr = st === 'mfj' ? 150000 : 75000;
  const senior = st === 'mfs' ? 0 : seniors * Math.max(0, 6000 - 0.06 * Math.max(0, agi - thr));
  const taxable = Math.max(0, agi - ded - senior);
  const c = T.calc(taxable, st);
  const tax = Math.max(0, c.tax - credits);
  const diff = withheld - tax;
  const eff = income > 0 ? tax / income * 100 : 0;
  const steps = [['Total income', K.money(income, 0)], ['Adjustments', '−' + K.money(adjust, 0)], ['Adjusted gross income', K.money(agi, 0)],
    [useItem ? 'Itemized deductions' : 'Standard deduction', '−' + K.money(ded, 0)]];
  if (senior > 0) steps.push(['Senior deduction (65+)', '−' + K.money(senior, 0)]);
  steps.push(['Taxable income', K.money(taxable, 0)], ['Tax before credits', K.money(c.tax)], ['Credits', '−' + K.money(Math.min(credits, c.tax))], ['Federal income tax', K.money(tax)]);
  const owe = withheld > 0
    ? (diff >= 0 ? K.banner('Estimated refund: <strong>' + K.money(diff) + '</strong> (you paid more than your tax).', 'ok')
                 : K.banner('Estimated amount owed: <strong>' + K.money(-diff) + '</strong> when you file.', 'warn')) : '';
  K.publish(
    K.answer('Estimated 2026 federal income tax', K.money(tax), '2026 federal income tax: ' + K.money(tax), 'Effective rate ' + K.pct(eff) + ' of total income · marginal rate ' + K.pct(c.marginal * 100, 0)) +
    owe +
    K.summary([['Taxable income', K.money(taxable, 0)], ['Effective rate', K.pct(eff)], ['Marginal rate', K.pct(c.marginal * 100, 0)], ['Monthly equivalent', K.money(tax / 12)]]) +
    K.table('Tax by bracket', ['Rate', 'Income taxed', 'Tax'], c.rows.map((r) => [K.pct(r[0] * 100, 0), K.money(r[3], 0), K.money(r[4])]).concat([['Total', K.money(taxable, 0), K.money(c.tax)]])) +
    K.details('Step-by-step', K.table('From income to tax', ['Step', 'Amount'], steps), true) +
    K.context(['Only the income inside each bracket is taxed at that bracket’s rate, so your average (effective) rate of ' + K.pct(eff) + ' is lower than your top rate of ' + K.pct(c.marginal * 100, 0) + '.',
      'Self-employment tax, capital gains rates and credit phase-outs are not included.']),
    'Estimated federal income tax ' + K.money(tax));
});
