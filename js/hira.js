/* Hira Science Academy — shared site behaviour (menu, search, back-to-top, announcements,
   scroll reveal, stat counters).
   Plain JavaScript, no libraries. Safe on every page: each part checks its elements exist. */
(function () {
  'use strict';
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Mobile menu ---------- */
  var menuBtn = document.getElementById('menu-btn');
  var menu = document.getElementById('mobile-menu');
  function setMenu(open) {
    if (!menu || !menuBtn) return;
    menu.hidden = !open;
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  if (menuBtn && menu) {
    menuBtn.addEventListener('click', function () { setMenu(menu.hidden); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !menu.hidden) { setMenu(false); menuBtn.focus(); }
    });
  }

  /* ---------- Desktop dropdown menus: click/tap to open, Esc or click outside to close ---------- */
  var triggers = Array.prototype.slice.call(document.querySelectorAll('.nav-trigger'));
  function setDropdown(trigger, open) {
    var panel = document.getElementById(trigger.getAttribute('aria-controls'));
    trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (panel) panel.classList.toggle('open', open);
  }
  function closeDropdowns(except) {
    triggers.forEach(function (t) { if (t !== except) setDropdown(t, false); });
  }
  triggers.forEach(function (t) {
    t.addEventListener('click', function () {
      var open = t.getAttribute('aria-expanded') !== 'true';
      closeDropdowns(t);
      setDropdown(t, open);
    });
    // Hovering another menu closes one that was opened by click, so two never show at once
    t.parentElement.addEventListener('mouseenter', function () { closeDropdowns(t); });
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('.nav-item')) closeDropdowns();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var openOne = triggers.filter(function (t) { return t.getAttribute('aria-expanded') === 'true'; })[0];
    if (openOne) { setDropdown(openOne, false); openOne.focus(); }
  });
  // Mobile menu: opening one group closes the others, keeping the list short
  var groups = Array.prototype.slice.call(document.querySelectorAll('.m-group'));
  groups.forEach(function (g) {
    g.addEventListener('toggle', function () {
      if (g.open) groups.forEach(function (o) { if (o !== g) o.open = false; });
    });
  });

  /* ---------- Back to top ---------- */
  var toTop = document.getElementById('to-top');
  if (toTop) {
    window.addEventListener('scroll', function () {
      toTop.classList.toggle('show', window.pageYOffset > 400);
    }, { passive: true });
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    });
  }

  /* ---------- Announcement rotation (list comes from data-items JSON on the link) ---------- */
  var ann = document.getElementById('announce-link');
  if (ann && !reduced && ann.dataset.items) {
    try {
      var items = JSON.parse(ann.dataset.items), i = 0, paused = false;
      var bar = ann.closest('.announce') || ann;
      bar.addEventListener('mouseenter', function () { paused = true; });
      bar.addEventListener('mouseleave', function () { paused = false; });
      bar.addEventListener('focusin', function () { paused = true; });
      bar.addEventListener('focusout', function () { paused = false; });
      setInterval(function () {
        if (paused || !items.length) return;
        i = (i + 1) % items.length;
        ann.textContent = items[i].text;
        ann.href = items[i].href;
      }, 8000);
    } catch (e) { /* keep the first announcement */ }
  }

  /* ---------- Scroll reveal: fade/rise sections in once as they enter the screen ----------
     CSS hides .reveal / .reveal-stagger children only when <html> has class "js".
     Ad containers are never inside these elements, so ads are never animated. */
  var revealEls = Array.prototype.slice.call(document.querySelectorAll('.reveal, .reveal-stagger'));
  revealEls.forEach(function (el) {
    if (!el.classList.contains('reveal-stagger')) return;
    Array.prototype.forEach.call(el.children, function (child, n) { child.style.setProperty('--i', Math.min(n, 8)); });
  });
  var showAll = function () { revealEls.forEach(function (el) { el.classList.add('is-visible'); }); revealEls = []; };
  if (reduced || !window.requestAnimationFrame) {
    showAll();
  } else {
    // Reveal everything whose top has reached the lower 90% of the screen, including anything
    // already scrolled past (fast flicks, "#section" jumps), so content can never stay hidden.
    var ticking = false;
    var checkReveal = function () {
      ticking = false;
      var limit = window.innerHeight * 0.92;
      revealEls = revealEls.filter(function (el) {
        if (el.getBoundingClientRect().top < limit) { el.classList.add('is-visible'); return false; }
        return true;
      });
      if (!revealEls.length) {
        window.removeEventListener('scroll', onRevealScroll);
        window.removeEventListener('resize', onRevealScroll);
      }
    };
    // Throttled to one check per 80 ms (about 27 small rect reads; no layout writes)
    var onRevealScroll = function () { if (!ticking) { ticking = true; setTimeout(checkReveal, 80); } };
    window.addEventListener('scroll', onRevealScroll, { passive: true });
    window.addEventListener('resize', onRevealScroll);
    window.addEventListener('load', checkReveal);
    window.addEventListener('beforeprint', showAll);
    checkReveal();
  }

  /* ---------- Stat counters: count up once when visible (final value is already in the HTML) ---------- */
  var counters = Array.prototype.slice.call(document.querySelectorAll('[data-count]'));
  if (counters.length && !reduced && 'IntersectionObserver' in window && window.requestAnimationFrame) {
    var runCounter = function (el) {
      var target = parseInt(el.getAttribute('data-count'), 10) || 0;
      var suffix = el.getAttribute('data-suffix') || '';
      var finalText = el.textContent;
      var t0 = null, dur = 1200;
      var step = function (ts) {
        if (t0 === null) t0 = ts;
        var p = Math.min((ts - t0) / dur, 1);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(target * eased).toLocaleString('en-US') + suffix;
        if (p < 1) window.requestAnimationFrame(step); else el.textContent = finalText;
      };
      window.requestAnimationFrame(step);
    };
    var countObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        countObs.unobserve(entry.target);
        runCounter(entry.target);
      });
    }, { threshold: 0.6 });
    counters.forEach(function (el) { countObs.observe(el); });
  }

  /* ---------- Pagefind site search (loads only when opened) ---------- */
  var box = document.getElementById('site-search');
  var mount = document.getElementById('pf-search');
  var closeBtn = document.getElementById('site-search-close');
  var openers = document.querySelectorAll('[data-search-open]');
  if (box && mount) {
    var started = false, lastOpener = null;
    var fail = function () {
      started = false;
      mount.innerHTML = '<p class="site-search-msg">Search could not be loaded. Please try again later.</p>';
    };
    var start = function () {
      if (started) return;
      started = true;
      var css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = '/pagefind/pagefind-ui.css';
      document.head.appendChild(css);
      var js = document.createElement('script');
      js.src = '/pagefind/pagefind-ui.js';
      js.onload = function () {
        try {
          mount.innerHTML = '';
          new window.PagefindUI({
            element: '#pf-search', showImages: false, showSubResults: true, resetStyles: false,
            autofocus: true, pageSize: 8, excerptLength: 20,
            translations: { placeholder: 'Search notes, tools & guides…' }
          });
        } catch (e) { fail(); }
      };
      js.onerror = fail;
      document.head.appendChild(js);
    };
    var open = function (opener) {
      lastOpener = opener || document.activeElement;
      box.hidden = false; box.classList.add('is-open'); document.body.classList.add('site-search-lock');
      start();
      setTimeout(function () { var inp = mount.querySelector('input'); if (inp) inp.focus(); }, 50);
    };
    var close = function () {
      box.classList.remove('is-open'); box.hidden = true; document.body.classList.remove('site-search-lock');
      if (lastOpener && lastOpener.focus) lastOpener.focus();
    };
    Array.prototype.forEach.call(openers, function (btn) {
      btn.addEventListener('click', function () { open(btn); });
    });
    if (closeBtn) closeBtn.addEventListener('click', close);
    box.addEventListener('click', function (e) { if (e.target === box) close(); });
    document.addEventListener('keydown', function (e) {
      var t = e.target || {}, typing = /INPUT|TEXTAREA|SELECT/.test(t.tagName || '') || t.isContentEditable;
      if (e.key === 'Escape' && box.classList.contains('is-open')) { close(); }
      else if (!box.classList.contains('is-open') &&
               ((e.key === '/' && !typing && !e.ctrlKey && !e.metaKey) ||
                ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k'))) {
        e.preventDefault(); open(document.activeElement);
      }
    });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a[data-wa-loc]') : null;
    if (a && typeof window.gtag === 'function') {
      window.gtag('event', 'whatsapp_channel_click', { link_location: a.getAttribute('data-wa-loc') });
    }
  });
})();
