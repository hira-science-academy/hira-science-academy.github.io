'use strict';
/* Auto Loan Calculator. Needs fin-kit.js. */
FinKit.tool('auto_loan_calculator', function (K) {
  const price = K.num('price', 'the vehicle price', { gt: true });
  const down = K.num('down', 'the down payment', { optional: true });
  const trade = K.num('trade', 'the trade-in value', { optional: true });
  const owed = K.num('owed', 'the amount owed on the trade-in', { optional: true });
  const taxRate = K.num('tax', 'the sales tax rate', { optional: true, max: 20 });
  const fees = K.num('fees', 'the fees', { optional: true });
  const apr = K.num('apr', 'the interest rate', { max: 40 });
  if (!K.ok) return;
  const n = Number(K.val('months'));
  const taxBase = K.checked('tradecredit') ? Math.max(0, price - trade) : price;
  const tax = taxBase * taxRate / 100, equity = trade - owed;
  const financed = price + tax + fees - down - equity;
  if (financed <= 0) { K.publish(K.banner('Your down payment and trade-in cover the full cost, so no loan is needed. You would have ' + K.money(-financed) + ' left over.', 'ok'), 'No loan needed.'); return; }
  const pay = FinKit.pmt(financed, apr, n), interest = pay * n - financed;
  K.publish(
    K.answer('Monthly car payment', K.money(pay), 'Monthly car payment: ' + K.money(pay), n + ' payments at ' + apr + '% APR on ' + K.money(financed) + '.') +
    K.summary([['Amount financed', K.money(financed, 0)], ['Total interest', K.money(interest, 0)], ['Sales tax', K.money(tax, 0)], ['Down payment + all payments', K.money(down + pay * n, 0)]]) +
    K.split([['Price', price, '#2563eb'], ['Interest', interest, '#dc2626'], ['Tax and fees', tax + fees, '#ea580c']]) +
    K.table('From price to loan', ['Item', 'Amount'], [['Vehicle price', K.money(price)], ['Sales tax (' + taxRate + '% of ' + K.money(taxBase, 0) + ')', '+' + K.money(tax)], ['Fees', '+' + K.money(fees)], ['Down payment', '−' + K.money(down)],
      [equity >= 0 ? 'Trade-in equity' : 'Negative equity added', (equity >= 0 ? '−' : '+') + K.money(Math.abs(equity))], ['Amount financed', K.money(financed)]]) +
    K.context([equity < 0 ? 'You owe ' + K.money(-equity) + ' more on your trade-in than it is worth. That amount is added to the new loan.' : 'Trade-in equity of ' + K.money(equity) + ' lowers the amount you borrow.',
      'Over ' + n + ' months you pay ' + K.money(pay * n, 0) + ', of which ' + K.money(interest, 0) + ' is interest.']),
    'Monthly payment ' + K.money(pay));
});
