'use strict';
/* Business Profit Calculator. Needs fin-kit.js. */
FinKit.tool('business_profit_calculator', function (K) {
  const rev = K.num('revenue', 'revenue', {});
  const cogs = K.num('cogs', 'cost of goods sold', { optional: true });
  const ex = ['wages', 'rent', 'marketing', 'other'].map((id) => K.num(id, 'this cost', { optional: true }));
  const int = K.num('interest', 'interest', { optional: true });
  const tr = K.num('taxrate', 'the tax rate', { optional: true, max: 100 });
  if (!K.ok) return;
  const opex = ex.reduce((a, b) => a + b, 0), gross = rev - cogs, op = gross - opex, pbt = op - int, tax = Math.max(0, pbt) * tr / 100, net = pbt - tax;
  const m = (x) => rev ? K.pct(x / rev * 100, 1) : '–';
  K.publish(
    K.answer('Net profit', K.money(net), 'Net profit ' + K.money(net) + ' (' + m(net) + ' margin)', 'Net profit margin ' + m(net), net < 0 ? 'negative' : '') +
    K.summary([['Gross profit', K.money(gross, 0)], ['Gross margin', m(gross)], ['Operating profit', K.money(op, 0)], ['Operating margin', m(op)], ['Net margin', m(net)]]) +
    K.table('Profit and loss', ['Line', 'Amount', '% of revenue'], [['Revenue', K.money(rev), m(rev)], ['Cost of goods sold', '−' + K.money(cogs), m(cogs)], ['<strong>Gross profit</strong>', '<strong>' + K.money(gross) + '</strong>', m(gross)],
      ['Wages and salaries', '−' + K.money(ex[0]), m(ex[0])], ['Rent and utilities', '−' + K.money(ex[1]), m(ex[1])], ['Marketing', '−' + K.money(ex[2]), m(ex[2])], ['Other operating costs', '−' + K.money(ex[3]), m(ex[3])],
      ['<strong>Operating profit</strong>', '<strong>' + K.money(op) + '</strong>', m(op)], ['Interest', '−' + K.money(int), m(int)], ['Profit before tax', K.money(pbt), m(pbt)], ['Tax (' + tr + '%)', '−' + K.money(tax), m(tax)], ['<strong>Net profit</strong>', '<strong>' + K.money(net) + '</strong>', m(net)]]) +
    K.split([['Cost of goods', cogs, '#64748b'], ['Operating costs', opex, '#ea580c'], ['Interest and tax', int + tax, '#7c3aed'], ['Net profit', Math.max(0, net), '#16a34a']]) +
    K.context([net < 0 ? 'The business made a loss of ' + K.money(-net) + ' in this period, so no tax on profit is due.' : 'Of every ' + K.money(100, 0) + ' of sales, ' + K.money(net / rev * 100) + ' is left as net profit.']),
    'Net profit ' + K.money(net));
});
