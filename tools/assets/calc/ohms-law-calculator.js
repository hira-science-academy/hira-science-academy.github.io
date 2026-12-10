/* ohms-law-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'ohms-law-calculator';

    const modeBtns   = document.querySelectorAll('.mode-toggle button');
    const panelV     = document.getElementById('panel-v');
    const panelI     = document.getElementById('panel-i');
    const panelR     = document.getElementById('panel-r');

    /* Find V */
    const vI = document.getElementById('v-i'), vIUnit = document.getElementById('v-i-unit');
    const vR = document.getElementById('v-r'), vRUnit = document.getElementById('v-r-unit');
    const vOut = document.getElementById('v-out');

    /* Find I */
    const iV = document.getElementById('i-v'), iVUnit = document.getElementById('i-v-unit');
    const iR = document.getElementById('i-r'), iRUnit = document.getElementById('i-r-unit');
    const iOut = document.getElementById('i-out');

    /* Find R */
    const rV = document.getElementById('r-v'), rVUnit = document.getElementById('r-v-unit');
    const rI = document.getElementById('r-i'), rIUnit = document.getElementById('r-i-unit');
    const rOut = document.getElementById('r-out');

    const previewEl = document.getElementById('live-preview');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.querySelector('section[aria-label="Ohm\'s law calculator inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    let mode = 'v';

    /* ============ Unit conversions ============ */
    const VOLT_TO_V = { V: 1, kV: 1000 };
    const CURR_TO_A = { A: 1, mA: 0.001 };
    const RES_TO_OHM = { ohm: 1, kohm: 1000 };

    function voltToV(v, u) { return v * VOLT_TO_V[u]; }
    function currToA(v, u) { return v * CURR_TO_A[u]; }
    function resToOhm(v, u) { return v * RES_TO_OHM[u]; }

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
    function round3(x) { return Math.round(x * 1000) / 1000; }
    function round6(x) { return Math.round(x * 1e6) / 1e6; }
    function escapeHtml(s) {
      return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
    }
    function smartFmt(x) {
      if (!Number.isFinite(x)) return '—';
      const abs = Math.abs(x);
      if (abs === 0) return '0';
      if (abs >= 0.01 && abs < 1e6) return fmtNum(round6(x), 6);
      return x.toExponential(3);
    }

    function voltScale(v) {
      const a = Math.abs(v);
      if (a < 1.6) return 'low-voltage electronics range';
      if (a < 5) return 'typical battery range (1.5–4.5 V)';
      if (a < 12) return 'USB or small battery range';
      if (a < 50) return 'low-voltage DC (car, adapter)';
      if (a < 250) return 'household mains range (220–240 V in Pakistan)';
      if (a < 1500) return 'industrial DC or 3-phase AC range';
      if (a < 50000) return 'distribution grid range';
      return 'high-voltage transmission range';
    }

    function currScale(i) {
      const a = Math.abs(i);
      if (a < 0.001) return 'microamp range (sensor, leakage)';
      if (a < 0.02) return 'LED indicator range (a few mA)';
      if (a < 0.1) return 'small signal electronics';
      if (a < 0.5) return 'ceiling fan / small appliance';
      if (a < 2) return 'refrigerator / medium appliance';
      if (a < 10) return 'kettle, iron or air conditioner range';
      if (a < 100) return 'heavy industrial or high-power load';
      return 'grid-scale current';
    }

    function resScale(r) {
      const a = Math.abs(r);
      if (a < 0.1) return 'very low (wire, shunt, contact)';
      if (a < 10) return 'low (heating element, high-power device)';
      if (a < 100) return 'moderate (light bulb, small motor)';
      if (a < 1000) return 'common resistor range (220 Ω – 1 kΩ)';
      if (a < 100000) return 'kilohm range (LED resistor, sensor)';
      if (a < 1e6) return 'megohm range (insulation, human body dry)';
      return 'very high (air gap, good insulator)';
    }

    /* ============ Mode switching ============ */
    modeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        modeBtns.forEach(b => {
          const on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        panelV.classList.toggle('hidden', mode !== 'v');
        panelI.classList.toggle('hidden', mode !== 'i');
        panelR.classList.toggle('hidden', mode !== 'r');
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Preview ============ */
    function renderPreview() {
      if (mode === 'v') {
        const iRaw = vI.value.trim(), rRaw = vR.value.trim();
        if (!iRaw && !rRaw) { previewEl.innerHTML = 'Preview: enter current and resistance'; return; }
        const I = parseNum(iRaw), R = parseNum(rRaw);
        if (!Number.isFinite(I) || !Number.isFinite(R)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        const IA = currToA(I, vIUnit.value);
        const RO = resToOhm(R, vRUnit.value);
        const VV = IA * RO;
        const shown = vOut.value === 'V' ? VV : VV / 1000;
        previewEl.innerHTML = `Preview: V = <span style="color:#0b1220;">${smartFmt(shown)} ${vOut.value}</span>`;
      } else if (mode === 'i') {
        const vRaw = iV.value.trim(), rRaw = iR.value.trim();
        if (!vRaw && !rRaw) { previewEl.innerHTML = 'Preview: enter voltage and resistance'; return; }
        const V = parseNum(vRaw), R = parseNum(rRaw);
        if (!Number.isFinite(V) || !Number.isFinite(R)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        const VV = voltToV(V, iVUnit.value);
        const RO = resToOhm(R, iRUnit.value);
        if (RO === 0) { previewEl.innerHTML = 'Preview: resistance must be greater than 0 (division by zero)'; return; }
        const IA = VV / RO;
        const shown = iOut.value === 'A' ? IA : IA * 1000;
        previewEl.innerHTML = `Preview: I = <span style="color:#0b1220;">${smartFmt(shown)} ${iOut.value}</span>`;
      } else {
        const vRaw = rV.value.trim(), iRaw = rI.value.trim();
        if (!vRaw && !iRaw) { previewEl.innerHTML = 'Preview: enter voltage and current'; return; }
        const V = parseNum(vRaw), I = parseNum(iRaw);
        if (!Number.isFinite(V) || !Number.isFinite(I)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        const VV = voltToV(V, rVUnit.value);
        const IA = currToA(I, rIUnit.value);
        if (IA === 0) { previewEl.innerHTML = 'Preview: current must be non-zero (division by zero)'; return; }
        const RO = VV / IA;
        const shown = rOut.value === 'ohm' ? RO : RO / 1000;
        previewEl.innerHTML = `Preview: R = <span style="color:#0b1220;">${smartFmt(shown)} ${rOut.value === 'ohm' ? 'Ω' : 'kΩ'}</span>`;
      }
    }

    [vI, vR, iV, iR, rV, rI].forEach(el => {
      if (el) el.addEventListener('input', renderPreview);
    });
    [vIUnit, vRUnit, vOut, iVUnit, iRUnit, iOut, rVUnit, rIUnit, rOut].forEach(el => {
      if (el) el.addEventListener('change', () => { clearAllErrors(section); hideResult(resultPanel); renderPreview(); });
    });

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      if (mode === 'v') calcV();
      else if (mode === 'i') calcI();
      else calcR();
    }

    /* ============ Find V ============ */
    function calcV() {
      const iRaw = vI.value.trim(), rRaw = vR.value.trim();
      if (iRaw === '') { showError(vI, 'Enter the current.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (rRaw === '') { showError(vR, 'Enter the resistance.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const I = parseNum(iRaw), R = parseNum(rRaw);
      if (!Number.isFinite(I)) { showError(vI, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(R)) { showError(vR, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (R < 0) { showError(vR, 'Resistance cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const IA = currToA(I, vIUnit.value);
      const RO = resToOhm(R, vRUnit.value);
      const VV = IA * RO;
      const kV = VV / 1000;
      const outUnit = vOut.value;
      const shown = outUnit === 'V' ? VV : kV;

      const scale = voltScale(VV);
      let ctx = [];
      ctx.push(`🔹 Voltage: <strong>${smartFmt(shown)} ${outUnit}</strong> (= ${smartFmt(VV)} V · ${smartFmt(kV)} kV).`);
      ctx.push(`🔹 Scale: this is in the <strong>${scale}</strong>.`);
      if (Math.abs(VV - 220) < 11) ctx.push(`🔹 This is close to the Pakistani household mains voltage (220 V).`);
      if (Math.abs(VV - 5) < 0.5) ctx.push(`🔹 This matches a standard USB port voltage (5 V).`);
      if (Math.abs(VV - 1.5) < 0.2) ctx.push(`🔹 This matches a single AA battery (1.5 V).`);
      if (Math.abs(VV - 12) < 0.6) ctx.push(`🔹 This matches a car battery voltage (12 V nominal).`);
      ctx.push(`🔹 Power dissipated by the resistor: P = V × I = ${smartFmt(VV)} × ${smartFmt(IA)} = <strong>${smartFmt(VV * IA)} W</strong>.`);

      const html = `
        <div class="result-label">Voltage (V = I × R)</div>
        <div class="cgpa-big-value">${smartFmt(shown)}<span class="cgpa-big-scale">${outUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${smartFmt(VV)} V</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Voltage computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(I, 4)}</div><div class="cgpa-summary-label">I (${vIUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(R, 4)}</div><div class="cgpa-summary-label">R (${vRUnit.value === 'ohm' ? 'Ω' : 'kΩ'})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(shown)}</div><div class="cgpa-summary-label">V (${outUnit})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(VV)}</div><div class="cgpa-summary-label">V (V)</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: V = I × R.</li>
            <li>Convert to SI: I = ${fmtNum(I, 4)} ${vIUnit.value} = ${smartFmt(IA)} A; R = ${fmtNum(R, 4)} ${vRUnit.value === 'ohm' ? 'Ω' : 'kΩ'} = ${smartFmt(RO)} Ω.</li>
            <li>Voltage in V: ${smartFmt(IA)} × ${smartFmt(RO)} = <strong>${smartFmt(VV)} V</strong>.</li>
            <li>In kV: ${smartFmt(VV)} / 1000 = <strong>${smartFmt(kV)} kV</strong>.</li>
            <li>Result in your chosen unit: <strong>${smartFmt(shown)} ${outUnit}</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          ${ctx.map(l => `<p>${l}</p>`).join('')}
          <p>🔹 Unit check: A × Ω = V ✓</p>
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Find I ============ */
    function calcI() {
      const vRaw = iV.value.trim(), rRaw = iR.value.trim();
      if (vRaw === '') { showError(iV, 'Enter the voltage.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (rRaw === '') { showError(iR, 'Enter the resistance.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const V = parseNum(vRaw), R = parseNum(rRaw);
      if (!Number.isFinite(V)) { showError(iV, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(R)) { showError(iR, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (R < 0) { showError(iR, 'Resistance cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const VV = voltToV(V, iVUnit.value);
      const RO = resToOhm(R, iRUnit.value);
      if (RO === 0) { showError(iR, 'Resistance must be greater than 0 (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const IA = VV / RO;
      const mA = IA * 1000;
      const outUnit = iOut.value;
      const shown = outUnit === 'A' ? IA : mA;

      const scale = currScale(IA);
      let ctx = [];
      ctx.push(`🔹 Current: <strong>${smartFmt(shown)} ${outUnit}</strong> (= ${smartFmt(IA)} A · ${smartFmt(mA)} mA).`);
      ctx.push(`🔹 Scale: this is in the <strong>${scale}</strong>.`);
      ctx.push(`🔹 Power dissipated by the resistor: P = V × I = ${smartFmt(VV)} × ${smartFmt(IA)} = <strong>${smartFmt(VV * IA)} W</strong>.`);
      if (Math.abs(IA) > 10) ctx.push(`⚠️ Current above 10 A — this is at or above the limit of typical household circuit breakers.`);
      if (Math.abs(IA) > 16) ctx.push(`⚠️ Current above 16 A — requires heavy-duty wiring and dedicated protection.`);

      const html = `
        <div class="result-label">Current (I = V / R)</div>
        <div class="cgpa-big-value">${smartFmt(shown)}<span class="cgpa-big-scale">${outUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${smartFmt(IA)} A</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Current computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(V, 4)}</div><div class="cgpa-summary-label">V (${iVUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(R, 4)}</div><div class="cgpa-summary-label">R (${iRUnit.value === 'ohm' ? 'Ω' : 'kΩ'})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(shown)}</div><div class="cgpa-summary-label">I (${outUnit})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(IA)}</div><div class="cgpa-summary-label">I (A)</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: V = IR → I = V / R.</li>
            <li>Convert to SI: V = ${fmtNum(V, 4)} ${iVUnit.value} = ${smartFmt(VV)} V; R = ${fmtNum(R, 4)} ${iRUnit.value === 'ohm' ? 'Ω' : 'kΩ'} = ${smartFmt(RO)} Ω.</li>
            <li>Current in A: ${smartFmt(VV)} / ${smartFmt(RO)} = <strong>${smartFmt(IA)} A</strong>.</li>
            <li>In mA: ${smartFmt(IA)} × 1000 = <strong>${smartFmt(mA)} mA</strong>.</li>
            <li>Result in your chosen unit: <strong>${smartFmt(shown)} ${outUnit}</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          ${ctx.map(l => `<p>${l}</p>`).join('')}
          <p>🔹 Unit check: V / Ω = A ✓</p>
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Find R ============ */
    function calcR() {
      const vRaw = rV.value.trim(), iRaw = rI.value.trim();
      if (vRaw === '') { showError(rV, 'Enter the voltage.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (iRaw === '') { showError(rI, 'Enter the current.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const V = parseNum(vRaw), I = parseNum(iRaw);
      if (!Number.isFinite(V)) { showError(rV, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(I)) { showError(rI, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const VV = voltToV(V, rVUnit.value);
      const IA = currToA(I, rIUnit.value);
      if (IA === 0) { showError(rI, 'Current must be non-zero (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const RO = VV / IA;
      const kohm = RO / 1000;
      const outUnit = rOut.value;
      const shown = outUnit === 'ohm' ? RO : kohm;
      const shownLabel = outUnit === 'ohm' ? 'Ω' : 'kΩ';

      const scale = resScale(RO);
      let ctx = [];
      ctx.push(`🔹 Resistance: <strong>${smartFmt(shown)} ${shownLabel}</strong> (= ${smartFmt(RO)} Ω · ${smartFmt(kohm)} kΩ).`);
      ctx.push(`🔹 Scale: this is in the <strong>${scale}</strong>.`);
      ctx.push(`🔹 Power dissipated by this resistance at the given current: P = I²R = (${smartFmt(IA)})² × ${smartFmt(RO)} = <strong>${smartFmt(IA * IA * RO)} W</strong>.`);
      if (RO < 1) ctx.push(`⚠️ Below 1 Ω — this is wire-level resistance. Real loads usually have more.`);
      if (RO > 1e6) ctx.push(`🔹 Above 1 MΩ — characteristic of insulation and very low current applications.`);

      const html = `
        <div class="result-label">Resistance (R = V / I)</div>
        <div class="cgpa-big-value">${smartFmt(shown)}<span class="cgpa-big-scale">${shownLabel}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${smartFmt(RO)} Ω</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Resistance computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(V, 4)}</div><div class="cgpa-summary-label">V (${rVUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(I, 4)}</div><div class="cgpa-summary-label">I (${rIUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(shown)}</div><div class="cgpa-summary-label">R (${shownLabel})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(RO)}</div><div class="cgpa-summary-label">R (Ω)</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: V = IR → R = V / I.</li>
            <li>Convert to SI: V = ${fmtNum(V, 4)} ${rVUnit.value} = ${smartFmt(VV)} V; I = ${fmtNum(I, 4)} ${rIUnit.value} = ${smartFmt(IA)} A.</li>
            <li>Resistance in Ω: ${smartFmt(VV)} / ${smartFmt(IA)} = <strong>${smartFmt(RO)} Ω</strong>.</li>
            <li>In kΩ: ${smartFmt(RO)} / 1000 = <strong>${smartFmt(kohm)} kΩ</strong>.</li>
            <li>Result in your chosen unit: <strong>${smartFmt(shown)} ${shownLabel}</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          ${ctx.map(l => `<p>${l}</p>`).join('')}
          <p>🔹 Unit check: V / A = Ω ✓</p>
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Wiring ============ */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      [vI, vR, iV, iR, rV, rI].forEach(el => { if (el) el.value = ''; });
      [vIUnit, iOut, rIUnit].forEach(el => { if (el) el.value = 'A'; });
      [vRUnit, iRUnit, rOut].forEach(el => { if (el) el.value = 'ohm'; });
      [vOut, iVUnit, rVUnit].forEach(el => { if (el) el.value = 'V'; });
      mode = 'v';
      modeBtns.forEach(b => {
        const on = b.dataset.mode === 'v';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      panelV.classList.remove('hidden');
      panelI.classList.add('hidden');
      panelR.classList.add('hidden');
      previewEl.innerHTML = 'Preview: enter current and resistance';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

  })();
