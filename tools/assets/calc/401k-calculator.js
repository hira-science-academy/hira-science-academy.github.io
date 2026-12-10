'use strict';
/* 401(k) Calculator with 2026 IRS limits ($24,500; catch-up $8,000 at 50+, $11,250 at 60-63). Needs fin-kit.js. */
FinKit.tool('k401_calculator', function (K) {
  const age = K.num('age', 'your age', { min: 16, max: 80 });
  const ret = K.num('retire', 'retirement age', { min: 40, max: 85 });
  const sal = K.num('salary', 'your salary', {});
  const bal0 = K.num('balance', 'your balance', { optional: true });
  const c = K.num('contrib', 'your contribution', { optional: true, max: 100 });
  const mt = K.num('match', 'the match', { optional: true, max: 500 });
  const cap = K.num('matchcap', 'the match cap', { optional: true, max: 100 });
  const g = K.num('return', 'the return', { optional: true, min: -20, max: 25 });
  const raise = K.num('raise', 'salary growth', { optional: true, min: -10, max: 20 });
  const infl = K.num('infl', 'inflation', { optional: true, min: -5, max: 20 });
  if (!K.ok) return;
  if (ret <= age) { K.fail('retire', 'Retirement age must be more than your age now.'); return; }
  const years = Math.round(ret - age);
  let b = bal0, s = sal, you = 0, er = 0, capped = false; const rows = [];
  for (let y = 0; y < years; y++) {
    const a = Math.round(age + y), lim = 24500 + (a >= 60 && a <= 63 ? 11250 : a >= 50 ? 8000 : 0);
    let ce = s * c / 100; if (ce > lim) { ce = lim; capped = true; }
    const cr = s * Math.min(c, cap) / 100 * mt / 100;
    b = b * (1 + g / 100) + (ce + cr) * (1 + g / 200);
    you += ce; er += cr; rows.push([a + 1, s, ce, cr, b]); s *= 1 + raise / 100;
  }
  const real = b / Math.pow(1 + infl / 100, years);
  const missed = c < cap && mt > 0 ? sal * (cap - c) / 100 * mt / 100 : 0;
  const show = rows.length <= 12 ? rows : rows.filter((r, i) => i === 0 || (r[0] - age) % 5 === 0 || i === rows.length - 1);
  K.publish(
    K.answer('401(k) balance at ' + ret, K.money(b, 0), '401(k) at ' + ret + ': ' + K.money(b, 0) + ' (' + K.money(real, 0) + ' in today’s dollars)', 'About ' + K.money(real, 0) + ' in today’s dollars after ' + years + ' years.') +
    (missed > 0 ? K.banner('You are contributing less than the match cap. Raising your contribution to ' + cap + '% would add ' + K.money(missed, 0) + ' of free employer money this year.', 'warn') : '') +
    K.summary([['You contribute this year', K.money(Math.min(sal * c / 100, 24500 + (age >= 60 && age <= 63 ? 11250 : age >= 50 ? 8000 : 0)), 0)], ['Employer match this year', K.money(sal * Math.min(c, cap) / 100 * mt / 100, 0)], ['Income at 4% a year (today’s $)', K.money(real * 0.04, 0)], ['Total you put in', K.money(you, 0)]]) +
    K.split([['Your contributions', you, '#2563eb'], ['Employer match', er, '#16a34a'], ['Growth and current balance', Math.max(0, b - you - er), '#7c3aed']]) +
    K.table('Balance by age', ['Age', 'Salary', 'You', 'Employer', 'Balance'], show.map((r) => [r[0], K.money(r[1], 0), K.money(r[2], 0), K.money(r[3], 0), K.money(r[4], 0)])) +
    K.context([capped ? 'Some years hit the IRS limit, so your contribution was capped at the 2026 limit for your age.' : 'Your contributions stay under the 2026 IRS limit.', 'Returns are not guaranteed; markets rise and fall.']),
    '401(k) balance ' + K.money(b, 0));
});
