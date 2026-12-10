/* weight-mass-converter: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'weight-mass-converter';

    const fromValueEl = document.getElementById('conv-from-value');
    const fromUnitEl  = document.getElementById('conv-from-unit');
    const toValueEl   = document.getElementById('conv-to-value');
    const toUnitEl    = document.getElementById('conv-to-unit');
    const swapBtn     = document.getElementById('conv-swap');
    const previewEl   = document.getElementById('live-preview');
    const calcBtn     = document.getElementById('calc-btn');
    const resetBtn    = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section     = document.querySelector('section[aria-label="Weight and mass converter inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    /* ============ Unit labels for the mass category ============ */
    const UNIT_LABELS = {
      kg: 'kg (kilogram)',
      g:  'g (gram)',
      mg: 'mg (milligram)',
      lb: 'lb (pound)',
      oz: 'oz (ounce)',
      t:  't (metric tonne)'
    };

    /* ============ Helpers ============ */
    function fmtNum(x, maxDecimals) {
      if (maxDecimals === undefined) maxDecimals = 4;
      if (!Number.isFinite(x)) return '—';
      if (Number.isInteger(x)) return String(x);
      let s = x.toFixed(maxDecimals);
      s = s.replace(/0+$/, '');
      if (s.endsWith('.')) s = s.slice(0, -1);
      return s;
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

    /* ============ Build unit dropdowns from shared table ============ */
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
      const table = (ToolsCommon && ToolsCommon.CONVERSIONS && ToolsCommon.CONVERSIONS.mass) || {};
      const keys = Object.keys(table);
      if (keys.length === 0) {
        fromUnitEl.innerHTML = '<option value="">—</option>';
        toUnitEl.innerHTML = '<option value="">—</option>';
        return;
      }
      const units = keys.map(k => ({ key: k, label: UNIT_LABELS[k] || k }));
      // Preferred defaults: kg → lb
      const defaultFrom = units.some(u => u.key === 'kg') ? 'kg' : units[0].key;
      const defaultTo   = units.some(u => u.key === 'lb') ? 'lb' : (units[1] ? units[1].key : units[0].key);
      buildSelect(fromUnitEl, units, defaultFrom);
      buildSelect(toUnitEl, units, defaultTo);
    }

    /* ============ Preview ============ */
    function renderPreview() {
      const raw = fromValueEl.value.trim();
      if (raw === '') {
        previewEl.innerHTML = 'Preview: enter a mass to convert';
        toValueEl.textContent = '—';
        return;
      }
      const v = parseNum(raw);
      if (!Number.isFinite(v)) {
        previewEl.innerHTML = 'Preview: enter a valid number';
        toValueEl.textContent = '—';
        return;
      }
      const fromU = fromUnitEl.value;
      const toU = toUnitEl.value;
      if (!fromU || !toU) {
        previewEl.innerHTML = 'Preview: select units';
        toValueEl.textContent = '—';
        return;
      }
      let result;
      try {
        result = ToolsCommon.convertUnit(v, fromU, toU, 'mass');
      } catch (e) {
        previewEl.innerHTML = 'Preview: conversion failed';
        toValueEl.textContent = '—';
        return;
      }
      if (!Number.isFinite(result)) {
        previewEl.innerHTML = 'Preview: conversion failed';
        toValueEl.textContent = '—';
        return;
      }
      toValueEl.textContent = smartFmt(result);
      previewEl.innerHTML = `Preview: ${fmtNum(v, 6)} ${fromU} = <span style="color:#0b1220;">${smartFmt(result)} ${toU}</span>`;
    }

    fromValueEl.addEventListener('input', renderPreview);
    fromUnitEl.addEventListener('change', renderPreview);
    toUnitEl.addEventListener('change', renderPreview);

    /* ============ Swap ============ */
    swapBtn.addEventListener('click', () => {
      const oldFrom = fromUnitEl.value;
      const oldTo = toUnitEl.value;
      fromUnitEl.value = oldTo;
      toUnitEl.value = oldFrom;
      const current = toValueEl.textContent.trim();
      if (current !== '—' && current !== '' && Number.isFinite(parseNum(current))) {
        fromValueEl.value = current;
      }
      clearAllErrors(section);
      hideResult(resultPanel);
      renderPreview();
    });

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      const raw = fromValueEl.value.trim();
      if (raw === '') {
        showError(fromValueEl, 'Enter a mass to convert.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      const v = parseNum(raw);
      if (!Number.isFinite(v)) {
        showError(fromValueEl, 'Enter a valid number.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      const fromU = fromUnitEl.value;
      const toU = toUnitEl.value;
      if (!fromU || !toU) {
        showError(fromUnitEl, 'Select both units.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      let result;
      try {
        result = ToolsCommon.convertUnit(v, fromU, toU, 'mass');
      } catch (e) {
        showError(fromValueEl, 'Conversion failed — check the units.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      if (!Number.isFinite(result)) {
        showError(fromValueEl, 'Conversion failed — check the units.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      // Also compute weight in newtons (assumes Earth's gravity) as a secondary quantity
      // Only compute this if we can determine the mass in kg.
      let massKg = null;
      try {
        massKg = ToolsCommon.convertUnit(v, fromU, 'kg', 'mass');
      } catch (e) { massKg = null; }
      const weightEarth = (Number.isFinite(massKg)) ? massKg * 9.8 : null;

      const ratio = v === 0 ? 0 : result / v;
      const shownResult = smartFmt(result);

      const tile1 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(v)}</div><div class="cgpa-summary-label">Input (${escapeHtml(fromU)})</div></div>`;
      const tile2 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${shownResult}</div><div class="cgpa-summary-label">Output (${escapeHtml(toU)})</div></div>`;
      const tile3 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${ratio === 0 ? '—' : smartFmt(ratio)}</div><div class="cgpa-summary-label">Ratio out/in</div></div>`;
      const tile4 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${escapeHtml(fromU)}→${escapeHtml(toU)}</div><div class="cgpa-summary-label">Conversion</div></div>`;

      let ctx = [];
      ctx.push(`🔹 ${smartFmt(v)} ${escapeHtml(fromU)} = <strong>${shownResult} ${escapeHtml(toU)}</strong>.`);
      if (ratio !== 0 && ratio !== 1) {
        if (ratio > 1) ctx.push(`🔹 One ${escapeHtml(fromU)} equals <strong>${smartFmt(ratio)} ${escapeHtml(toU)}</strong>.`);
        else ctx.push(`🔹 One ${escapeHtml(toU)} equals <strong>${smartFmt(1 / ratio)} ${escapeHtml(fromU)}</strong>.`);
      }
      ctx.push(`🔹 Category: <strong>Mass</strong>. Conversion path: convert ${escapeHtml(fromU)} to kilograms, then kilograms to ${escapeHtml(toU)}.`);
      if (Number.isFinite(weightEarth)) {
        ctx.push(`🔹 The same mass on Earth has a weight of <strong>${smartFmt(weightEarth)} N</strong> (W = mg, g = 9.8 m/s²). Weight is force, not mass.`);
        ctx.push(`🔹 On the Moon (g = 1.6 m/s²), the weight would be <strong>${smartFmt(massKg * 1.6)} N</strong>. The mass is unchanged.`);
      }

      // Extra context for specific unit pairs
      if ((fromU === 'kg' && toU === 'lb') || (fromU === 'lb' && toU === 'kg')) {
        ctx.push(`🔹 The pound is defined exactly as 0.45359237 kg. Any small deviation is only from display rounding.`);
      }
      if (fromU === 't' || toU === 't') {
        ctx.push(`🔹 This uses the <strong>metric tonne</strong> (1000 kg). The US short ton (907.185 kg) and UK long ton (1016.05 kg) are different.`);
      }
      if (fromU === 'oz' || toU === 'oz') {
        ctx.push(`🔹 This uses the avoirdupois ounce (28.3495 g), used for general goods. Troy ounces (31.1035 g) are used for gold and silver.`);
      }

      const html = `
        <div class="result-label">Mass conversion</div>
        <div class="cgpa-big-value">${shownResult}<span class="cgpa-big-scale">${escapeHtml(toU)}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">From ${smartFmt(v)} ${escapeHtml(fromU)}</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Conversion complete</span>
        </div>

        <div class="cgpa-summary">
          ${tile1}${tile2}${tile3}${tile4}
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Input: <strong>${smartFmt(v)} ${escapeHtml(fromU)}</strong>.</li>
            <li>Convert ${escapeHtml(fromU)} to kilograms (SI base unit for mass).</li>
            <li>Convert kilograms to ${escapeHtml(toU)}.</li>
            <li>Result: <strong>${shownResult} ${escapeHtml(toU)}</strong>.</li>
            ${Number.isFinite(massKg) ? `<li>Mass in kg (for reference): <strong>${smartFmt(massKg)} kg</strong>.</li>` : ''}
          </ol>
        </div>

        <div class="cgpa-context">
          ${ctx.map(l => `<p>${l}</p>`).join('')}
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    /* ============ Reset ============ */
    resetBtn.addEventListener('click', () => {
      fromValueEl.value = '';
      toValueEl.textContent = '—';
      rebuildUnitSelects();
      previewEl.innerHTML = 'Preview: enter a mass to convert';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

    /* ============ Init ============ */
    rebuildUnitSelects();
    renderPreview();

  })();
