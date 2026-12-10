'use strict';
/* UK Pension Calculator. Needs fin-kit.js. Auto-enrolment qualifying earnings 2026/27: £6,240 to £50,270. */
FinKit.tool('uk_pension_calculator', function (K) {
  const age = K.num('age', 'your age', { min: 16, max: 80 });
  const ret = K.num('retire', 'your retirement age', { min: 50, max: 85 });
  const salary = K.num('salary', 'your salary', {});
  const pot0 = K.num('pot', 'your pension pot', { optional: true });
  const emp = K.num('emp', 'your contribution', { optional: true, max: 100 });
  const er = K.num('er', 'the employer contribution', { optional: true, max: 100 });
  const g = K.num('growth', 'investment growth', { optional: true, min: -10, max: 20 });
  const raise = K.num('raise', 'the pay rise', { optional: true, min: -10, max: 20 });
  const infl = K.num('infl', 'inflation', { optional: true, min: -5, max: 20 });
  if (!K.ok) return;
  if (ret <= age) { K.fail('retire', 'Retirement age must be more than your age now.'); return; }
  const qe = K.val('basis') === 'qe', years = Math.round(ret - age);
  const base = (s) => qe ? Math.max(0, Math.min(s, 50270) - 6240) : s;
  let pot = pot0, s = salary, inEmp = 0, inEr = 0; const rows = [];
  for (let y = 1; y <= years; y++) {
    const ce = base(s) * emp / 100, cr = base(s) * er / 100;
    pot = pot * (1 + g / 100) + (ce + cr) * (1 + g / 100 / 2); /* contributions spread over the year */
    inEmp += ce; inEr += cr;
    rows.push([age + y, s, ce + cr, pot]);
    s *= 1 + raise / 100;
  }
  const real = pot / Math.pow(1 + infl / 100, years);
  const first = base(salary), m1 = first * (emp + er) / 1200;
  const show = rows.length <= 12 ? rows : rows.filter((r, i) => i === 0 || (r[0] - age) % 5 === 0 || i === rows.length - 1);
  K.publish(
    K.answer('Pension pot at ' + ret, K.money(pot, 0), 'Pension pot at ' + ret + ': ' + K.money(pot, 0) + ' (' + K.money(real, 0) + ' in today’s money)', 'About ' + K.money(real, 0) + ' in today’s money, after ' + years + ' years.') +
    K.summary([['Going in now (a month)', K.money(m1)], ['You pay (after 20% relief)', K.money(first * emp / 1200 * 0.8) + '/mo'], ['Tax-free lump sum (25%)', K.money(Math.min(pot * 0.25, 268275), 0)], ['Income at 4% a year (today’s money)', K.money(real * 0.04, 0)]]) +
    K.split([['Your contributions', inEmp, '#2563eb'], ['Employer', inEr, '#16a34a'], ['Investment growth and pot now', Math.max(0, pot - inEmp - inEr), '#7c3aed']]) +
    K.table('Pot by age', ['Age', 'Salary', 'Paid in that year', 'Pot'], show.map((r) => [r[0], K.money(r[1], 0), K.money(r[2], 0), K.money(r[3], 0)])) +
    K.context(['Of the final pot, ' + K.money(inEmp, 0) + ' comes from you (including tax relief), ' + K.money(inEr, 0) + ' from your employer and the rest from growth on investments and your current pot.',
      'Investments can fall as well as rise, so treat this as one possible outcome.']),
    'Pension pot ' + K.money(pot, 0));
}, { currency: '£' });
