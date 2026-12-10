'use strict';
/* US Sales Tax Calculator. Needs fin-kit.js. State-level base rates (local taxes not included). */
(function () {
  const STATES = [['AL', 'Alabama', 4], ['AK', 'Alaska', 0], ['AZ', 'Arizona', 5.6], ['AR', 'Arkansas', 6.5], ['CA', 'California', 7.25], ['CO', 'Colorado', 2.9],
    ['CT', 'Connecticut', 6.35], ['DE', 'Delaware', 0], ['DC', 'District of Columbia', 6], ['FL', 'Florida', 6], ['GA', 'Georgia', 4], ['HI', 'Hawaii', 4],
    ['ID', 'Idaho', 6], ['IL', 'Illinois', 6.25], ['IN', 'Indiana', 7], ['IA', 'Iowa', 6], ['KS', 'Kansas', 6.5], ['KY', 'Kentucky', 6], ['LA', 'Louisiana', 5],
    ['ME', 'Maine', 5.5], ['MD', 'Maryland', 6], ['MA', 'Massachusetts', 6.25], ['MI', 'Michigan', 6], ['MN', 'Minnesota', 6.875], ['MS', 'Mississippi', 7],
    ['MO', 'Missouri', 4.225], ['MT', 'Montana', 0], ['NE', 'Nebraska', 5.5], ['NV', 'Nevada', 6.85], ['NH', 'New Hampshire', 0], ['NJ', 'New Jersey', 6.625],
    ['NM', 'New Mexico', 4.875], ['NY', 'New York', 4], ['NC', 'North Carolina', 4.75], ['ND', 'North Dakota', 5], ['OH', 'Ohio', 5.75], ['OK', 'Oklahoma', 4.5],
    ['OR', 'Oregon', 0], ['PA', 'Pennsylvania', 6], ['RI', 'Rhode Island', 7], ['SC', 'South Carolina', 6], ['SD', 'South Dakota', 4.2], ['TN', 'Tennessee', 7],
    ['TX', 'Texas', 6.25], ['UT', 'Utah', 6.1], ['VT', 'Vermont', 6], ['VA', 'Virginia', 5.3], ['WA', 'Washington', 6.5], ['WV', 'West Virginia', 6],
    ['WI', 'Wisconsin', 5], ['WY', 'Wyoming', 4]];
  FinKit.tool('sales_tax_calculator', function (K) {
    const mode = K.val('mode');
    const amount = K.num('amount', 'the amount', {});
    const rate = K.num('rate', 'the tax rate', { max: 30 });
    if (!K.ok) return;
    const price = mode === 'add' ? amount : amount / (1 + rate / 100);
    const tax = mode === 'add' ? amount * rate / 100 : amount - price;
    const total = price + tax;
    const st = STATES.find((s) => s[0] === K.val('state'));
    K.publish(
      (mode === 'add'
        ? K.answer('Total with sales tax', K.money(total), 'Total with tax: ' + K.money(total), K.money(price) + ' + ' + K.money(tax) + ' tax at ' + rate + '%')
        : K.answer('Price before sales tax', K.money(price), 'Price before tax: ' + K.money(price), K.money(total) + ' includes ' + K.money(tax) + ' tax at ' + rate + '%')) +
      K.summary([['Price before tax', K.money(price)], ['Sales tax', K.money(tax)], ['Total', K.money(total)]]) +
      K.details('How it was worked out', mode === 'add'
        ? '<p>Tax = ' + K.money(price) + ' × ' + rate + ' ÷ 100 = ' + K.money(tax) + '.</p><p>Total = ' + K.money(price) + ' + ' + K.money(tax) + ' = ' + K.money(total) + '.</p>'
        : '<p>Price before tax = ' + K.money(total) + ' ÷ ' + (1 + rate / 100).toFixed(5).replace(/0+$/, '') + ' = ' + K.money(price) + '.</p><p>Tax = ' + K.money(total) + ' − ' + K.money(price) + ' = ' + K.money(tax) + '.</p>', true) +
      K.context([st ? (st[1] + '’s state rate is ' + st[2] + '%. ' + (st[2] === 0 ? 'Some local areas may still add their own tax.' : 'Counties and cities may add local tax on top, so check the combined rate for your ZIP code.')) : 'Add county and city rates to the state rate for the exact combined rate.']),
      mode === 'add' ? 'Total ' + K.money(total) : 'Price before tax ' + K.money(price));
  }, {
    init: function (K) {
      const sel = K.$('state');
      STATES.forEach((s) => { const o = document.createElement('option'); o.value = s[0]; o.textContent = s[1] + ' (' + s[2] + '%)'; sel.appendChild(o); });
      sel.addEventListener('change', function () { const s = STATES.find((x) => x[0] === sel.value); if (s) { K.$('rate').value = s[2]; K.run(); } });
    }
  });
})();
