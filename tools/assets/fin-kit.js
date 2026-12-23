'use strict';
/* Hira Tools: shared helper for the money / business / productivity tools (Dec 2026).
   A tool script calls FinKit.tool(name, calculate, options). FinKit wires the Calculate and Reset buttons,
   the example chips (data-fill), Enter key, the "Copy answer" button and the screen-reader announcement,
   and runs the calculation once on load with the default values (without scrolling), so the result panel
   is never empty. Needs calculator-ui.js (ToolsCommon) first. */
(function (root) {
  function tool(name, calculate, opts) {
    opts = opts || {};
    if (typeof ToolsCommon === 'undefined') return;
    const TC = ToolsCommon;
    const $ = (id) => document.getElementById(id);
    const section = $('tool-card'), panel = $('result-panel'), live = $('answer-live');
    const calcBtn = $('calc-btn'), resetBtn = $('reset-btn');
    let first = true;

    const K = {
      ok: true,
      $: $,
      get cur() { const c = $('currency'); return c ? c.value : (opts.currency || '$'); },
      fmt: function (n, d) { d = d === undefined ? 2 : d; return Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); },
      money: function (n, d) {
        d = d === undefined ? 2 : d;
        const f = Math.pow(10, d); let r = Math.round(n * f) / f; if (r === 0) r = 0;
        return (r < 0 ? '−' : '') + K.cur + K.fmt(Math.abs(r), d);
      },
      pct: function (n, d) {
        d = d === undefined ? 2 : d;
        const f = Math.pow(10, d); let r = Math.round(n * f) / f; if (r === 0) r = 0;
        return (r < 0 ? '−' : '') + Math.abs(r).toFixed(d) + '%';
      },
      esc: function (s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
      fail: function (id, msg) { TC.showError($(id), msg); K.ok = false; },
      /* one numeric field: error under the field when empty/invalid/out of range */
      num: function (id, label, o) {
        o = o || {};
        const el = $(id); if (!el) return null;
        const raw = el.value.trim().replace(/[$£€,\s]/g, '').replace(/%$/, '');
        if (raw === '') {
          if (o.optional) return o.def === undefined ? 0 : o.def;
          K.fail(id, 'Enter ' + label + '.'); return null;
        }
        const v = TC.parseNum(raw);
        if (!Number.isFinite(v)) { K.fail(id, 'Enter a number, for example 1500 or 2.5.'); return null; }
        const min = o.min === undefined ? 0 : o.min, max = o.max === undefined ? 1e12 : o.max;
        if (o.gt ? v <= min : v < min) { K.fail(id, cap(label) + (o.gt ? ' must be more than ' + K.fmt(min, 0) : ' cannot be less than ' + K.fmt(min, 0)) + '.'); return null; }
        if (v > max) { K.fail(id, cap(label) + ' cannot be more than ' + K.fmt(max, 0) + '.'); return null; }
        return v;
      },
      val: function (id) { const el = $(id); return el ? el.value : ''; },
      checked: function (id) { const el = $(id); return !!(el && el.checked); },
      answer: function (title, value, copy, sub, tone) {
        return '<div class="answer-box"><div class="answer-head"><p class="answer-title">' + title + '</p>' +
          '<button type="button" class="copy-answer-btn" data-copy="' + K.esc(copy) + '">Copy answer</button></div>' +
          '<p class="answer-value' + (tone ? ' is-' + tone : '') + '">' + value + '</p>' + (sub ? '<p class="answer-sub">' + sub + '</p>' : '') + '</div>';
      },
      summary: function (items) {
        return '<div class="fin-summary">' + items.map(function (it) {
          return '<div class="fin-unit"><div class="fin-unit-value">' + it[1] + '</div><div class="fin-unit-label">' + it[0] + '</div></div>';
        }).join('') + '</div>';
      },
      split: function (parts) {           /* parts: [[label, value, colour], ...] */
        const t = parts.reduce((s, p) => s + Math.max(0, p[1]), 0); if (!(t > 0)) return '';
        const w = parts.map((p) => Math.max(0, p[1]) / t * 100);
        return '<div class="split-bar" role="img" aria-label="' + parts.map((p, i) => p[0] + ' ' + w[i].toFixed(1) + ' percent').join(', ') + '">' +
          parts.map((p, i) => '<i style="width:' + w[i].toFixed(2) + '%;background:' + p[2] + '"></i>').join('') + '</div>' +
          '<div class="split-legend">' + parts.map((p, i) => '<span><b style="background:' + p[2] + '"></b>' + p[0] + ' ' + w[i].toFixed(1) + '%</span>').join('') + '</div>';
      },
      table: function (caption, heads, rows) {
        return '<div class="fin-table-wrap"><table class="fin-table"><caption>' + caption + '</caption><thead><tr>' +
          heads.map((h) => '<th scope="col">' + h + '</th>').join('') + '</tr></thead><tbody>' +
          rows.map((r) => '<tr><th scope="row">' + r[0] + '</th>' + r.slice(1).map((c) => '<td>' + c + '</td>').join('') + '</tr>').join('') +
          '</tbody></table></div>';
      },
      details: function (title, inner, open) {
        return '<details class="steps-details"' + (open ? ' open' : '') + '><summary><span>' + title + '</span><span class="toggle-hint"></span></summary><div class="inner">' + inner + '</div></details>';
      },
      context: function (lines) {
        return '<div class="fin-context"><p class="fin-context-title">What this result means</p>' + lines.map((l) => '<p>' + l + '</p>').join('') + '</div>';
      },
      banner: function (text, tone) { return '<p class="tu-banner tu-banner--' + (tone || 'ok') + '">' + text + '</p>'; },
      publish: function (html, spoken) {
        TC.showResult(panel, html, { reveal: !first });
        if (!first) TC.trackEvent(name, 'calculate');
        if (live && !first) { live.textContent = ''; setTimeout(function () { live.textContent = spoken || ''; }, 60); }
      },
      run: run
    };
    function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

    /* opts.visible(K) returns {fieldId: true/false}: hides fields that do not apply to the chosen option */
    function applyVisible() {
      if (typeof opts.visible !== 'function') return;
      const map = opts.visible(K);
      Object.keys(map).forEach(function (id) { const el = $(id); const box = el && (el.closest('.tu-field') || el); if (box) box.hidden = !map[id]; });
    }
    function run() {
      applyVisible();
      if (section) TC.clearAllErrors(section);
      K.ok = true;
      try { calculate(K); } catch (e) { if (window.console) console.error(e); }
      if (!K.ok && !first) TC.trackEvent(name, 'invalid_input');
    }

    if (panel) panel.addEventListener('click', function (e) {
      const btn = e.target.closest ? e.target.closest('.copy-answer-btn') : null;
      if (!btn) return;
      TC.copyToClipboard(btn.getAttribute('data-copy') || '', btn);
      TC.trackEvent(name, 'copy_answer');
    });
    if (calcBtn) { calcBtn.addEventListener('click', run); if (section) TC.bindEnterKey(section, calcBtn); }
    if (resetBtn) resetBtn.addEventListener('click', function () {
      if (section) {
        section.querySelectorAll('input').forEach(function (el) {
          if (el.type === 'checkbox' || el.type === 'radio') el.checked = el.defaultChecked; else el.value = el.defaultValue;
        });
        section.querySelectorAll('textarea').forEach(function (el) { el.value = el.defaultValue; });
        section.querySelectorAll('select').forEach(function (el) {
          const i = Array.prototype.findIndex.call(el.options, (o) => o.defaultSelected); el.selectedIndex = i < 0 ? 0 : i;
        });
        TC.clearAllErrors(section);
      }
      if (typeof opts.onReset === 'function') opts.onReset(K);
      first = true; run(); first = false;
      TC.trackEvent(name, 'reset');
    });
    document.querySelectorAll('.quick-chip[data-fill]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        const data = JSON.parse(chip.getAttribute('data-fill'));
        Object.keys(data).forEach(function (k) {
          const el = $(k); if (!el) return;
          if (el.type === 'checkbox') el.checked = !!data[k]; else el.value = data[k];
          el.dispatchEvent(new Event('change', { bubbles: true }));
        });
        run();
        TC.trackEvent(name, 'example_' + (chip.getAttribute('data-name') || 'chip'));
      });
    });
    if (typeof opts.init === 'function') opts.init(K);
    if (section && typeof opts.visible === 'function') section.addEventListener('change', function (e) { if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox') applyVisible(); });
    if (opts.live) {  /* recalculate as the user types (text tools) */
      let useTimer = 0;
      section.addEventListener('input', function () {
        first = true; run(); first = false;
        /* These tools show the result without the button, so count the tool as used once typing pauses. */
        clearTimeout(useTimer);
        useTimer = setTimeout(function () { if (K.ok && TC.trackToolUse) TC.trackToolUse('calculate'); }, 1500);
      });
    }
    run(); first = false;
    return K;
  }
  /* monthly payment for a loan: principal, annual rate in %, number of months */
  function pmt(P, ratePct, n) {
    const r = ratePct / 1200;
    if (n <= 0) return 0;
    return r === 0 ? P / n : P * r / (1 - Math.pow(1 + r, -n));
  }
  /* yearly amortization rows: [year, interest, principal, balance] */
  function amortYears(P, ratePct, n, pay) {
    const r = ratePct / 1200; let bal = P, rows = [], yi = 0, yp = 0;
    for (let m = 1; m <= n && bal > 0.005; m++) {
      const i = bal * r; let p = Math.min(pay - i, bal); bal -= p; yi += i; yp += p;
      if (m % 12 === 0 || m === n || bal <= 0.005) { rows.push([Math.ceil(m / 12), yi, yp, Math.max(0, bal)]); yi = 0; yp = 0; }
    }
    return rows;
  }
  root.FinKit = { tool: tool, pmt: pmt, amortYears: amortYears };
})(window);
