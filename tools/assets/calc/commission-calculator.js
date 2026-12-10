'use strict';
/* Sales Commission Calculator. Needs fin-kit.js. */
FinKit.tool('commission_calculator', function (K) {
  const sales = K.num('sales', 'the sales amount', {});
  const base = K.num('base', 'the base pay', { optional: true });
  const plan = K.val('plan');
  let com = 0, rows = [];
  if (plan === 'flat') {
    const r = K.num('rate', 'the commission rate', { max: 100 }); if (!K.ok) return;
    com = sales * r / 100; rows.push(['All sales', K.money(sales), K.pct(r), K.money(com)]);
  } else {
    const t1 = K.num('t1', 'the tier 1 limit', { gt: true }), r1 = K.num('r1', 'the tier 1 rate', { max: 100 });
    const t2 = K.num('t2', 'the tier 2 limit', { gt: true }), r2 = K.num('r2', 'the tier 2 rate', { max: 100 }), r3 = K.num('r3', 'the top rate', { max: 100 });
    if (!K.ok) return;
    if (t2 <= t1) { K.fail('t2', 'Tier 2 must end above tier 1.'); return; }
    [[0, t1, r1, 'Up to ' + K.money(t1, 0)], [t1, t2, r2, K.money(t1, 0) + ' – ' + K.money(t2, 0)], [t2, Infinity, r3, 'Above ' + K.money(t2, 0)]].forEach((b) => {
      const amt = Math.max(0, Math.min(sales, b[1]) - b[0]), c = amt * b[2] / 100; com += c; rows.push([b[3], K.money(amt), K.pct(b[2]), K.money(c)]);
    });
  }
  if (!K.ok) return;
  const total = com + base, eff = sales ? com / sales * 100 : 0;
  K.publish(
    K.answer('Commission', K.money(com), 'Commission ' + K.money(com) + (base ? ', total pay ' + K.money(total) : ''), 'Effective rate ' + K.pct(eff) + (base ? ' · total pay with base ' + K.money(total) : '')) +
    K.summary([['Sales', K.money(sales, 0)], ['Commission', K.money(com)], ['Base pay', K.money(base)], ['Total earnings', K.money(total)]]) +
    (base ? K.split([['Base pay', base, '#64748b'], ['Commission', com, '#16a34a']]) : '') +
    K.table('Commission by band', ['Sales band', 'Sales in band', 'Rate', 'Commission'], rows) +
    K.context(['These are earnings before tax. Commission is taxed as normal income through payroll.']),
    'Commission ' + K.money(com));
}, { visible: function (K) { const t = K.val('plan') === 'tier'; return { rate: !t, t1: t, r1: t, t2: t, r2: t, r3: t }; } });
