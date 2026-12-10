/* roi-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    if (typeof ToolsCommon === 'undefined') { return; }
    const CALC_NAME = 'roi-calculator';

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


  let mode = 'length';
  function setMode(m) {
    mode = m;
    $('mode-length').classList.toggle('is-active', m === 'length'); $('mode-length').setAttribute('aria-pressed', String(m === 'length'));
    $('mode-dates').classList.toggle('is-active', m === 'dates'); $('mode-dates').setAttribute('aria-pressed', String(m === 'dates'));
    $('panel-length').hidden = m !== 'length'; $('panel-dates').hidden = m !== 'dates';
    clearAllErrors(section);
  }
  function parseDate(v) {
    const p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v); if (!p) return null;
    const t = Date.UTC(+p[1], +p[2] - 1, +p[3]), d = new Date(t);
    return (d.getUTCFullYear() === +p[1] && d.getUTCMonth() === +p[2] - 1 && d.getUTCDate() === +p[3]) ? t : null;
  }
  function fmtDate(t) { return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); }
  function onChipFill(d) { setMode(d.mode === 'dates' ? 'dates' : 'length'); if (d.mode === 'dates') { $('years').value = ''; } else { $('startdate').value = ''; $('enddate').value = ''; } }
  $('mode-length').addEventListener('click', function () { setMode('length'); });
  $('mode-dates').addEventListener('click', function () { setMode('dates'); });
  resetBtn.addEventListener('click', function () { $('startdate').value = ''; $('enddate').value = ''; setMode('length'); });

  function calculate() {
    const C = num('cost', 'the initial investment cost', { gt: true });
    const F = num('final', 'the final value or proceeds');
    const I = num('income', 'the additional income', { optional: true, def: 0 });
    let Y = 0, periodText = '';
    if (mode === 'length') {
      Y = num('years', 'the holding period', { optional: true, def: 0, max: 100 });
      if (Y > 0) periodText = Y + (Y === 1 ? ' year' : ' years');
    } else {
      const sv = $('startdate').value.trim(), ev = $('enddate').value.trim();
      if (sv || ev) {
        const st = parseDate(sv), en = parseDate(ev);
        if (!sv) { showError($('startdate'), 'Enter the start date.'); ok = false; }
        else if (st === null) { showError($('startdate'), 'Enter a valid start date (YYYY-MM-DD).'); ok = false; }
        if (!ev) { showError($('enddate'), 'Enter the end date.'); ok = false; }
        else if (en === null) { showError($('enddate'), 'Enter a valid end date (YYYY-MM-DD).'); ok = false; }
        if (st !== null && en !== null) {
          if (en <= st) { showError($('enddate'), 'The end date must be after the start date.'); ok = false; }
          else {
            const days = (en - st) / 864e5; Y = days / 365;
            if (Y > 100) { showError($('enddate'), 'The period must not be more than 100 years.'); ok = false; }
            else periodText = fmtDate(st) + ' to ' + fmtDate(en) + ' (' + fmt(days, 0) + ' days, ' + Y.toFixed(2) + ' years)';
          }
        }
      }
    }
    if (!ok) return;
    const proceeds = F + I, gain = proceeds - C, roi = gain / C * 100, multiple = proceeds / C;
    if (!Number.isFinite(roi)) { fail('cost', 'These values are too large to calculate.'); return; }
    const hasYears = Y > 0;
    const ann = hasYears ? (multiple <= 0 ? -100 : (Math.pow(multiple, 1 / Y) - 1) * 100) : null;
    const tone = gain > 0 ? 'positive' : (gain < 0 ? 'negative' : '');

    const lines = [
      gain > 0 ? 'The investment returned <strong>' + money(gain) + '</strong> on a cost of ' + money(C) + ', an ROI of <strong>' + pct(roi) + '</strong>.' :
      (gain < 0 ? 'The investment lost <strong>' + money(-gain) + '</strong> on a cost of ' + money(C) + ', an ROI of <strong>' + pct(roi) + '</strong>.' : 'The investment broke even: proceeds equal the cost.'),
      'Break-even needs proceeds of ' + money(C) + '. Because you entered ' + money(I) + ' of additional income, the final value must be at least ' + money(Math.max(C - I, 0)) + '.'
    ];
    if (gain < 0 && proceeds > 0) lines.push('To recover from this loss, the remaining ' + money(proceeds) + ' would have to grow by ' + pct((C / proceeds - 1) * 100) + '. Losses need a larger percentage gain to reverse than the percentage that was lost.');
    if (hasYears) lines.push('Over ' + periodText + ' the <strong>annualized ROI is ' + pct(ann) + '</strong> a year. Annualizing lets you compare investments held for different lengths of time.' + (Y < 1 ? ' Periods under a year are extrapolated, so the annual figure can look extreme.' : ''));
    else lines.push('Add the <em>holding period</em> (as a length or as start and end dates) to see the annualized ROI. A 30% return in one year is very different from 30% over five.');
    lines.push('For growth at a steady rate over time, use the <a class="cluster-link" href="compound-interest-calculator.html">compound interest calculator</a>. To check percentages yourself, use the <a class="cluster-link" href="percentage-calculator.html">percentage calculator</a>.');

    const items = [['Net gain or loss', money(gain)], ['Initial cost', money(C)], ['Final value', money(F)]];
    if (I > 0) items.push(['Additional income', money(I)]);
    items.push(['Return multiple', multiple.toFixed(3) + '\u00D7']);
    if (hasYears) items.push(['Holding period', mode === 'dates' ? periodText.replace(/^.*\(/, '').replace(')', '') : periodText], ['Annualized ROI', pct(ann)]);

    const html = answerBox('Return on investment', pct(roi), 'ROI: ' + pct(roi) + ' (net ' + (gain >= 0 ? 'gain ' : 'loss ') + money(Math.abs(gain)) + ')',
        (gain >= 0 ? 'net gain of ' : 'net loss of ') + money(Math.abs(gain)) + ' on ' + money(C), tone) +
      summary(items) +
      context(lines);
    publish(html, 'Return on investment ' + pct(roi) + '. Net ' + (gain >= 0 ? 'gain ' : 'loss ') + money(Math.abs(gain)) + '.');
  }

  })();
