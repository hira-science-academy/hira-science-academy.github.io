'use strict';
/* UK National Insurance Calculator (2026/27). Needs fin-kit.js and uk-tax-2026.js. */
FinKit.tool('national_insurance_calculator', function (K) {
  const U = UKTax2026, n = U.ni;
  const pay = K.num('pay', 'your yearly pay or profit', {});
  if (!K.ok) return;
  const per = Number(K.val('period')), pname = { 12: 'month', 52: 'week', 1: 'year' }[per];
  if (K.val('who') === 'self') {
    const c4 = U.class4(pay);
    K.publish(
      K.answer('Class 4 National Insurance', K.money(c4 / per), 'Class 4 NI: ' + K.money(c4) + ' a year', K.money(c4) + ' a year on profits of ' + K.money(pay, 0)) +
      K.summary([['Per ' + pname, K.money(c4 / per)], ['Per year', K.money(c4)], ['Share of profit', K.pct(pay > 0 ? c4 / pay * 100 : 0, 2)]]) +
      K.table('Class 4 by band', ['Profit band', 'Rate', 'Profit in band', 'NI'], [['£12,570 – £50,270', '6%', K.money(Math.max(0, Math.min(pay, n.uel) - n.pt)), K.money(Math.max(0, Math.min(pay, n.uel) - n.pt) * n.c4main)], ['Over £50,270', '2%', K.money(Math.max(0, pay - n.uel)), K.money(Math.max(0, pay - n.uel) * n.c4upper)]]) +
      K.context(['Class 4 is paid through your Self Assessment tax return, with income tax, by 31 January after the tax year.', 'Class 2 is voluntary from April 2024; low earners may choose to pay it to protect their State Pension record.']),
      'Class 4 NI ' + K.money(c4) + ' a year');
    return;
  }
  const ee = U.employeeNI(pay), er = Math.max(0, U.employerNI(pay) - (K.checked('ea') ? n.ea : 0));
  K.publish(
    K.answer('Employee National Insurance per ' + pname, K.money(ee / per), 'Employee NI: ' + K.money(ee / per) + ' a ' + pname, K.money(ee) + ' a year on pay of ' + K.money(pay, 0)) +
    K.summary([['Employee NI a year', K.money(ee)], ['Employer NI a year', K.money(er)], ['Total NI a year', K.money(ee + er)], ['Cost to employer', K.money(pay + er, 0)]]) +
    K.table('Employee and employer NI', ['', 'Per ' + pname, 'Per year'], [['Employee 8% (£12,570 – £50,270)', K.money(Math.max(0, Math.min(pay, n.uel) - n.pt) * n.main / per), K.money(Math.max(0, Math.min(pay, n.uel) - n.pt) * n.main)],
      ['Employee 2% (over £50,270)', K.money(Math.max(0, pay - n.uel) * n.upper / per), K.money(Math.max(0, pay - n.uel) * n.upper)], ['Employer 15% (over £5,000)' + (K.checked('ea') ? ', after Employment Allowance' : ''), K.money(er / per), K.money(er)]]) +
    K.context(['Employee NI is ' + K.pct(pay > 0 ? ee / pay * 100 : 0, 2) + ' of pay. Above £50,270 each extra £1 costs 2p in NI, below it 8p.',
      K.checked('ea') ? 'The Employment Allowance is up to £10,500 a year for the whole business, not per employee.' : 'Employer NI is not taken from your pay; it is an extra cost to your employer.']),
    'Employee NI ' + K.money(ee / per) + ' a ' + pname);
}, { currency: '£' });
