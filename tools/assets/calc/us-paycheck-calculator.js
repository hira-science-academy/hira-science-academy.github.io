'use strict';
/* US Paycheck Calculator (2026). Needs fin-kit.js and us-tax-2026.js. */
FinKit.tool('us_paycheck_calculator', function (K) {
  const T = USTax2026;
  const gross = K.num('gross', 'your gross pay per paycheck', { gt: true });
  const per = Number(K.val('freq')), st = K.val('status');
  const k401 = K.num('k401', 'the 401(k) amount', { optional: true });
  const pre = K.num('pretax', 'the health, HSA or FSA amount', { optional: true });
  const sr = K.num('state', 'the state tax rate', { optional: true, max: 20 });
  const lr = K.num('local', 'the local tax rate', { optional: true, max: 10 });
  const post = K.num('posttax', 'the after-tax deductions', { optional: true });
  if (!K.ok) return;
  if (k401 + pre > gross) { K.fail('k401', 'Pre-tax deductions cannot be more than your gross pay.'); return; }
  const ficaWage = gross - pre, incWage = gross - pre - k401;
  const fedCalc = T.calc(Math.max(0, incWage * per - T.std[st]), st);
  const fed = fedCalc.tax / per;
  const ss = Math.min(ficaWage * per, T.ssBase) * T.ssRate / per;
  const med = (ficaWage * per * T.medRate + Math.max(0, ficaWage * per - T.addMedFrom) * T.addMedRate) / per;
  const state = incWage * sr / 100, local = incWage * lr / 100;
  const net = gross - k401 - pre - fed - ss - med - state - local - post;
  if (net < 0) { K.fail('posttax', 'Your deductions are more than your pay. Check the amounts.'); return; }
  const taxes = fed + ss + med + state + local;
  const rows = [['Gross pay', gross], ['401(k) / 403(b)', -k401], ['Health, HSA, FSA', -pre], ['Federal income tax', -fed],
    ['Social Security (6.2%)', -ss], ['Medicare (1.45%+)', -med], ['State income tax', -state], ['Local income tax', -local],
    ['After-tax deductions', -post], ['Take-home pay', net]].filter((r, i) => i === 0 || i === 9 || Math.abs(r[1]) > 0.004);
  const freqName = { 52: 'week', 26: 'two weeks', 24: 'half month', 12: 'month', 1: 'year' }[per];
  K.publish(
    K.answer('Take-home pay per paycheck', K.money(net), 'Take-home pay: ' + K.money(net) + ' per paycheck',
      'About ' + K.money(net * per, 0) + ' a year after tax, paid every ' + freqName + '.') +
    K.summary([['Taxes per paycheck', K.money(taxes)], ['Federal income tax', K.money(fed)], ['FICA (SS + Medicare)', K.money(ss + med)], ['Share of pay you keep', K.pct(net / gross * 100, 1)]]) +
    K.split([['Take-home', net, '#16a34a'], ['Federal tax', fed, '#2563eb'], ['FICA', ss + med, '#7c3aed'], ['State and local', state + local, '#ea580c'], ['Deductions', k401 + pre + post, '#64748b']]) +
    K.table('Paycheck breakdown', ['Item', 'Per paycheck', 'Per year'], rows.map((r) => [r[0], K.money(r[1]), K.money(r[1] * per, 0)])) +
    K.details('How the federal tax was estimated',
      '<p>Taxable pay for the year: ' + K.money(incWage * per, 0) + ' − ' + K.money(T.std[st], 0) + ' standard deduction = ' + K.money(Math.max(0, incWage * per - T.std[st]), 0) + '.</p>' +
      K.table('Federal tax by bracket (yearly)', ['Rate', 'Income in band', 'Tax'], fedCalc.rows.map((r) => [K.pct(r[0] * 100, 0), K.money(r[3], 0), K.money(r[4])])) +
      '<p>Yearly federal tax ' + K.money(fedCalc.tax) + ' ÷ ' + per + ' paychecks = ' + K.money(fed) + '.</p>') +
    K.context(['Your marginal federal rate is ' + K.pct(fedCalc.marginal * 100, 0) + ': each extra dollar of taxable pay adds ' + Math.round(fedCalc.marginal * 100) + ' cents of federal tax, plus FICA and state tax.',
      'Withholding is an estimate. Your final tax is settled when you file your 2026 return.']),
    'Take-home pay ' + K.money(net) + ' per paycheck.');
});
