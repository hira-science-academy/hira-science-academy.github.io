/* pdf-watermark: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    var btn = (document.getElementById('mobile-menu-button') || document.createElement('div')), menu = (document.getElementById('mobile-menu') || document.createElement('div'));
    var io = (document.getElementById('menu-icon-open') || document.createElement('div')), ic = (document.getElementById('menu-icon-close') || document.createElement('div'));
    if (btn && menu) btn.addEventListener('click', function () {
      var open = menu.classList.toggle('hidden') === false;
      btn.setAttribute('aria-expanded', String(open)); io.classList.toggle('hidden'); ic.classList.toggle('hidden');
    });
    /* one AdSense push per visible ad unit; the loader is already in the head */
    document.querySelectorAll('ins.adsbygoogle').forEach(function (ins) {
      if (!ins.offsetWidth) return;
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { /* blocked or not loaded */ }
    });
    var btt = (document.getElementById('backToTop') || document.createElement('div'));
    if (btt) {
      window.addEventListener('scroll', function () { btt.classList.toggle('show', window.pageYOffset > 400); }, { passive: true });
      btt.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
    }
  })();
