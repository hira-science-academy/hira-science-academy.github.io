'use strict';
/* UK Hourly Wage Calculator. Needs fin-kit.js and uk-tax-2026.js. Minimum wage rates from 1 April 2026. */
FinKit.tool('uk_hourly_wage_calculator', function (K) {
  const U = UKTax2026, MIN = { 21: 12.71, 18: 10.85, 16: 8.00 };
  const mode = K.val('mode');
  const amount = K.num('amount', mode === 'hourly' ? 'your hourly rate' : 'your salary', { gt: true });
  const hours = K.num('hours', 'hours a week', { gt: true, max: 100 });
  const weeks = K.num('weeks', 'paid weeks a year', { gt: true, max: 52 });
  if (!K.ok) return;
  const hourly = mode === 'hourly' ? amount : amount / (hours * weeks), annual = hourly * hours * weeks;
  const tax = U.incomeTax(annual, 'ruk').tax, ni = U.employeeNI(annual), net = annual - tax - ni;
  const min = MIN[K.val('age')];
  const ok = hourly + 1e-9 >= min;
  K.publish(
    (mode === 'hourly' ? K.answer('Yearly pay before tax', K.money(annual), 'Yearly pay: ' + K.money(annual), K.money(hourly) + ' × ' + hours + ' hours × ' + weeks + ' weeks')
      : K.answer('Hourly rate', K.money(hourly), 'Hourly rate: ' + K.money(hourly), K.money(annual, 0) + ' ÷ ' + K.fmt(hours * weeks, 0) + ' hours a year')) +
    K.banner(ok ? 'This is at or above the legal minimum of ' + K.money(min) + ' an hour for your age group.' : 'This is <strong>below</strong> the legal minimum of ' + K.money(min) + ' an hour for your age group (from 1 April 2026).', ok ? 'ok' : 'bad') +
    K.summary([['Monthly before tax', K.money(annual / 12)], ['Weekly before tax', K.money(hourly * hours)], ['Take-home a month', K.money(net / 12)], ['Take-home a year', K.money(net)]]) +
    K.table('Pay for each period', ['Period', 'Before tax', 'After tax and NI'], [['Hour', K.money(hourly), K.money(hourly * net / annual)], ['Week', K.money(annual / 52), K.money(net / 52)], ['Month', K.money(annual / 12), K.money(net / 12)], ['Year', K.money(annual), K.money(net)]]) +
    K.context(['Take-home pay assumes England, Wales or Northern Ireland, a 1257L tax code and no pension or student loan: income tax ' + K.money(tax) + ' and National Insurance ' + K.money(ni) + ' a year.']),
    mode === 'hourly' ? 'Yearly pay ' + K.money(annual) : 'Hourly rate ' + K.money(hourly));
}, { currency: '£' });
