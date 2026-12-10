'use strict';
/* UK Holiday Entitlement Calculator (statutory 5.6 weeks, 28-day cap, 12.07% irregular hours). Needs fin-kit.js. */
FinKit.tool('holiday_entitlement_calculator', function (K) {
  const mode = K.val('mode');
  const days = K.num('days', 'days a week', { gt: true, max: 7 });
  const hours = K.num('hours', 'hours a week', { gt: true, max: 100 });
  const taken = K.num('taken', 'holiday taken', { optional: true });
  let worked = 0;
  if (mode === 'irregular') worked = K.num('worked', 'hours worked in the period', {});
  if (!K.ok) return;
  if (mode === 'irregular') {
    const acc = worked * 0.1207;
    K.publish(
      K.answer('Holiday built up in this pay period', K.fmt(acc, 2) + ' hours', 'Holiday accrued: ' + K.fmt(acc, 2) + ' hours', '12.07% × ' + K.fmt(worked, 2) + ' hours worked') +
      K.summary([['Hours worked', K.fmt(worked, 2)], ['Accrual rate', '12.07%'], ['Holiday hours earned', K.fmt(acc, 2)]]) +
      K.context(['Add the hours from each pay period to find your total. Holiday pay for irregular-hours workers may be paid as rolled-up holiday pay of 12.07% added to each payslip.']),
      K.fmt(acc, 2) + ' hours of holiday');
    return;
  }
  const fullDays = Math.min(5.6 * days, 28), perDayH = hours / days;
  const fullUnits = mode === 'days' ? fullDays : Math.min(5.6 * hours, 28 * perDayH);
  const unit = mode === 'days' ? 'days' : 'hours';
  /* pro rata */
  const ys = K.val('ystart') ? new Date(K.val('ystart') + 'T00:00:00') : null;
  let share = 1, note = '';
  if (ys && !isNaN(ys)) {
    const ye = new Date(ys); ye.setFullYear(ye.getFullYear() + 1);
    const total = Math.round((ye - ys) / 864e5);
    let from = ys, to = ye;
    if (K.val('start')) { const d = new Date(K.val('start') + 'T00:00:00'); if (d > ys && d < ye) from = d; }
    if (K.val('end')) { const d = new Date(K.val('end') + 'T00:00:00'); d.setDate(d.getDate() + 1); if (d > from && d < ye) to = d; }
    if (from > to) { K.fail('end', 'The leaving date must be after the start date.'); return; }
    const emp = Math.round((to - from) / 864e5);
    if (emp < total) { share = emp / total; note = 'Pro rata: employed for ' + emp + ' of the ' + total + ' days in the leave year (' + K.pct(share * 100, 1) + ').'; }
  }
  const ent = fullUnits * share, round = mode === 'days' ? Math.ceil(ent * 2) / 2 : ent, left = ent - taken;
  const f = (x) => K.fmt(x, mode === 'days' ? 1 : 2).replace(/\.0+$/, '');
  K.publish(
    K.answer('Statutory holiday entitlement', f(ent) + ' ' + unit, 'Holiday entitlement: ' + f(ent) + ' ' + unit, mode === 'days' ? '5.6 weeks × ' + days + ' days a week' + (5.6 * days > 28 ? ', capped at 28 days' : '') : '5.6 weeks × ' + hours + ' hours a week' + (5.6 * days > 28 ? ', capped at 28 days’ worth' : '')) +
    (note ? K.banner(note, 'ok') : '') +
    K.summary([['Full-year entitlement', f(fullUnits) + ' ' + unit], [mode === 'days' && round !== ent ? 'Rounded up to half days' : 'This year', f(round) + ' ' + unit], ['Taken', f(taken) + ' ' + unit], ['Left to take', f(left) + ' ' + unit]]) +
    K.context([mode === 'days' ? 'In hours that is about ' + K.fmt(ent * perDayH, 1) + ' hours (' + K.fmt(perDayH, 2) + ' hours a day).' : 'In days that is about ' + K.fmt(ent / perDayH, 1) + ' working days of ' + K.fmt(perDayH, 2) + ' hours.',
      'Bank holidays can count towards this total if your contract says so.', left < 0 ? 'You have taken more holiday than you have built up; your employer may deduct the excess from final pay if your contract allows.' : '']).replace('<p></p>', ''),
    'Entitlement ' + f(round) + ' ' + unit);
}, { currency: '£' });
