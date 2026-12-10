'use strict';
/* UK VAT Calculator. Needs fin-kit.js. */
FinKit.tool('vat_calculator', function (K) {
  const mode = K.val('mode');
  const amount = K.num('amount', 'the amount', {});
  const rate = K.num('rate', 'the VAT rate', { max: 100 });
  if (!K.ok) return;
  const net = mode === 'add' ? amount : amount / (1 + rate / 100), vat = net * rate / 100, gross = net + vat;
  K.publish(
    (mode === 'add' ? K.answer('Price including VAT', K.money(gross), 'Gross: ' + K.money(gross) + ' (net ' + K.money(net) + ' + VAT ' + K.money(vat) + ')', 'Net ' + K.money(net) + ' + VAT ' + K.money(vat) + ' at ' + rate + '%')
      : K.answer('Price excluding VAT', K.money(net), 'Net: ' + K.money(net) + ' (VAT ' + K.money(vat) + ')', K.money(gross) + ' includes ' + K.money(vat) + ' VAT at ' + rate + '%')) +
    K.summary([['Net (excl. VAT)', K.money(net)], ['VAT', K.money(vat)], ['Gross (incl. VAT)', K.money(gross)]]) +
    K.details('Working', mode === 'add' ? '<p>VAT = ' + K.money(net) + ' × ' + rate + ' ÷ 100 = ' + K.money(vat) + '</p><p>Gross = ' + K.money(net) + ' + ' + K.money(vat) + ' = ' + K.money(gross) + '</p>'
      : '<p>Net = ' + K.money(gross) + ' ÷ ' + (1 + rate / 100) + ' = ' + K.money(net) + '</p><p>VAT = ' + K.money(gross) + ' − ' + K.money(net) + ' = ' + K.money(vat) + '</p>' + (rate === 20 ? '<p>Check: ' + K.money(gross) + ' ÷ 6 = ' + K.money(gross / 6) + '.</p>' : ''), true),
    mode === 'add' ? 'Gross ' + K.money(gross) : 'Net ' + K.money(net));
}, {
  currency: '£',
  init: function (K) {
    K.$('preset').addEventListener('change', function () { if (this.value !== 'custom') { K.$('rate').value = this.value; K.run(); } else K.$('rate').focus(); });
    K.$('rate').addEventListener('input', function () { const v = this.value.trim(); K.$('preset').value = ['20', '5', '0'].indexOf(v) >= 0 ? v : 'custom'; });
  }
});
