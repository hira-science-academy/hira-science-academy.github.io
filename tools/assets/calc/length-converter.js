'use strict';

/* length-converter: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/length-converter.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'length-converter';

    const fromValueEl = document.getElementById('conv-from-value');
    const fromUnitEl  = document.getElementById('conv-from-unit');
    const toValueEl   = document.getElementById('conv-to-value');
    const toUnitEl    = document.getElementById('conv-to-unit');
    const swapBtn     = document.getElementById('conv-swap');
    const previewEl   = document.getElementById('live-preview');
    const calcBtn     = document.getElementById('calc-btn');
    const resetBtn    = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section     = document.querySelector('section[aria-label="Length converter inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    /* ============ Units (meters per unit are exact definitions) ============ */
    const UNITS = [
      { key: 'mm',  label: 'mm (millimeter)',        m: 0.001 },
      { key: 'cm',  label: 'cm (centimeter)',        m: 0.01 },
      { key: 'm',   label: 'm (meter / metre)',      m: 1 },
      { key: 'km',  label: 'km (kilometer)',         m: 1000 },
      { key: 'in',  label: 'in (inch)',              m: 0.0254 },
      { key: 'ft',  label: 'ft (foot)',              m: 0.3048 },
      { key: 'yd',  label: 'yd (yard)',              m: 0.9144 },
      { key: 'mi',  label: 'mi (mile)',              m: 1609.344 },
      { key: 'nmi', label: 'nmi (nautical mile)',    m: 1852 }
    ];
    const UNIT = Object.fromEntries(UNITS.map(u => [u.key, u]));

    function convert(v, from, to) { return v * UNIT[from].m / UNIT[to].m; }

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
    function readValue(el) {
      const raw = el.value.trim().replace(/[−–]/g, '-');
      if (raw === '') return { empty: true };
      const v = parseNum(raw);
      return Number.isFinite(v) ? { v } : { invalid: true };
    }

    /* ============ Unit dropdowns ============ */
    function buildSelect(selectEl, selectedKey) {
      selectEl.innerHTML = '';
      UNITS.forEach(u => {
        const opt = document.createElement('option');
        opt.value = u.key;
        opt.textContent = u.label;
        if (u.key === selectedKey) opt.selected = true;
        selectEl.appendChild(opt);
      });
    }
    function setDefaultUnits() { buildSelect(fromUnitEl, 'm'); buildSelect(toUnitEl, 'ft'); }

    /* ============ Preview ============ */
    let lastResult = null;
    function renderPreview() {
      lastResult = null;
      const r = readValue(fromValueEl);
      if (r.empty) { previewEl.textContent = 'Preview: enter a length to convert'; toValueEl.textContent = '—'; return; }
      if (r.invalid) { previewEl.textContent = 'Preview: enter a valid number'; toValueEl.textContent = '—'; return; }
      const fromU = fromUnitEl.value, toU = toUnitEl.value;
      const result = convert(r.v, fromU, toU);
      if (!Number.isFinite(result)) { previewEl.textContent = 'Preview: conversion failed'; toValueEl.textContent = '—'; return; }
      lastResult = result;
      toValueEl.textContent = smartFmt(result);
      previewEl.innerHTML = `Preview: ${escapeHtml(fmtNum(r.v, 6))} ${fromU} = <span style="color:#0b1220;">${smartFmt(result)} ${toU}</span>`;
    }
    fromValueEl.addEventListener('input', () => { clearAllErrors(section); renderPreview(); });
    fromUnitEl.addEventListener('change', renderPreview);
    toUnitEl.addEventListener('change', renderPreview);

    /* ============ Swap (keeps full precision) ============ */
    swapBtn.addEventListener('click', () => {
      const oldFrom = fromUnitEl.value, oldTo = toUnitEl.value;
      fromUnitEl.value = oldTo;
      toUnitEl.value = oldFrom;
      if (lastResult !== null && Number.isFinite(lastResult)) fromValueEl.value = String(round6(lastResult));
      clearAllErrors(section);
      hideResult(resultPanel);
      renderPreview();
    });

    /* ============ Quick chips ============ */
    document.querySelectorAll('.quick-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        fromValueEl.value = chip.dataset.v;
        fromUnitEl.value = chip.dataset.from;
        toUnitEl.value = chip.dataset.to;
        clearAllErrors(section);
        renderPreview();
        calculate();
      });
    });

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      const r = readValue(fromValueEl);
      if (r.empty) { showError(fromValueEl, 'Enter a length to convert.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (r.invalid) { showError(fromValueEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const v = r.v, fromU = fromUnitEl.value, toU = toUnitEl.value;
      const result = convert(v, fromU, toU);
      if (!Number.isFinite(result)) { showError(fromValueEl, 'Conversion failed. Check the units.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const meters = v * UNIT[fromU].m;
      const oneFromInTo = convert(1, fromU, toU);
      const oneToInFrom = convert(1, toU, fromU);
      const shown = smartFmt(result);

      const ctx = [];
      ctx.push(`🔹 ${smartFmt(v)} ${fromU} = <strong>${shown} ${toU}</strong>.`);
      if (fromU !== toU) {
        ctx.push(`🔹 1 ${fromU} = <strong>${smartFmt(oneFromInTo)} ${toU}</strong>, and 1 ${toU} = <strong>${smartFmt(oneToInFrom)} ${fromU}</strong>.`);
      }
      const pair = [fromU, toU].sort().join('-');
      if (pair === 'km-mi') ctx.push('🔹 This uses the international statute mile (1,609.344 m), not the nautical mile (1,852 m).');
      if (pair === 'ft-m') ctx.push('🔹 1 ft = 0.3048 m exactly, so any rounding you see is only from the display.');
      if (pair === 'cm-in') ctx.push('🔹 1 inch is defined as exactly 2.54 cm.');
      if (fromU === 'nmi' || toU === 'nmi') ctx.push('🔹 A nautical mile is exactly 1,852 m and is used in aviation and marine navigation.');
      if ((fromU === 'ft' && toU === 'in') || (fromU === 'in' && toU === 'ft')) ctx.push('🔹 12 inches make 1 foot.');
      if (meters >= 1 && meters < 1e5 && (fromU === 'ft' || fromU === 'in')) {
        const totalIn = convert(v, fromU, 'in');
        if (totalIn >= 12 && Number.isFinite(totalIn)) {
          const ft = Math.floor(totalIn / 12 + 1e-9);
          const inch = totalIn - ft * 12;
          ctx.push(`🔹 As feet and inches: <strong>${ft} ft ${fmtNum(round6(inch), 2)} in</strong>.`);
        }
      }

      const html = `
        <div class="result-label">Length conversion</div>
        <div class="unit-big-value">${shown}<span class="unit-big-scale">${toU}</span></div>
        <p style="text-align:center;font-size:.875rem;color:#475569;margin-top:.5rem;font-family:'JetBrains Mono',monospace;">From ${smartFmt(v)} ${fromU}</p>
        <div style="text-align:center;"><span class="status-badge status-ok">Conversion complete</span></div>

        <div class="unit-summary">
          <div class="unit-summary-unit"><div class="unit-summary-value">${smartFmt(v)}</div><div class="unit-summary-label">Input (${fromU})</div></div>
          <div class="unit-summary-unit"><div class="unit-summary-value">${shown}</div><div class="unit-summary-label">Output (${toU})</div></div>
          <div class="unit-summary-unit"><div class="unit-summary-value">${smartFmt(meters)}</div><div class="unit-summary-label">In meters</div></div>
          <div class="unit-summary-unit"><div class="unit-summary-value">${smartFmt(oneFromInTo)}</div><div class="unit-summary-label">1 ${fromU} in ${toU}</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:.5rem;">Step-by-step</div>
          <ol>
            <li>Input: <strong>${smartFmt(v)} ${fromU}</strong>.</li>
            <li>Convert to meters: \\( ${smartFmt(v)} \\times ${smartFmt(UNIT[fromU].m)} = \\mathbf{${smartFmt(meters)} m} \\).</li>
            <li>Convert meters to ${toU}: ${smartFmt(meters)} ÷ ${smartFmt(UNIT[toU].m)} = <strong>${shown} ${toU}</strong>.</li>
          </ol>
        </div>

        <div class="unit-context">
          ${ctx.map(l => `<p>${l}</p>`).join('')}
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      fromValueEl.value = '';
      toValueEl.textContent = '—';
      setDefaultUnits();
      lastResult = null;
      previewEl.textContent = 'Preview: enter a length to convert';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

    /* ============ Height converter ============ */
    const hFt = document.getElementById('h-ft'), hIn = document.getElementById('h-in');
    const hCm = document.getElementById('h-cm');
    const hOutCm = document.getElementById('h-out-cm'), hOutFtIn = document.getElementById('h-out-ftin');
    function numOrNaN(el, emptyIsZero) {
      const raw = el.value.trim();
      if (raw === '') return emptyIsZero ? 0 : NaN;
      const v = parseNum(raw);
      return Number.isFinite(v) ? v : NaN;
    }
    function updateFtIn() {
      if (hFt.value.trim() === '' && hIn.value.trim() === '') { hOutCm.textContent = '—'; return; }
      const ft = numOrNaN(hFt, true), inch = numOrNaN(hIn, true);
      if (!Number.isFinite(ft) || !Number.isFinite(inch) || ft < 0 || inch < 0) { hOutCm.textContent = 'Enter valid, non-negative numbers'; return; }
      const totalIn = ft * 12 + inch;
      const cm = totalIn * 2.54;
      hOutCm.textContent = `${fmtNum(round6(cm), 2)} cm = ${fmtNum(round6(cm / 100), 3)} m`;
    }
    function updateCm() {
      if (hCm.value.trim() === '') { hOutFtIn.textContent = '—'; return; }
      const cm = numOrNaN(hCm, false);
      if (!Number.isFinite(cm) || cm < 0) { hOutFtIn.textContent = 'Enter a valid, non-negative number'; return; }
      const totalIn = cm / 2.54;
      let ft = Math.floor(totalIn / 12);
      let inch = Math.round((totalIn - ft * 12) * 10) / 10;
      if (inch >= 12) { ft += 1; inch = 0; }
      hOutFtIn.textContent = `${ft} ft ${fmtNum(inch, 1)} in (${fmtNum(round6(totalIn), 2)} in total)`;
    }
    [hFt, hIn].forEach(el => el.addEventListener('input', updateFtIn));
    hCm.addEventListener('input', updateCm);

    /* ============ Init ============ */
    setDefaultUnits();
    renderPreview();

  })();
  
