'use strict';
/* Break-Even Calculator. Needs fin-kit.js. */
FinKit.tool('break_even_calculator', function (K) {
  const fixed = K.num('fixed', 'fixed costs', {});
  const price = K.num('price', 'the price per unit', { gt: true });
  const v = K.num('var', 'the variable cost per unit', {});
  const target = K.num('target', 'the profit target', { optional: true });
  const exp = K.num('expected', 'expected units', { optional: true });
  if (!K.ok) return;
  const c = price - v;
  if (c <= 0) { K.fail('var', 'The variable cost must be lower than the price, or every sale loses money.'); return; }
  const units = fixed / c, unitsT = (fixed + target) / c, cmr = c / price * 100;
  const levels = [0.5, 0.75, 1, 1.25, 1.5, 2].map((f) => Math.ceil(units * f));
  if (exp) levels.push(exp);
  const uniq = Array.from(new Set(levels)).sort((a, b) => a - b);
  const mos = exp ? (exp - Math.ceil(units)) / exp * 100 : null;
  K.publish(
    K.answer('Break-even point', K.fmt(Math.ceil(units), 0) + ' units', 'Break-even: ' + K.fmt(Math.ceil(units), 0) + ' units (' + K.money(Math.ceil(units) * price, 0) + ' of sales)', 'Exactly ' + K.fmt(units, 2) + ' units, or ' + K.money(units * price) + ' of sales.') +
    (target ? K.banner('To make a profit of ' + K.money(target, 0) + ' you need to sell <strong>' + K.fmt(Math.ceil(unitsT), 0) + ' units</strong> (' + K.money(Math.ceil(unitsT) * price, 0) + ' of sales).', 'ok') : '') +
    (exp ? K.banner(mos >= 0 ? 'Margin of safety: expected sales can fall ' + K.pct(mos, 1) + ' before you make a loss. Expected profit: ' + K.money(exp * c - fixed, 0) + '.' : 'Expected sales of ' + K.fmt(exp, 0) + ' units are below break-even: a loss of about ' + K.money(fixed - exp * c, 0) + '.', mos >= 0 ? 'ok' : 'warn') : '') +
    K.summary([['Contribution per unit', K.money(c)], ['Contribution margin', K.pct(cmr, 1)], ['Break-even sales', K.money(units * price, 0)]]) +
    K.table('Profit at different sales levels', ['Units', 'Revenue', 'Total costs', 'Profit'], uniq.map((u) => [K.fmt(u, 0), K.money(u * price, 0), K.money(fixed + u * v, 0), K.money(u * c - fixed, 0)])) +
    K.context(['Each unit sold adds ' + K.money(c) + ' towards your fixed costs. Raising the price by 10% would bring break-even down to ' + K.fmt(Math.ceil(fixed / (price * 1.1 - v)), 0) + ' units.']),
    'Break-even ' + K.fmt(Math.ceil(units), 0) + ' units');
});
