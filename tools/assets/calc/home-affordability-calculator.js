'use strict';
/* Home Affordability Calculator (28/36 rule). Needs fin-kit.js. PMI assumed at 0.5% a year below 20% down. */
FinKit.tool('home_affordability_calculator', function (K) {
  const income = K.num('income', 'your household income', { gt: true });
  const debts = K.num('debts', 'your monthly debts', { optional: true });
  const down = K.num('down', 'the down payment', { optional: true });
  const rate = K.num('rate', 'the mortgage rate', { max: 30 });
  const taxPct = K.num('tax', 'the property tax rate', { optional: true, max: 10 });
  const ins = K.num('ins', 'the insurance cost', { optional: true });
  const hoa = K.num('hoa', 'the HOA fee', { optional: true });
  const front = K.num('front', 'the housing ratio', { gt: true, max: 60 });
  const back = K.num('back', 'the total debt ratio', { gt: true, max: 70 });
  if (!K.ok) return;
  const n = Number(K.val('term')) * 12, m = income / 12;
  const capFront = m * front / 100, capBack = m * back / 100 - debts, cap = Math.min(capFront, capBack);
  const pay = function (price) { const loan = Math.max(0, price - down); const pmi = loan > price * 0.8 ? loan * 0.005 / 12 : 0;
    return { pi: FinKit.pmt(loan, rate, n), tax: price * taxPct / 1200, ins: ins / 12, pmi: pmi, hoa: hoa, loan: loan }; };
  const tot = (p) => p.pi + p.tax + p.ins + p.pmi + p.hoa;
  if (cap <= tot(pay(down))) {
    K.publish(K.banner('Your current debts and fixed costs already use up the ' + back + '% limit, so the rule suggests no extra room for a mortgage. Paying down other debts or a larger income would change this.', 'warn') +
      K.summary([['Monthly income', K.money(m, 0)], ['Housing limit (' + front + '%)', K.money(capFront, 0)], ['Debt limit left (' + back + '%)', K.money(capBack, 0)]]), 'No affordable price under these limits.');
    return;
  }
  let lo = down, hi = Math.max(down * 2, 1e8);
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (tot(pay(mid)) > cap) hi = mid; else lo = mid; }
  const price = Math.floor(lo / 100) * 100, p = pay(price), total = tot(p);
  const binds = capFront <= capBack ? 'housing ratio (' + front + '% of income)' : 'total debt ratio (' + back + '% of income minus your other debts)';
  K.publish(
    K.answer('Home price you can afford', K.money(price, 0), 'Affordable home price: ' + K.money(price, 0), 'Monthly housing payment about ' + K.money(total) + ' with ' + K.money(down, 0) + ' down.') +
    K.summary([['Loan amount', K.money(p.loan, 0)], ['Monthly payment', K.money(total)], ['Housing ratio', K.pct(total / m * 100, 1)], ['Total debt ratio', K.pct((total + debts) / m * 100, 1)]]) +
    K.table('Payment at this price', ['Item', 'Monthly'], [['Principal & interest', K.money(p.pi)], ['Property tax', K.money(p.tax)], ['Insurance', K.money(p.ins)], ['PMI (0.5% a year if under 20% down)', K.money(p.pmi)], ['HOA', K.money(p.hoa)], ['Total', K.money(total)]]) +
    K.details('The limits used', '<p>Monthly income: ' + K.money(m) + '.</p><p>Housing limit: ' + front + '% × ' + K.money(m) + ' = ' + K.money(capFront) + '.</p><p>Total debt limit: ' + back + '% × ' + K.money(m) + ' − ' + K.money(debts) + ' other debts = ' + K.money(capBack) + '.</p><p>The lower limit, ' + K.money(cap) + ', sets your maximum housing payment.</p>') +
    K.context(['The limit that decides your budget is the ' + binds + '.', 'Leave room for closing costs (2–5% of the price), moving costs, repairs and an emergency fund.']),
    'Affordable home price ' + K.money(price, 0));
});
