'use strict';
/* Freelance Hourly Rate Calculator. Needs fin-kit.js. */
FinKit.tool('freelance_rate_calculator', function (K) {
  const income = K.num('income', 'your target income', { gt: true });
  const exp = K.num('expenses', 'business costs', { optional: true });
  const tax = K.num('tax', 'the tax rate', { optional: true, max: 90 });
  const off = K.num('weeksoff', 'weeks off', { optional: true, max: 51 });
  const hours = K.num('hours', 'hours a week', { gt: true, max: 100 });
  const bill = K.num('billable', 'the billable share', { gt: true, max: 100 });
  const buf = K.num('buffer', 'the buffer', { optional: true, max: 200 });
  if (!K.ok) return;
  const profit = income / (1 - tax / 100), rev = (profit + exp) * (1 + buf / 100), bh = (52 - off) * hours * bill / 100, rate = rev / bh;
  K.publish(
    K.answer('Hourly rate to charge', K.money(rate), 'Freelance rate: ' + K.money(rate) + ' an hour, ' + K.money(rate * 8) + ' a day', 'Day rate (8 billable hours): ' + K.money(rate * 8)) +
    K.summary([['Day rate', K.money(rate * 8)], ['Revenue needed a year', K.money(rev, 0)], ['Billable hours a year', K.fmt(bh, 0)], ['Monthly revenue target', K.money(rev / 12, 0)]]) +
    K.split([['Take-home', income, '#16a34a'], ['Tax', profit - income, '#2563eb'], ['Business costs', exp, '#ea580c'], ['Buffer', rev - profit - exp, '#64748b']]) +
    K.table('Where the money goes (a year)', ['Item', 'Amount'], [['Take-home income', K.money(income, 0)], ['Tax (' + tax + '% of profit)', K.money(profit - income, 0)], ['Business costs', K.money(exp, 0)], ['Buffer (' + buf + '%)', K.money(rev - profit - exp, 0)], ['Revenue needed', K.money(rev, 0)]]) +
    K.context(['You work about ' + K.fmt((52 - off) * hours, 0) + ' hours a year but can bill ' + K.fmt(bh, 0) + ' of them.', 'Equivalent to an employee hourly wage of about ' + K.money(income / ((52 - off) * hours)) + ' after tax, for the hours you actually work.']),
    'Hourly rate ' + K.money(rate));
});
