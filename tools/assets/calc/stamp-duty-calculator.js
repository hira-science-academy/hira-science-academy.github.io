'use strict';
/* UK Stamp Duty Land Tax (England and Northern Ireland), residential rates from 1 April 2025. Needs fin-kit.js. */
FinKit.tool('stamp_duty_calculator', function (K) {
  const price = K.num('price', 'the property price', { gt: true });
  if (!K.ok) return;
  const buyer = K.val('buyer'), nonres = K.checked('nonres');
  const STD = [[125000, 0], [250000, 0.02], [925000, 0.05], [1500000, 0.10], [Infinity, 0.12]];
  const FTB = [[300000, 0], [500000, 0.05]];
  const ftbOk = buyer === 'ftb' && price <= 500000;
  const bands = ftbOk ? FTB : STD;
  const extra = (buyer === 'additional' && price >= 40000 ? 0.05 : 0) + (nonres ? 0.02 : 0);
  let low = 0, tax = 0; const rows = [];
  for (const b of bands) {
    const amt = Math.max(0, Math.min(price, b[0]) - low);
    if (amt > 0) { const r = b[1] + extra, t = amt * r; tax += t; rows.push([K.money(low + (low ? 1 : 0), 0) + ' – ' + (b[0] === Infinity ? 'above' : K.money(Math.min(price, b[0]), 0)), K.pct(r * 100, 0), K.money(amt, 0), K.money(t)]); }
    low = b[0]; if (price <= low) break;
  }
  const note = buyer === 'ftb' && !ftbOk ? K.banner('First-time buyer relief does not apply above £500,000, so standard rates are used.', 'warn') : '';
  K.publish(
    K.answer('Stamp Duty Land Tax', K.money(tax, 0), 'Stamp duty: ' + K.money(tax, 0), 'Effective rate ' + K.pct(tax / price * 100, 2) + ' of ' + K.money(price, 0)) + note +
    K.summary([['Property price', K.money(price, 0)], ['Stamp duty', K.money(tax, 0)], ['Effective rate', K.pct(tax / price * 100, 2)], ['Price + stamp duty', K.money(price + tax, 0)]]) +
    K.table('Tax in each band', ['Part of the price', 'Rate', 'Amount', 'Tax'], rows.concat([['Total', '', K.money(price, 0), K.money(tax)]])) +
    K.context([extra > 0 ? 'Surcharges applied: ' + (buyer === 'additional' && price >= 40000 ? '5% additional property' : '') + (buyer === 'additional' && price >= 40000 && nonres ? ' and ' : '') + (nonres ? '2% non-resident' : '') + ' on every band.' : (ftbOk ? 'First-time buyer relief applied.' : 'Standard residential rates applied.'),
      'For England and Northern Ireland only. Pay within 14 days of completion.']),
    'Stamp duty ' + K.money(tax, 0));
}, { currency: '£' });
