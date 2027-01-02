/* pressure-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'pressure-calculator';

    /* Mode toggle */
    const modeBtns      = document.querySelectorAll('.mode-toggle button');
    const panelPressure = document.getElementById('panel-pressure');
    const panelForce    = document.getElementById('panel-force');
    const panelArea     = document.getElementById('panel-area');

    /* Pressure inputs */
    const pForce = document.getElementById('p-force'), pForceUnit = document.getElementById('p-force-unit');
    const pArea  = document.getElementById('p-area'),  pAreaUnit  = document.getElementById('p-area-unit');
    const pOutUnit = document.getElementById('p-out-unit');

    /* Force inputs */
    const fPressure = document.getElementById('f-pressure'), fPressureUnit = document.getElementById('f-pressure-unit');
    const fArea     = document.getElementById('f-area'),     fAreaUnit     = document.getElementById('f-area-unit');
    const fOutUnit  = document.getElementById('f-out-unit');

    /* Area inputs */
    const aForce = document.getElementById('a-force'), aForceUnit = document.getElementById('a-force-unit');
    const aPressure = document.getElementById('a-pressure'), aPressureUnit = document.getElementById('a-pressure-unit');
    const aOutUnit = document.getElementById('a-out-unit');

    const previewEl = document.getElementById('live-preview');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.querySelector('section[aria-label="Pressure calculator inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    let mode = 'pressure';

    /* ============ Unit conversions ============ */
    const FORCE_TO_N = { N: 1, kN: 1000, kgf: 9.8, lbf: 4.4482216152605 };
    const AREA_TO_M2 = { m2: 1, cm2: 1e-4, mm2: 1e-6, in2: 0.00064516, ft2: 0.09290304 };
    const PRESS_TO_PA = { Pa: 1, kPa: 1000, atm: 101325, bar: 100000, psi: 4.4482216152605 / 0.00064516 };
    const AREA_LABEL = { m2: 'm²', cm2: 'cm²', mm2: 'mm²', in2: 'in²', ft2: 'ft²' };

    function forceToN(v, u) { return v * FORCE_TO_N[u]; }
    function areaToM2(v, u) { return v * AREA_TO_M2[u]; }
    function pressToPa(v, u) { return v * PRESS_TO_PA[u]; }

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

    /* Smart format for very small or very large numbers */
    function smartFmt(x) {
      if (!Number.isFinite(x)) return '—';
      const abs = Math.abs(x);
      if (abs === 0) return '0';
      if (abs >= 0.01 && abs < 1e6) {
        return fmtNum(round6(x), 6);
      }
      return x.toExponential(3);
    }

    function pressScale(pa) {
      const a = Math.abs(pa);
      if (a < 0.01) return 'sub-audible pressure range';
      if (a < 1) return 'very faint sound pressure';
      if (a < 10) return 'quiet room / whisper';
      if (a < 100) return 'normal conversation sound pressure';
      if (a < 1000) return 'light breeze; a shoebox on the floor';
      if (a < 10000) return 'range of a light load spread over a large area';
      if (a < 30000) return 'range that includes a standing person on two feet and normal blood pressure (120 mmHg ≈ 16 kPa)';
      if (a < 150000) return 'atmospheric pressure range (1 atm = 101.3 kPa)';
      if (a < 500000) return 'car tyre pressure range (200–250 kPa)';
      if (a < 5000000) return 'hydraulic system range (1–5 MPa)';
      if (a < 1e8) return 'high-pressure industrial or deep-ocean range';
      return 'extreme pressure (Earth\'s core is ~350 GPa)';
    }

    function pressComparisons(pa) {
      const items = [];
      items.push({ label: 'Atmospheric pressure (1 atm)', value: 101325, unit: 'Pa' });
      items.push({ label: 'Car tyre gauge pressure (200 kPa)', value: 200000, unit: 'Pa' });
      items.push({ label: 'Blood pressure systolic (120 mmHg)', value: 16000, unit: 'Pa' });
      items.push({ label: 'Hydraulic press (10 MPa)', value: 10000000, unit: 'Pa' });
      items.push({ label: 'Deep ocean at 1 km (≈ 10 MPa)', value: 10000000, unit: 'Pa' });
      const chosen = [];
      for (const item of items) {
        const ratio = pa / item.value;
        if (ratio >= 0.3 && ratio <= 3) {
          chosen.push({ label: item.label, ratio });
        }
      }
      return chosen;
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
        panelPressure.classList.toggle('hidden', mode !== 'pressure');
        panelForce.classList.toggle('hidden', mode !== 'force');
        panelArea.classList.toggle('hidden', mode !== 'area');
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Preview ============ */
    function renderPreview() {
      if (mode === 'pressure') {
        const fRaw = pForce.value.trim(), aRaw = pArea.value.trim();
        if (!fRaw && !aRaw) { previewEl.innerHTML = 'Preview: enter force and area'; return; }
        const F = parseNum(fRaw), A = parseNum(aRaw);
        if (!Number.isFinite(F) || !Number.isFinite(A)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (F < 0) { previewEl.innerHTML = 'Preview: force cannot be negative'; return; }
        if (A <= 0) { previewEl.innerHTML = 'Preview: area must be greater than 0 (division by zero)'; return; }
        const FN = forceToN(F, pForceUnit.value);
        const AM = areaToM2(A, pAreaUnit.value);
        const pa = FN / AM;
        const shown = pa / PRESS_TO_PA[pOutUnit.value];
        previewEl.innerHTML = `Preview: P = <span style="color:#0b1220;">${smartFmt(shown)} ${pOutUnit.value}</span>`;
      } else if (mode === 'force') {
        const pRaw = fPressure.value.trim(), aRaw = fArea.value.trim();
        if (!pRaw && !aRaw) { previewEl.innerHTML = 'Preview: enter pressure and area'; return; }
        const P = parseNum(pRaw), A = parseNum(aRaw);
        if (!Number.isFinite(P) || !Number.isFinite(A)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (P < 0) { previewEl.innerHTML = 'Preview: pressure cannot be negative'; return; }
        if (A < 0) { previewEl.innerHTML = 'Preview: area cannot be negative'; return; }
        const pa = pressToPa(P, fPressureUnit.value);
        const AM = areaToM2(A, fAreaUnit.value);
        const FN = pa * AM;
        const shown = FN / FORCE_TO_N[fOutUnit.value];
        previewEl.innerHTML = `Preview: F = <span style="color:#0b1220;">${smartFmt(shown)} ${fOutUnit.value}</span>`;
      } else {
        const fRaw = aForce.value.trim(), pRaw = aPressure.value.trim();
        if (!fRaw && !pRaw) { previewEl.innerHTML = 'Preview: enter force and pressure'; return; }
        const F = parseNum(fRaw), P = parseNum(pRaw);
        if (!Number.isFinite(F) || !Number.isFinite(P)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (P <= 0) { previewEl.innerHTML = 'Preview: pressure must be greater than 0 (division by zero)'; return; }
        if (F < 0) { previewEl.innerHTML = 'Preview: force cannot be negative'; return; }
        const FN = forceToN(F, aForceUnit.value);
        const pa = pressToPa(P, aPressureUnit.value);
        const AM = FN / pa;
        const shown = AM / AREA_TO_M2[aOutUnit.value];
        previewEl.innerHTML = `Preview: A = <span style="color:#0b1220;">${smartFmt(shown)} ${AREA_LABEL[aOutUnit.value]}</span>`;
      }
    }

    [pForce, pArea, fPressure, fArea, aForce, aPressure].forEach(el => {
      el.addEventListener('input', renderPreview);
    });
    [pForceUnit, pAreaUnit, pOutUnit, fPressureUnit, fAreaUnit, fOutUnit,
     aForceUnit, aPressureUnit, aOutUnit].forEach(el => {
      el.addEventListener('change', () => { clearAllErrors(section); hideResult(resultPanel); renderPreview(); });
    });

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      if (mode === 'pressure') calcPressure();
      else if (mode === 'force') calcForce();
      else calcArea();
    }

    /* ============ Find pressure ============ */
    function calcPressure() {
      const fRaw = pForce.value.trim(), aRaw = pArea.value.trim();
      if (fRaw === '') { showError(pForce, 'Enter the force.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (aRaw === '') { showError(pArea, 'Enter the area.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const F = parseNum(fRaw), A = parseNum(aRaw);
      if (!Number.isFinite(F)) { showError(pForce, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(A)) { showError(pArea, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (F < 0) { showError(pForce, 'Force cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (A <= 0) { showError(pArea, 'Area must be greater than 0 (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const FN = forceToN(F, pForceUnit.value);
      const AM = areaToM2(A, pAreaUnit.value);
      const pa = FN / AM;
      const kPa = pa / 1000;
      const atm = pa / 101325;

      const outUnit = pOutUnit.value;
      const psi = pa / PRESS_TO_PA.psi, bar = pa / PRESS_TO_PA.bar;
      const shown = pa / PRESS_TO_PA[outUnit];

      const shownF = FN < 1 ? round6(FN) : round3(FN);
      const shownA = AM < 0.01 ? round6(AM) : round3(AM);

      const scale = pressScale(pa);
      const comps = pressComparisons(pa);

      let ctx = [];
      ctx.push(`🔹 Pressure: <strong>${smartFmt(shown)} ${outUnit}</strong>.`);
      ctx.push(`🔹 Equivalents: <strong>${smartFmt(pa)} Pa · ${smartFmt(kPa)} kPa · ${smartFmt(atm)} atm · ${smartFmt(bar)} bar · ${smartFmt(psi)} psi</strong>.`);
      ctx.push(`🔹 Scale: this is in the <strong>${scale}</strong>.`);
      if (comps.length > 0) {
        const c = comps[0];
        const timesWord = c.ratio > 1 ? `${c.ratio.toFixed(2)} ×` : `1 / ${(1 / c.ratio).toFixed(2)} ×`;
        ctx.push(`🔹 For comparison: about <strong>${timesWord}</strong> the reference value of "${c.label}".`);
      }
      ctx.push(`🔹 Pressure uses the component of force perpendicular to the surface. If the force acts at an angle, use F cos θ.`);

      const html = `
        <div class="result-label">Pressure (P = F / A)</div>
        <div class="cgpa-big-value">${smartFmt(shown)}<span class="cgpa-big-scale">${outUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${smartFmt(pa)} Pa</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Pressure computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(F, 4)}</div>
            <div class="cgpa-summary-label">F (${pForceUnit.value})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(A, 4)}</div>
            <div class="cgpa-summary-label">A (${AREA_LABEL[pAreaUnit.value]})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${smartFmt(shown)}</div>
            <div class="cgpa-summary-label">P (${outUnit})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${smartFmt(pa)}</div>
            <div class="cgpa-summary-label">P (Pa)</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: P = F / A.</li>
            <li>Convert to SI: F = ${fmtNum(F, 4)} ${pForceUnit.value} = ${smartFmt(FN)} N; A = ${fmtNum(A, 4)} ${AREA_LABEL[pAreaUnit.value]} = ${smartFmt(AM)} m².</li>
            <li>Pressure in Pa: ${smartFmt(FN)} / ${smartFmt(AM)} = <strong>${smartFmt(pa)} Pa</strong>.</li>
            <li>In kPa: ${smartFmt(pa)} / 1000 = <strong>${smartFmt(kPa)} kPa</strong>.</li>
            <li>In atm: ${smartFmt(pa)} / 101325 = <strong>${smartFmt(atm)} atm</strong>.</li>
            <li>In psi: ${smartFmt(pa)} / 6894.757 = <strong>${smartFmt(psi)} psi</strong>.</li>
            <li>Result in your chosen unit: <strong>${smartFmt(shown)} ${outUnit}</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          ${ctx.map(l => `<p>${l}</p>`).join('')}
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Find force ============ */
    function calcForce() {
      const pRaw = fPressure.value.trim(), aRaw = fArea.value.trim();
      if (pRaw === '') { showError(fPressure, 'Enter the pressure.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (aRaw === '') { showError(fArea, 'Enter the area.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const P = parseNum(pRaw), A = parseNum(aRaw);
      if (!Number.isFinite(P)) { showError(fPressure, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(A)) { showError(fArea, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (P < 0) { showError(fPressure, 'Pressure cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (A < 0) { showError(fArea, 'Area cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const pa = pressToPa(P, fPressureUnit.value);
      const AM = areaToM2(A, fAreaUnit.value);
      const FN = pa * AM;
      const kN = FN / 1000;
      const kgf = FN / 9.8;

      const outUnit = fOutUnit.value;
      const lbf = FN / FORCE_TO_N.lbf;
      const shown = FN / FORCE_TO_N[outUnit];

      let ctx = [];
      ctx.push(`🔹 Force: <strong>${smartFmt(shown)} ${outUnit}</strong>.`);
      ctx.push(`🔹 Equivalents: <strong>${smartFmt(FN)} N · ${smartFmt(kN)} kN · ${smartFmt(kgf)} kgf · ${smartFmt(lbf)} lbf</strong>.`);
      ctx.push(`🔹 This is the total force acting perpendicular to the given area.`);
      if (FN >= 9.8) {
        ctx.push(`🔹 Equivalent to supporting the weight of roughly <strong>${smartFmt(FN / 9.8)} kg</strong> at Earth's surface.`);
      }
      ctx.push(`🔹 Real-world check: 1 m² window under atmospheric pressure experiences about 101,000 N — over 10 tonnes-force.`);

      const html = `
        <div class="result-label">Force (F = P × A)</div>
        <div class="cgpa-big-value">${smartFmt(shown)}<span class="cgpa-big-scale">${outUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${smartFmt(FN)} N</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Force computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(P, 4)}</div>
            <div class="cgpa-summary-label">P (${fPressureUnit.value})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(A, 4)}</div>
            <div class="cgpa-summary-label">A (${AREA_LABEL[fAreaUnit.value]})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${smartFmt(shown)}</div>
            <div class="cgpa-summary-label">F (${outUnit})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${smartFmt(FN)}</div>
            <div class="cgpa-summary-label">F (N)</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: F = P × A.</li>
            <li>Convert to SI: P = ${fmtNum(P, 4)} ${fPressureUnit.value} = ${smartFmt(pa)} Pa; A = ${fmtNum(A, 4)} ${AREA_LABEL[fAreaUnit.value]} = ${smartFmt(AM)} m².</li>
            <li>Force in N: ${smartFmt(pa)} × ${smartFmt(AM)} = <strong>${smartFmt(FN)} N</strong>.</li>
            <li>In kN: ${smartFmt(FN)} / 1000 = <strong>${smartFmt(kN)} kN</strong>.</li>
            <li>In kgf: ${smartFmt(FN)} / 9.8 = <strong>${smartFmt(kgf)} kgf</strong>.</li>
            <li>In lbf: ${smartFmt(FN)} / 4.44822 = <strong>${smartFmt(lbf)} lbf</strong>.</li>
            <li>Result in your chosen unit: <strong>${smartFmt(shown)} ${outUnit}</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          ${ctx.map(l => `<p>${l}</p>`).join('')}
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Find area ============ */
    function calcArea() {
      const fRaw = aForce.value.trim(), pRaw = aPressure.value.trim();
      if (fRaw === '') { showError(aForce, 'Enter the force.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (pRaw === '') { showError(aPressure, 'Enter the pressure.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const F = parseNum(fRaw), P = parseNum(pRaw);
      if (!Number.isFinite(F)) { showError(aForce, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(P)) { showError(aPressure, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (F < 0) { showError(aForce, 'Force cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (P <= 0) { showError(aPressure, 'Pressure must be greater than 0 (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const FN = forceToN(F, aForceUnit.value);
      const pa = pressToPa(P, aPressureUnit.value);
      const AM = FN / pa;
      const cm2 = AM * 1e4;
      const mm2 = AM * 1e6;

      const outUnit = AREA_LABEL[aOutUnit.value];
      const in2 = AM / AREA_TO_M2.in2;
      const shown = AM / AREA_TO_M2[aOutUnit.value];

      let ctx = [];
      ctx.push(`🔹 Area: <strong>${smartFmt(shown)} ${outUnit}</strong>.`);
      ctx.push(`🔹 Equivalents: <strong>${smartFmt(AM)} m² · ${smartFmt(cm2)} cm² · ${smartFmt(mm2)} mm² · ${smartFmt(in2)} in²</strong>.`);
      ctx.push(`🔹 This is the minimum area needed for the given force to produce the given pressure.`);
      if (AM > 0.0001 && AM < 10) {
        const sideM = Math.sqrt(AM);
        ctx.push(`🔹 Equivalent to a square of side <strong>${smartFmt(sideM)} m</strong> (${smartFmt(sideM * 100)} cm).`);
      }
      ctx.push(`🔹 Real-world check: to support a 50 kg mass (490 N) at 1 kPa, you need about 0.49 m² — a bit less than a 70 × 70 cm tile.`);

      const html = `
        <div class="result-label">Area (A = F / P)</div>
        <div class="cgpa-big-value">${smartFmt(shown)}<span class="cgpa-big-scale">${outUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${smartFmt(AM)} m²</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Area computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(F, 4)}</div>
            <div class="cgpa-summary-label">F (${aForceUnit.value})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(P, 4)}</div>
            <div class="cgpa-summary-label">P (${aPressureUnit.value})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${smartFmt(shown)}</div>
            <div class="cgpa-summary-label">A (${outUnit})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${smartFmt(AM)}</div>
            <div class="cgpa-summary-label">A (m²)</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: A = F / P.</li>
            <li>Convert to SI: F = ${fmtNum(F, 4)} ${aForceUnit.value} = ${smartFmt(FN)} N; P = ${fmtNum(P, 4)} ${aPressureUnit.value} = ${smartFmt(pa)} Pa.</li>
            <li>Area in m²: ${smartFmt(FN)} / ${smartFmt(pa)} = <strong>${smartFmt(AM)} m²</strong>.</li>
            <li>In cm²: ${smartFmt(AM)} × 10,000 = <strong>${smartFmt(cm2)} cm²</strong>.</li>
            <li>In mm²: ${smartFmt(AM)} × 1,000,000 = <strong>${smartFmt(mm2)} mm²</strong>.</li>
            <li>Result in your chosen unit: <strong>${smartFmt(shown)} ${outUnit}</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          ${ctx.map(l => `<p>${l}</p>`).join('')}
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Wiring ============ */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      [pForce, pArea, fPressure, fArea, aForce, aPressure].forEach(el => { el.value = ''; });
      [pForceUnit, fOutUnit, aForceUnit].forEach(el => { if (el) el.value = 'N'; });
      [pAreaUnit, fAreaUnit, aOutUnit].forEach(el => { if (el) el.value = 'm2'; });
      [pOutUnit, fPressureUnit, aPressureUnit].forEach(el => { if (el) el.value = 'Pa'; });
      mode = 'pressure';
      modeBtns.forEach(b => {
        const on = b.dataset.mode === 'pressure';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      panelPressure.classList.remove('hidden');
      panelForce.classList.add('hidden');
      panelArea.classList.add('hidden');
      previewEl.innerHTML = 'Preview: enter force and area';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

  })();
