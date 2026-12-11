/* Shared behaviour for blog posts (Dec 2026), paired with css/blog-article.css.
   - builds the "On this page" list (rail on desktop, collapsible box on phones) from the section headings
   - highlights the section being read
   - reading progress bar (only if the page has none of its own)
   - gentle reveal of headings, cards and tables as they scroll into view (never ads)
   Ads: this file never creates, moves or animates ad units. */
(function () {
  'use strict';
  var body = document.querySelector('.art-body');
  if (!body) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var isAd = function (el) {
    return !!(el.closest('ins, .art-ad, [class*="ad-"], [id*="google_ads"]') || el.querySelector('ins.adsbygoogle, iframe'));
  };
  var visible = function (el) { return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length); };

  /* ---------- On this page ---------- */
  function headings() {
    var out = [];
    body.querySelectorAll('section[id] > h2, h2[id]').forEach(function (h) {
      if (!visible(h) || h.closest('.art-toc, details, aside')) return;
      var id = h.id || (h.parentElement && h.parentElement.id);
      var text = (h.textContent || '').replace(/\s+/g, ' ').trim();
      if (!id || !text || out.some(function (x) { return x.id === id; })) return;
      out.push({ id: id, text: text.length > 70 ? text.slice(0, 67) + '…' : text, el: h });
    });
    return out;
  }
  function listHTML(items) {
    return '<ol>' + items.map(function (it) {
      return '<li><a href="#' + encodeURIComponent(it.id) + '" data-id="' + it.id.replace(/"/g, '') + '"></a></li>';
    }).join('') + '</ol>';
  }
  function fill(nav, items) {
    nav.innerHTML = '<p class="art-toc-title">On this page</p>' + listHTML(items);
    nav.querySelectorAll('a').forEach(function (a, i) { a.textContent = items[i].text; });
  }
  var railNav = document.querySelector('.art-rail .art-toc');
  var mobileBox = null;
  var hasOwnToc = !!body.querySelector('nav.toc, [aria-label*="ontents"], .toc');
  if (!hasOwnToc) {
    /* a block with 5+ in-page links before the first heading also counts as a contents list */
    var first = body.querySelector('section[id] > h2, h2[id]');
    body.querySelectorAll('nav, div, ul, ol').forEach(function (b) {
      if (hasOwnToc || !first || !(b.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING)) return;
      if (b.querySelectorAll('a[href^="#"]').length >= 5) hasOwnToc = true;
    });
  }
  var items = [];
  function build() {
    items = headings();
    if (items.length < 3) { if (railNav) railNav.hidden = true; return; }
    if (railNav) { railNav.hidden = false; fill(railNav, items); }
    if (!hasOwnToc) {
      if (!mobileBox) {
        mobileBox = document.createElement('details');
        mobileBox.className = 'art-toc-m';
        mobileBox.innerHTML = '<summary>On this page</summary><nav class="art-toc" aria-label="On this page"></nav>';
        var anchor = body.querySelector('section[id], h2[id]');
        var at = anchor && anchor.tagName === 'H2' && anchor.parentElement !== body ? anchor.parentElement : anchor;
        body.insertBefore(mobileBox, at && at.parentElement === body ? at : body.firstChild);
        mobileBox.addEventListener('click', function (e) { if (e.target.closest('a')) mobileBox.open = false; });
      }
      fill(mobileBox.querySelector('nav'), items);
    }
    spy();
  }

  /* highlight the section being read */
  var ticking = false;
  function spy() {
    if (!railNav || !items.length) return;
    var y = (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--art-head'), 10) || 84) + 24;
    var current = items[0].id;
    for (var i = 0; i < items.length; i++) {
      if (items[i].el.getBoundingClientRect().top - y <= 0) current = items[i].id; else break;
    }
    railNav.querySelectorAll('a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('data-id') === current); });
  }

  /* ---------- Reading progress ---------- */
  var bar = null;
  if (!document.querySelector('#rp, #readingProgressBar, .reading-progress-bar, .art-progress')) {
    var wrap = document.createElement('div');
    wrap.className = 'art-progress'; wrap.setAttribute('aria-hidden', 'true');
    wrap.innerHTML = '<span></span>';
    document.body.appendChild(wrap);
    bar = wrap.firstChild;
  }
  function progress() {
    if (!bar) return;
    var r = body.getBoundingClientRect();
    var total = r.height - window.innerHeight * 0.6;
    var done = Math.min(1, Math.max(0, -r.top / (total > 0 ? total : 1)));
    bar.style.width = (done * 100).toFixed(1) + '%';
  }

  window.addEventListener('scroll', function () {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () { ticking = false; spy(); progress(); });
  }, { passive: true });

  /* language switches and tabs can hide or show sections: rebuild the list after a click */
  var t = null;
  body.addEventListener('click', function (e) {
    if (!e.target.closest('button')) return;
    clearTimeout(t); t = setTimeout(build, 120);
  });

  build(); progress();

  /* ---------- Reveal on scroll (never ads, never above the fold) ---------- */
  if (reduce || !('IntersectionObserver' in window)) return;
  document.documentElement.classList.add('art-js');
  var sel = ':is(section, article) > h2, .cls, .tw, details:not(.art-toc-m), figure, .rail-item, .bd, .figbox';
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  body.querySelectorAll(sel).forEach(function (el) {
    if (isAd(el)) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return; /* already on screen: leave as is */
    el.classList.add('art-reveal');
    io.observe(el);
  });
})();
