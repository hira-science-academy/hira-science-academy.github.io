/* Maths notes: draws the maths (KaTeX) only when it is needed, so long exercise pages open fast. Works with physics10-notes.js. */
(function () {
  'use strict';
  var opts = { delimiters: [{ left: '\\(', right: '\\)', display: false }, { left: '\\[', right: '\\]', display: true }], throwOnError: false, ignoredClasses: ['katex'] };
  function draw(el) {
    if (!el || el.getAttribute('data-mx') || !window.renderMathInElement) return;
    el.setAttribute('data-mx', '1');
    window.renderMathInElement(el, opts);
    fit(el);
  }
  /* a line that is a little wider than the screen is drawn a little smaller; a much wider one can be moved sideways */
  function fit(el) {
    [].map.call(el.querySelectorAll('.mx-eq'), function (b) { return [b, b.clientWidth / b.scrollWidth]; }).forEach(function (x) {
      if (x[1] && x[1] < .995) x[0].style.fontSize = Math.max(.8, x[1] * .97).toFixed(3) + 'em';
    });
  }
  function start() {
    var qs = [].slice.call(document.querySelectorAll('.n-q'));
    /* 1. text that is always on the page: formulas and FAQ now, question titles when they come near the screen */
    [].forEach.call(document.querySelectorAll('.mx-if,.mx-keys,.fx-list,.mx-now'), draw);
    var heads = [].slice.call(document.querySelectorAll('.n-qh'));
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); draw(e.target); } }); }, { rootMargin: '900px 0px' });
      heads.forEach(function (h) { io.observe(h); });
    } else heads.forEach(draw);
    /* 2. a solution, when it is opened */
    function solution(q) { if (q.classList.contains('is-open')) draw(q.querySelector('.n-sol')); }
    var mo = new MutationObserver(function (ms) { ms.forEach(function (m) { solution(m.target); }); });
    qs.forEach(function (q) { solution(q); mo.observe(q, { attributes: true, attributeFilter: ['class'] }); });
    window.addEventListener('beforeprint', function () { heads.forEach(draw); qs.forEach(function (q) { draw(q.querySelector('.n-sol')); }); });
    /* 3. link to one part, such as #q2-iii */
    function part() {
      var m = /^#(q\d+)-/.exec(location.hash), t = m && document.getElementById(location.hash.slice(1)), q = m && document.getElementById(m[1]);
      if (!t || !q) return;
      if (!q.classList.contains('is-open')) { var b = q.querySelector('.n-show'); if (b) b.click(); }
      draw(q.querySelector('.n-sol')); setTimeout(function () { t.scrollIntoView({ block: 'start' }); }, 60);
    }
    part(); window.addEventListener('hashchange', part);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
