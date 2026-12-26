/* Jobs and education news: status by date, search and filters. The cards are in the HTML, so the pages also work without this file. */
(function () {
  var today = new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 10); /* date in Pakistan */
  function left(d) { return Math.round((Date.parse(d) - Date.parse(today)) / 864e5); }
  function words(n) { return n < 0 ? 'Closed' : n === 0 ? 'Last day today' : n === 1 ? '1 day left' : n + ' days left'; }
  function kind(n) { return n < 0 ? 'closed' : n <= 7 ? 'soon' : 'open'; }

  function setup(root) {
    root.querySelectorAll('[data-last]').forEach(function (e) {
      var n = left(e.dataset.last), t = e.querySelector('.js-st');
      if (t) { t.textContent = n > 7 ? 'Open' : words(n); if (t.classList.contains('jn-tag')) t.className = 'jn-tag js-st st-' + kind(n); }
      if (e.classList.contains('jn-state')) {
        e.classList.toggle('is-soon', n >= 0 && n <= 7); e.classList.toggle('is-closed', n < 0);
        if (n < 0) e.querySelector('.js-msg').textContent = 'The last date has passed. This page is kept as a record.';
      }
      if (e.classList.contains('js-soon')) e.hidden = n < 0 || n > 7;
    });
    var soon = root.querySelector('.jn-soon');
    if (soon) soon.hidden = !soon.querySelector('.js-soon:not([hidden])');
    var arch = root.querySelector('.js-closed'), open = root.querySelector('.js-openlist');
    if (arch && open) {
      root.querySelectorAll('.js-openlist > .jn-card').forEach(function (c) { if (left(c.dataset.last) < 0) arch.appendChild(c); });
      var none = root.querySelector('.js-noclosed'); if (none) none.hidden = !!arch.children.length;
      var no = root.querySelector('.js-opencount'); if (no) no.textContent = open.children.length;
      var ns = root.querySelector('.js-sooncount'); if (ns) ns.textContent = root.querySelectorAll('.js-soon:not([hidden])').length;
    }
    filter(root);
  }

  function filter(root) {
    var q = root.querySelector('.js-q'); if (!q) return;
    var sels = [].slice.call(root.querySelectorAll('.js-sel')), chips = [].slice.call(root.querySelectorAll('.tb-chip'));
    var cards = [].slice.call(root.querySelectorAll('.js-openlist > .jn-card, .js-closed > .jn-card')), cat = '';
    var out = root.querySelector('.js-n'), none = root.querySelector('.tb-none'), months = [].slice.call(root.querySelectorAll('.js-month'));
    var sort = root.querySelector('.js-sort'), list = root.querySelector('.js-openlist.can-sort'), first = list ? [].slice.call(list.children) : [];
    function has(c, k, v) { return !v || (c.dataset[k] || '').split('|').indexOf(v) > -1; }
    function run() {
      var w = q.value.toLowerCase().split(/[^a-z0-9]+/).filter(function (x) { return x && !/^(jobs?|vacanc(y|ies)|latest|news|in|the|of|for)$/.test(x); }), n = 0;
      cards.forEach(function (c) {
        var ok = has(c, 'cat', cat) && w.every(function (x) { return (' ' + c.dataset.q).indexOf(' ' + x) > -1; });
        sels.forEach(function (s) {
          var v = s.value, k = s.dataset.k; if (!v || !ok) return;
          if (k === 'due') { var l = left(c.dataset.last); ok = v === 'closed' ? l < 0 : l >= 0 && l <= +v; }
          else if (k === 'new') { ok = !!c.dataset.ann && -left(c.dataset.ann) <= +v; }
          else ok = has(c, k, v);
        });
        c.hidden = !ok; if (ok) n++;
      });
      months.forEach(function (m) { m.hidden = !m.querySelector('.jn-card:not([hidden])'); });
      out.textContent = n + ' ' + (n === 1 ? out.dataset.one : out.dataset.many); none.hidden = n > 0;
    }
    function order() {
      if (!list || !sort) return;
      first.slice().filter(function (c) { return c.parentNode === list; }).sort(function (a, b) {
        return sort.value === 'new' ? (b.dataset.ann || '0').localeCompare(a.dataset.ann || '0') : a.dataset.last.localeCompare(b.dataset.last);
      }).forEach(function (c) { list.appendChild(c); });
    }
    q.addEventListener('input', run);
    sels.forEach(function (s) { s.addEventListener('change', run); });
    if (sort) sort.addEventListener('change', order);
    function mark() { chips.forEach(function (o) { o.setAttribute('aria-pressed', String(o.dataset.cat === cat)); }); }
    chips.forEach(function (b) { b.addEventListener('click', function () { cat = b.dataset.cat; mark(); run(); }); });
    root.querySelector('.js-x').addEventListener('click', function () { q.value = ''; cat = ''; sels.forEach(function (s) { s.value = ''; }); mark(); run(); q.focus(); });
    mark(); run();
  }
  var pages = document.querySelectorAll('.jn-page');
  (pages.length ? [].slice.call(pages) : [document]).forEach(setup);
})();
