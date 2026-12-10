'use strict';
/* US Student Loan Calculator. Needs fin-kit.js. */
FinKit.tool('student_loan_calculator', function (K) {
  const bal = K.num('balance', 'the loan balance', { gt: true });
  const rate = K.num('rate', 'the interest rate', { max: 30 });
  const extra = K.num('extra', 'the extra payment', { optional: true });
  if (!K.ok) return;
  const n = Number(K.val('years')) * 12, pay = FinKit.pmt(bal, rate, n), r = rate / 1200;
  const run = (p) => { let b = bal, m = 0, int = 0; const rows = []; let yi = 0; while (b > 0.005 && m < 1200) { const i = b * r; const q = Math.min(p, b + i); b = b + i - q; int += i; yi += i; m++; if (m % 12 === 0 || b <= 0.005) { rows.push([Math.ceil(m / 12), yi, Math.max(0, b)]); yi = 0; } } return { m: m, int: int, rows: rows }; };
  const a = run(pay), b = extra > 0 ? run(pay + extra) : a;
  const st = K.val('start') ? new Date(K.val('start') + 'T00:00:00') : new Date();
  const end = new Date(st); end.setMonth(end.getMonth() + b.m - 1);
  const when = end.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  K.publish(
    K.answer('Monthly payment', K.money(pay + extra), 'Student loan payment ' + K.money(pay + extra) + ' a month', 'Paid off in ' + when + ' · total interest ' + K.money(b.int, 0)) +
    (extra > 0 ? K.banner('Paying ' + K.money(extra) + ' extra a month clears the loan <strong>' + (a.m - b.m) + ' months sooner</strong> and saves <strong>' + K.money(a.int - b.int, 0) + '</strong> of interest.', 'ok') : '') +
    K.summary([['Standard payment', K.money(pay)], ['Payments', b.m], ['Total interest', K.money(b.int, 0)], ['Total paid', K.money(bal + b.int, 0)]]) +
    K.split([['Principal', bal, '#2563eb'], ['Interest', b.int, '#dc2626']]) +
    K.table('Balance by year', ['Year', 'Interest that year', 'Balance at year end'], b.rows.map((x) => ['Year ' + x[0], K.money(x[1], 0), K.money(x[2], 0)])),
    'Monthly payment ' + K.money(pay + extra));
});
