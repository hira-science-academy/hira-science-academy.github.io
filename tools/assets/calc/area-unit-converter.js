'use strict';

/* area-unit-converter: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/area-unit-converter.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'area-unit-converter';

    const fromValueEl = document.getElementById('conv-from-value');
    const fromUnitEl  = document.getElementById('conv-from-unit');
    const toValueEl   = document.getElementById('conv-to-value');
    const toUnitEl    = document.getElementById('conv-to-unit');
    const swapBtn     = document.getElementById('conv-swap');
    const previewEl   = document.getElementById('live-preview');
    const calcBtn     = document.getElementById('calc-btn');
    const resetBtn    = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section     = document.querySelector('section[aria-label="Area unit converter inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    /* ============ Unit labels for the area category ============ */
    const UNIT_LABELS = {
      m2:   'm² (square metre)',
      km2:  'km² (square kilometre)',
      cm2:  'cm² (square centimetre)',
      mm2:  'mm² (square millimetre)',
      ha:   'ha (hectare)',
      acre: 'acre',
      ft2:  'ft² (square foot)',
      in2:  'in² (square inch)',
      yd2:  'yd² (square yard)',
      mi2:  'mi² (square mile)'
    };
    const UNIT_SYMBOL = { m2: 'm²', km2: 'km²', cm2: 'cm²', mm2: 'mm²', ha: 'ha', acre: 'acre', ft2: 'ft²', in2: 'in²', yd2: 'yd²', mi2: 'mi²' };
    function sym(k) { return UNIT_SYMBOL[k] || k; }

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
      const table = (ToolsCommon && ToolsCommon.CONVERSIONS && ToolsCommon.CONVERSIONS.area) || {};
      const keys = Object.keys(table);
      if (keys.length === 0) {
        fromUnitEl.innerHTML = '<option value="">—</option>';
        toUnitEl.innerHTML = '<option value="">—</option>';
        return;
      }
      const units = keys.map(k => ({ key: k, label: UNIT_LABELS[k] || k }));
      // Preferred defaults: m² → ft²
      const defaultFrom = units.some(u => u.key === 'm2') ? 'm2' : units[0].key;
      const defaultTo   = units.some(u => u.key === 'ft2') ? 'ft2' : (units[1] ? units[1].key : units[0].key);
      buildSelect(fromUnitEl, units, defaultFrom);
      buildSelect(toUnitEl, units, defaultTo);
    }

    /* ============ Preview ============ */
    function renderPreview() {
      const raw = fromValueEl.value.trim();
      if (raw === '') {
        previewEl.innerHTML = 'Preview: enter an area to convert';
        toValueEl.textContent = '—';
        return;
      }
      const v = parseNum(raw);
      if (!Number.isFinite(v)) {
        previewEl.innerHTML = 'Preview: enter a valid number';
        toValueEl.textContent = '—';
        return;
      }
      if (v < 0) {
        previewEl.innerHTML = 'Preview: an area cannot be negative';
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
        result = ToolsCommon.convertUnit(v, fromU, toU, 'area');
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
      previewEl.innerHTML = `Preview: ${fmtNum(v, 6)} ${escapeHtml(sym(fromU))} = <span style="color:#0b1220;">${smartFmt(result)} ${escapeHtml(sym(toU))}</span>`;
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

    /* ============ Land context ============ */
    function landContext(m2) {
      const notes = [];
      if (!Number.isFinite(m2) || m2 <= 0) return notes;
      const marla = m2 / 25.2929;
      const kanal = m2 / 505.857;
      const acre = m2 / 4046.86;
      const ha = m2 / 10000;
      if (m2 >= 25 && m2 <= 5000) notes.push(`≈ ${smartFmt(marla)} marla (Punjab standard).`);
      if (m2 >= 500 && m2 <= 50000) notes.push(`≈ ${smartFmt(kanal)} kanal.`);
      if (m2 >= 4000) notes.push(`≈ ${smartFmt(acre)} acre.`);
      if (m2 >= 10000) notes.push(`≈ ${smartFmt(ha)} hectare.`);
      return notes;
    }

    function areaCategory(m2) {
      if (!Number.isFinite(m2)) return { label: 'Area', cls: 'status-ok' };
      if (m2 < 0.01) return { label: 'Small object', cls: 'status-ok' };
      if (m2 < 1) return { label: 'Sheet / tile', cls: 'status-ok' };
      if (m2 < 30) return { label: 'Room / small plot', cls: 'status-ok' };
      if (m2 < 500) return { label: 'House / flat', cls: 'status-ok' };
      if (m2 < 5000) return { label: 'Plot / small field', cls: 'status-warn' };
      if (m2 < 100000) return { label: 'Large field', cls: 'status-warn' };
      return { label: 'Very large area', cls: 'status-alert' };
    }

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      const raw = fromValueEl.value.trim();
      if (raw === '') {
        showError(fromValueEl, 'Enter an area to convert.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      const v = parseNum(raw);
      if (!Number.isFinite(v)) {
        showError(fromValueEl, 'Enter a valid number.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      if (v < 0) {
        showError(fromValueEl, 'An area cannot be negative.');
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
        result = ToolsCommon.convertUnit(v, fromU, toU, 'area');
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

      // Convert to m² for context
      let m2 = null;
      try {
        m2 = ToolsCommon.convertUnit(v, fromU, 'm2', 'area');
      } catch (e) { m2 = null; }

      const ratio = v === 0 ? 0 : result / v;
      const shownResult = smartFmt(result);
      const cat = areaCategory(m2);

      const tile1 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(v)}</div><div class="cgpa-summary-label">Input (${escapeHtml(sym(fromU))})</div></div>`;
      const tile2 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${shownResult}</div><div class="cgpa-summary-label">Output (${escapeHtml(sym(toU))})</div></div>`;
      const tile3 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${ratio === 0 ? '—' : smartFmt(ratio)}</div><div class="cgpa-summary-label">Ratio out/in</div></div>`;
      const tile4 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${m2 != null ? smartFmt(m2) : '—'}</div><div class="cgpa-summary-label">In m²</div></div>`;

      let ctx = [];
      ctx.push(`🔹 ${smartFmt(v)} ${escapeHtml(sym(fromU))} = <strong>${shownResult} ${escapeHtml(sym(toU))}</strong>.`);
      if (m2 != null) ctx.push(`🔹 In SI: <strong>${smartFmt(m2)} m²</strong>.`);
      if (ratio !== 0 && ratio !== 1) {
        if (ratio > 1) ctx.push(`🔹 One ${escapeHtml(sym(fromU))} equals <strong>${smartFmt(ratio)} ${escapeHtml(sym(toU))}</strong>.`);
        else ctx.push(`🔹 One ${escapeHtml(sym(toU))} equals <strong>${smartFmt(1 / ratio)} ${escapeHtml(sym(fromU))}</strong>.`);
      }
      ctx.push(`🔹 Category: <strong>${escapeHtml(cat.label)}</strong>.`);
      ctx.push(`🔹 Reminder: area factors are the <strong>square</strong> of the corresponding length factors. 1 m² = 10,000 cm² (not 100).`);

      // Land unit context (Pakistani)
      if (m2 != null) {
        const land = landContext(m2);
        land.forEach(n => ctx.push(`🔹 ${escapeHtml(n)}`));
      }

      // Unit-specific notes
      if (fromU === 'ha' || toU === 'ha') {
        ctx.push(`🔹 A hectare is exactly 10,000 m² = 2.471 acres. Standard agricultural unit in Pakistan.`);
      }
      if (fromU === 'acre' || toU === 'acre') {
        ctx.push(`🔹 An acre is exactly 4046.8564224 m² = 4840 yd² = 43,560 ft². In Punjab, 1 acre = 8 kanal.`);
      }
      if ((fromU === 'm2' && toU === 'cm2') || (fromU === 'cm2' && toU === 'm2')) {
        ctx.push(`🔹 The m²/cm² factor is 10,000 — the square of the linear factor 100.`);
      }
      if ((fromU === 'm2' && toU === 'ft2') || (fromU === 'ft2' && toU === 'm2')) {
        ctx.push(`🔹 1 m² = 10.7639 ft². The factor is 3.28084², squared from the length factor.`);
      }

      const html = `
        <div class="result-label">Area conversion</div>
        <div class="cgpa-big-value">${shownResult}<span class="cgpa-big-scale">${escapeHtml(sym(toU))}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">From ${smartFmt(v)} ${escapeHtml(sym(fromU))}</p>
        <div style="text-align:center;">
          <span class="status-badge ${cat.cls}">✓ ${escapeHtml(cat.label)}</span>
        </div>

        <div class="cgpa-summary">
          ${tile1}${tile2}${tile3}${tile4}
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Input: <strong>${smartFmt(v)} ${escapeHtml(sym(fromU))}</strong>.</li>
            <li>Convert ${escapeHtml(sym(fromU))} to square metres (SI base unit for area).</li>
            <li>Convert square metres to ${escapeHtml(sym(toU))}.</li>
            <li>Result: <strong>${shownResult} ${escapeHtml(sym(toU))}</strong>.</li>
            ${m2 != null ? `<li>Area in m² (for reference): \\( \\mathbf{${smartFmt(m2)} m^{2}} \\).</li>` : ''}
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
      previewEl.innerHTML = 'Preview: enter an area to convert';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

    /* ============ Init ============ */
    rebuildUnitSelects();
    renderPreview();

  })();
  
