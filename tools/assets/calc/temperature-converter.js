/* temperature-converter: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'temperature-converter';

    const fromValueEl = document.getElementById('conv-from-value');
    const fromUnitEl  = document.getElementById('conv-from-unit');
    const toValueEl   = document.getElementById('conv-to-value');
    const toUnitEl    = document.getElementById('conv-to-unit');
    const swapBtn     = document.getElementById('conv-swap');
    const signBtn     = document.getElementById('conv-sign');
    const previewEl   = document.getElementById('live-preview');
    const calcBtn     = document.getElementById('calc-btn');
    const resetBtn    = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section     = document.getElementById('calc-section');
    const siteNav     = document.querySelector('.site-header');
    const answerLive  = document.getElementById('answer-live');

    attachCopyButton(resultPanel, CALC_NAME);

    const SYMBOL = { C: '°C', F: '°F', K: 'K' };
    let lastResult = null;

    /* ---------- Reveal result (mobile-safe scroll, only on success) ---------- */
    const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function revealResult() {
      const box = resultPanel.querySelector('.answer-box');
      if (!box) return;
      const ae = document.activeElement;
      if (coarsePointer && ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) ae.blur(); // close keyboard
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

    /* ============ Conversion (local, exact formulas) ============ */
    function toCelsius(v, u) {
      if (u === 'C') return v;
      if (u === 'F') return (v - 32) * 5 / 9;
      if (u === 'K') return v - 273.15;
      throw new Error('bad unit');
    }
    function fromCelsius(c, u) {
      if (u === 'C') return c;
      if (u === 'F') return c * 9 / 5 + 32;
      if (u === 'K') return c + 273.15;
      throw new Error('bad unit');
    }
    function convert(v, from, to) { return fromCelsius(toCelsius(v, from), to); }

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
      if (abs >= 0.001 && abs < 1e9) return fmtNum(round6(x), 4);
      return x.toExponential(4);
    }
    function readValue() {
      const raw = fromValueEl.value.trim().replace(/[−–]/g, '-');
      if (raw === '') return { empty: true };
      const v = parseNum(raw);
      return Number.isFinite(v) ? { v } : { invalid: true };
    }

    /* ============ Absolute-zero validation ============ */
    function checkAbsoluteZero(v, unit) {
      if (unit === 'C' && v < -273.15) return { ok: false, error: 'Temperature cannot be below absolute zero (−273.15 °C).' };
      if (unit === 'F' && v < -459.67) return { ok: false, error: 'Temperature cannot be below absolute zero (−459.67 °F).' };
      if (unit === 'K' && v < 0) return { ok: false, error: 'Temperature cannot be below absolute zero (0 K).' };
      return { ok: true };
    }

    /* ============ Preview ============ */
    function renderPreview() {
      lastResult = null;
      const r = readValue();
      if (r.empty) { previewEl.textContent = 'Preview: enter a temperature to convert'; toValueEl.textContent = '—'; return; }
      if (r.invalid) { previewEl.textContent = 'Preview: enter a valid number'; toValueEl.textContent = '—'; return; }
      const fromU = fromUnitEl.value, toU = toUnitEl.value;
      const az = checkAbsoluteZero(r.v, fromU);
      if (!az.ok) { previewEl.textContent = 'Preview: ' + az.error; toValueEl.textContent = '—'; return; }
      const result = convert(r.v, fromU, toU);
      if (!Number.isFinite(result)) { previewEl.textContent = 'Preview: conversion failed'; toValueEl.textContent = '—'; return; }
      lastResult = result;
      toValueEl.textContent = smartFmt(result);
      previewEl.innerHTML = `Preview: ${escapeHtml(fmtNum(r.v, 4))} ${SYMBOL[fromU]} = <span style="color:#0b1220;">${smartFmt(result)} ${SYMBOL[toU]}</span>`;
    }
    fromValueEl.addEventListener('input', () => { clearAllErrors(section); renderPreview(); });
    fromUnitEl.addEventListener('change', renderPreview);
    toUnitEl.addEventListener('change', renderPreview);

    /* ============ Sign toggle ============ */
    signBtn.addEventListener('click', () => {
      const cur = fromValueEl.value.trim().replace(/[−–]/g, '-');
      fromValueEl.value = cur.startsWith('-') ? cur.slice(1) : '-' + cur;
      fromValueEl.focus();
      clearAllErrors(section);
      renderPreview();
    });

    /* ============ Swap ============ */
    swapBtn.addEventListener('click', () => {
      const oldFrom = fromUnitEl.value, oldTo = toUnitEl.value;
      fromUnitEl.value = oldTo;
      toUnitEl.value = oldFrom;
      if (lastResult !== null && Number.isFinite(lastResult)) fromValueEl.value = String(round6(lastResult));
      clearAllErrors(section);
      hideResult(resultPanel);
      renderPreview();
    });

    /* ============ Quick example chips ============ */
    document.querySelectorAll('.quick-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        fromValueEl.value = chip.dataset.v;
        fromUnitEl.value = chip.dataset.u;
        toUnitEl.value = chip.dataset.u === 'C' ? 'F' : 'C';
        clearAllErrors(section);
        renderPreview();
        calculate();
      });
    });

    /* ============ Category and context ============ */
    function tempCategory(c) {
      if (c <= -273.14) return { label: 'Absolute zero', cls: 'status-secure' };
      if (c < -20) return { label: 'Extreme cold', cls: 'status-secure' };
      if (c < 0) return { label: 'Below freezing', cls: 'status-secure' };
      if (c < 10) return { label: 'Cold', cls: 'status-secure' };
      if (c < 25) return { label: 'Comfortable', cls: 'status-ok' };
      if (c < 35) return { label: 'Warm', cls: 'status-ok' };
      if (c < 42) return { label: 'Hot', cls: 'status-warn' };
      if (c < 100) return { label: 'Very hot', cls: 'status-warn' };
      if (c < 250) return { label: 'Cooking / boiling range', cls: 'status-warn' };
      if (c < 1000) return { label: 'Industrial furnace range', cls: 'status-alert' };
      return { label: 'Extreme / scientific high temperature', cls: 'status-alert' };
    }
    function celsiusContext(c) {
      const items = [];
      if (Math.abs(c + 273.15) < 0.5) items.push('Absolute zero, the lowest possible temperature.');
      if (Math.abs(c + 40) < 0.5) items.push('−40 is the one temperature where Celsius and Fahrenheit are equal.');
      if (c >= -19.5 && c <= -16.5) items.push('Around the recommended freezer temperature of 0 °F (−18 °C).');
      if (Math.abs(c) < 0.5) items.push('Freezing point of water.');
      if (c >= 3 && c <= 5) items.push('Around refrigerator temperature (40 °F or below is the USDA guideline).');
      if (c >= 18 && c <= 23) items.push('Typical comfortable indoor temperature.');
      if (Math.abs(c - 37) < 0.5) items.push('Typical human body temperature (37 °C = 98.6 °F).');
      if (c >= 37.9 && c <= 42) items.push('Fever range (health agencies commonly define a fever as 100.4 °F / 38 °C or higher).');
      if (c >= 73 && c <= 75) items.push('Around the USDA safe internal temperature for poultry (165 °F / 74 °C).');
      if (Math.abs(c - 100) < 0.5) items.push('Boiling point of water at sea level.');
      if (c >= 175 && c <= 182) items.push('A very common baking temperature: 350 °F, or 180 °C (Gas Mark 4).');
      if (c >= 198 && c <= 205) items.push('A common roasting temperature: 400 °F (about 200 °C, Gas Mark 6).');
      if (c >= 215 && c <= 232) items.push('Hot oven range: 425–450 °F (about 220–230 °C, Gas Mark 7–8).');
      if (c >= 1500 && c <= 1600) items.push('Around the melting point of iron.');
      if (c >= 5000 && c <= 6000) items.push('Around the temperature of the Sun\'s surface.');
      return items;
    }

    function stepFor(v, from, to, r) {
      const val = smartFmt(v);
      const key = from + to;
      switch (key) {
        case 'CF': return `Apply °F = (°C × 9/5) + 32 → (${val} × 9/5) + 32 = <strong>${r} °F</strong>.`;
        case 'FC': return `Apply °C = (°F − 32) × 5/9 → (${val} − 32) × 5/9 = <strong>${r} °C</strong>.`;
        case 'CK': return `Apply K = °C + 273.15 → ${val} + 273.15 = <strong>${r} K</strong>.`;
        case 'KC': return `Apply °C = K − 273.15 → ${val} − 273.15 = <strong>${r} °C</strong>.`;
        case 'FK': return `Apply K = (°F + 459.67) × 5/9 → (${val} + 459.67) × 5/9 = <strong>${r} K</strong>.`;
        case 'KF': return `Apply °F = (K × 9/5) − 459.67 → (${val} × 9/5) − 459.67 = <strong>${r} °F</strong>.`;
        default:   return 'Same scale selected, so no conversion is needed. The output equals the input.';
      }
    }

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      const r = readValue();
      if (r.empty) { showError(fromValueEl, 'Enter a temperature.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (r.invalid) { showError(fromValueEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const v = r.v;
      const fromU = fromUnitEl.value, toU = toUnitEl.value;
      const az = checkAbsoluteZero(v, fromU);
      if (!az.ok) { showError(fromValueEl, az.error); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const result = convert(v, fromU, toU);
      if (!Number.isFinite(result)) { showError(fromValueEl, 'Conversion failed. Check the scales.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const celsius = convert(v, fromU, 'C');
      const fahrenheit = convert(v, fromU, 'F');
      const kelvin = convert(v, fromU, 'K');
      const shown = smartFmt(result);
      const cat = tempCategory(celsius);

      const ctx = [];
      ctx.push(`🔹 ${smartFmt(v)} ${SYMBOL[fromU]} = <strong>${shown} ${SYMBOL[toU]}</strong>.`);
      ctx.push(`🔹 On all three scales: <strong>${smartFmt(celsius)} °C · ${smartFmt(fahrenheit)} °F · ${smartFmt(kelvin)} K</strong>.`);
      ctx.push(`🔹 Category: <strong>${escapeHtml(cat.label)}</strong>.`);
      celsiusContext(celsius).forEach(n => ctx.push('🔹 ' + escapeHtml(n)));
      if (fromU === 'K' || toU === 'K') ctx.push('🔹 Kelvin is written without a degree symbol: "300 K", not "300 °K".');
      if ((fromU === 'C' && toU === 'F') || (fromU === 'F' && toU === 'C')) {
        ctx.push('🔹 This conversion uses a factor (9/5) and an offset (32). A temperature <em>change</em> uses only the 9/5 factor.');
      }

      const html = `
        <div class="answer-box">
          <div class="answer-head">
            <span class="answer-heading">Temperature conversion</span>
            <button type="button" class="copy-btn" data-copy="${escapeHtml(shown)}" aria-label="Copy answer">Copy answer</button>
          </div>
          <div class="answer-value">${shown}<span class="temp-big-scale" style="font-size:1.25rem;margin-left:0.5rem;">${SYMBOL[toU]}</span></div>
          <p style="text-align:center;font-size:.875rem;color:#475569;margin-top:.5rem;font-family:'JetBrains Mono',monospace;">From ${smartFmt(v)} ${SYMBOL[fromU]}</p>
          <div style="text-align:center;"><span class="status-badge ${cat.cls}">${escapeHtml(cat.label)}</span></div>
        </div>

        <div class="temp-summary">
          <div class="temp-summary-unit"><div class="temp-summary-value">${smartFmt(celsius)}</div><div class="temp-summary-label">°C</div></div>
          <div class="temp-summary-unit"><div class="temp-summary-value">${smartFmt(fahrenheit)}</div><div class="temp-summary-label">°F</div></div>
          <div class="temp-summary-unit"><div class="temp-summary-value">${smartFmt(kelvin)}</div><div class="temp-summary-label">K</div></div>
        </div>

        <div class="steps-block" style="margin-top:1.5rem;">
          <details open>
            <summary>Show / Hide step-by-step working</summary>
            <div class="formula-label" style="margin-bottom:.5rem;margin-top:0.75rem;">Calculation Breakdown</div>
            <ol>
              <li>Input: <strong>${smartFmt(v)} ${SYMBOL[fromU]}</strong>.</li>
              <li>${stepFor(v, fromU, toU, shown)}</li>
              <li>Full scale comparison: ${smartFmt(celsius)} °C · ${smartFmt(fahrenheit)} °F · ${smartFmt(kelvin)} K.</li>
            </ol>
          </details>
        </div>

        <div class="temp-context">
          ${ctx.map(l => `<p>${l}</p>`).join('')}
        </div>
      `;
      resultPanel.innerHTML = html;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
      announce(`Result: ${shown} ${SYMBOL[toU]}`);
      revealResult();
    }

    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      fromValueEl.value = '';
      toValueEl.textContent = '—';
      fromUnitEl.value = 'C';
      toUnitEl.value = 'F';
      lastResult = null;
      previewEl.textContent = 'Preview: enter a temperature to convert';
      clearAllErrors(section);
      hideResult(resultPanel);
      if (answerLive) answerLive.textContent = '';
      trackEvent(CALC_NAME, 'reset');
    });

    renderPreview();

  })();
