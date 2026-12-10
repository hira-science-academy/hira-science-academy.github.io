'use strict';
/* US Overtime Pay Calculator. Needs fin-kit.js. */
FinKit.tool('overtime_pay_calculator', function (K) {
  const rate = K.num('rate', 'your hourly rate', { gt: true });
  const hours = K.num('hours', 'the hours you worked', { max: 168 });
  const th = K.num('threshold', 'the overtime threshold', { max: 168 });
  const mult = K.num('mult', 'the overtime multiplier', { min: 1, max: 5 });
  const dt = K.num('dt', 'double-time hours', { optional: true, max: 168 });
  if (!K.ok) return;
  if (dt > hours) { K.fail('dt', 'Double-time hours cannot be more than the total hours.'); return; }
  const reg = Math.min(hours - dt, th), ot = Math.max(0, hours - dt - reg);
  const regPay = reg * rate, otRate = rate * mult, otPay = ot * otRate, dtPay = dt * rate * 2, total = regPay + otPay + dtPay;
  const rows = [['Regular', K.fmt(reg, 2), K.money(rate), K.money(regPay)], ['Overtime (×' + mult + ')', K.fmt(ot, 2), K.money(otRate), K.money(otPay)]];
  if (dt > 0) rows.push(['Double time (×2)', K.fmt(dt, 2), K.money(rate * 2), K.money(dtPay)]);
  rows.push(['Total', K.fmt(hours, 2), hours > 0 ? K.money(total / hours) + ' avg' : '–', K.money(total)]);
  K.publish(
    K.answer('Gross pay for the week', K.money(total), 'Gross pay: ' + K.money(total), 'Including ' + K.money(otPay + dtPay) + ' of overtime pay.') +
    K.summary([['Overtime rate', K.money(otRate) + '/hr'], ['Overtime hours', K.fmt(ot + dt, 2)], ['Overtime pay', K.money(otPay + dtPay)]]) +
    K.split([['Regular pay', regPay, '#2563eb'], ['Overtime pay', otPay, '#16a34a'], ['Double time', dtPay, '#ea580c']]) +
    K.table('Pay breakdown', ['Type', 'Hours', 'Rate', 'Pay'], rows) +
    K.context(['Your overtime rate is ' + K.money(rate) + ' × ' + mult + ' = ' + K.money(otRate) + ' an hour.', 'This is pay before tax. Over a year, ' + K.fmt(ot + dt, 1) + ' overtime hours every week would add about ' + K.money((otPay + dtPay) * 52, 0) + '.']),
    'Gross pay ' + K.money(total));
});
