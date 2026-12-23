'use strict';

/* ============================================================
   Hira Science Academy: calculator-ui.js (shared tool helpers for the redesigned pages;
   copy of the 2026 tools-common.js with the site header and icon cards. Old pages keep tools-common.js.)
   Backward compatible: every function the old pages use keeps its name
   and arguments. New pages add <body class="tu-page"> and load
   assets/tools-ui.css. Fixes in this version:
   - parseNum no longer turns blank text, "0x10" or "Infinity" into numbers
   - formatNumber never prints "-0"
   - safeEval handles 1e5, 2.5E3, -2^2, 2^-3, 2pi and tan(90) correctly
   - bindEnterKey no longer fires twice when a button has focus
   - isInt added (the test file already called it)
   - legacy JS layout is skipped on new pages (they use pure CSS)
   ============================================================ */

const ToolsCommon = (function () {

  const NUM_RE = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
  /* Single $ is NOT a maths delimiter by default, because pages show money such as $1,000 and $647.01.
     A page that really needs $...$ sets window.TOOLS_MATH_DOLLAR = true before this script. */
  function mathDelims() {
    const d = [
      { left: '$$', right: '$$', display: true },
      { left: '\\[', right: '\\]', display: true },
      { left: '\\(', right: '\\)', display: false }
    ];
    if (typeof window !== 'undefined' && window.TOOLS_MATH_DOLLAR) d.push({ left: '$', right: '$', display: false });
    return d;
  }

  /* ---------- Numbers ---------- */
  function formatNumber(value, decimals = 6) {
    if (typeof value !== 'number' || !isFinite(value)) return '—';
    if (Number.isInteger(value)) {
      if (Math.abs(value) >= 1e21) return value.toExponential(6);
      return value.toLocaleString('en-US', { maximumFractionDigits: 0 });
    }
    const rounded = parseFloat(value.toFixed(decimals));
    if (rounded === 0) return '0';
    if (Math.abs(rounded) < 1e-4 || Math.abs(rounded) >= 1e12) return rounded.toExponential(6);
    return rounded.toLocaleString('en-US', { maximumFractionDigits: decimals, minimumFractionDigits: 0 });
  }

  function parseNum(raw) {
    if (raw === null || raw === undefined) return NaN;
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
    const s = String(raw).trim().replace(/[−–]/g, '-').replace(/,/g, '');
    if (s === '' || !NUM_RE.test(s)) return NaN;
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  function isInt(value) { return Number.isInteger(value); }

  function gcd(a, b) {
    a = Math.abs(a); b = Math.abs(b);
    while (b) { [a, b] = [b, a % b]; }
    return a;
  }
  function lcm(a, b) {
    if (a === 0 || b === 0) return 0;
    return Math.abs(a / gcd(a, b) * b);
  }
  function round(value, decimals) {
    const f = Math.pow(10, decimals);
    return Math.round((value + Number.EPSILON) * f) / f;
  }

  /* ---------- Errors ---------- */
  let errSeq = 0;
  function showError(inputEl, message) {
    inputEl.classList.add('is-invalid');
    inputEl.setAttribute('aria-invalid', 'true');
    const host = inputEl.closest('.tu-field') || inputEl.parentElement;
    let errEl = host.querySelector('.calc-error');
    if (!errEl) {
      errEl = document.createElement('p');
      errEl.className = 'calc-error tu-error';
      errEl.id = 'tu-err-' + (++errSeq);
      errEl.setAttribute('role', 'alert');
      host.appendChild(errEl);
    }
    inputEl.setAttribute('aria-describedby', errEl.id);
    errEl.textContent = message;
    errEl.classList.add('is-visible');
    // The inputs are invalid now, so an older result would be out of date: clear it.
    const rp = document.getElementById('result-panel');
    if (rp && rp.classList.contains('tu-result') && rp.innerHTML !== '') { rp.innerHTML = ''; rp.classList.remove('is-visible'); }
  }

  function clearAllErrors(container) {
    container.querySelectorAll('.is-invalid').forEach(el => {
      el.classList.remove('is-invalid');
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-describedby');
    });
    container.querySelectorAll('.calc-error').forEach(el => {
      el.textContent = '';
      el.classList.remove('is-visible');
    });
  }

  /* ---------- Maths rendering (KaTeX, or MathJax on pages that still use it) ---------- */
  /* In maths mode % starts a comment, so a bare % (for example from a value such as "85%") is escaped as well.
     A comma is punctuation and adds a gap, so "1,647.01" would look like "1, 647.01".
     Inside \( ... \) and \[ ... \] write thousands separators as {,} first. */
  function fixMathCommas(el) {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const list = []; let n;
    while ((n = w.nextNode())) { if (n.nodeValue.indexOf('\\(') !== -1 || n.nodeValue.indexOf('\\[') !== -1) list.push(n); }
    list.forEach(function (t) {
      t.nodeValue = t.nodeValue.replace(/\\\((.*?)\\\)|\\\[(.*?)\\\]/gs, function (m) { return m.replace(/(\d),(?=\d{3}(?!\d))/g, '$1{,}').replace(/(^|[^\\])%/g, '$1\\%'); });
    });
  }

  function typeset(el) {
    el = el || document.body;
    try {
      fixMathCommas(el);
      if (typeof window.renderMathInElement === 'function') {
        window.renderMathInElement(el, { delimiters: mathDelims(), throwOnError: false });
        return true;
      }
      if (window.MathJax && window.MathJax.startup && window.MathJax.startup.promise) {
        window.MathJax.startup.promise.then(() => window.MathJax.typesetPromise([el])).catch(() => {});
        return true;
      }
      if (window.MathJax && window.MathJax.typesetPromise) {
        window.MathJax.typesetPromise([el]).catch(() => {});
        return true;
      }
    } catch (_) { /* rendering is cosmetic */ }
    return false;
  }

  /* ---------- Results ---------- */
  /* Brings the result into view only when its top is not already visible,
     so on desktop (inputs and result side by side) the page does not move. */
  function revealResult(el) {
    if (!el) return;
    const mq = (q) => !!(window.matchMedia && window.matchMedia(q).matches);
    const coarse = mq('(pointer: coarse)');
    const reduce = mq('(prefers-reduced-motion: reduce)');
    const ae = document.activeElement;
    if (coarse && ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) ae.blur();
    const run = (behavior) => {
      const vv = window.visualViewport;
      const vh = vv ? vv.height : window.innerHeight;
      const nav = document.querySelector('.site-header') || document.querySelector('nav[aria-label="Main navigation"]');
      const stickyH = nav && getComputedStyle(nav).position === 'sticky' ? nav.offsetHeight : 0;
      const r = el.getBoundingClientRect();
      // side-by-side layout (1024px+): the result is already in view; single column: bring its top near the top of the screen
      const limit = window.innerWidth >= 1024 ? 0.6 : 0.2;
      if (r.top >= stickyH && r.top < vh * limit) return;
      window.scrollBy({ top: r.top - stickyH - 12, left: 0, behavior: reduce ? 'auto' : behavior });
    };
    requestAnimationFrame(() => {
      run('smooth');
      if (coarse) setTimeout(() => run('auto'), 350);
    });
  }

  function showResult(panel, html, opts) {
    panel.innerHTML = html;
    panel.classList.add('is-visible');
    panel.setAttribute('aria-live', 'polite');
    typeset(panel);
    if (!opts || opts.reveal !== false) revealResult(panel);
  }
  function hideResult(panel) {
    panel.classList.remove('is-visible');
    panel.innerHTML = '';
  }

  /* ---------- Clipboard ---------- */
  async function copyToClipboard(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0'; ta.style.top = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (_) { /* ignore */ }
      document.body.removeChild(ta);
    }
    if (!btn) return;
    const original = btn.textContent;
    btn.classList.add('is-copied');
    btn.textContent = '✓ Copied';
    setTimeout(() => { btn.classList.remove('is-copied'); btn.textContent = original; }, 1800);
  }

  /* One event per tool, named after the page: vat-calculator.html sends "tool_vat_calculator".
     Sent once per page visit, on the first real result (not on errors, uploads or resets), so its
     count in GA4 is the number of visits in which that tool was used. */
  const RESULT_ACTION = /^(calculate(_.*)?|package_no_recharge_needed|convert_.*|create_pdf|image_compress|process_success|.*_success|ocr_done)$/;
  let toolUseSent = false;
  function trackToolUse(action) {
    if (toolUseSent || typeof gtag !== 'function' || !RESULT_ACTION.test(action)) return;
    const page = location.pathname.split('/').pop().replace(/\.html$/, '');
    if (!page) return;
    toolUseSent = true;
    gtag('event', ('tool_' + page.replace(/[^A-Za-z0-9]+/g, '_')).slice(0, 40));
  }

  function trackEvent(calculatorName, action) {
    if (typeof gtag === 'function') {
      gtag('event', action, { event_category: 'calculator', event_label: calculatorName, value: 1 });
      trackToolUse(action);
    }
  }

  function bindEnterKey(container, button) {
    const skip = ['checkbox', 'radio', 'button', 'submit', 'file', 'range', 'color'];
    container.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      const t = e.target;
      if (!t || t.tagName !== 'INPUT' || skip.indexOf((t.type || '').toLowerCase()) !== -1) return;
      e.preventDefault();
      button.click();
    });
  }

  function attachCopyButton(resultPanel, calcName) {
    const observer = new MutationObserver(() => {
      if (resultPanel.classList.contains('is-visible') && !resultPanel.querySelector('.btn-copy')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-copy tu-btn tu-btn--ghost tu-btn--small';
        btn.style.marginTop = '.75rem';
        btn.textContent = 'Copy Result';
        btn.addEventListener('click', () => {
          const val = resultPanel.querySelector('.result-value, .tu-answer-value, .cgpa-big-value, .answer-value, .avg-result-value');
          if (val) {
            copyToClipboard(val.textContent.trim(), btn);
            trackEvent(calcName, 'copy_result');
          }
        });
        resultPanel.appendChild(btn);
      }
    });
    observer.observe(resultPanel, { childList: true, attributes: true, attributeFilter: ['class'] });
  }

  /* ---------- Units ---------- */
  const CONVERSIONS = {
    length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, um: 1e-6, nm: 1e-9, mi: 1609.344, yd: 0.9144, ft: 0.3048, in: 0.0254, nmi: 1852 },
    mass: { kg: 1, g: 0.001, mg: 1e-6, t: 1000, lb: 0.45359237, oz: 0.028349523125, st: 6.35029318, ton_us: 907.18474, ton_uk: 1016.0469088 },
    area: { m2: 1, km2: 1e6, cm2: 1e-4, mm2: 1e-6, ha: 10000, acre: 4046.8564224, ft2: 0.09290304, in2: 0.00064516, yd2: 0.83612736, mi2: 2589988.110336 },
    volume: { L: 1, mL: 0.001, m3: 1000, cm3: 0.001, ft3: 28.316846592, in3: 0.016387064, gal_us: 3.785411784, gal_uk: 4.54609, qt_us: 0.946352946, pt_us: 0.473176473, cup_us: 0.2365882365, floz_us: 0.0295735295625, tbsp: 0.01478676478125, tsp: 0.00492892159375 },
    speed: { mps: 1, kmh: 1000 / 3600, mph: 0.44704, fps: 0.3048, knot: 1852 / 3600 },
    time: { s: 1, min: 60, h: 3600, d: 86400, wk: 604800, mo: 2629746, yr: 31556952 }
  };

  function convertUnit(value, fromUnit, toUnit, category) {
    const table = CONVERSIONS[category];
    if (!table) throw new Error('Unknown category: ' + category);
    if (!(fromUnit in table) || !(toUnit in table)) throw new Error('Unknown unit');
    return value * table[fromUnit] / table[toUnit];
  }

  function convertTemperature(value, from, to) {
    let c;
    switch (from) {
      case 'C': c = value; break;
      case 'F': c = (value - 32) * 5 / 9; break;
      case 'K': c = value - 273.15; break;
      default: throw new Error('Unknown unit');
    }
    switch (to) {
      case 'C': return c;
      case 'F': return c * 9 / 5 + 32;
      case 'K': return c + 273.15;
      default: throw new Error('Unknown unit');
    }
  }

  /* ---------- Safe expression evaluator (no eval) ---------- */
  const FUNCS = {
    sin: (x, d) => trig(Math.sin, x, d),
    cos: (x, d) => trig(Math.cos, x, d),
    tan: (x, d) => {
      const r = d ? x * Math.PI / 180 : x;
      if (Math.abs(Math.cos(r)) < 1e-12) throw new Error('tan is undefined here');
      return clean(Math.tan(r));
    },
    asin: (x, d) => { if (x < -1 || x > 1) throw new Error('asin domain'); return d ? Math.asin(x) * 180 / Math.PI : Math.asin(x); },
    acos: (x, d) => { if (x < -1 || x > 1) throw new Error('acos domain'); return d ? Math.acos(x) * 180 / Math.PI : Math.acos(x); },
    atan: (x, d) => d ? Math.atan(x) * 180 / Math.PI : Math.atan(x),
    log: (x) => { if (x <= 0) throw new Error('log domain'); return Math.log10(x); },
    ln: (x) => { if (x <= 0) throw new Error('ln domain'); return Math.log(x); },
    sqrt: (x) => { if (x < 0) throw new Error('sqrt domain'); return Math.sqrt(x); },
    abs: (x) => Math.abs(x),
    exp: (x) => Math.exp(x)
  };
  function clean(x) { return Math.abs(x) < 1e-12 ? 0 : x; }
  function trig(fn, x, d) { return clean(fn(d ? x * Math.PI / 180 : x)); }

  function safeEval(input, degMode) {
    const src = String(input).replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-')
      .replace(/π/g, 'pi').replace(/\s+/g, '');
    if (!src) throw new Error('Empty expression');
    if (src.length > 500) throw new Error('Expression too long');

    const re = /(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?)|([a-z]+)|([+\-*\/^()])/iy;
    const tokens = [];
    for (let i = 0; i < src.length;) {
      re.lastIndex = i;
      const m = re.exec(src);
      if (!m) throw new Error('Unexpected character: ' + src[i]);
      if (m[1] !== undefined) tokens.push({ t: 'n', v: Number(m[1]) });
      else if (m[2] !== undefined) tokens.push({ t: 'id', v: m[2].toLowerCase() });
      else tokens.push({ t: 'op', v: m[3] });
      i = re.lastIndex;
    }

    let pos = 0;
    const peek = () => tokens[pos];
    const isOp = (v) => { const t = tokens[pos]; return !!t && t.t === 'op' && t.v === v; };

    function expr() {
      let v = term();
      while (isOp('+') || isOp('-')) {
        const op = tokens[pos++].v;
        const r = term();
        v = op === '+' ? v + r : v - r;
      }
      return v;
    }
    function term() {
      let v = unary();
      for (;;) {
        if (isOp('*') || isOp('/')) {
          const op = tokens[pos++].v;
          const r = unary();
          if (op === '*') v *= r;
          else { if (r === 0) throw new Error('Division by zero'); v /= r; }
        } else if (peek() && (peek().t === 'n' || peek().t === 'id' || isOp('('))) {
          v *= unary();                              // implicit multiplication: 2pi, 3(4+1)
        } else break;
      }
      return v;
    }
    function unary() {
      if (isOp('-')) { pos++; return -unary(); }
      if (isOp('+')) { pos++; return unary(); }
      return power();
    }
    function power() {
      const base = primary();
      if (isOp('^')) { pos++; return Math.pow(base, unary()); }
      return base;
    }
    function primary() {
      const t = tokens[pos++];
      if (!t) throw new Error('Unexpected end');
      if (t.t === 'n') return t.v;
      if (t.t === 'op' && t.v === '(') {
        const v = expr();
        if (!isOp(')')) throw new Error('Missing )');
        pos++;
        return v;
      }
      if (t.t === 'id') {
        if (t.v === 'pi') return Math.PI;
        if (t.v === 'e') return Math.E;
        const fn = FUNCS[t.v];
        if (!fn) throw new Error('Unknown function: ' + t.v);
        let arg;
        if (isOp('(')) {
          pos++;
          arg = expr();
          if (!isOp(')')) throw new Error('Missing )');
          pos++;
        } else arg = unary();
        return fn(arg, !!degMode);
      }
      throw new Error('Unexpected token: ' + t.v);
    }

    const result = expr();
    if (pos < tokens.length) throw new Error('Unexpected token: ' + tokens[pos].v);
    if (!Number.isFinite(result)) throw new Error('Math error');
    return result;
  }

  /* ---------- Page helpers (run only on pages that opt in with body.tu-page) ---------- */
  function initAds() {
    /* adsbygoogle.push({}) fills the NEXT unprocessed <ins class="adsbygoogle"> in page order, not a chosen one.
       So units that must not load now (placeholder slot, or hidden at this screen size, e.g. the narrow/wide
       side-rail pair) are first taken out of the queue by swapping their class; then one push per unit left. */
    const take = [];
    document.querySelectorAll('ins.adsbygoogle').forEach(function (ins) {
      if (ins.getAttribute('data-tu-ad-init') || ins.getAttribute('data-adsbygoogle-status')) return;
      ins.setAttribute('data-tu-ad-init', '1');
      const slot = ins.getAttribute('data-ad-slot') || '';
      if (!/^\d{6,}$/.test(slot) || ins.offsetWidth === 0) {
        ins.classList.remove('adsbygoogle');
        ins.classList.add('adsbygoogle-off');
        return;
      }
      take.push(ins);
    });
    take.forEach(function () {
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) { /* blocked */ }
    });
  }

  function renderRelated() {
    const reg = window.TOOLS_REGISTRY;
    if (!reg) return;
    document.querySelectorAll('[data-tu-related]').forEach(function (host) {
      const slug = host.getAttribute('data-tu-related');
      const limit = Number(host.getAttribute('data-limit')) || 6;
      const self = reg.tools.find(t => t.slug === slug);
      if (!self) return;
      const bySlug = (s) => reg.tools.find(t => t.slug === s);
      let list = ((reg.related && reg.related[slug]) || []).map(bySlug).filter(Boolean);
      reg.tools.forEach(t => { if (t.slug !== slug && t.cat === self.cat && list.indexOf(t) === -1) list.push(t); });
      list = list.slice(0, limit);
      const ul = document.createElement('ul');
      ul.className = 'tu-related';
      list.forEach(function (t) {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = t.url;
        const ic = (reg.icons && reg.icons[t.icon]) ? '<span class="ti" aria-hidden="true"><svg viewBox="0 0 24 24">' + reg.icons[t.icon] + '</svg></span>' : '';
        const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        a.innerHTML = ic + '<span>' + esc(t.title) + '<small>' + esc(t.desc) + '</small></span>';
        li.appendChild(a);
        ul.appendChild(li);
      });
      host.textContent = '';
      host.appendChild(ul);
    });
  }

  function initChrome() {
    const btn = document.getElementById('mobile-menu-button');
    const menu = document.getElementById('mobile-menu');
    if (btn && menu && !btn.getAttribute('data-tu-bound')) {
      btn.setAttribute('data-tu-bound', '1');
      btn.addEventListener('click', function () {
        const open = menu.classList.toggle('hidden') === false;
        btn.setAttribute('aria-expanded', String(open));
        const o = document.getElementById('menu-icon-open'), c = document.getElementById('menu-icon-close');
        if (o) o.classList.toggle('hidden');
        if (c) c.classList.toggle('hidden');
      });
    }
    const top = document.getElementById('backToTop');
    if (top && !top.getAttribute('data-tu-bound')) {
      top.setAttribute('data-tu-bound', '1');
      window.addEventListener('scroll', function () { top.classList.toggle('show', window.pageYOffset > 400); }, { passive: true });
      top.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
    }
  }

  /* old pages and tool scripts still call renderMathSafe(el) */
  if (typeof window !== 'undefined' && !window.renderMathSafe) window.renderMathSafe = typeset;

  return {
    formatNumber, parseNum, isInt, showError, clearAllErrors, showResult, hideResult, revealResult, typeset,
    copyToClipboard, gcd, lcm, round, trackEvent, trackToolUse, bindEnterKey, attachCopyButton,
    convertUnit, convertTemperature, CONVERSIONS, safeEval, initAds, renderRelated, initChrome
  };
})();

