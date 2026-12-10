/* unit-converter: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'unit-converter';

    const catBtns       = document.querySelectorAll('.category-card');
    const fromValueEl   = document.getElementById('conv-from-value');
    const fromUnitEl    = document.getElementById('conv-from-unit');
    const toValueEl     = document.getElementById('conv-to-value');
    const toUnitEl      = document.getElementById('conv-to-unit');
    const swapBtn       = document.getElementById('conv-swap');
    const previewEl     = document.getElementById('live-preview');
    const calcBtn       = document.getElementById('calc-btn');
    const resetBtn      = document.getElementById('reset-btn');
    const resultPanel   = document.getElementById('result-panel');
    const section       = document.getElementById('calc-section');
    const siteNav       = document.querySelector('.site-header');
    const answerLive    = document.getElementById('answer-live');

    attachCopyButton(resultPanel, CALC_NAME);

    let category = 'length';
    let lastPreview = null;

    /* ---------- Reveal result (mobile-safe scroll, only on success) ---------- */
    const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function revealResult() {
      const box = resultPanel.querySelector('.answer-box');
      if (!box) return;
      const ae = document.activeElement;
      if (coarsePointer && ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) ae.blur();
      const run = (behavior) => {
        const vv = window.visualViewport;
        const vh = vv ? vv.height : window.innerHeight;
        const stickyH = (siteNav && getComputedStyle(siteNav).position === 'sticky') ? siteNav.offsetHeight : 0;
        const topLimit = stickyH + 8;
        const bottomLimit = vh - 80;
        const r = box.getBoundingClientRect();
        if (r.top >= topLimit && r.bottom <= bottomLimit) return;
        window.scrollBy({ top: r.top - (stickyH + 12), left: 0, behavior: reduceMotion ? 'auto' : behavior });
      };
      requestAnimationFrame(() => {
        run('smooth');
        if (coarsePointer) setTimeout(() => run('auto'), 350);
      });
    }

    function announce(text) {
      if (!answerLive) return;
      answerLive.textContent = '';
      setTimeout(() => { answerLive.textContent = text; }, 60);
    }

    function copyText(text, btn) {
      const done = () => {
        const old = btn.textContent;
        btn.textContent = 'Copied ✓';
        btn.disabled = true;
        setTimeout(() => { btn.textContent = old; btn.disabled = false; }, 1400);
      };
      const fail = () => {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) {}
        document.body.removeChild(ta);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(fail);
      } else { fail(); }
    }
    resultPanel.addEventListener('click', (e) => {
      const btn = e.target.closest('.copy-btn');
      if (!btn) return;
      copyText(btn.getAttribute('data-copy') || '', btn);
    });

    /* =========================================================
       Units. Sizes in the SI base unit are exact definitions.
       The shared ToolsCommon tables are used when available; this
       built-in table is a fallback so the page always works.
       ========================================================= */
    const UNIT_LABELS = {
      length: { m: 'm (meter)', km: 'km (kilometer)', cm: 'cm (centimeter)', mm: 'mm (millimeter)', mi: 'mi (mile)', ft: 'ft (foot)', in: 'in (inch)', yd: 'yd (yard)' },
      mass:   { kg: 'kg (kilogram)', g: 'g (gram)', mg: 'mg (milligram)', lb: 'lb (pound)', oz: 'oz (ounce)', t: 't (metric tonne)' },
      area:   { m2: 'm² (square meter)', km2: 'km² (square kilometer)', cm2: 'cm² (square centimeter)', ft2: 'ft² (square foot)', yd2: 'yd² (square yard)', ac: 'ac (acre)', ha: 'ha (hectare)' },
      volume: { L: 'L (liter)', mL: 'mL (milliliter)', m3: 'm³ (cubic meter)', cm3: 'cm³ (cubic centimeter)', gal: 'gal (US gallon)', ft3: 'ft³ (cubic foot)' },
      speed:  { ms: 'm/s (meter per second)', kmh: 'km/h (kilometer per hour)', mph: 'mph (mile per hour)', kn: 'kn (knot)', fts: 'ft/s (foot per second)' },
      time:   { s: 's (second)', min: 'min (minute)', h: 'h (hour)', d: 'd (day)', wk: 'wk (week)' }
    };
    const FALLBACK = {
      length: { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 },
      mass:   { mg: 1e-6, g: 0.001, kg: 1, t: 1000, oz: 0.028349523125, lb: 0.45359237 },
      area:   { cm2: 1e-4, m2: 1, km2: 1e6, ft2: 0.09290304, yd2: 0.83612736, ac: 4046.8564224, ha: 10000 },
      volume: { mL: 1e-6, cm3: 1e-6, L: 0.001, m3: 1, gal: 0.003785411784, ft3: 0.028316846592 },
      speed:  { ms: 1, kmh: 1 / 3.6, mph: 0.44704, kn: 1852 / 3600, fts: 0.3048 },
      time:   { s: 1, min: 60, h: 3600, d: 86400, wk: 604800 }
    };
    const DEFAULT_PAIRS = {
      length: ['m', 'ft'], mass: ['kg', 'lb'], area: ['m2', 'ft2'],
      volume: ['L', 'gal'], speed: ['kmh', 'ms'], time: ['h', 'min']
    };

    function sharedTable(cat) {
      const t = ToolsCommon && ToolsCommon.CONVERSIONS && ToolsCommon.CONVERSIONS[cat];
      return t && typeof t === 'object' && Object.keys(t).length ? t : null;
    }
    function unitKeysFor(cat) {
      const t = sharedTable(cat) || FALLBACK[cat] || {};
      const labels = UNIT_LABELS[cat] || {};
      return Object.keys(t).map(k => ({ key: k, label: labels[k] || k }));
    }
    function convert(v, from, to, cat) {
      const t = sharedTable(cat);
      if (t && t[from] !== undefined && t[to] !== undefined && typeof ToolsCommon.convertUnit === 'function') {
        try {
          const r = ToolsCommon.convertUnit(v, from, to, cat);
          if (Number.isFinite(r)) return r;
        } catch (e) { /* use the built-in table */ }
      }
      const F = FALLBACK[cat];
      if (!F || F[from] === undefined || F[to] === undefined) throw new Error('unknown unit');
      return v * F[from] / F[to];
    }

    function buildSelect(selectEl, units, selectedKey) {
      selectEl.innerHTML = '';
      units.forEach(u => {
        const opt = document.createElement('option');
        opt.value = u.key;
        opt.textContent = u.label;
        if (u.key === selectedKey) opt.selected = true;
        selectEl.appendChild(opt);
      });
    }
    function rebuildUnitSelects() {
      const units = unitKeysFor(category);
      const pair = DEFAULT_PAIRS[category] || [units[0].key, units[1] ? units[1].key : units[0].key];
      buildSelect(fromUnitEl, units, units.some(u => u.key === pair[0]) ? pair[0] : units[0].key);
      buildSelect(toUnitEl, units, units.some(u => u.key === pair[1]) ? pair[1] : (units[1] ? units[1].key : units[0].key));
    }

    /* ============ Helpers ============ */
    function fmtNum(x, maxDecimals) {
      if (maxDecimals === undefined) maxDecimals = 4;
      if (!Number.isFinite(x)) return '—';
      if (Number.isInteger(x)) return String(x);
      let s = x.toFixed(maxDecimals).replace(/0+$/, '');
      if (s.endsWith('.')) s = s.slice(0, -1);
      return s === '-0' ? '0' : s;
    }
    function round6(x) { return Math.round(x * 1e6) / 1e6; }
    function escapeHtml(s) {
      return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
    }
    function smartFmt(x) {
      if (!Number.isFinite(x)) return '—';
      const abs = Math.abs(x);
      if (abs === 0) return '0';
      if (abs >= 0.001 && abs < 1e9) return fmtNum(round6(x), 6);
      return x.toExponential(4);
    }
    function readValue() {
      const raw = fromValueEl.value.trim().replace(/[−–]/g, '-');
      if (raw === '') return { empty: true };
      const v = parseNum(raw);
      return Number.isFinite(v) ? { v } : { invalid: true };
    }

    /* ============ Category switching ============ */
    function setCategory(cat) {
      category = cat;
      catBtns.forEach(b => {
        const on = b.dataset.cat === cat;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      clearAllErrors(section);
      hideResult(resultPanel);
      rebuildUnitSelects();
      renderPreview();
    }
    catBtns.forEach(btn => btn.addEventListener('click', () => setCategory(btn.dataset.cat)));

    /* ============ Preview ============ */
    function renderPreview() {
      lastPreview = null;
      const r = readValue();
      if (r.empty) { previewEl.textContent = 'Preview: enter a value to convert'; toValueEl.textContent = '—'; return; }
      if (r.invalid) { previewEl.textContent = 'Preview: enter a valid number'; toValueEl.textContent = '—'; return; }
      const fromU = fromUnitEl.value, toU = toUnitEl.value;
      if (!fromU || !toU) { previewEl.textContent = 'Preview: select units'; toValueEl.textContent = '—'; return; }
      let result;
      try { result = convert(r.v, fromU, toU, category); }
      catch (e) { previewEl.textContent = 'Preview: conversion failed'; toValueEl.textContent = '—'; return; }
      if (!Number.isFinite(result)) { previewEl.textContent = 'Preview: conversion failed'; toValueEl.textContent = '—'; return; }
      lastPreview = result;
      toValueEl.textContent = smartFmt(result);
      previewEl.innerHTML = `Preview: ${escapeHtml(fmtNum(r.v, 6))} ${escapeHtml(fromU)} = <span style="color:#0b1220;">${smartFmt(result)} ${escapeHtml(toU)}</span>`;
    }
    fromValueEl.addEventListener('input', () => { clearAllErrors(section); renderPreview(); });
    fromUnitEl.addEventListener('change', renderPreview);
    toUnitEl.addEventListener('change', renderPreview);

    /* ============ Swap (keeps full precision) ============ */
    swapBtn.addEventListener('click', () => {
      const oldFrom = fromUnitEl.value, oldTo = toUnitEl.value;
      fromUnitEl.value = oldTo;
      toUnitEl.value = oldFrom;
      if (lastPreview !== null && Number.isFinite(lastPreview)) fromValueEl.value = String(round6(lastPreview));
      clearAllErrors(section);
      hideResult(resultPanel);
      renderPreview();
    });

    /* ============ Popular conversion chips ============ */
    document.querySelectorAll('button.quick-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        setCategory(chip.dataset.cat);
        fromUnitEl.value = chip.dataset.from;
        toUnitEl.value = chip.dataset.to;
        fromValueEl.value = chip.dataset.v;
        renderPreview();
        calculate();
      });
    });

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      const r = readValue();
      if (r.empty) { showError(fromValueEl, 'Enter a value to convert.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (r.invalid) { showError(fromValueEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const v = r.v, fromU = fromUnitEl.value, toU = toUnitEl.value;
      if (!fromU || !toU) { showError(fromUnitEl, 'Select both units.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      let result;
      try { result = convert(v, fromU, toU, category); }
      catch (e) { showError(fromValueEl, 'Conversion failed. Check the units.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(result)) { showError(fromValueEl, 'Conversion failed. Check the units.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const catLabel = category.charAt(0).toUpperCase() + category.slice(1);
      const one = convert(1, fromU, toU, category);
      const inv = convert(1, toU, fromU, category);
      const shown = smartFmt(result);

      const ctx = [];
      ctx.push(`🔹 ${smartFmt(v)} ${escapeHtml(fromU)} = <strong>${shown} ${escapeHtml(toU)}</strong>.`);
      if (fromU !== toU) ctx.push(`🔹 1 ${escapeHtml(fromU)} = <strong>${smartFmt(one)} ${escapeHtml(toU)}</strong>, and 1 ${escapeHtml(toU)} = <strong>${smartFmt(inv)} ${escapeHtml(fromU)}</strong>.`);
      ctx.push(`🔹 Category: <strong>${escapeHtml(catLabel)}</strong>. The value is converted to the SI base unit first, then to ${escapeHtml(toU)}.`);
      if (category === 'volume' && (fromU === 'gal' || toU === 'gal')) ctx.push('🔹 "gal" is the US gallon (3.785 L). The UK imperial gallon is 4.546 L.');
      if (category === 'length' && (fromU === 'mi' || toU === 'mi')) ctx.push('🔹 "mi" is the statute mile (1,609.344 m), not the nautical mile (1,852 m).');

      const html = `
        <div class="answer-box">
          <div class="answer-head">
            <span class="answer-heading">${escapeHtml(catLabel)} conversion</span>
            <button type="button" class="copy-btn" data-copy="${escapeHtml(shown)}" aria-label="Copy answer">Copy answer</button>
          </div>
          <div class="answer-value">${shown}<span class="conv-big-scale">${escapeHtml(toU)}</span></div>
          <p style="text-align:center;font-size:.875rem;color:#475569;margin-top:.5rem;font-family:'JetBrains Mono',monospace;">From ${smartFmt(v)} ${escapeHtml(fromU)}</p>
          <div style="text-align:center;"><span class="status-badge status-ok">Conversion complete</span></div>
        </div>

        <div class="conv-summary">
          <div class="conv-summary-unit"><div class="conv-summary-value">${smartFmt(v)}</div><div class="conv-summary-label">Input (${escapeHtml(fromU)})</div></div>
          <div class="conv-summary-unit"><div class="conv-summary-value">${shown}</div><div class="conv-summary-label">Output (${escapeHtml(toU)})</div></div>
          <div class="conv-summary-unit"><div class="conv-summary-value">${smartFmt(one)}</div><div class="conv-summary-label">1 ${escapeHtml(fromU)} in ${escapeHtml(toU)}</div></div>
          <div class="conv-summary-unit"><div class="conv-summary-value">${escapeHtml(catLabel)}</div><div class="conv-summary-label">Category</div></div>
        </div>

        <div class="steps-block" style="margin-top:1.5rem;">
          <details open>
            <summary>Show / hide step-by-step working</summary>
            <div class="formula-label" style="margin-bottom:.5rem;margin-top:.75rem;">Calculation breakdown</div>
            <ol>
              <li>Input: <strong>${smartFmt(v)} ${escapeHtml(fromU)}</strong>.</li>
              <li>Convert ${escapeHtml(fromU)} to the ${escapeHtml(category)} SI base unit.</li>
              <li>Convert from the SI base unit to ${escapeHtml(toU)}.</li>
              <li>Result: <strong>${shown} ${escapeHtml(toU)}</strong>.</li>
            </ol>
          </details>
        </div>

        <div class="conv-context">
          ${ctx.map(l => `<p>${l}</p>`).join('')}
        </div>
      `;
      resultPanel.innerHTML = html;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
      announce(`Result: ${shown} ${toU}`);
      revealResult();
    }

    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      fromValueEl.value = '';
      toValueEl.textContent = '—';
      setCategory('length');
      if (answerLive) answerLive.textContent = '';
      trackEvent(CALC_NAME, 'reset');
    });

    /* ============ Init ============ */
    rebuildUnitSelects();
    renderPreview();

  })();
