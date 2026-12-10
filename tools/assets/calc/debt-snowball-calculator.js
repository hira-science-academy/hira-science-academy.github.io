'use strict';
/* Debt Snowball / Avalanche Calculator. Needs fin-kit.js. Debts are saved in localStorage on this device only. */
(function () {
  const KEY = 'hira-debt-snowball';
  const DEF = [['Store card', 600, 29.9, 25], ['Credit card', 3500, 22.9, 90], ['Car loan', 9000, 7.9, 260], ['Personal loan', 6000, 12.5, 180]];
  let tbody;
  function addRow(n, b, a, m) {
    const tr = document.createElement('tr'), i = tbody.children.length + 1;
    tr.innerHTML = '<td data-label="Name"><input class="tu-input d-n" type="text" aria-label="Debt ' + i + ' name"></td><td data-label="Balance"><input class="tu-input d-b" type="text" inputmode="decimal" aria-label="Debt ' + i + ' balance"></td>' +
      '<td data-label="APR %"><input class="tu-input d-a" type="text" inputmode="decimal" aria-label="Debt ' + i + ' APR"></td><td data-label="Min. payment"><input class="tu-input d-m" type="text" inputmode="decimal" aria-label="Debt ' + i + ' minimum payment"></td>' +
      '<td><button type="button" class="li-del" aria-label="Remove debt ' + i + '">×</button></td>';
    tr.querySelector('.d-n').value = n || ''; tr.querySelector('.d-b').value = b === undefined ? '' : b; tr.querySelector('.d-a').value = a === undefined ? '' : a; tr.querySelector('.d-m').value = m === undefined ? '' : m;
    tbody.appendChild(tr);
  }
  function setRows(rows) { tbody.innerHTML = ''; rows.forEach((r) => addRow(r[0], r[1], r[2], r[3])); }
  function plan(debts, extra, method) {
    const ds = debts.map((d) => ({ n: d.n, b: d.b, r: d.a / 1200, m: d.m, paid: 0, int: 0 }));
    const order = ds.slice().sort(method === 'snowball' ? (x, y) => x.b - y.b : (x, y) => y.r - x.r || x.b - y.b);
    let month = 0, totalInt = 0;
    while (ds.some((d) => d.b > 0.005) && month < 1200) {
      month++;
      ds.forEach((d) => { if (d.b > 0.005) { const i = d.b * d.r; d.b += i; d.int += i; totalInt += i; } });
      let pool = extra + ds.filter((d) => d.b <= 0.005).reduce((s, d) => s + d.m, 0);
      ds.forEach((d) => { if (d.b > 0.005) { const p = Math.min(d.m, d.b); d.b -= p; pool += d.m - p; if (d.b <= 0.005) d.paid = month; } });
      for (const d of order) { if (pool <= 0.005) break; if (d.b > 0.005) { const p = Math.min(pool, d.b); d.b -= p; pool -= p; if (d.b <= 0.005) d.paid = month; } }
    }
    return { months: month, interest: totalInt, order: order, stuck: month >= 1200 };
  }
  FinKit.tool('debt_snowball_calculator', function (K) {
    const extra = K.num('extra', 'the extra payment', { optional: true });
    if (!K.ok) return;
    const debts = [];
    tbody.querySelectorAll('tr').forEach((tr) => {
      const g = (c) => tr.querySelector(c).value.trim().replace(/[$£€,%\s]/g, '');
      const n = tr.querySelector('.d-n').value.trim(), b = Number(g('.d-b')), a = Number(g('.d-a') || 0), m = Number(g('.d-m') || 0);
      if (!n && !g('.d-b')) return;
      if (!(b >= 0) || !(a >= 0) || !(m >= 0)) { K.ok = false; tr.querySelectorAll('.tu-input').forEach((e) => e.classList.add('is-invalid')); return; }
      tr.querySelectorAll('.is-invalid').forEach((e) => e.classList.remove('is-invalid'));
      if (b > 0) debts.push({ n: n || 'Debt', b: b, a: a, m: m });
    });
    if (!K.ok) { K.fail('extra', 'Check the debt rows: balance, APR and minimum payment must be numbers.'); return; }
    try { const o = []; tbody.querySelectorAll('tr').forEach((tr) => o.push(['.d-n', '.d-b', '.d-a', '.d-m'].map((c) => tr.querySelector(c).value))); localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
    if (!debts.length) { K.publish(K.banner('Add at least one debt with a balance.', 'warn'), ''); return; }
    const low = debts.filter((d) => d.b * d.a / 1200 >= d.m && extra === 0);
    const method = K.val('method'), p = plan(debts, extra, method), q = plan(debts, extra, method === 'snowball' ? 'avalanche' : 'snowball'), base = plan(debts, 0, method);
    if (p.stuck) { K.publish(K.banner('With these payments the debts are never paid off: the minimum payments do not cover the interest' + (low.length ? ' on ' + low.map((d) => K.esc(d.n)).join(', ') : '') + '. Add an extra payment.', 'bad'), 'Plan not possible'); return; }
    const d = new Date(); d.setMonth(d.getMonth() + p.months);
    const when = d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const mName = method === 'snowball' ? 'Snowball' : 'Avalanche', oName = method === 'snowball' ? 'Avalanche' : 'Snowball';
    const yr = (m) => m >= 12 ? Math.floor(m / 12) + ' yr ' + (m % 12) + ' mo' : m + ' mo';
    K.publish(
      K.answer('Debt-free date', when, 'Debt-free by ' + when + ' (' + p.months + ' months) with the ' + mName.toLowerCase() + ' method', p.months + ' months · total interest ' + K.money(p.interest)) +
      K.summary([['Total debt', K.money(debts.reduce((s, x) => s + x.b, 0), 0)], ['Monthly payment', K.money(debts.reduce((s, x) => s + x.m, 0) + extra)], ['Interest (' + mName + ')', K.money(p.interest, 0)], ['Interest (' + oName + ')', K.money(q.interest, 0)]]) +
      K.banner(extra > 0 && !base.stuck ? 'Your extra ' + K.money(extra) + ' a month saves ' + K.money(base.interest - p.interest, 0) + ' of interest and ' + (base.months - p.months) + ' months compared with minimum payments only.' : 'Add an extra monthly amount to see how much sooner you could be debt-free.', 'ok') +
      K.table('Payoff order (' + mName + ')', ['#', 'Debt', 'Paid off', 'Interest paid'], p.order.map((x, i) => [i + 1, K.esc(x.n), 'Month ' + x.paid + ' (' + yr(x.paid) + ')', K.money(x.int, 0)])) +
      K.context([Math.abs(p.interest - q.interest) < 1 ? 'Both methods cost about the same here.' : (p.interest < q.interest ? mName + ' saves ' + K.money(q.interest - p.interest, 0) + ' compared with ' + oName.toLowerCase() + '.' : oName + ' would save ' + K.money(p.interest - q.interest, 0) + ' of interest; ' + mName.toLowerCase() + ' clears your first debt sooner.'),
        'Your list is saved in this browser only.']),
      'Debt-free by ' + when);
  }, {
    init: function (K) {
      tbody = K.$('debts-body');
      let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
      setRows(saved && saved.length ? saved : DEF);
      K.$('add-debt').addEventListener('click', function () { addRow('', '', '', ''); tbody.lastElementChild.querySelector('.d-n').focus(); });
      tbody.addEventListener('click', function (e) { const b = e.target.closest('.li-del'); if (b) { b.closest('tr').remove(); K.run(); } });
    },
    onReset: function () { try { localStorage.removeItem(KEY); } catch (e) {} setRows(DEF); }
  });
})();
