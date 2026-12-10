'use strict';
/* ROAS & Advertising Profit Calculator. Needs fin-kit.js. */
FinKit.tool('roas_calculator', function (K) {
  const spend = K.num('spend', 'the ad spend', { gt: true });
  const rev = K.num('revenue', 'the revenue', {});
  const m = K.num('margin', 'the gross margin', { gt: true, max: 100 });
  const fees = K.num('fees', 'other costs', { optional: true });
  if (!K.ok) return;
  const roas = rev / spend, acos = rev ? spend / rev * 100 : 0, be = 100 / m, gp = rev * m / 100, profit = gp - spend - fees, roi = profit / (spend + fees) * 100;
  const beFull = (spend + fees) / spend * be;
  K.publish(
    K.answer('ROAS', K.fmt(roas, 2) + '×', 'ROAS ' + K.fmt(roas, 2) + ' (' + K.fmt(roas * 100, 0) + '%), profit ' + K.money(profit), K.fmt(roas * 100, 0) + '% return on ad spend · ACoS ' + K.pct(acos, 1)) +
    K.banner(profit >= 0 ? 'Profitable: the campaign made <strong>' + K.money(profit) + '</strong> after product costs, ads and fees.' : 'Loss-making: the campaign lost <strong>' + K.money(-profit) + '</strong> after product costs, ads and fees. You need a ROAS of at least ' + K.fmt(beFull, 2) + ' to break even.', profit >= 0 ? 'ok' : 'bad') +
    K.summary([['Break-even ROAS', K.fmt(be, 2) + '×'], ['ACoS', K.pct(acos, 1)], ['Gross profit from sales', K.money(gp)], ['Ad profit / ROI', K.money(profit) + ' (' + K.pct(roi, 0) + ')']]) +
    K.split([['Product and delivery costs', rev - gp, '#64748b'], ['Ad spend', spend, '#ea580c'], ['Fees', fees, '#7c3aed'], ['Profit', Math.max(0, profit), '#16a34a']]) +
    K.context(['With a ' + m + '% margin, every ' + K.money(1, 0) + ' of ad spend must bring in at least ' + K.money(be) + ' of sales' + (fees ? ' (' + K.money(beFull) + ' including fees)' : '') + ' to break even.']),
    'ROAS ' + K.fmt(roas, 2));
});
