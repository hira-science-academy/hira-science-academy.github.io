'use strict';
/* CPC, CPM & CTR Calculator. Needs fin-kit.js. */
FinKit.tool('cpc_cpm_ctr_calculator', function (K) {
  const spend = K.num('spend', 'the ad spend', {});
  const impr = K.num('impr', 'impressions', { optional: true });
  const clicks = K.num('clicks', 'clicks', { optional: true });
  const conv = K.num('conv', 'conversions', { optional: true });
  const rev = K.num('revenue', 'revenue', { optional: true });
  if (!K.ok) return;
  if (clicks > impr && impr > 0) { K.fail('clicks', 'Clicks cannot be more than impressions.'); return; }
  if (conv > clicks && clicks > 0) { K.fail('conv', 'Conversions cannot be more than clicks.'); return; }
  const cpc = clicks ? spend / clicks : null, cpm = impr ? spend / impr * 1000 : null, ctr = impr ? clicks / impr * 100 : null;
  const cr = clicks && conv ? conv / clicks * 100 : null, cpa = conv ? spend / conv : null, roas = rev && spend ? rev / spend : null;
  const dash = (x, f) => x === null ? '–' : f(x);
  K.publish(
    K.answer('Cost per click (CPC)', dash(cpc, (x) => K.money(x)), 'CPC ' + dash(cpc, (x) => K.money(x)) + ', CPM ' + dash(cpm, (x) => K.money(x)) + ', CTR ' + dash(ctr, (x) => K.pct(x)), 'CPM ' + dash(cpm, (x) => K.money(x)) + ' · CTR ' + dash(ctr, (x) => K.pct(x))) +
    K.summary([['CPC', dash(cpc, (x) => K.money(x))], ['CPM', dash(cpm, (x) => K.money(x))], ['CTR', dash(ctr, (x) => K.pct(x))], ['Conversion rate', dash(cr, (x) => K.pct(x))], ['Cost per conversion (CPA)', dash(cpa, (x) => K.money(x))], ['ROAS', dash(roas, (x) => K.fmt(x, 2) + '× (' + K.fmt(x * 100, 0) + '%)')]]) +
    K.details('Working', [cpc !== null ? 'CPC = ' + K.money(spend) + ' ÷ ' + K.fmt(clicks, 0) + ' = ' + K.money(cpc) : '', cpm !== null ? 'CPM = ' + K.money(spend) + ' ÷ ' + K.fmt(impr, 0) + ' × 1,000 = ' + K.money(cpm) : '', ctr !== null ? 'CTR = ' + K.fmt(clicks, 0) + ' ÷ ' + K.fmt(impr, 0) + ' × 100 = ' + K.pct(ctr) : '',
      cr !== null ? 'Conversion rate = ' + K.fmt(conv, 0) + ' ÷ ' + K.fmt(clicks, 0) + ' × 100 = ' + K.pct(cr) : '', cpa !== null ? 'CPA = ' + K.money(spend) + ' ÷ ' + K.fmt(conv, 0) + ' = ' + K.money(cpa) : ''].filter(Boolean).map((l) => '<p>' + l + '</p>').join(''), true),
    'CPC ' + dash(cpc, (x) => K.money(x)));
});
