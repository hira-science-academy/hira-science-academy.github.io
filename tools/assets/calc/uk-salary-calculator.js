'use strict';
/* UK Salary Take-Home Calculator (2026/27). Needs fin-kit.js and uk-tax-2026.js. */
FinKit.tool('uk_salary_calculator', function (K) {
  const U = UKTax2026;
  const salary = K.num('salary', 'your salary', { gt: true });
  const pct = K.num('pension', 'the pension contribution', { optional: true, max: 100 });
  const bik = K.num('bik', 'taxable benefits', { optional: true });
  if (!K.ok) return;
  const region = K.val('region'), ptype = K.val('ptype'), plan = K.val('loan'), pg = K.checked('pg');
  const pen = salary * pct / 100;
  const niPay = ptype === 'sacrifice' ? salary - pen : salary;                    /* pay for NI and student loan */
  const taxPay = (ptype === 'ras' ? salary : salary - pen) + bik;                /* pay for income tax */
  const it = U.incomeTax(taxPay, region);
  const ni = U.employeeNI(niPay);
  const sl = U.loan(plan, niPay), pgl = pg ? U.loan('pg', niPay) : 0;
  const penPaid = ptype === 'ras' ? pen * 0.8 : pen;                            /* relief at source: provider adds 20% */
  const net = salary - penPaid - it.tax - ni - sl - pgl;
  const rows = [['Gross salary', salary], ['Pension (' + (ptype === 'sacrifice' ? 'salary sacrifice' : ptype === 'netpay' ? 'net pay' : 'relief at source, after 20% relief') + ')', -penPaid],
    ['Income tax', -it.tax], ['National Insurance', -ni], ['Student loan', -sl], ['Postgraduate Loan', -pgl], ['Take-home pay', net]].filter((r, i) => i === 0 || i === 6 || Math.abs(r[1]) > 0.004);
  K.publish(
    K.answer('Take-home pay per month', K.money(net / 12), 'Take-home pay: ' + K.money(net / 12) + ' a month (' + K.money(net) + ' a year)', K.money(net) + ' a year · ' + K.money(net / 52) + ' a week') +
    K.summary([['Income tax a month', K.money(it.tax / 12)], ['National Insurance a month', K.money(ni / 12)], ['Effective deduction rate', K.pct((it.tax + ni + sl + pgl) / salary * 100, 1)], ['Marginal tax + NI rate', K.pct((it.marginal + (niPay > U.ni.uel ? U.ni.upper : niPay > U.ni.pt ? U.ni.main : 0)) * 100, 1)]]) +
    K.split([['Take-home', net, '#16a34a'], ['Income tax', it.tax, '#2563eb'], ['National Insurance', ni, '#7c3aed'], ['Student loans', sl + pgl, '#ea580c'], ['Pension', penPaid, '#64748b']]) +
    K.table('Your pay in ' + U.year, ['Item', 'Year', 'Month', 'Week'], rows.map((r) => [r[0], K.money(r[1]), K.money(r[1] / 12), K.money(r[1] / 52)])) +
    K.details('How the income tax was worked out',
      '<p>Pay for income tax: ' + K.money(taxPay) + '. Personal Allowance: ' + K.money(it.pa, 0) + (it.pa < U.pa ? ' (reduced because income is over £100,000)' : '') + '. Taxable income: ' + K.money(it.taxable) + '.</p>' +
      K.table('Income tax by band (' + (region === 'scot' ? 'Scotland' : 'England, Wales and NI') + ')', ['Band', 'Rate', 'Income', 'Tax'], it.rows.map((r) => [r[0], K.pct(r[1] * 100, 0), K.money(r[2]), K.money(r[3])]))) +
    K.context([ptype === 'ras' && pen > 0 ? 'Your provider adds ' + K.money(pen * 0.2) + ' of basic-rate tax relief, so ' + K.money(pen) + ' goes into your pension a year.' : 'Your pension receives ' + K.money(pen) + ' a year from your pay.',
      'Based on a 1257L tax code for the whole ' + U.year + ' tax year.']),
    'Take-home pay ' + K.money(net / 12) + ' a month.');
}, { currency: '£' });
