'use strict';
/* Profit Margin Calculator. Needs fin-kit.js. */
FinKit.tool('profit_margin_calculator', function (K) {
  const mode = K.val('mode');
  let cost = mode !== 'pm' ? K.num('cost', 'the cost', {}) : 0;
  let price = mode !== 'cm' ? K.num('price', 'the selling price', { gt: true }) : 0;
  const m = mode !== 'cp' ? K.num('margin', 'the margin', { min: -1000, max: 99.99 }) : 0;
  const qty = K.num('qty', 'units sold', { optional: true, def: 1 });
  if (!K.ok) return;
  if (mode === 'cm') price = cost / (1 - m / 100);
  if (mode === 'pm') cost = price * (1 - m / 100);
  const profit = price - cost, margin = price ? profit / price * 100 : 0, markup = cost ? profit / cost * 100 : 0;
  const q = qty || 1;
  const head = mode === 'cp' ? K.answer('Profit margin', K.pct(margin), 'Margin ' + K.pct(margin) + ', markup ' + K.pct(markup), 'Profit ' + K.money(profit) + ' on a price of ' + K.money(price), profit < 0 ? 'negative' : '')
    : mode === 'cm' ? K.answer('Selling price for a ' + m + '% margin', K.money(price), 'Selling price ' + K.money(price), 'Cost ' + K.money(cost) + ' ÷ (1 − ' + (m / 100) + ')')
      : K.answer('Maximum cost for a ' + m + '% margin', K.money(cost), 'Cost ' + K.money(cost), 'Price ' + K.money(price) + ' × (1 − ' + (m / 100) + ')');
  K.publish(head +
    K.summary([['Cost', K.money(cost)], ['Selling price', K.money(price)], ['Profit per unit', K.money(profit)], ['Margin', K.pct(margin)], ['Markup', cost ? K.pct(markup) : '–']].concat(q !== 1 ? [['Profit on ' + K.fmt(q, 0) + ' units', K.money(profit * q)]] : [])) +
    K.split([['Cost', Math.max(0, cost), '#64748b'], ['Profit', Math.max(0, profit), '#16a34a']]) +
    K.details('Working', '<p>Profit = ' + K.money(price) + ' − ' + K.money(cost) + ' = ' + K.money(profit) + '</p><p>Margin = ' + K.money(profit) + ' ÷ ' + K.money(price) + ' × 100 = ' + K.pct(margin) + '</p>' + (cost ? '<p>Markup = ' + K.money(profit) + ' ÷ ' + K.money(cost) + ' × 100 = ' + K.pct(markup) + '</p>' : ''), true) +
    K.context([profit < 0 ? 'You are selling below cost, so each sale loses money.' : 'For every ' + K.money(100, 0) + ' of sales you keep ' + K.money(margin) + ' of gross profit before overheads.']),
    'Margin ' + K.pct(margin));
}, { visible: function (K) { const m = K.val('mode'); return { cost: m !== 'pm', price: m !== 'cm', margin: m !== 'cp' }; } });
