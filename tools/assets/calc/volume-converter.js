/* volume-converter: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'volume-converter';

    const fromValueEl = document.getElementById('conv-from-value');
    const fromUnitEl  = document.getElementById('conv-from-unit');
    const toValueEl   = document.getElementById('conv-to-value');
    const toUnitEl    = document.getElementById('conv-to-unit');
    const swapBtn     = document.getElementById('conv-swap');
    const previewEl   = document.getElementById('live-preview');
    const calcBtn     = document.getElementById('calc-btn');
    const resetBtn    = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section     = document.querySelector('section[aria-label="Volume converter inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    /* ============ Unit labels for the volume category ============ */
    const UNIT_LABELS = {
      L:   'L (litre)',
      mL:  'mL (millilitre)',
      m3:  'm³ (cubic metre)',
      cm3: 'cm³ (cubic centimetre)',
      gal: 'gal (US gallon)',
      ft3: 'ft³ (cubic foot)'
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
      const table = (ToolsCommon && ToolsCommon.CONVERSIONS && ToolsCommon.CONVERSIONS.volume) || {};
      const keys = Object.keys(table);
      if (keys.length === 0) {
        fromUnitEl.innerHTML = '<option value="">—</option>';
        toUnitEl.innerHTML = '<option value="">—</option>';
        return;
      }
      const units = keys.map(k => ({ key: k, label: UNIT_LABELS[k] || k }));
      // Preferred defaults: L → gal
      const defaultFrom = units.some(u => u.key === 'L') ? 'L' : units[0].key;
      const defaultTo   = units.some(u => u.key === 'gal') ? 'gal' : (units[1] ? units[1].key : units[0].key);
      buildSelect(fromUnitEl, units, defaultFrom);
      buildSelect(toUnitEl, units, defaultTo);
    }

    /* ============ Preview ============ */
    function renderPreview() {
      const raw = fromValueEl.value.trim();
      if (raw === '') {
        previewEl.innerHTML = 'Preview: enter a volume to convert';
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
        result = ToolsCommon.convertUnit(v, fromU, toU, 'volume');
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
      previewEl.innerHTML = `Preview: ${fmtNum(v, 6)} ${escapeHtml(fromU)} = <span style="color:#0b1220;">${smartFmt(result)} ${escapeHtml(toU)}</span>`;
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

    /* ============ Volume context ============ */
    function volumeCategory(litres) {
      if (!Number.isFinite(litres)) return { label: 'Volume', cls: 'status-ok' };
      if (litres < 0.005) return { label: 'Drop / medicine dose', cls: 'status-ok' };
      if (litres < 0.05) return { label: 'Teaspoon / tablespoon', cls: 'status-ok' };
      if (litres < 0.5) return { label: 'Glass / cup', cls: 'status-ok' };
      if (litres < 2) return { label: 'Bottle', cls: 'status-ok' };
      if (litres < 60) return { label: 'Fuel tank / water storage', cls: 'status-ok' };
      if (litres < 1000) return { label: 'Large tank / small pool', cls: 'status-warn' };
      if (litres < 100000) return { label: 'Water tanker / pool', cls: 'status-warn' };
      return { label: 'Very large volume', cls: 'status-alert' };
    }

    function volumeContext(litres) {
      const notes = [];
      if (!Number.isFinite(litres) || litres <= 0) return notes;
      if (Math.abs(litres - 0.005) < 0.001) notes.push('About one teaspoon — the standard medicine dose.');
      if (Math.abs(litres - 0.24) < 0.01) notes.push('About one standard cooking cup (240 mL).');
      if (Math.abs(litres - 0.5) < 0.02) notes.push('A standard small water bottle (500 mL).');
      if (Math.abs(litres - 1.5) < 0.05) notes.push('A family-size soft drink bottle (1.5 L).');
      if (Math.abs(litres - 5) < 0.2) notes.push('A small water tanker (5000 L) holds this amount.');
      if (Math.abs(litres - 10) < 0.5) notes.push('A large water tanker (10,000 L).');
      if (litres >= 40 && litres <= 65) notes.push('Typical passenger car fuel tank range (40–60 L).');
      if (litres >= 300 && litres <= 1100) notes.push('Typical rooftop domestic water tank range.');
      if (litres >= 500 && litres <= 1500) notes.push('One cubic metre = 1000 L — a cube about 1 m on each side.');
      return notes;
    }

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      const raw = fromValueEl.value.trim();
      if (raw === '') {
        showError(fromValueEl, 'Enter a volume to convert.');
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
        result = ToolsCommon.convertUnit(v, fromU, toU, 'volume');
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

      // Convert to litres for context
      let litres = null;
      try {
        litres = ToolsCommon.convertUnit(v, fromU, 'L', 'volume');
      } catch (e) { litres = null; }

      const ratio = v === 0 ? 0 : result / v;
      const shownResult = smartFmt(result);
      const cat = volumeCategory(litres);

      const tile1 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(v)}</div><div class="cgpa-summary-label">Input (${escapeHtml(fromU)})</div></div>`;
      const tile2 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${shownResult}</div><div class="cgpa-summary-label">Output (${escapeHtml(toU)})</div></div>`;
      const tile3 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${ratio === 0 ? '—' : smartFmt(ratio)}</div><div class="cgpa-summary-label">Ratio out/in</div></div>`;
      const tile4 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${litres != null ? smartFmt(litres) : '—'}</div><div class="cgpa-summary-label">In litres</div></div>`;

      let ctx = [];
      ctx.push(`🔹 ${smartFmt(v)} ${escapeHtml(fromU)} = <strong>${shownResult} ${escapeHtml(toU)}</strong>.`);
      if (litres != null) ctx.push(`🔹 In SI: <strong>${smartFmt(litres)} L</strong>.`);
      if (ratio !== 0 && ratio !== 1) {
        if (ratio > 1) ctx.push(`🔹 One ${escapeHtml(fromU)} equals <strong>${smartFmt(ratio)} ${escapeHtml(toU)}</strong>.`);
        else ctx.push(`🔹 One ${escapeHtml(toU)} equals <strong>${smartFmt(1 / ratio)} ${escapeHtml(fromU)}</strong>.`);
      }
      ctx.push(`🔹 Category: <strong>${escapeHtml(cat.label)}</strong>.`);
      ctx.push(`🔹 Reminder: volume factors are the <strong>cube</strong> of length factors. 1 m³ = 1,000,000 cm³ (not 1000).`);

      // Real-world context
      const contextNotes = volumeContext(litres);
      contextNotes.forEach(n => ctx.push(`🔹 ${escapeHtml(n)}`));

      // Unit-specific notes
      if ((fromU === 'mL' && toU === 'cm3') || (fromU === 'cm3' && toU === 'mL')) {
        ctx.push(`🔹 1 mL = 1 cm³ exactly, by definition since 1964. They are interchangeable in physics and chemistry.`);
      }
      if (fromU === 'gal' || toU === 'gal') {
        ctx.push(`🔹 This uses the <strong>US liquid gallon</strong> (3.785 L). The UK imperial gallon is 4.546 L — about 20% larger.`);
      }
      if ((fromU === 'm3' && toU === 'cm3') || (fromU === 'cm3' && toU === 'm3')) {
        ctx.push(`🔹 The m³/cm³ factor is 1,000,000 — the cube of the linear factor 100.`);
      }
      if ((fromU === 'm3' && toU === 'L') || (fromU === 'L' && toU === 'm3')) {
        ctx.push(`🔹 1 m³ = 1000 L. This relationship is exact and is one of the most useful volume anchors to memorise.`);
      }
      if (fromU === 'ft3' || toU === 'ft3') {
        ctx.push(`🔹 1 ft³ = 28.3168 L. The cubic foot is significantly larger than a litre.`);
      }

      const html = `
        <div class="result-label">Volume conversion</div>
        <div class="cgpa-big-value">${shownResult}<span class="cgpa-big-scale">${escapeHtml(toU)}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">From ${smartFmt(v)} ${escapeHtml(fromU)}</p>
        <div style="text-align:center;">
          <span class="status-badge ${cat.cls}">✓ ${escapeHtml(cat.label)}</span>
        </div>

        <div class="cgpa-summary">
          ${tile1}${tile2}${tile3}${tile4}
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Input: <strong>${smartFmt(v)} ${escapeHtml(fromU)}</strong>.</li>
            <li>Convert ${escapeHtml(fromU)} to cubic metres (SI base unit for volume).</li>
            <li>Convert cubic metres to ${escapeHtml(toU)}.</li>
            <li>Result: <strong>${shownResult} ${escapeHtml(toU)}</strong>.</li>
            ${litres != null ? `<li>Volume in litres (for reference): <strong>${smartFmt(litres)} L</strong>.</li>` : ''}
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
      previewEl.innerHTML = 'Preview: enter a volume to convert';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

    /* ============ Init ============ */
    rebuildUnitSelects();
    renderPreview();

  })();
