/* savings-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    if (typeof ToolsCommon === 'undefined') { return; }
    const CALC_NAME = 'savings-calculator';

  const { trackEvent, parseNum, showError, clearAllErrors, showResult, hideResult, bindEnterKey } = ToolsCommon;
  const $ = (id) => document.getElementById(id);
  const section = $('tool-card'), resultPanel = $('result-panel'), answerLive = $('answer-live'),
        siteNav = document.querySelector('.site-header'), calcBtn = $('calc-btn'), resetBtn = $('reset-btn'), currencyEl = $('currency');
  let ok = true;

  function round2(n) { return Math.round(n * 100) / 100; }
  function fmt(n, d) { d = d === undefined ? 2 : d; return n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function money(n) { let r = round2(n); if (r === 0) r = 0; return (r < 0 ? '\u2212' : '') + currencyEl.value + fmt(Math.abs(r)); }
  function pct(n, d) { d = d === undefined ? 2 : d; const f = Math.pow(10, d); let r = Math.round(n * f) / f; if (r === 0) r = 0; return (r < 0 ? '\u2212' : '') + Math.abs(r).toFixed(d) + '%'; }
  function yearsMonths(m) { const y = Math.floor(m / 12), r = m % 12; const a = []; if (y) a.push(y + (y === 1 ? ' year' : ' years')); if (r || !y) a.push(r + (r === 1 ? ' month' : ' months')); return a.join(' '); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* Reads one numeric field; shows an error under the field and flags the whole form as not ok. */
  function num(id, label, o) {
    o = o || {};
    const el = $(id), raw = el.value.trim();
    if (raw === '') {
      if (o.optional) return o.def === undefined ? 0 : o.def;
      showError(el, 'Enter ' + label + '.'); ok = false; return null;
    }
    if (/^\d+,\d{1,2}$/.test(raw)) { showError(el, 'Use a full stop as the decimal separator, for example 1.5.'); ok = false; return null; }
    const v = parseNum(raw);
    if (!Number.isFinite(v)) { showError(el, 'Enter a valid number, for example 1500 or 2.5.'); ok = false; return null; }
    const min = o.min === undefined ? 0 : o.min, max = o.max === undefined ? 1e12 : o.max;
    if (o.gt ? v <= min : v < min) { showError(el, cap(label) + ' must be ' + (o.gt ? 'greater than ' : 'zero or more') + (o.gt ? fmt(min, 0) : '') + '.'); ok = false; return null; }
    if (v > max) { showError(el, cap(label) + ' must not be more than ' + fmt(max, 0) + '.'); ok = false; return null; }
    return v;
  }

  function answerBox(title, valueText, copyText, sub, tone) {
    return '<div class="answer-box"><div class="answer-head"><p class="answer-title">' + title + '</p>' +
      '<button type="button" class="copy-answer-btn" data-copy="' + copyText + '" title="Copy only the final answer">Copy answer</button></div>' +
      '<p class="answer-value' + (tone ? ' is-' + tone : '') + '">' + valueText + '</p>' + (sub ? '<p class="answer-sub">' + sub + '</p>' : '') + '</div>';
  }
  function summary(items) {
    return '<div class="fin-summary">' + items.map(function (it) {
      return '<div class="fin-unit"><div class="fin-unit-value">' + it[1] + '</div><div class="fin-unit-label">' + it[0] + '</div></div>';
    }).join('') + '</div>';
  }
  function splitBar(aLabel, a, bLabel, b) {
    const t = a + b; if (!(t > 0)) return '';
    const pa = Math.max(0, Math.min(100, a / t * 100));
    return '<div class="split-bar" role="img" aria-label="' + aLabel + ' ' + pa.toFixed(1) + ' percent, ' + bLabel + ' ' + (100 - pa).toFixed(1) + ' percent">' +
      '<i style="width:' + pa.toFixed(2) + '%;background:#0284c7"></i><i style="width:' + (100 - pa).toFixed(2) + '%;background:#10b981"></i></div>' +
      '<div class="split-legend"><span><b style="background:#0284c7"></b>' + aLabel + ' ' + pa.toFixed(1) + '%</span><span><b style="background:#10b981"></b>' + bLabel + ' ' + (100 - pa).toFixed(1) + '%</span></div>';
  }
  function table(caption, heads, rows) {
    return '<div class="fin-table-wrap"><table class="fin-table"><caption>' + caption + '</caption><thead><tr>' +
      heads.map(function (h) { return '<th scope="col">' + h + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr><th scope="row">' + r[0] + '</th>' + r.slice(1).map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') +
      '</tbody></table></div>';
  }
  function details(title, inner, open) {
    return '<details class="steps-details"' + (open ? ' open' : '') + '><summary><span>' + title + '</span><span class="toggle-hint"></span></summary><div class="inner">' + inner + '</div></details>';
  }
  function context(lines) {
    return '<div class="fin-context"><p class="fin-context-title">What this result means</p>' + lines.map(function (l) { return '<p>\uD83D\uDD39 ' + l + '</p>'; }).join('') + '</div>';
  }

  const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function revealResult() {
    const box = resultPanel.querySelector('.answer-box');
    if (!box) return;
    const ae = document.activeElement;
    if (coarsePointer && ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) ae.blur();
    const run = function (behavior) {
      const vv = window.visualViewport, vh = vv ? vv.height : window.innerHeight;
      const stickyH = (siteNav && getComputedStyle(siteNav).position === 'sticky') ? siteNav.offsetHeight : 0;
      const r = box.getBoundingClientRect();
      if (r.top >= stickyH + 8 && r.bottom <= vh - 80) return;
      window.scrollBy({ top: r.top - (stickyH + 12), left: 0, behavior: reduceMotion ? 'auto' : behavior });
    };
    requestAnimationFrame(function () { run('smooth'); if (coarsePointer) setTimeout(function () { run('auto'); }, 350); });
  }
  function announce(text) { answerLive.textContent = ''; setTimeout(function () { answerLive.textContent = text; }, 60); }
  function publish(html, spoken) {
    showResult(resultPanel, html);
    trackEvent(CALC_NAME, 'calculate');
    announce(spoken);
    revealResult();
  }
  function fail(id, msg) { showError($(id), msg); ok = false; }

  resultPanel.addEventListener('click', function (e) {
    const btn = e.target.closest ? e.target.closest('.copy-answer-btn') : null;
    if (!btn) return;
    const text = btn.dataset.copy || '';
    const done = function () {
      btn.textContent = 'Copied \u2713'; btn.classList.add('copied'); announce('Answer copied'); trackEvent(CALC_NAME, 'copy_answer');
      setTimeout(function () { btn.textContent = 'Copy answer'; btn.classList.remove('copied'); }, 1800);
    };
    const fallback = function () {
      const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0'; ta.style.top = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (err) {}
      document.body.removeChild(ta);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  });

  calcBtn.addEventListener('click', function () { clearAllErrors(section); ok = true; calculate(); if (!ok) { trackEvent(CALC_NAME, 'invalid_input'); } });
  bindEnterKey(section, calcBtn);

  resetBtn.addEventListener('click', function () {
    section.querySelectorAll('input[type="text"]').forEach(function (el) { el.value = el.defaultValue; });
    section.querySelectorAll('select').forEach(function (el) { el.selectedIndex = Math.max(0, Array.prototype.findIndex.call(el.options, function (o) { return o.defaultSelected; })); });
    clearAllErrors(section); hideResult(resultPanel); answerLive.textContent = '';
    trackEvent(CALC_NAME, 'reset');
  });

  document.querySelectorAll('.quick-chip[data-fill]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      const data = JSON.parse(chip.getAttribute('data-fill'));
      if (typeof onChipFill === 'function') onChipFill(data);
      Object.keys(data).forEach(function (k) { const el = $(k); if (el) el.value = data[k]; });
      clearAllErrors(section); ok = true; calculate();
      trackEvent(CALC_NAME, 'example_' + (chip.getAttribute('data-name') || 'chip'));
    });
  });

  const mbtn = (document.getElementById('mobile-menu-button') || document.createElement('div')), menu = (document.getElementById('mobile-menu') || document.createElement('div')), io = (document.getElementById('menu-icon-open') || document.createElement('div')), ic = (document.getElementById('menu-icon-close') || document.createElement('div'));
  if (mbtn && menu) mbtn.addEventListener('click', function () {
    const open = menu.classList.toggle('hidden') === false;
    mbtn.setAttribute('aria-expanded', String(open)); io.classList.toggle('hidden'); ic.classList.toggle('hidden');
  });
  const btt = (document.getElementById('backToTop') || document.createElement('div'));
  window.addEventListener('scroll', function () { btt.classList.toggle('show', window.pageYOffset > 400); }, { passive: true });
  btt.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });


  function calculate() {
    const P = num('opening', 'the opening balance');
    const D = num('deposit', 'the monthly deposit');
    const R = num('rate', 'the annual interest rate', { max: 100 });
    const T = num('years', 'the savings period', { gt: true, max: 100 });
    const G = num('goal', 'the savings goal', { optional: true, def: 0 });
    if (!ok) return;
    const m = Math.round(T * 12);
    if (m < 1) { fail('years', 'The savings period must be at least one month (0.05 years or more).'); return; }
    if (P === 0 && D === 0) { fail('deposit', 'Enter an opening balance or a monthly deposit above zero.'); return; }
    const i = R / 1200;
    const growth = i === 0 ? m : (Math.pow(1 + i, m) - 1) / i;
    const fv = P * Math.pow(1 + i, m) + D * growth;
    if (!Number.isFinite(fv)) { fail('opening', 'These values are too large to calculate. Try smaller numbers.'); return; }
    const contributed = P + D * m, interest = fv - contributed;

    /* month-by-month walk for the yearly table and the time-to-goal estimate (deposits at the end of each month) */
    const rows = []; let bal = P, reach = (G > 0 && P >= G) ? 0 : null;
    for (let k = 1; k <= 1200; k++) {
      bal = bal * (1 + i) + D;
      if (reach === null && G > 0 && bal >= G) reach = k;
      if (k <= m && (k % 12 === 0 || k === m)) {
        const dep = P + D * k;
        rows.push([k % 12 === 0 ? 'Year ' + (k / 12) : 'Month ' + k + ' (end)', money(dep), money(bal - dep), money(bal)]);
      }
      if (k >= m && (G <= 0 || reach !== null)) break;
    }

    const lines = [
      'Saving ' + money(D) + ' a month for ' + yearsMonths(m) + ' at ' + R + '% could build <strong>' + money(fv) + '</strong>. You contribute ' + money(contributed) + ' and interest adds <strong>' + money(interest) + '</strong>.',
      'The opening balance alone would grow to ' + money(P * Math.pow(1 + i, m)) + ', and the monthly deposits to ' + money(D * growth) + '.'
    ];
    if (G > 0) {
      const needD = (G - P * Math.pow(1 + i, m)) / growth;
      if (fv >= G) lines.push('<strong>Goal reached:</strong> the projected balance is ' + money(fv - G) + ' above your goal of ' + money(G) + '.' + (needD <= 0 ? ' Your opening balance alone is projected to reach it.' : ' The smallest monthly deposit that still reaches it is about ' + money(needD) + '.'));
      else lines.push('<strong>Short of the goal</strong> by ' + money(G - fv) + '. To reach ' + money(G) + ' within ' + yearsMonths(m) + ' you would need about <strong>' + money(needD) + '</strong> per month instead of ' + money(D) + '.');
      lines.push(reach === null ? 'At this deposit the goal is not reached within 100 years.' : (reach === 0 ? 'Your opening balance already meets the goal.' : 'At the current deposit the balance first reaches the goal after ' + yearsMonths(reach) + '.'));
    }
    lines.push('Starting with a single lump sum instead? Try the <a class="cluster-link" href="compound-interest-calculator.html">compound interest calculator</a>. Not sure how much you can afford to save? Check the <a class="cluster-link" href="monthly-budget-calculator.html">monthly budget calculator</a>.');

    const html = answerBox('Estimated savings balance', money(fv), 'Savings balance: ' + money(fv) + ' (deposits ' + money(contributed) + ', interest ' + money(interest) + ')',
        'after ' + yearsMonths(m) + ' of ' + money(D) + ' monthly deposits') +
      summary([['Your deposits (incl. opening)', money(contributed)], ['Estimated interest', money(interest)], ['Monthly deposits made', m.toLocaleString('en-US')],
               ['Savings period', yearsMonths(m)], ['Interest share of balance', pct(fv > 0 ? interest / fv * 100 : 0, 1)], ['Monthly rate used', (R / 12).toFixed(4) + '%']]) +
      splitBar('Your deposits', contributed, 'Interest', Math.max(interest, 0)) +
      details('Year-by-year savings table', table('Balance at the end of each year', ['Year', 'Deposits in total', 'Interest in total', 'Balance'], rows), true) +
      context(lines);
    publish(html, 'Estimated savings balance ' + money(fv) + ' after ' + yearsMonths(m) + '.');
  }

  })();
