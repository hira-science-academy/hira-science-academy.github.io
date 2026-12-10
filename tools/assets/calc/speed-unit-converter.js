/* speed-unit-converter: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'speed-unit-converter';

    const fromValueEl = document.getElementById('conv-from-value');
    const fromUnitEl  = document.getElementById('conv-from-unit');
    const toValueEl   = document.getElementById('conv-to-value');
    const toUnitEl    = document.getElementById('conv-to-unit');
    const swapBtn     = document.getElementById('conv-swap');
    const previewEl   = document.getElementById('live-preview');
    const calcBtn     = document.getElementById('calc-btn');
    const resetBtn    = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section     = document.querySelector('section[aria-label="Speed unit converter inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    /* ============ Unit labels for the speed category ============ */
    const UNIT_LABELS = {
      ms:  'm/s (metres per second)',
      kmh: 'km/h (kilometres per hour)',
      mph: 'mph (miles per hour)',
      kn:  'kn (knots, nautical mph)',
      fts: 'ft/s (feet per second)'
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
      const table = (ToolsCommon && ToolsCommon.CONVERSIONS && ToolsCommon.CONVERSIONS.speed) || {};
      const keys = Object.keys(table);
      if (keys.length === 0) {
        fromUnitEl.innerHTML = '<option value="">—</option>';
        toUnitEl.innerHTML = '<option value="">—</option>';
        return;
      }
      const units = keys.map(k => ({ key: k, label: UNIT_LABELS[k] || k }));
      // Preferred defaults: km/h → m/s
      const defaultFrom = units.some(u => u.key === 'kmh') ? 'kmh' : units[0].key;
      const defaultTo   = units.some(u => u.key === 'ms')  ? 'ms'  : (units[1] ? units[1].key : units[0].key);
      buildSelect(fromUnitEl, units, defaultFrom);
      buildSelect(toUnitEl, units, defaultTo);
    }

    /* ============ Preview ============ */
    function renderPreview() {
      const raw = fromValueEl.value.trim();
      if (raw === '') {
        previewEl.innerHTML = 'Preview: enter a speed to convert';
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
        result = ToolsCommon.convertUnit(v, fromU, toU, 'speed');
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

    /* ============ Speed context ============ */
    function speedCategory(kmh) {
      if (!Number.isFinite(kmh)) return { label: 'Speed', cls: 'status-ok' };
      const a = Math.abs(kmh);
      if (a < 2)  return { label: 'Extremely slow', cls: 'status-ok' };
      if (a < 8)  return { label: 'Walking pace', cls: 'status-ok' };
      if (a < 20) return { label: 'Jogging / cycling', cls: 'status-ok' };
      if (a < 60) return { label: 'City driving', cls: 'status-ok' };
      if (a < 130) return { label: 'Motorway speed', cls: 'status-warn' };
      if (a < 350) return { label: 'High-speed rail / propeller aircraft', cls: 'status-warn' };
      if (a < 1000) return { label: 'Airliner cruise range', cls: 'status-warn' };
      if (a < 2000) return { label: 'Supersonic (Mach 1+)', cls: 'status-alert' };
      return { label: 'Extreme high speed', cls: 'status-alert' };
    }

    function speedContext(kmh, ms) {
      const notes = [];
      if (!Number.isFinite(kmh)) return notes;
      const a = Math.abs(kmh);
      if (Math.abs(a - 5) < 0.5) notes.push('Normal walking pace.');
      if (Math.abs(a - 10) < 1) notes.push('Recreational jogging speed.');
      if (Math.abs(a - 43) < 2) notes.push('Top sprinting speed of an elite athlete (Usain Bolt range).');
      if (a >= 30 && a <= 60) notes.push('Typical city driving speed in Pakistan (heavily traffic-dependent).');
      if (a >= 100 && a <= 120) notes.push('Pakistani motorway speed range (M-2 limit is 120 km/h for cars).');
      if (a >= 800 && a <= 950) notes.push('Typical airliner cruise speed (PIA jet range).');
      if (Math.abs(a - 1234.8) < 10) notes.push('Speed of sound in dry air at 20 °C — Mach 1.');
      if (Math.abs(ms - 343) < 3) notes.push('Speed of sound.');
      if (a >= 1e8) notes.push('Approaching the speed of light (3 × 10⁸ m/s). Relativistic effects apply.');
      return notes;
    }

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      const raw = fromValueEl.value.trim();
      if (raw === '') {
        showError(fromValueEl, 'Enter a speed to convert.');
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
        result = ToolsCommon.convertUnit(v, fromU, toU, 'speed');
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

      // Convert to km/h and m/s for context
      let kmh = null, ms = null;
      try {
        kmh = ToolsCommon.convertUnit(v, fromU, 'kmh', 'speed');
        ms  = ToolsCommon.convertUnit(v, fromU, 'ms',  'speed');
      } catch (e) { /* ignore */ }

      const ratio = v === 0 ? 0 : result / v;
      const shownResult = smartFmt(result);
      const cat = speedCategory(kmh);

      const tile1 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(v)}</div><div class="cgpa-summary-label">Input (${escapeHtml(fromU)})</div></div>`;
      const tile2 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${shownResult}</div><div class="cgpa-summary-label">Output (${escapeHtml(toU)})</div></div>`;
      const tile3 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${kmh != null ? smartFmt(kmh) : '—'}</div><div class="cgpa-summary-label">km/h</div></div>`;
      const tile4 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${ms != null ? smartFmt(ms) : '—'}</div><div class="cgpa-summary-label">m/s</div></div>`;

      let ctx = [];
      ctx.push(`🔹 ${smartFmt(v)} ${escapeHtml(fromU)} = <strong>${shownResult} ${escapeHtml(toU)}</strong>.`);
      if (kmh != null && ms != null) {
        ctx.push(`🔹 On both reference units: <strong>${smartFmt(kmh)} km/h · ${smartFmt(ms)} m/s</strong>.`);
      }
      if (ratio !== 0 && ratio !== 1) {
        if (ratio > 1) ctx.push(`🔹 One ${escapeHtml(fromU)} equals <strong>${smartFmt(ratio)} ${escapeHtml(toU)}</strong>.`);
        else ctx.push(`🔹 One ${escapeHtml(toU)} equals <strong>${smartFmt(1 / ratio)} ${escapeHtml(fromU)}</strong>.`);
      }
      ctx.push(`🔹 Category: <strong>${escapeHtml(cat.label)}</strong>.`);

      // Domain-specific notes
      const notes = speedContext(kmh, ms);
      notes.forEach(n => ctx.push(`🔹 ${escapeHtml(n)}`));

      // Unit-pair notes
      if ((fromU === 'kmh' && toU === 'ms') || (fromU === 'ms' && toU === 'kmh')) {
        ctx.push(`🔹 The km/h ↔ m/s factor is 5/18 (or 3.6 in the opposite direction). This is the most useful speed conversion in BISE physics.`);
      }
      if (fromU === 'kn' || toU === 'kn') {
        ctx.push(`🔹 Knots use the <strong>nautical mile</strong> (1852 m exactly), which is about 15% larger than the statute mile used by mph.`);
      }
      if (fromU === 'mph' || toU === 'mph') {
        ctx.push(`🔹 mph uses the <strong>statute mile</strong> (1609.344 m). Note that knots are different.`);
      }
      if (fromU === 'fts' || toU === 'fts') {
        ctx.push(`🔹 Feet per second is common in older US or pre-metric problems. Gravity in imperial units is about 32 ft/s².`);
      }

      const html = `
        <div class="result-label">Speed conversion</div>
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
            <li>Convert ${escapeHtml(fromU)} to metres per second (SI base unit for speed).</li>
            <li>Convert metres per second to ${escapeHtml(toU)}.</li>
            <li>Result: <strong>${shownResult} ${escapeHtml(toU)}</strong>.</li>
            ${kmh != null && ms != null ? `<li>In km/h: <strong>${smartFmt(kmh)}</strong>; in m/s: <strong>${smartFmt(ms)}</strong>.</li>` : ''}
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
      previewEl.innerHTML = 'Preview: enter a speed to convert';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

    /* ============ Init ============ */
    rebuildUnitSelects();
    renderPreview();

  })();
