/* Textbook library search and filters. The cards are in the HTML, so the page also works without this file. */
(function () {
  var q = document.getElementById('tbq'); if (!q) return;
  var $ = function (i) { return document.getElementById(i); };
  var c = $('tbc'), g = $('tbg'), m = $('tbm'), s = $('tbs'), out = $('tbn'), none = $('tb0');
  var cards = [].slice.call(document.querySelectorAll('.tb-sec .tb-card'));
  var secs = [].slice.call(document.querySelectorAll('.tb-sec'));
  var chips = [].slice.call(document.querySelectorAll('.tb-chip')), sub = '';
  function run() {
    var words = q.value.toLowerCase().replace(/\b(9|10|11|12)\s*(th)?\s*class\b/g, 'class $1').trim();
    var cm = words.match(/\bclass (9|10|11|12)\b/), n = 0;
    words = words.replace(/\b(class (9|10|11|12)|books?|textbooks?|pdf|new|punjab)\b/g, ' ').split(/\s+/).filter(Boolean);
    cards.forEach(function (k) {
      var d = k.dataset, cl = d.c.split('-');
      var ok = (!c.value || cl.indexOf(c.value) > -1) && (!cm || cl.indexOf(cm[1]) > -1) &&
        (!g.value || d.g === g.value) && (!m.value || d.m.split(' ').indexOf(m.value) > -1) &&
        (!s.value || d.s === s.value) && (!sub || d.q.indexOf(sub) > -1) &&
        words.every(function (w) { return d.q.indexOf(w) > -1; });
      k.hidden = !ok; if (ok) n++;
    });
    secs.forEach(function (x) { x.hidden = !x.querySelector('.tb-card:not([hidden])'); });
    out.textContent = n + (n === 1 ? ' textbook' : ' textbooks'); none.hidden = n > 0;
  }
  q.addEventListener('input', run);
  [c, g, m, s].forEach(function (x) { x.addEventListener('change', run); });
  chips.forEach(function (b) {
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', function () {
      sub = sub === b.dataset.sub ? '' : b.dataset.sub;
      chips.forEach(function (o) { o.setAttribute('aria-pressed', String(o.dataset.sub === sub)); }); run();
    });
  });
  $('tbx').addEventListener('click', function () {
    q.value = c.value = g.value = m.value = s.value = ''; sub = '';
    chips.forEach(function (o) { o.setAttribute('aria-pressed', 'false'); }); run(); q.focus();
  });
})();

/* Embedded book: switch between English and Urdu. */
(function () {
  var box = document.getElementById('read'); if (!box) return;
  function show(med) {
    box.querySelectorAll('[data-med]').forEach(function (x) { x.hidden = x.dataset.med !== med; });
    box.querySelectorAll('button[data-read]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.read === med)); });
  }
  document.querySelectorAll('[data-read]').forEach(function (b) { b.addEventListener('click', function () { show(b.dataset.read); }); });
})();
