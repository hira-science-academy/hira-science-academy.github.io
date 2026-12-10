/* monthly-budget-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    if (typeof ToolsCommon === 'undefined') { return; }
    const CALC_NAME = 'monthly-budget-calculator';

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
    const income = num('income', 'your monthly take-home income');
    const h = num('housing', 'the housing amount'), u = num('utilities', 'the utilities amount'), f = num('food', 'the food amount'),
          t = num('transport', 'the transport amount'), d = num('debt', 'the debt payments amount'), o = num('other', 'the other spending amount'),
          s = num('saving', 'the planned savings amount');
    if (!ok) return;
    const spend = h + u + f + t + d + o, total = spend + s, bal = income - total;
    if (!Number.isFinite(total)) { fail('income', 'These values are too large to calculate.'); return; }
    const share = function (x) { return income > 0 ? pct(x / income * 100, 1) : 'n/a'; };
    const cats = [['Housing', h], ['Utilities and phone', u], ['Food and groceries', f], ['Transport', t], ['Debt payments', d], ['Other spending', o], ['Planned savings', s]];
    const catRows = cats.map(function (c) { return [c[0], money(c[1]), share(c[1])]; });
    catRows.push(['Total spending and savings', money(total), share(total)]);
    catRows.push(['Remaining', money(bal), share(bal)]);

    const needs = h + u + f + t + d, wants = o;
    const rule = [['Needs (housing, utilities, food, transport, debt)', money(needs), share(needs), '50%'],
                  ['Wants (other spending)', money(wants), share(wants), '30%'],
                  ['Savings', money(s), share(s), '20%']];

    const tone = bal > 0 ? 'positive' : (bal < 0 ? 'negative' : '');
    const lines = [];
    if (bal > 0) lines.push('<strong>' + money(bal) + '</strong> a month is not yet assigned to anything. Over a year that is ' + money(bal * 12) + '. A zero-based budget gives every unit of income a job, such as extra savings, a debt overpayment or a buffer.');
    else if (bal < 0) lines.push('<strong>Spending and savings exceed income by ' + money(-bal) + ' a month</strong> (' + money(-bal * 12) + ' a year). Either reduce a flexible category, lower planned savings for now or raise income. Small cuts across several categories are often easier than one large cut.');
    else lines.push('Every unit of income is assigned: the budget is exactly balanced (a zero-based budget).');
    if (income > 0) lines.push('You allocate ' + pct(total / income * 100, 1) + ' of income and plan to save ' + pct(s / income * 100, 1) + '. The 50/30/20 guideline suggests about 20% for savings and debt repayment together, though the right split depends on your costs and goals.');
    else lines.push('Enter an income above zero to see percentage shares.');
    lines.push('If debt payments are heavy, see the true cost with the <a class="cluster-link" href="loan-repayment-calculator.html">loan repayment calculator</a>. To turn a monthly saving into a future balance, use the <a class="cluster-link" href="savings-calculator.html">savings calculator</a>.');

    const html = answerBox('Remaining monthly balance', money(bal), 'Remaining balance: ' + money(bal) + ' per month',
        bal >= 0 ? 'left unassigned each month' : 'shortfall each month: spending and savings exceed income', tone) +
      summary([['Total spending', money(spend)], ['Planned savings', money(s)], ['Budget used', income > 0 ? pct(total / income * 100, 1) : 'n/a'],
               ['Savings rate', income > 0 ? pct(s / income * 100, 1) : 'n/a'], ['Monthly income', money(income)], ['Remaining over 12 months', money(bal * 12)]]) +
      details('Where your income goes', table('Share of monthly income by category', ['Category', 'Amount', 'Share of income'], catRows), true) +
      details('50/30/20 rule of thumb comparison', table('Your split against the 50/30/20 guideline', ['Group', 'Your amount', 'Your share', 'Guideline'], rule) +
        '<p class="hint-line mt-2">A guideline, not a rule. Debt payments are counted as needs here. Move items between groups to match your own view.</p>', false) +
      context(lines);
    publish(html, 'Remaining monthly balance ' + money(bal) + '. Budget used ' + (income > 0 ? pct(total / income * 100, 1) : 'not available') + '.');
  }

  })();
