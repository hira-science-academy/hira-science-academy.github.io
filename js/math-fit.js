/* Phones: a formula wider than its text column gets its own sideways scroll (23 Dec 2026). Styles: css/math-fit.css. */
(function () {
  'use strict';
  function fit() {
    if (!window.matchMedia('(max-width: 640px)').matches) return; // not innerWidth: it grows when a page is too wide
    [].forEach.call(document.querySelectorAll('mjx-container:not([display="true"]), .katex'), function (m) {
      if (m.closest('.katex-display')) return;
      var box = m.parentElement;
      while (box && getComputedStyle(box).display.indexOf('inline') === 0) box = box.parentElement;
      if (!box || !box.clientWidth) return; // hidden answers are measured when they open
      var s = getComputedStyle(box);
      var room = box.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      if (m.scrollWidth > room + 1 || m.getBoundingClientRect().width > room + 1) m.classList.add('math-wide');
    });
  }
  function ready() {
    var mj = window.MathJax && window.MathJax.startup && window.MathJax.startup.promise;
    if (mj) mj.then(fit); else fit();
  }
  window.addEventListener('load', function () { ready(); setTimeout(fit, 1500); });
  window.addEventListener('resize', fit);
  document.addEventListener('click', function () { setTimeout(fit, 350); });
})();
