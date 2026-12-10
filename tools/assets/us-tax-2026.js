'use strict';
/* US federal figures for tax year 2026: IRS Rev. Proc. 2025-32 (brackets, standard deduction, additional
   deduction for age 65+), P.L. 119-21 senior deduction (2025-2028), SSA 2026 wage base. */
(function (root) {
  const RATES = [0.10, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37];
  const TOPS = {
    single: [12400, 50400, 105700, 201775, 256225, 640600, Infinity],
    mfj:    [24800, 100800, 211400, 403550, 512450, 768700, Infinity],
    mfs:    [12400, 50400, 105700, 201775, 256225, 384350, Infinity],
    hoh:    [17700, 67450, 105700, 201750, 256200, 640600, Infinity]
  };
  const T = {
    year: 2026,
    std: { single: 16100, mfj: 32200, mfs: 16100, hoh: 24150 },
    aged: { single: 2050, hoh: 2050, mfj: 1650, mfs: 1650 },
    ssBase: 184500, ssRate: 0.062, medRate: 0.0145, addMedRate: 0.009, addMedFrom: 200000,
    /* tax on taxable income; returns {tax, rows:[[rate, from, to, amountInBand, tax]], marginal} */
    calc: function (taxable, status) {
      const tops = TOPS[status] || TOPS.single; let low = 0, tax = 0, rows = [], marginal = 0.10;
      for (let i = 0; i < RATES.length; i++) {
        const hi = tops[i], amt = Math.max(0, Math.min(taxable, hi) - low);
        if (amt > 0) { tax += amt * RATES[i]; rows.push([RATES[i], low, hi, amt, amt * RATES[i]]); marginal = RATES[i]; }
        low = hi; if (taxable <= hi) break;
      }
      return { tax: tax, rows: rows, marginal: marginal };
    },
    tax: function (taxable, status) { return T.calc(taxable, status).tax; }
  };
  root.USTax2026 = T;
})(window);
