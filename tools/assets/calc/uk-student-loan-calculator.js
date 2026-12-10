'use strict';
/* UK Student Loan Repayment Calculator (2026/27 thresholds). Needs fin-kit.js and uk-tax-2026.js. */
FinKit.tool('uk_student_loan_calculator', function (K) {
  const U = UKTax2026;
  const salary = K.num('salary', 'your salary', {});
  const bal0 = K.num('balance', 'the loan balance', {});
  const rate = K.num('rate', 'the interest rate', { max: 20 });
  const growth = K.num('growth', 'the pay rise', { optional: true, min: -10, max: 20 });
  const years = K.num('years', 'the years until write-off', { gt: true, max: 45 });
  if (!K.ok) return;
  const plan = K.val('plan'), L = U.loans[plan];
  const now = U.loan(plan, salary);
  let bal = bal0, pay = salary, paid = 0, rows = [], cleared = 0;
  for (let y = 1; y <= Math.round(years); y++) {
    const interest = bal * rate / 100, rep = Math.min(U.loan(plan, pay), bal + interest);
    bal = bal + interest - rep; paid += rep;
    rows.push([y, pay, rep, interest, bal]);
    if (bal <= 0.5) { cleared = y; bal = 0; break; }
    pay *= 1 + growth / 100;
  }
  const show = rows.length <= 12 ? rows : rows.filter((r, i) => i < 3 || r[0] % 5 === 0 || i === rows.length - 1);
  K.publish(
    K.answer('Repayment this year', K.money(now / 12) + ' a month', 'Student loan repayment: ' + K.money(now / 12) + ' a month (' + K.money(now) + ' a year)', K.pct(L[1] * 100, 0) + ' of ' + K.money(Math.max(0, salary - L[0]), 0) + ' earned above the ' + L[2] + ' threshold of ' + K.money(L[0], 0)) +
    (cleared ? K.banner('At these figures the loan is <strong>repaid in about ' + cleared + ' years</strong>, before the write-off date.', 'ok')
      : K.banner('At these figures the loan is <strong>not repaid</strong>: about ' + K.money(bal, 0) + ' would be written off after ' + Math.round(years) + ' years.', 'warn')) +
    K.summary([['Total you repay', K.money(paid, 0)], ['Years of repayments', cleared || Math.round(years)], ['Written off', K.money(cleared ? 0 : bal, 0)], ['Repaid vs borrowed', K.pct(bal0 > 0 ? paid / bal0 * 100 : 0, 0)]]) +
    K.table('Projected balance', ['Year', 'Salary', 'Repaid', 'Interest', 'Balance'], show.map((r) => ['Year ' + r[0], K.money(r[1], 0), K.money(r[2], 0), K.money(r[3], 0), K.money(r[4], 0)])) +
    K.context(['Thresholds are kept at 2026/27 levels and the interest rate is held steady, so the projection is a guide, not a forecast.', 'Repayments are taken through PAYE each pay period, so a month with higher pay (for example a bonus) has a higher deduction.']),
    'Repayment ' + K.money(now / 12) + ' a month');
}, { currency: '£' });
