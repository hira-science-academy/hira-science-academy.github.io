'use strict';

/* loan-repayment-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/loan-repayment-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        if (typeof ToolsCommon === 'undefined') { return; }
    const CALC_NAME = 'loan-repayment-calculator';

  const { trackEvent, parseNum, showError, clearAllErrors, showResult, hideResult, bindEnterKey } = ToolsCommon;
  const $ = (id) => document.getElementById(id);
  const section = $('tool-card'), resultPanel = $('result-panel'), answerLive = $('answer-live'),
        calcBtn = $('calc-btn'), resetBtn = $('reset-btn'), currencyEl = $('currency');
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
  function announce(text) { answerLive.textContent = ''; setTimeout(function () { answerLive.textContent = text; }, 60); }
  function publish(html, spoken) {
    showResult(resultPanel, html);
    trackEvent(CALC_NAME, 'calculate');
    announce(spoken);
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

  

  /* Month-by-month walk. Runs at most n months because extra payments can only shorten the loan. */
  function amortize(P, i, pay, extra, n) {
    let bal = P, k = 0, totI = 0, yI = 0, yP = 0; const rows = [];
    while (bal > 0.005 && k < n) {
      const interest = bal * i; let p = pay + extra; if (p > bal + interest) p = bal + interest;
      const princ = p - interest; bal -= princ; totI += interest; k++; yI += interest; yP += princ;
      if (k % 12 === 0) { rows.push(['Year ' + (k / 12), money(yP), money(yI), money(Math.max(bal, 0))]); yI = 0; yP = 0; }
    }
    if (k % 12 !== 0) rows.push(['Year ' + Math.ceil(k / 12) + ' (to month ' + k + ')', money(yP), money(yI), money(Math.max(bal, 0))]);
    return { months: k, interest: totI, rows: rows };
  }
  function payment(P, i, n) { return i === 0 ? P / n : P * i / (1 - Math.pow(1 + i, -n)); }

  function calculate() {
    const P = num('amount', 'the loan amount', { gt: true });
    const R = num('rate', 'the annual interest rate', { max: 100 });
    const T = num('years', 'the loan term', { gt: true, max: 100 });
    const X = num('extra', 'the extra monthly payment', { optional: true, def: 0 });
    if (!ok) return;
    const m = Math.round(T * 12);
    if (m < 1) { fail('years', 'The loan term must be at least one month (0.05 years or more).'); return; }
    const i = R / 1200, pay = payment(P, i, m);
    if (!Number.isFinite(pay)) { fail('amount', 'These values are too large to calculate. Try smaller numbers.'); return; }
    const total = pay * m, interest = total - P;
    const sched = amortize(P, i, pay, X, m);
    const firstInt = P * i;

    const lines = [
      'Borrowing ' + money(P) + ' at ' + R + '% over ' + yearsMonths(m) + ' means <strong>' + money(pay) + '</strong> a month. You repay ' + money(total) + ' in total, of which <strong>' + money(interest) + '</strong> (' + pct(interest / P * 100, 1) + ' of the loan) is interest.',
      'In month 1 about ' + money(firstInt) + ' of the payment is interest and ' + money(pay - firstInt) + ' reduces the balance. The interest share shrinks every month as the balance falls.'
    ];
    if (m > 12) {
      const m2 = m - 12, pay2 = payment(P, i, m2), int2 = pay2 * m2 - P;
      lines.push('Shortening the term by one year to ' + yearsMonths(m2) + ' would raise the payment to ' + money(pay2) + ' and cut total interest by ' + money(interest - int2) + '.');
    }
    if (X > 0) lines.push('<strong>Extra payment effect:</strong> paying ' + money(X) + ' more each month clears the loan in ' + yearsMonths(sched.months) + ', which is ' + yearsMonths(m - sched.months) + ' sooner, and saves about <strong>' + money(interest - sched.interest) + '</strong> in interest. Confirm your lender applies extra payments to the principal and has no early-repayment fee.');
    else lines.push('Try the <em>extra monthly payment</em> box to see how much time and interest a small overpayment can save.');
    lines.push('This covers principal and interest only. Add taxes, insurance and fees separately. Check affordability with the <a class="cluster-link" href="monthly-budget-calculator.html">monthly budget calculator</a>, or compare with saving the same amount in the <a class="cluster-link" href="savings-calculator.html">savings calculator</a>.');

    const items = [['Total of payments', money(total)], ['Total interest', money(interest)], ['Interest as % of loan', pct(interest / P * 100, 1)],
                   ['Number of payments', m.toLocaleString('en-US')], ['Original loan', money(P)], ['Interest in month 1', money(firstInt)]];
    if (X > 0) items.push(['Monthly payment with extra', money(pay + X)], ['Payoff with extra', yearsMonths(sched.months)], ['Interest saved', money(interest - sched.interest)]);

    const html = answerBox('Estimated monthly payment', money(pay), 'Monthly payment: ' + money(pay) + ' (total interest ' + money(interest) + ')',
        'principal and interest for ' + yearsMonths(m) + ' at ' + R + '%') +
      summary(items) +
      splitBar('Amount borrowed', P, 'Interest paid', X > 0 ? sched.interest : interest) +
      details('Yearly repayment schedule' + (X > 0 ? ' (with extra payment)' : ''), table('Principal and interest paid each year', ['Year', 'Principal paid', 'Interest paid', 'Balance left'], sched.rows), false) +
      context(lines);
    publish(html, 'Estimated monthly payment ' + money(pay) + '. Total interest ' + money(interest) + '.');
  }

  })();
  
