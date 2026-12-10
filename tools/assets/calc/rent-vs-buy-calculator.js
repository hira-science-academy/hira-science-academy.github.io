'use strict';
/* Rent vs Buy Calculator: month-by-month net worth comparison. Needs fin-kit.js. */
FinKit.tool('rent_vs_buy_calculator', function (K) {
  const years = K.num('years', 'the years you plan to stay', { gt: true, max: 40 });
  const rent0 = K.num('rent', 'the monthly rent', { gt: true });
  const rentUp = K.num('rentup', 'the rent increase', { optional: true, max: 20 });
  const price = K.num('price', 'the home price', { gt: true });
  const dp = K.num('downpct', 'the down payment', { max: 100 });
  const rate = K.num('rate', 'the mortgage rate', { max: 30 });
  const taxPct = K.num('tax', 'the property tax rate', { optional: true, max: 10 });
  const upkeep = K.num('upkeep', 'maintenance and insurance', { optional: true, max: 10 });
  const grow = K.num('grow', 'home value growth', { optional: true, min: -20, max: 20 });
  const inv = K.num('invest', 'the investment return', { optional: true, min: -20, max: 30 });
  const buyC = K.num('buycost', 'buying costs', { optional: true, max: 20 });
  const sellC = K.num('sellcost', 'selling costs', { optional: true, max: 20 });
  if (!K.ok) return;
  const months = Math.round(years * 12), loan = price * (1 - dp / 100), pay = FinKit.pmt(loan, rate, 360), r = rate / 1200;
  const ir = Math.pow(1 + inv / 100, 1 / 12) - 1, gr = Math.pow(1 + grow / 100, 1 / 12) - 1;
  let value = price, bal = loan, rent = rent0, renterInv = price * dp / 100 + price * buyC / 100, buyerInv = 0, rentPaid = 0, ownPaid = 0;
  const rows = [];
  for (let m = 1; m <= months; m++) {
    const interest = bal * r, princ = bal > 0 ? Math.min(pay - interest, bal) : 0, mort = bal > 0 ? interest + princ : 0;
    const own = mort + value * (taxPct + upkeep) / 1200;
    bal -= princ; renterInv *= 1 + ir; buyerInv *= 1 + ir;
    if (own > rent) renterInv += own - rent; else buyerInv += rent - own;
    rentPaid += rent; ownPaid += own;
    value *= 1 + gr;
    if (m % 12 === 0) rent *= 1 + rentUp / 100;
    if (m % 12 === 0 || m === months) {
      const buyNW = value * (1 - sellC / 100) - bal + buyerInv;
      rows.push([Math.ceil(m / 12), buyNW, renterInv]);
    }
  }
  const last = rows[rows.length - 1], buyNW = last[1], rentNW = last[2], buyWins = buyNW > rentNW, gap = Math.abs(buyNW - rentNW);
  const cross = rows.find((x) => x[1] > x[2]);
  K.publish(
    K.answer(buyWins ? 'Buying comes out ahead' : 'Renting comes out ahead', 'by ' + K.money(gap, 0), (buyWins ? 'Buying' : 'Renting') + ' is ahead by ' + K.money(gap, 0) + ' after ' + years + ' years', 'Net worth after ' + years + ' years: buying ' + K.money(buyNW, 0) + ' vs renting ' + K.money(rentNW, 0) + '.') +
    K.summary([['Net worth if you buy', K.money(buyNW, 0)], ['Net worth if you rent', K.money(rentNW, 0)], ['Mortgage payment', K.money(pay) + '/mo'], ['Break-even year', cross ? 'Year ' + cross[0] : 'Not within ' + years + ' yrs']]) +
    K.table('Net worth year by year', ['Year', 'Buy', 'Rent', 'Ahead'], rows.map((x) => ['Year ' + x[0], K.money(x[1], 0), K.money(x[2], 0), x[1] > x[2] ? 'Buy' : 'Rent'])) +
    K.details('Money spent on housing', '<p>Rent paid over ' + years + ' years: ' + K.money(rentPaid, 0) + '.</p><p>Owner costs (mortgage, tax, upkeep): ' + K.money(ownPaid, 0) + ', plus ' + K.money(price * buyC / 100, 0) + ' of closing costs and ' + K.money(price * dp / 100, 0) + ' down.</p><p>Home value at the end: ' + K.money(value, 0) + '; mortgage still owed: ' + K.money(bal, 0) + '.</p>') +
    K.context([cross ? 'Buying overtakes renting in year ' + cross[0] + '. If you might move sooner, renting is likely the cheaper choice.' : 'Buying does not overtake renting within ' + years + ' years with these assumptions.',
      'Small changes in home growth and investment return can flip the result, so try a cautious and an optimistic case.']),
    (buyWins ? 'Buying' : 'Renting') + ' ahead by ' + K.money(gap, 0));
});