/* ============================================================
   New pages (body.tu-page): shared chrome, related tools, ads, maths.
   Old pages (no tu-page class) keep their inline code and the legacy
   two-column JavaScript layout below.
   ============================================================ */
(function () {
  function isNewPage() { return document.body && document.body.classList.contains('tu-page'); }

  function start() {
    if (!isNewPage()) return;
    ToolsCommon.initChrome();
    ToolsCommon.renderRelated();
    // KaTeX is loaded with defer: render now, and once more after everything has loaded if it was not ready
    if (!ToolsCommon.typeset(document.body)) {
      window.addEventListener('load', function () { ToolsCommon.typeset(document.body); });
    }
    ToolsCommon.initAds();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  /* ---- Legacy layout for old pages only ---- */
  function buildCalcLayout() {
    if (document.querySelector('.tu-app')) return;
    var result = document.getElementById('result-panel');
    if (!result || result.closest('.calc-layout')) return;
    var main = result.parentElement;
    if (!main || main.tagName !== 'MAIN') return;
    if (document.getElementById('dropzone') || document.querySelector('.dropzone')) return;

    var inputs = result.previousElementSibling;
    while (inputs && inputs.tagName !== 'SECTION') inputs = inputs.previousElementSibling;
    if (!inputs) return;

    var between = [];
    for (var p = inputs.nextElementSibling; p && p !== result; p = p.nextElementSibling) between.push(p);

    function isAd(el) { return el.classList.contains('ad-slot') || !!el.querySelector('ins.adsbygoogle'); }
    var follow = [], ad = null;
    for (var n = result.nextElementSibling; n && n.tagName !== 'ARTICLE'; n = n.nextElementSibling) {
      if (isAd(n)) { ad = n; break; }
      follow.push(n);
    }

    var layout = document.createElement('div');
    layout.className = 'calc-layout';
    var mainCol = document.createElement('div');
    mainCol.className = 'calc-main';
    var side = document.createElement('div');
    side.className = 'calc-side';
    layout.appendChild(mainCol);
    layout.appendChild(side);
    main.insertBefore(layout, inputs);

    mainCol.appendChild(inputs);
    between.forEach(function (el) { mainCol.appendChild(el); });

    side.appendChild(result);
    var empty = document.createElement('div');
    empty.className = 'result-empty';
    empty.setAttribute('aria-hidden', 'true');
    empty.innerHTML = '<p><strong>Your result appears here.</strong></p><p>Fill in the fields and press the calculate button.</p>';
    side.appendChild(empty);

    follow.forEach(function (el) {
      (el.id === 'answer-live' ? side : mainCol).appendChild(el);
    });

    if (ad) {
      var adCol = document.createElement('div');
      adCol.className = 'calc-ad';
      adCol.appendChild(ad);
      layout.appendChild(adCol);
      layout.classList.add('has-ad');
    }

    main.classList.add('calc-wide');
    var article = main.querySelector(':scope > article');
    if (article) article.classList.add('calc-narrow');
    var header = document.querySelector('header');
    var crumb = header && header.nextElementSibling;
    if (crumb && crumb.querySelector('nav[aria-label="Breadcrumb"]')) crumb.classList.add('calc-wide');
  }

  function run() { try { buildCalcLayout(); } catch (e) { /* layout is an enhancement; never break the calculator */ } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
