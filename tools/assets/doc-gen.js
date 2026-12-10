'use strict';
/* Hira Tools: invoice and quote generator (shared). Needs fin-kit.js.
   Everything stays in the browser: the draft is saved in localStorage on this device only. */
window.DocGen = function (kind) {
  const isQuote = kind === 'quote', KEY = 'hira-' + kind + '-draft';
  const label = isQuote ? 'Quote' : 'Invoice';
  const DEFAULT_ROWS = isQuote ? [['Website design (5 pages)', 1, 1200], ['Hosting setup and first year', 1, 180], ['Content writing, per page', 5, 60]]
    : [['Consulting, per hour', 10, 75], ['Logo design', 1, 350]];
  let tbody;
  function addRow(d, q, p) {
    const tr = document.createElement('tr'), n = tbody.children.length + 1;
    tr.innerHTML = '<td data-label="Description"><input class="tu-input li-d" type="text" aria-label="Item ' + n + ' description"></td>' +
      '<td data-label="Quantity"><input class="tu-input li-q" type="text" inputmode="decimal" aria-label="Item ' + n + ' quantity"></td>' +
      '<td data-label="Unit price"><input class="tu-input li-p" type="text" inputmode="decimal" aria-label="Item ' + n + ' unit price"></td>' +
      '<td><button type="button" class="li-del" aria-label="Remove item ' + n + '">×</button></td>';
    tr.querySelector('.li-d').value = d || ''; tr.querySelector('.li-q').value = q === undefined ? 1 : q; tr.querySelector('.li-p').value = p === undefined ? '' : p;
    tbody.appendChild(tr);
  }
  function setRows(rows) { tbody.innerHTML = ''; rows.forEach((r) => addRow(r[0], r[1], r[2])); }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function setDates(K) {
    const t = new Date(); if (!K.$('date').value) K.$('date').value = iso(t);
    const due = new Date(t); due.setDate(due.getDate() + (isQuote ? 30 : 14)); if (!K.$('due').value) K.$('due').value = iso(due);
  }
  const FIELDS = ['from', 'to', 'number', 'date', 'due', 'currency', 'tax', 'taxname', 'discount', 'shipping', 'notes'];
  function save(K) {
    try {
      const o = { f: {}, rows: [] };
      FIELDS.forEach((id) => { if (K.$(id)) o.f[id] = K.$(id).value; });
      tbody.querySelectorAll('tr').forEach((tr) => o.rows.push([tr.querySelector('.li-d').value, tr.querySelector('.li-q').value, tr.querySelector('.li-p').value]));
      localStorage.setItem(KEY, JSON.stringify(o));
    } catch (e) { /* private mode: no saving */ }
  }
  function fmtDate(v) { if (!v) return ''; const d = new Date(v + 'T00:00:00'); return isNaN(d) ? v : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); }

  FinKit.tool(kind + '_generator', function (K) {
    const tax = K.num('tax', 'the tax rate', { optional: true, max: 100 });
    const disc = K.num('discount', 'the discount', { optional: true, max: 100 });
    const ship = K.num('shipping', 'the shipping or other charge', { optional: true });
    const items = [];
    tbody.querySelectorAll('tr').forEach((tr) => {
      const d = tr.querySelector('.li-d').value.trim(), qs = tr.querySelector('.li-q').value.trim(), ps = tr.querySelector('.li-p').value.trim().replace(/[$£€,\s]/g, '');
      if (!d && !ps) return;
      const q = qs === '' ? 1 : Number(qs.replace(/,/g, '')), p = ps === '' ? 0 : Number(ps);
      if (!Number.isFinite(q) || !Number.isFinite(p)) { tr.querySelector(Number.isFinite(q) ? '.li-p' : '.li-q').classList.add('is-invalid'); K.ok = false; return; }
      tr.querySelectorAll('.is-invalid').forEach((e) => e.classList.remove('is-invalid'));
      items.push([d || 'Item', q, p, q * p]);
    });
    if (!K.ok) { K.fail('tax', 'Check the item rows: quantity and price must be numbers.'); return; }
    save(K);
    const sub = items.reduce((s, r) => s + r[3], 0), dAmt = sub * disc / 100, taxable = sub - dAmt, tAmt = taxable * tax / 100, total = taxable + tAmt + ship;
    const tname = K.val('taxname').trim() || 'Tax';
    const e = K.esc, rows = items.map((r) => '<tr><td>' + e(r[0]) + '</td><td class="r">' + K.fmt(r[1], r[1] % 1 ? 2 : 0) + '</td><td class="r">' + K.money(r[2]) + '</td><td class="r">' + K.money(r[3]) + '</td></tr>').join('');
    const tot = [['Subtotal', sub]]; if (disc) tot.push(['Discount (' + disc + '%)', -dAmt]); if (tax) tot.push([e(tname) + ' (' + tax + '%)', tAmt]); if (ship) tot.push(['Shipping / other', ship]);
    const doc = '<div class="doc-preview" id="doc-preview">' +
      '<h3>' + label.toUpperCase() + '</h3><p><strong>' + label + ' no.</strong> ' + e(K.val('number')) + ' · <strong>Date</strong> ' + fmtDate(K.val('date')) + (K.val('due') ? ' · <strong>' + (isQuote ? 'Valid until' : 'Due') + '</strong> ' + fmtDate(K.val('due')) : '') + '</p>' +
      '<div class="doc-meta"><p><strong>From</strong>\n' + e(K.val('from')) + '</p><p><strong>' + (isQuote ? 'Prepared for' : 'Bill to') + '</strong>\n' + e(K.val('to')) + '</p></div>' +
      '<table><thead><tr><th>Description</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Amount</th></tr></thead><tbody>' + (rows || '<tr><td colspan="4">Add an item above.</td></tr>') + '</tbody><tfoot>' +
      tot.map((t) => '<tr><td colspan="3" class="r">' + t[0] + '</td><td class="r">' + K.money(t[1]) + '</td></tr>').join('') +
      '<tr class="doc-total"><td colspan="3" class="r">' + (isQuote ? 'Total estimate' : 'Total due') + '</td><td class="r">' + K.money(total) + '</td></tr></tfoot></table>' +
      (K.val('notes').trim() ? '<p class="doc-notes">' + e(K.val('notes')) + '</p>' : '') + '</div>';
    K.publish(
      K.answer(isQuote ? 'Quote total' : 'Invoice total', K.money(total), label + ' ' + K.val('number') + ' total: ' + K.money(total), items.length + ' item' + (items.length === 1 ? '' : 's') + ' · subtotal ' + K.money(sub)) +
      '<div class="tu-actions"><button type="button" class="tu-btn tu-btn--primary" data-print>Print or save as PDF</button></div>' + doc +
      K.context(['Your draft is saved in this browser only, so it is still here when you come back on this device. Nothing is sent to a server.']),
      label + ' total ' + K.money(total));
  }, {
    live: true,
    init: function (K) {
      tbody = K.$('items-body');
      let restored = null;
      try { restored = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { restored = null; }
      if (restored && restored.rows) {
        FIELDS.forEach((id) => { if (K.$(id) && restored.f[id] !== undefined) K.$(id).value = restored.f[id]; });
        setRows(restored.rows.length ? restored.rows : DEFAULT_ROWS);
      } else setRows(DEFAULT_ROWS);
      setDates(K);
      K.$('add-row').addEventListener('click', function () { addRow('', 1, ''); tbody.lastElementChild.querySelector('.li-d').focus(); K.run(); });
      tbody.addEventListener('click', function (ev) { const b = ev.target.closest('.li-del'); if (!b) return; b.closest('tr').remove(); K.run(); });
      K.$('currency').addEventListener('change', function () { K.run(); });
      K.$('result-panel').addEventListener('click', function (ev) {
        if (!ev.target.closest('[data-print]')) return;
        document.body.classList.add('print-doc'); window.print();
      });
      window.addEventListener('afterprint', function () { document.body.classList.remove('print-doc'); });
    },
    onReset: function (K) { try { localStorage.removeItem(KEY); } catch (e) {} setRows(DEFAULT_ROWS); setDates(K); }
  });
};
