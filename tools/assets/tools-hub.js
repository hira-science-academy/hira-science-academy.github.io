/* Hira Science Academy: Tools hub (tools/index.html). Instant search over the tool cards + ad requests. */
(function () {
  'use strict';

  function norm(s) { return (s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9.+%² ]+/g, ' '); }

  function initSearch() {
    var input = document.getElementById('tool-search');
    if (!input) return;
    var count = document.getElementById('results-count');
    var empty = document.getElementById('empty-state');
    var clear = document.getElementById('clear-search');
    var featured = document.querySelectorAll('.hub-featured');
    var sections = document.querySelectorAll('.cat-section');
    var cards = document.querySelectorAll('.cat-section .tool-card');
    var hay = [];
    cards.forEach(function (a) { hay.push(norm(a.textContent + ' ' + a.getAttribute('data-name'))); });

    function apply() {
      var q = norm(input.value).trim();
      var words = q ? q.split(/\s+/) : [];
      var shown = 0;
      cards.forEach(function (a, i) {
        var ok = words.every(function (w) { return hay[i].indexOf(w) !== -1; });
        a.parentElement.hidden = !ok;
        if (ok) shown++;
      });
      sections.forEach(function (s) {
        s.querySelectorAll('.cat-group').forEach(function (g) { g.hidden = !g.querySelector('li:not([hidden])'); });
        s.hidden = !s.querySelector('.tool-grid > li:not([hidden])');
      });
      featured.forEach(function (f) { f.hidden = !!q; });
      document.querySelectorAll('.hub-ad').forEach(function (ad) { ad.classList.toggle('is-searching', !!q); });
      if (empty) empty.hidden = !(q && shown === 0);
      if (count) count.textContent = q ? (shown + (shown === 1 ? ' tool matches' : ' tools match') + ' “' + input.value.trim() + '”') : '';
    }

    var t;
    input.addEventListener('input', function () { clearTimeout(t); t = setTimeout(apply, 80); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { input.value = ''; apply(); }
      if (e.key === 'Enter') {
        var first = document.querySelector('.cat-section .tool-grid > li:not([hidden]) a');
        if (first && input.value.trim()) { e.preventDefault(); first.focus(); }
      }
    });
    if (clear) clear.addEventListener('click', function () { input.value = ''; apply(); input.focus(); });

    document.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('.tool-card') : null;
      if (a && typeof gtag === 'function') gtag('event', 'select_tool', { event_category: 'tools_index', event_label: a.getAttribute('href') });
    });
  }

  /* adsbygoogle.push({}) fills the next unprocessed <ins class="adsbygoogle"> in page order, so units that must
     not load (placeholder slot such as SLOT_ID_1, or hidden) are taken out of the queue first. */
  function initAds() {
    var take = 0;
    document.querySelectorAll('ins.adsbygoogle').forEach(function (ins) {
      if (ins.getAttribute('data-adsbygoogle-status')) return;
      var slot = ins.getAttribute('data-ad-slot') || '';
      if (!/^\d{6,}$/.test(slot) || ins.offsetWidth === 0) {
        ins.classList.remove('adsbygoogle');
        ins.classList.add('adsbygoogle-off');
        return;
      }
      take++;
    });
    for (var i = 0; i < take; i++) {
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) { /* blocked */ }
    }
  }

  function start() { initSearch(); initAds(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
