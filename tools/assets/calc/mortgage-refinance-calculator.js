'use strict';
/* Mortgage Refinance Calculator. Needs fin-kit.js. */
FinKit.tool('mortgage_refinance_calculator', function (K) {
  const bal = K.num('balance', 'the remaining balance', { gt: true });
  const oldRate = K.num('oldrate', 'your current rate', { max: 30 });
  const oldYears = K.num('oldyears', 'the years left', { gt: true, max: 40 });
  const newRate = K.num('newrate', 'the new rate', { max: 30 });
  const costs = K.num('costs', 'the closing costs', { optional: true });
  if (!K.ok) return;
  const oldN = Math.round(oldYears * 12), newN = Number(K.val('newterm')) * 12, roll = K.val('roll') === 'roll';
  const oldPay = FinKit.pmt(bal, oldRate, oldN), newLoan = bal + (roll ? costs : 0), newPay = FinKit.pmt(newLoan, newRate, newN);
  const save = oldPay - newPay;
  const oldTotal = oldPay * oldN, newTotal = newPay * newN + (roll ? 0 : costs);
  const oldInt = oldTotal - bal, newInt = newPay * newN - newLoan;
  const be = save > 0 && costs > 0 ? Math.ceil(costs / save) : 0;
  const life = oldTotal - newTotal;
  const verdict = save <= 0 ? K.banner('The new payment is higher than your current one' + (newN < oldN ? ', because the term is shorter.' : '.') + ' ' + (life > 0 ? 'You would still pay ' + K.money(life, 0) + ' less in total.' : ''), life > 0 ? 'ok' : 'warn')
    : (be ? K.banner('You break even after <strong>' + be + ' months</strong> (' + (be / 12).toFixed(1) + ' years). If you keep the loan longer than that, the refinance pays for itself.', 'ok') : '');
  K.publish(
    K.answer('Monthly savings', K.money(save), 'Monthly savings: ' + K.money(save), 'New payment ' + K.money(newPay) + ' instead of ' + K.money(oldPay) + '.', save < 0 ? 'negative' : '') + verdict +
    K.summary([['Current payment', K.money(oldPay)], ['New payment', K.money(newPay)], ['Break-even', be ? be + ' months' : '–'], ['Lifetime difference', (life >= 0 ? 'save ' : 'cost ') + K.money(Math.abs(life), 0)]]) +
    K.table('Current loan vs new loan', ['', 'Current', 'New'], [['Loan amount', K.money(bal, 0), K.money(newLoan, 0)], ['Rate', oldRate + '%', newRate + '%'],
      ['Months left', oldN, newN], ['Monthly payment', K.money(oldPay), K.money(newPay)], ['Remaining interest', K.money(oldInt, 0), K.money(newInt, 0)], ['Closing costs paid in cash', '–', K.money(roll ? 0 : costs, 0)], ['Total still to pay', K.money(oldTotal, 0), K.money(newTotal, 0)]]) +
    K.context([newN > oldN ? 'The new loan runs ' + Math.round((newN - oldN) / 12 * 10) / 10 + ' years longer than what is left on your current loan. A lower payment over more years can cost more in total, so check the last row.' : 'The new loan ends no later than your current one.',
      roll ? 'Closing costs are added to the new loan, so you pay interest on them.' : 'Closing costs are paid in cash at closing.']),
    'Monthly savings ' + K.money(save));
});
