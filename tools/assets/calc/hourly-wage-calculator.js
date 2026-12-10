'use strict';
/* US Hourly Wage Calculator. Needs fin-kit.js. */
FinKit.tool('hourly_wage_calculator', function (K) {
  const mode = K.val('mode');
  const amount = K.num('amount', mode === 'hourly' ? 'your hourly rate' : 'your annual salary', { gt: true });
  const hours = K.num('hours', 'hours per week', { gt: true, max: 168 });
  const weeks = K.num('weeks', 'paid weeks per year', { gt: true, max: 52 });
  const unpaid = K.num('unpaid', 'unpaid weeks', { optional: true, max: 51 });
  if (!K.ok) return;
  if (unpaid >= weeks) { K.fail('unpaid', 'Unpaid weeks must be fewer than the weeks in the year.'); return; }
  const w = weeks - unpaid;
  const hourly = mode === 'hourly' ? amount : amount / (hours * w);
  const annual = hourly * hours * w;
  const rows = [['Hourly', hourly], ['Daily (5-day week)', hourly * hours / 5], ['Weekly', hourly * hours], ['Every two weeks (average)', annual / 26],
    ['Twice a month', annual / 24], ['Monthly', annual / 12], ['Yearly', annual]];
  const main = mode === 'hourly'
    ? K.answer('Yearly pay (before tax)', K.money(annual), 'Yearly pay: ' + K.money(annual), K.money(hourly) + ' an hour × ' + K.fmt(hours, 2).replace(/\.00$/, '') + ' hours × ' + K.fmt(w, 2).replace(/\.00$/, '') + ' weeks = ' + K.fmt(hours * w, 0) + ' paid hours a year.')
    : K.answer('Hourly rate (before tax)', K.money(hourly), 'Hourly rate: ' + K.money(hourly), K.money(annual, 0) + ' ÷ ' + K.fmt(hours * w, 0) + ' paid hours a year.');
  K.publish(main +
    K.summary([['Monthly', K.money(annual / 12)], ['Weekly', K.money(hourly * hours)], ['Paid hours a year', K.fmt(hours * w, 0)]]) +
    K.table('Your pay for each period', ['Period', 'Gross pay'], rows.map((r) => [r[0], K.money(r[1])])) +
    K.context(['These are gross figures before federal, state and FICA taxes. Use the US Paycheck Calculator for take-home pay.',
      'A month averages 4.33 weeks, so monthly pay is the yearly figure divided by 12.']),
    mode === 'hourly' ? 'Yearly pay ' + K.money(annual) : 'Hourly rate ' + K.money(hourly));
});
