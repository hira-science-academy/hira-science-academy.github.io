'use strict';

/* kinetic-energy-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/kinetic-energy-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'kinetic-energy-calculator';

    const modeBtns    = document.querySelectorAll('.mode-toggle button');
    const panelKE     = document.getElementById('panel-ke');
    const panelMass   = document.getElementById('panel-mass');
    const panelVel    = document.getElementById('panel-velocity');

    /* KE inputs */
    const keMass = document.getElementById('ke-mass'), keMassUnit = document.getElementById('ke-mass-unit');
    const keVel  = document.getElementById('ke-velocity'), keVelUnit = document.getElementById('ke-velocity-unit');
    const keOut  = document.getElementById('ke-out-unit');

    /* Mass inputs */
    const mKE = document.getElementById('m-ke'), mKEUnit = document.getElementById('m-ke-unit');
    const mVel = document.getElementById('m-velocity'), mVelUnit = document.getElementById('m-velocity-unit');
    const mOut = document.getElementById('m-out-unit');

    /* Velocity inputs */
    const vKE = document.getElementById('v-ke'), vKEUnit = document.getElementById('v-ke-unit');
    const vMass = document.getElementById('v-mass'), vMassUnit = document.getElementById('v-mass-unit');
    const vOut = document.getElementById('v-out-unit');

    const previewEl = document.getElementById('live-preview');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.querySelector('section[aria-label="Kinetic energy calculator inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    let mode = 'ke';

    /* ============ Unit conversions ============ */
    const MASS_TO_KG = { kg: 1, g: 0.001, lb: 0.45359237 };
    const VEL_TO_MS  = { ms: 1, kmh: 1000 / 3600, mph: 0.44704, fts: 0.3048 };
    const KE_TO_J    = { J: 1, kJ: 1000, ftlbf: 1.3558179483314004 };
    const VEL_LABEL  = { ms: 'm/s', kmh: 'km/h', mph: 'mph', fts: 'ft/s' };
    const KE_LABEL   = { J: 'J', kJ: 'kJ', ftlbf: 'ft·lbf' };
    const KE_TEX     = { J: '\\text{J}', kJ: '\\text{kJ}', ftlbf: '\\text{ft}\\cdot\\text{lbf}' };

    function massToKg(v, u) { return v * MASS_TO_KG[u]; }
    function velToMs(v, u) { return v * VEL_TO_MS[u]; }
    function keToJ(v, u) { return v * KE_TO_J[u]; }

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

    function keScale(j) {
      const a = Math.abs(j);
      if (a < 1) return 'sub-joule (small insect, flick)';
      if (a < 50) return 'very small (walking person, rolling ball)';
      if (a < 500) return 'small everyday motion (cricket ball, thrown stone)';
      if (a < 5000) return 'moderate (sprinting person, small drop)';
      if (a < 50000) return 'serious (small car at city speed, impact-level energy)';
      if (a < 500000) return 'vehicle-scale (car at motorway speed)';
      if (a < 5e6) return 'heavy vehicle or high-speed impact';
      if (a < 5e8) return 'large vehicle, train or aircraft-scale energy';
      return 'extreme energy (explosive or aerospace range)';
    }

    function keComparison(j) {
      const a = Math.abs(j);
      const refs = [
        { label: 'a walking person (79 J)', value: 79 },
        { label: 'a cricket ball at 40 m/s (120 J)', value: 120 },
        { label: 'a sprinting person (2240 J)', value: 2240 },
        { label: 'a small car at 20 m/s (300 kJ)', value: 300000 },
        { label: 'a small car at 40 m/s (1.2 MJ)', value: 1200000 },
        { label: 'a truck at motorway speed (5 MJ)', value: 5000000 }
      ];
      for (const r of refs) {
        const ratio = a / r.value;
        if (ratio >= 0.5 && ratio <= 2) {
          if (ratio > 1) return `about ${ratio.toFixed(2)} × the kinetic energy of ${r.label}`;
          return `about 1/${(1 / ratio).toFixed(2)} of the kinetic energy of ${r.label}`;
        }
      }
      return '';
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
        panelKE.classList.toggle('hidden', mode !== 'ke');
        panelMass.classList.toggle('hidden', mode !== 'mass');
        panelVel.classList.toggle('hidden', mode !== 'velocity');
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Preview ============ */
    function renderPreview() {
      if (mode === 'ke') {
        const mRaw = keMass.value.trim(), vRaw = keVel.value.trim();
        if (!mRaw && !vRaw) { previewEl.innerHTML = 'Preview: enter mass and velocity'; return; }
        const m = parseNum(mRaw), v = parseNum(vRaw);
        if (!Number.isFinite(m) || !Number.isFinite(v)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (m < 0) { previewEl.innerHTML = 'Preview: mass cannot be negative'; return; }
        const mKg = massToKg(m, keMassUnit.value);
        const vMs = velToMs(v, keVelUnit.value);
        const j = 0.5 * mKg * vMs * vMs;
        const shown = j / KE_TO_J[keOut.value];
        previewEl.innerHTML = `Preview: KE = <span style="color:#0b1220;">${smartFmt(shown)} ${KE_LABEL[keOut.value]}</span>`;
      } else if (mode === 'mass') {
        const keRaw = mKE.value.trim(), vRaw = mVel.value.trim();
        if (!keRaw && !vRaw) { previewEl.innerHTML = 'Preview: enter kinetic energy and velocity'; return; }
        const k = parseNum(keRaw), v = parseNum(vRaw);
        if (!Number.isFinite(k) || !Number.isFinite(v)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (k < 0) { previewEl.innerHTML = 'Preview: kinetic energy cannot be negative'; return; }
        const vMs = velToMs(v, mVelUnit.value);
        if (vMs === 0) { previewEl.innerHTML = 'Preview: velocity must be non-zero (division by zero)'; return; }
        const j = keToJ(k, mKEUnit.value);
        const mKg = (2 * j) / (vMs * vMs);
        const shown = mKg / MASS_TO_KG[mOut.value];
        previewEl.innerHTML = `Preview: m = <span style="color:#0b1220;">${smartFmt(shown)} ${mOut.value}</span>`;
      } else {
        const keRaw = vKE.value.trim(), mRaw = vMass.value.trim();
        if (!keRaw && !mRaw) { previewEl.innerHTML = 'Preview: enter kinetic energy and mass'; return; }
        const k = parseNum(keRaw), m = parseNum(mRaw);
        if (!Number.isFinite(k) || !Number.isFinite(m)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (k < 0) { previewEl.innerHTML = 'Preview: kinetic energy cannot be negative'; return; }
        if (m <= 0) { previewEl.innerHTML = 'Preview: mass must be greater than 0 (division by zero)'; return; }
        const j = keToJ(k, vKEUnit.value);
        const mKg = massToKg(m, vMassUnit.value);
        const v2 = (2 * j) / mKg;
        if (v2 < 0) { previewEl.innerHTML = 'Preview: negative under the root — check inputs'; return; }
        const vMs = Math.sqrt(v2);
        const shown = vMs / VEL_TO_MS[vOut.value];
        const unit = VEL_LABEL[vOut.value];
        previewEl.innerHTML = `Preview: v = <span style="color:#0b1220;">${smartFmt(shown)} ${unit}</span>`;
      }
    }

    [keMass, keVel, mKE, mVel, vKE, vMass].forEach(el => {
      if (el) el.addEventListener('input', renderPreview);
    });
    [keMassUnit, keVelUnit, keOut, mKEUnit, mVelUnit, mOut,
     vKEUnit, vMassUnit, vOut].forEach(el => {
      if (el) el.addEventListener('change', () => { clearAllErrors(section); hideResult(resultPanel); renderPreview(); });
    });

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      if (mode === 'ke') calcKE();
      else if (mode === 'mass') calcMass();
      else calcVelocity();
    }

    /* ============ Find KE ============ */
    function calcKE() {
      const mRaw = keMass.value.trim(), vRaw = keVel.value.trim();
      if (mRaw === '') { showError(keMass, 'Enter the mass.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (vRaw === '') { showError(keVel, 'Enter the velocity.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const m = parseNum(mRaw), v = parseNum(vRaw);
      if (!Number.isFinite(m)) { showError(keMass, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(v)) { showError(keVel, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (m < 0) { showError(keMass, 'Mass cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const mKg = massToKg(m, keMassUnit.value);
      const vMs = velToMs(v, keVelUnit.value);
      const j = 0.5 * mKg * vMs * vMs;
      const kJ = j / 1000;
      const outUnit = KE_LABEL[keOut.value];
      const shown = j / KE_TO_J[keOut.value];

      const scale = keScale(j);
      const comp = keComparison(j);

      let statusClass = 'status-ok', arrow = '✓', text = 'Kinetic energy computed';
      if (j === 0) { statusClass = 'status-warn'; arrow = '◆'; text = 'Zero KE (mass or velocity is zero)'; }

      // Velocity sensitivity note
      const vMsAbs = Math.abs(vMs);
      let sens = '';
      if (vMsAbs > 0) {
        const keAt2v = 0.5 * mKg * (2 * vMsAbs) * (2 * vMsAbs);
        const keAtHalfV = 0.5 * mKg * (vMsAbs / 2) * (vMsAbs / 2);
        sens = `if you double velocity to ${smartFmt(vMsAbs * 2)} m/s, KE rises to ${smartFmt(keAt2v)} J (4×). If you halve velocity to ${smartFmt(vMsAbs / 2)} m/s, KE drops to ${smartFmt(keAtHalfV)} J (¼×).`;
      }

      let ctx = [];
      ctx.push(`🔹 Kinetic energy: <strong>${smartFmt(shown)} ${outUnit}</strong> (= ${smartFmt(j)} J · ${smartFmt(kJ)} kJ).`);
      ctx.push(`🔹 Velocity used (SI): <strong>${smartFmt(vMsAbs)} m/s</strong> = <strong>${smartFmt(vMsAbs * 3.6)} km/h</strong>.`);
      if (sens) ctx.push(`🔹 Because KE depends on v²: ${sens}`);
      ctx.push(`🔹 Scale: this is <strong>${scale}</strong>.`);
      if (comp) ctx.push(`🔹 That is ${comp}.`);

      const html = `
        <div class="result-label">Kinetic energy (KE = ½mv²)</div>
        <div class="cgpa-big-value">${smartFmt(shown)}<span class="cgpa-big-scale">${outUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${smartFmt(j)} J</p>
        <div style="text-align:center;">
          <span class="status-badge ${statusClass}">${arrow} ${text}</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(m, 4)}</div><div class="cgpa-summary-label">m (${keMassUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(v, 4)}</div><div class="cgpa-summary-label">v (${VEL_LABEL[keVelUnit.value]})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(shown)}</div><div class="cgpa-summary-label">KE (${outUnit})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(vMsAbs)}</div><div class="cgpa-summary-label">v (m/s)</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: \\( \\text{KE} = \\dfrac{1}{2} \\times m \\times v^{2} \\).</li>
            <li>Convert to SI: \\( m = ${fmtNum(m, 4)} \\,\\text{${keMassUnit.value}} = ${smartFmt(mKg)} \\text{kg} ;\\; v = ${fmtNum(v, 4)} \\,\\text{${VEL_LABEL[keVelUnit.value]}} = ${smartFmt(vMsAbs)} \\,\\text{m/s} \\).</li>
            <li>Square the velocity: \\( v^{2} = \\left(${smartFmt(vMsAbs)}\\right)^{2} = \\mathbf{\\dfrac{${smartFmt(vMsAbs * vMsAbs)} m^{2}}{s^{2}}} \\).</li>
            <li>Compute KE: \\( 0.5 \\times ${smartFmt(mKg)} \\times ${smartFmt(vMsAbs * vMsAbs)} = \\mathbf{${smartFmt(j)} J} \\).</li>
            <li>In kJ: ${smartFmt(j)} / 1000 = <strong>${smartFmt(kJ)} kJ</strong>.</li>
            <li>Result in your chosen unit: <strong>${smartFmt(shown)} ${outUnit}</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          ${ctx.map(l => `<p>${l}</p>`).join('')}
          <p>🔹 Unit check: kg × (m/s)² = kg·m²/s² = J ✓</p>
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Find mass ============ */
    function calcMass() {
      const keRaw = mKE.value.trim(), vRaw = mVel.value.trim();
      if (keRaw === '') { showError(mKE, 'Enter the kinetic energy.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (vRaw === '') { showError(mVel, 'Enter the velocity.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const k = parseNum(keRaw), v = parseNum(vRaw);
      if (!Number.isFinite(k)) { showError(mKE, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(v)) { showError(mVel, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (k < 0) { showError(mKE, 'Kinetic energy cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const vMs = velToMs(v, mVelUnit.value);
      if (vMs === 0) { showError(mVel, 'Velocity must be non-zero (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const j = keToJ(k, mKEUnit.value);
      const vMsAbs = Math.abs(vMs);
      const mKg = (2 * j) / (vMsAbs * vMsAbs);
      const mG = mKg * 1000;
      const outUnit = mOut.value;
      const shown = mKg / MASS_TO_KG[outUnit];

      let ctx = [];
      ctx.push(`🔹 Mass: <strong>${smartFmt(shown)} ${outUnit}</strong> (= ${smartFmt(mKg)} kg · ${smartFmt(mG)} g).`);
      ctx.push(`🔹 Equivalent weight at Earth's surface: <strong>${smartFmt(mKg * 9.8)} N</strong> (m × g).`);
      if (mKg < 1) ctx.push(`🔹 A sub-kilogram mass — comparable to a book, small tool, or projectile.`);
      else if (mKg < 50) ctx.push(`🔹 Light-to-medium mass — a person, a small cart, or a piece of equipment.`);
      else if (mKg < 1000) ctx.push(`🔹 Heavy mass — a small vehicle or light machinery component.`);
      else ctx.push(`🔹 Vehicle-scale mass — a car or larger.`);
      ctx.push(`🔹 Note: since KE depends on v², an error of 10% in velocity gives an error of about 21% in mass. Velocity must be accurate.`);

      const html = `
        <div class="result-label">Mass (m = 2KE / v²)</div>
        <div class="cgpa-big-value">${smartFmt(shown)}<span class="cgpa-big-scale">${outUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${smartFmt(mKg)} kg</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Mass computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(k, 4)}</div><div class="cgpa-summary-label">KE (${KE_LABEL[mKEUnit.value]})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(v, 4)}</div><div class="cgpa-summary-label">v (${VEL_LABEL[mVelUnit.value]})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(shown)}</div><div class="cgpa-summary-label">m (${outUnit})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(mKg)}</div><div class="cgpa-summary-label">m (kg)</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: KE = ½mv² → m = 2 × KE / v².</li>
            <li>Convert to SI: \\( \\text{KE} = ${fmtNum(k, 4)} \\,${KE_TEX[mKEUnit.value]} = ${smartFmt(j)} J ;\\; v = ${fmtNum(v, 4)} \\,\\text{${VEL_LABEL[mVelUnit.value]}} = ${smartFmt(vMsAbs)} \\,\\text{m/s} \\).</li>
            <li>Square the velocity: \\( v^{2} = \\left(${smartFmt(vMsAbs)}\\right)^{2} = \\mathbf{\\dfrac{${smartFmt(vMsAbs * vMsAbs)} m^{2}}{s^{2}}} \\).</li>
            <li>Mass in kg: \\( \\dfrac{2 \\times ${smartFmt(j)}}{${smartFmt(vMsAbs * vMsAbs)}} = \\mathbf{${smartFmt(mKg)} \\text{kg}} \\).</li>
            <li>In g: \\( ${smartFmt(mKg)} \\times 1000 = \\mathbf{${smartFmt(mG)} g} \\).</li>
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

    /* ============ Find velocity ============ */
    function calcVelocity() {
      const keRaw = vKE.value.trim(), mRaw = vMass.value.trim();
      if (keRaw === '') { showError(vKE, 'Enter the kinetic energy.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (mRaw === '') { showError(vMass, 'Enter the mass.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const k = parseNum(keRaw), m = parseNum(mRaw);
      if (!Number.isFinite(k)) { showError(vKE, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(m)) { showError(vMass, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (k < 0) { showError(vKE, 'Kinetic energy cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const mKg = massToKg(m, vMassUnit.value);
      if (mKg <= 0) { showError(vMass, 'Mass must be greater than 0 (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const j = keToJ(k, vKEUnit.value);
      const v2 = (2 * j) / mKg;
      if (v2 < 0) { showError(vKE, 'Negative value under the root — check inputs.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const vMs = Math.sqrt(v2);
      const vKmh = vMs * 3.6;
      const shown = vMs / VEL_TO_MS[vOut.value];
      const shownUnit = VEL_LABEL[vOut.value];

      let ctx = [];
      ctx.push(`🔹 Velocity: <strong>${smartFmt(shown)} ${shownUnit}</strong> (= ${smartFmt(vMs)} m/s · ${smartFmt(vKmh)} km/h).`);
      if (vKmh < 5) ctx.push(`🔹 Very slow — walking pace or slower.`);
      else if (vKmh < 20) ctx.push(`🔹 Jogging or cycling pace.`);
      else if (vKmh < 60) ctx.push(`🔹 Vehicle speed (city driving).`);
      else if (vKmh < 130) ctx.push(`🔹 Motorway or highway speed.`);
      else if (vKmh < 340) ctx.push(`🔹 High-speed rail range.`);
      else ctx.push(`🔹 Supersonic (faster than the speed of sound at sea level).`);
      ctx.push(`🔹 Sensitivity: because KE = ½mv², an error of 10% in KE gives an error of about 5% in velocity (v scales with √KE, not KE).`);

      const html = `
        <div class="result-label">Velocity (v = √(2KE / m))</div>
        <div class="cgpa-big-value">${smartFmt(shown)}<span class="cgpa-big-scale">${shownUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${smartFmt(vMs)} m/s = ${smartFmt(vKmh)} km/h</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Velocity computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(k, 4)}</div><div class="cgpa-summary-label">KE (${KE_LABEL[vKEUnit.value]})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(m, 4)}</div><div class="cgpa-summary-label">m (${vMassUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(shown)}</div><div class="cgpa-summary-label">v (${shownUnit})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(vMs)}</div><div class="cgpa-summary-label">v (m/s)</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: KE = ½mv² → v = √(2 × KE / m).</li>
            <li>Convert to SI: \\( \\text{KE} = ${fmtNum(k, 4)} \\,${KE_TEX[vKEUnit.value]} = ${smartFmt(j)} J ;\\; m = ${fmtNum(m, 4)} \\,\\text{${vMassUnit.value}} = ${smartFmt(mKg)} \\text{kg} \\).</li>
            <li>Compute 2 × KE / m: (2 × ${smartFmt(j)}) / ${smartFmt(mKg)} = <strong>${smartFmt(v2)} m²/s²</strong>.</li>
            <li>Take the square root: \\( v = \\sqrt{${smartFmt(v2)}} = \\mathbf{${smartFmt(vMs)} \\,\\text{m/s}} \\).</li>
            <li>In km/h: \\( ${smartFmt(vMs)} \\times 3.6 = \\mathbf{${smartFmt(vKmh)} \\,\\text{km/h}} \\).</li>
            <li>Result in your chosen unit: <strong>${smartFmt(shown)} ${shownUnit}</strong>.</li>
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
      [keMass, keVel, mKE, mVel, vKE, vMass].forEach(el => { if (el) el.value = ''; });
      [keMassUnit, mOut, vMassUnit].forEach(el => { if (el) el.value = 'kg'; });
      [keVelUnit, vOut].forEach(el => { if (el) el.value = 'ms'; });
      [mVelUnit].forEach(el => { if (el) el.value = 'ms'; });
      [keOut, mKEUnit, vKEUnit].forEach(el => { if (el) el.value = 'J'; });
      mode = 'ke';
      modeBtns.forEach(b => {
        const on = b.dataset.mode === 'ke';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      panelKE.classList.remove('hidden');
      panelMass.classList.add('hidden');
      panelVel.classList.add('hidden');
      previewEl.innerHTML = 'Preview: enter mass and velocity';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

  })();
  
