'use strict';
/* Markup Calculator. Needs fin-kit.js. */
FinKit.tool('markup_calculator', function (K) {
  const mode = K.val('mode');
  const cost = K.num('cost', 'the cost', { gt: true });
  const mk = mode === 'price' ? K.num('markup', 'the markup', { min: -100, max: 100000 }) : 0;
  let price = mode === 'markup' ? K.num('price', 'the selling price', {}) : 0;
  const tax = K.num('tax', 'the tax rate', { optional: true, max: 100 });
  if (!K.ok) return;
  if (mode === 'price') price = cost * (1 + mk / 100);
  const profit = price - cost, markup = profit / cost * 100, margin = price ? profit / price * 100 : 0, withTax = price * (1 + tax / 100);
  K.publish(
    (mode === 'price' ? K.answer('Selling price', K.money(price), 'Selling price ' + K.money(price), K.money(cost) + ' × (1 + ' + mk + '%)' + (tax ? ' · ' + K.money(withTax) + ' with ' + tax + '% tax' : ''))
      : K.answer('Markup', K.pct(markup), 'Markup ' + K.pct(markup), 'Profit ' + K.money(profit) + ' on a cost of ' + K.money(cost), profit < 0 ? 'negative' : '')) +
    K.summary([['Cost', K.money(cost)], ['Price before tax', K.money(price)], ['Profit', K.money(profit)], ['Markup', K.pct(markup)], ['Margin', K.pct(margin)]].concat(tax ? [['Price with ' + tax + '% tax', K.money(withTax)]] : [])) +
    K.context(['A ' + K.pct(markup, 1) + ' markup equals a ' + K.pct(margin, 1) + ' margin: the same ' + K.money(profit) + ' of profit measured against the price instead of the cost.']),
    mode === 'price' ? 'Selling price ' + K.money(price) : 'Markup ' + K.pct(markup));
}, { visible: function (K) { const p = K.val('mode') === 'price'; return { markup: p, price: !p }; } });
