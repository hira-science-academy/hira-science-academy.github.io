'use strict';
/* UK figures for tax year 2026/27 (6 April 2026 to 5 April 2027): HMRC rates and thresholds, Scottish Budget
   2026-27, Student Loans Company thresholds. */
(function (root) {
  const U = {
    year: '2026/27',
    pa: 12570, taperFrom: 100000,
    /* bands on TAXABLE income (after the personal allowance) */
    bands: {
      ruk:  [[37700, 0.20, 'Basic rate'], [112570, 0.40, 'Higher rate'], [Infinity, 0.45, 'Additional rate']],
      scot: [[3967, 0.19, 'Starter rate'], [16956, 0.20, 'Basic rate'], [31092, 0.21, 'Intermediate rate'], [62430, 0.42, 'Higher rate'],
             [112570, 0.45, 'Advanced rate'], [Infinity, 0.48, 'Top rate']]
    },
    ni: { pt: 12570, uel: 50270, main: 0.08, upper: 0.02, st: 5000, er: 0.15, c4main: 0.06, c4upper: 0.02, ea: 10500 },
    loans: { plan1: [26900, 0.09, 'Plan 1'], plan2: [29385, 0.09, 'Plan 2'], plan4: [33795, 0.09, 'Plan 4 (Scotland)'], plan5: [25000, 0.09, 'Plan 5'], pg: [21000, 0.06, 'Postgraduate'] },
    personalAllowance: function (adjNet) { return Math.max(0, U.pa - Math.max(0, adjNet - U.taperFrom) / 2); },
    /* income tax on income (after pension deductions); returns {tax, pa, taxable, rows:[[name, rate, amount, tax]], marginal} */
    incomeTax: function (income, region) {
      const pa = U.personalAllowance(income), taxable = Math.max(0, income - pa), b = U.bands[region] || U.bands.ruk;
      let low = 0, tax = 0, rows = [], marginal = 0;
      for (let i = 0; i < b.length; i++) {
        const amt = Math.max(0, Math.min(taxable, b[i][0]) - low);
        if (amt > 0) { tax += amt * b[i][1]; rows.push([b[i][2], b[i][1], amt, amt * b[i][1]]); marginal = b[i][1]; }
        low = b[i][0]; if (taxable <= low) break;
      }
      if (income > U.taperFrom && income < U.taperFrom + 2 * U.pa) marginal = marginal * 1.5; /* allowance taper: 60% / 67.5% band */
      return { tax: tax, pa: pa, taxable: taxable, rows: rows, marginal: marginal };
    },
    /* yearly employee Class 1 NI (annual earnings method) */
    employeeNI: function (pay) { const n = U.ni; return Math.max(0, Math.min(pay, n.uel) - n.pt) * n.main + Math.max(0, pay - n.uel) * n.upper; },
    employerNI: function (pay) { return Math.max(0, pay - U.ni.st) * U.ni.er; },
    class4: function (profit) { const n = U.ni; return Math.max(0, Math.min(profit, n.uel) - n.pt) * n.c4main + Math.max(0, profit - n.uel) * n.c4upper; },
    loan: function (plan, income) { const l = U.loans[plan]; return l ? Math.max(0, income - l[0]) * l[1] : 0; }
  };
  root.UKTax2026 = U;
})(window);
