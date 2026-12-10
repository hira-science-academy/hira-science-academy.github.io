/* work-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'work-calculator';

    /* Mode toggle */
    const modeBtns      = document.querySelectorAll('.mode-toggle button');
    const panelWork     = document.getElementById('panel-work');
    const panelForce    = document.getElementById('panel-force');
    const panelDistance = document.getElementById('panel-distance');

    /* Angle toggle */
    const angleBtns = document.querySelectorAll('.angle-toggle button');
    const wAngleRow = document.getElementById('w-angle-row');
    const fAngleRow = document.getElementById('f-angle-row');
    const dAngleRow = document.getElementById('d-angle-row');

    /* Work inputs */
    const wForce = document.getElementById('w-force'), wForceUnit = document.getElementById('w-force-unit');
    const wDistance = document.getElementById('w-distance'), wDistanceUnit = document.getElementById('w-distance-unit');
    const wTheta = document.getElementById('w-theta');
    const wOutUnit = document.getElementById('w-out-unit');

    /* Force inputs */
    const fWork = document.getElementById('f-work'), fWorkUnit = document.getElementById('f-work-unit');
    const fDistance = document.getElementById('f-distance'), fDistanceUnit = document.getElementById('f-distance-unit');
    const fTheta = document.getElementById('f-theta');
    const fOutUnit = document.getElementById('f-out-unit');

    /* Distance inputs */
    const dWork = document.getElementById('d-work'), dWorkUnit = document.getElementById('d-work-unit');
    const dForce = document.getElementById('d-force'), dForceUnit = document.getElementById('d-force-unit');
    const dTheta = document.getElementById('d-theta');
    const dOutUnit = document.getElementById('d-out-unit');

    const previewEl = document.getElementById('live-preview');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.querySelector('section[aria-label="Work calculator inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    let mode = 'work';
    let angleMode = 'parallel';

    /* ============ Unit conversions ============ */
    const FORCE_TO_N = { N: 1, kN: 1000 };
    const DIST_TO_M  = { m: 1, cm: 0.01 };
    const WORK_TO_J  = { J: 1, kJ: 1000 };

    function forceToN(v, u) { return v * FORCE_TO_N[u]; }
    function distToM(v, u) { return v * DIST_TO_M[u]; }
    function workToJ(v, u) { return v * WORK_TO_J[u]; }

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

    function currentCos() {
      if (angleMode === 'parallel') return 1;
      // read theta from the active panel
      let thetaEl = null;
      if (mode === 'work') thetaEl = wTheta;
      else if (mode === 'force') thetaEl = fTheta;
      else thetaEl = dTheta;
      const raw = thetaEl ? thetaEl.value.trim() : '';
      const theta = parseNum(raw);
      if (!Number.isFinite(theta)) return NaN;
      return Math.cos(theta * Math.PI / 180);
    }

    function currentTheta() {
      if (angleMode === 'parallel') return 0;
      let thetaEl = null;
      if (mode === 'work') thetaEl = wTheta;
      else if (mode === 'force') thetaEl = fTheta;
      else thetaEl = dTheta;
      return parseNum(thetaEl ? thetaEl.value : '');
    }

    function workScale(j) {
      const a = Math.abs(j);
      if (a < 1) return 'sub-joule (a light flick)';
      if (a < 20) return 'very small (lifting a book)';
      if (a < 200) return 'small everyday task';
      if (a < 2000) return 'moderate (walking a few minutes, climbing stairs)';
      if (a < 20000) return 'substantial (heavy lifting, short workout)';
      if (a < 200000) return 'kitchen-scale energy (boiling water)';
      if (a < 2000000) return 'household appliance hour-scale';
      if (a < 2e7) return 'vehicle-scale mechanical energy';
      return 'industrial / engine-scale energy';
    }

    function workComparison(j) {
      const a = Math.abs(j);
      const refs = [
        { label: 'lifting a small apple 1 m', value: 1 },
        { label: 'lifting a book onto a desk', value: 10 },
        { label: 'throwing a cricket ball hard', value: 100 },
        { label: 'lifting a 5 kg bag 10 m', value: 500 },
        { label: 'climbing one flight of stairs', value: 5000 },
        { label: 'boiling 1 L of water', value: 336000 },
        { label: 'running a 1000 W microwave 1 hour', value: 3600000 }
      ];
      for (const r of refs) {
        const ratio = a / r.value;
        if (ratio >= 0.5 && ratio <= 2) {
          if (ratio > 1) return `about ${ratio.toFixed(1)} × the energy of ${r.label}`;
          return `about 1/${(1 / ratio).toFixed(1)} of the energy of ${r.label}`;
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
        panelWork.classList.toggle('hidden', mode !== 'work');
        panelForce.classList.toggle('hidden', mode !== 'force');
        panelDistance.classList.toggle('hidden', mode !== 'distance');
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Angle toggle ============ */
    angleBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        angleMode = btn.dataset.angle;
        angleBtns.forEach(b => {
          const on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        const showAngle = angleMode === 'custom';
        wAngleRow.style.display = showAngle ? '' : 'none';
        fAngleRow.style.display = showAngle ? '' : 'none';
        dAngleRow.style.display = showAngle ? '' : 'none';
        if (!showAngle) {
          if (wTheta) wTheta.value = '';
          if (fTheta) fTheta.value = '';
          if (dTheta) dTheta.value = '';
        }
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Preview ============ */
    function renderPreview() {
      if (mode === 'work') {
        const fRaw = wForce.value.trim(), dRaw = wDistance.value.trim();
        if (!fRaw && !dRaw) { previewEl.innerHTML = 'Preview: enter force and distance'; return; }
        const F = parseNum(fRaw), d = parseNum(dRaw);
        if (!Number.isFinite(F) || !Number.isFinite(d)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        const cosT = currentCos();
        if (!Number.isFinite(cosT)) { previewEl.innerHTML = 'Preview: enter a valid angle θ'; return; }
        const FN = forceToN(F, wForceUnit.value);
        const dM = distToM(d, wDistanceUnit.value);
        const j = FN * dM * cosT;
        const shown = wOutUnit.value === 'J' ? j : j / 1000;
        previewEl.innerHTML = `Preview: W = <span style="color:#0b1220;">${smartFmt(shown)} ${wOutUnit.value}</span>`;
      } else if (mode === 'force') {
        const wRaw = fWork.value.trim(), dRaw = fDistance.value.trim();
        if (!wRaw && !dRaw) { previewEl.innerHTML = 'Preview: enter work and distance'; return; }
        const W = parseNum(wRaw), d = parseNum(dRaw);
        if (!Number.isFinite(W) || !Number.isFinite(d)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        const cosT = currentCos();
        if (!Number.isFinite(cosT)) { previewEl.innerHTML = 'Preview: enter a valid angle θ'; return; }
        if (Math.abs(cosT) < 1e-9) { previewEl.innerHTML = 'Preview: cos θ = 0 → force cannot be determined'; return; }
        const J = workToJ(W, fWorkUnit.value);
        const dM = distToM(d, fDistanceUnit.value);
        if (dM === 0) { previewEl.innerHTML = 'Preview: distance must be greater than 0'; return; }
        const FN = J / (dM * cosT);
        const shown = fOutUnit.value === 'N' ? FN : FN / 1000;
        previewEl.innerHTML = `Preview: F = <span style="color:#0b1220;">${smartFmt(shown)} ${fOutUnit.value}</span>`;
      } else {
        const wRaw = dWork.value.trim(), fRaw = dForce.value.trim();
        if (!wRaw && !fRaw) { previewEl.innerHTML = 'Preview: enter work and force'; return; }
        const W = parseNum(wRaw), F = parseNum(fRaw);
        if (!Number.isFinite(W) || !Number.isFinite(F)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        const cosT = currentCos();
        if (!Number.isFinite(cosT)) { previewEl.innerHTML = 'Preview: enter a valid angle θ'; return; }
        if (Math.abs(cosT) < 1e-9) { previewEl.innerHTML = 'Preview: cos θ = 0 → distance cannot be determined'; return; }
        const J = workToJ(W, dWorkUnit.value);
        const FN = forceToN(F, dForceUnit.value);
        if (FN === 0) { previewEl.innerHTML = 'Preview: force must be greater than 0'; return; }
        const dM = J / (FN * cosT);
        const shown = dOutUnit.value === 'm' ? dM : dM * 100;
        previewEl.innerHTML = `Preview: d = <span style="color:#0b1220;">${smartFmt(shown)} ${dOutUnit.value}</span>`;
      }
    }

    [wForce, wDistance, wTheta, fWork, fDistance, fTheta, dWork, dForce, dTheta].forEach(el => {
      if (el) el.addEventListener('input', renderPreview);
    });
    [wForceUnit, wDistanceUnit, wOutUnit,
     fWorkUnit, fDistanceUnit, fOutUnit,
     dWorkUnit, dForceUnit, dOutUnit].forEach(el => {
      if (el) el.addEventListener('change', () => { clearAllErrors(section); hideResult(resultPanel); renderPreview(); });
    });

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      if (mode === 'work') calcWork();
      else if (mode === 'force') calcForce();
      else calcDistance();
    }

    /* ============ Find work ============ */
    function calcWork() {
      const fRaw = wForce.value.trim(), dRaw = wDistance.value.trim();
      if (fRaw === '') { showError(wForce, 'Enter the force.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (dRaw === '') { showError(wDistance, 'Enter the distance.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const F = parseNum(fRaw), d = parseNum(dRaw);
      if (!Number.isFinite(F)) { showError(wForce, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(d)) { showError(wDistance, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (F < 0) { showError(wForce, 'Force cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (d < 0) { showError(wDistance, 'Distance cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      let theta = 0, cosT = 1;
      if (angleMode === 'custom') {
        const tRaw = wTheta.value.trim();
        if (tRaw === '') { showError(wTheta, 'Enter the angle θ.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        theta = parseNum(tRaw);
        if (!Number.isFinite(theta)) { showError(wTheta, 'Enter a valid angle.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        cosT = Math.cos(theta * Math.PI / 180);
      }

      const FN = forceToN(F, wForceUnit.value);
      const dM = distToM(d, wDistanceUnit.value);
      const j = FN * dM * cosT;
      const kJ = j / 1000;

      const outUnit = wOutUnit.value;
      const shown = outUnit === 'J' ? j : kJ;

      let statusClass = 'status-ok', arrow = '✓', text = 'Work computed';
      if (Math.abs(j) < 1e-9) { statusClass = 'status-warn'; arrow = '◆'; text = 'Zero work (cos θ = 0 or F = 0 or d = 0)'; }
      else if (j < 0) { statusClass = 'status-warn'; arrow = '◆'; text = 'Negative work (force opposes displacement)'; }

      const scale = workScale(j);
      const comp = workComparison(j);

      let ctx = [];
      ctx.push(`🔹 Work: <strong>${smartFmt(shown)} ${outUnit}</strong> (${smartFmt(j)} J).`);
      if (angleMode === 'parallel' || theta === 0) {
        ctx.push(`🔹 Force is parallel to displacement (θ = 0°), so cos θ = 1 and W = F × d.`);
      } else if (Math.abs(theta - 90) < 1e-9) {
        ctx.push(`🔹 θ = 90°, so cos θ = 0 and the work is zero — perpendicular forces do no work.`);
      } else if (theta > 90 && theta < 270) {
        ctx.push(`🔹 θ = ${fmtNum(theta, 4)}°, cos θ = ${fmtNum(cosT, 4)} (negative). The force opposes the displacement and does negative work.`);
      } else {
        ctx.push(`🔹 θ = ${fmtNum(theta, 4)}°, cos θ = ${fmtNum(cosT, 4)}. Only the component F cos θ = ${smartFmt(FN * cosT)} N does useful work.`);
      }
      ctx.push(`🔹 Scale: this is <strong>${scale}</strong>.`);
      if (comp) ctx.push(`🔹 That is ${comp}.`);

      const html = `
        <div class="result-label">Work (W = F × d × cos θ)</div>
        <div class="cgpa-big-value" style="${j < 0 ? 'color:#b45309;' : ''}">${smartFmt(shown)}<span class="cgpa-big-scale">${outUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${smartFmt(j)} J</p>
        <div style="text-align:center;">
          <span class="status-badge ${statusClass}">${arrow} ${text}</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(F, 4)}</div>
            <div class="cgpa-summary-label">F (${wForceUnit.value})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(d, 4)}</div>
            <div class="cgpa-summary-label">d (${wDistanceUnit.value})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${angleMode === 'parallel' ? '0°' : fmtNum(theta, 2) + '°'}</div>
            <div class="cgpa-summary-label">Angle θ</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${smartFmt(shown)}</div>
            <div class="cgpa-summary-label">W (${outUnit})</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: W = F × d × cos θ.</li>
            <li>Convert to SI: F = ${fmtNum(F, 4)} ${wForceUnit.value} = ${smartFmt(FN)} N; d = ${fmtNum(d, 4)} ${wDistanceUnit.value} = ${smartFmt(dM)} m.</li>
            ${angleMode === 'parallel' || theta === 0
              ? `<li>θ = 0°, so cos θ = 1.</li>`
              : `<li>θ = ${fmtNum(theta, 4)}°, so cos θ = ${fmtNum(cosT, 4)}.</li>`}
            <li>Work in J: ${smartFmt(FN)} × ${smartFmt(dM)} × ${fmtNum(cosT, 4)} = <strong>${smartFmt(j)} J</strong>.</li>
            <li>In kJ: ${smartFmt(j)} / 1000 = <strong>${smartFmt(kJ)} kJ</strong>.</li>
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
      const wRaw = fWork.value.trim(), dRaw = fDistance.value.trim();
      if (wRaw === '') { showError(fWork, 'Enter the work.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (dRaw === '') { showError(fDistance, 'Enter the distance.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const W = parseNum(wRaw), d = parseNum(dRaw);
      if (!Number.isFinite(W)) { showError(fWork, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(d)) { showError(fDistance, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (d <= 0) { showError(fDistance, 'Distance must be greater than 0 (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      let theta = 0, cosT = 1;
      if (angleMode === 'custom') {
        const tRaw = fTheta.value.trim();
        if (tRaw === '') { showError(fTheta, 'Enter the angle θ.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        theta = parseNum(tRaw);
        if (!Number.isFinite(theta)) { showError(fTheta, 'Enter a valid angle.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        cosT = Math.cos(theta * Math.PI / 180);
      }
      if (Math.abs(cosT) < 1e-9) {
        showError(angleMode === 'custom' ? fTheta : fWork,
          'cos θ = 0 (force perpendicular to displacement), so work is zero regardless of force. Force cannot be determined.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const J = workToJ(W, fWorkUnit.value);
      const dM = distToM(d, fDistanceUnit.value);
      const FN = J / (dM * cosT);
      const kN = FN / 1000;

      const outUnit = fOutUnit.value;
      const shown = outUnit === 'N' ? FN : kN;

      let ctx = [];
      ctx.push(`🔹 Force: <strong>${smartFmt(shown)} ${outUnit}</strong> (${smartFmt(FN)} N).`);
      if (angleMode === 'parallel' || theta === 0) {
        ctx.push(`🔹 Force is parallel to displacement (θ = 0°), so cos θ = 1 and F = W / d.`);
      } else {
        ctx.push(`🔹 Only the component F cos θ = ${smartFmt(FN * cosT)} N contributes to the work. The total applied force is larger: F = W / (d × cos θ).`);
      }
      ctx.push(`🔹 Equivalent weight: this force supports a mass of about <strong>${smartFmt(FN / 9.8)} kg</strong> at Earth's surface.`);
      ctx.push(`🔹 Unit check: J / (m × dimensionless) = N ✓`);

      const html = `
        <div class="result-label">Force (F = W / (d × cos θ))</div>
        <div class="cgpa-big-value">${smartFmt(shown)}<span class="cgpa-big-scale">${outUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${smartFmt(FN)} N</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Force computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(W, 4)}</div>
            <div class="cgpa-summary-label">W (${fWorkUnit.value})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(d, 4)}</div>
            <div class="cgpa-summary-label">d (${fDistanceUnit.value})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${angleMode === 'parallel' ? '0°' : fmtNum(theta, 2) + '°'}</div>
            <div class="cgpa-summary-label">Angle θ</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${smartFmt(shown)}</div>
            <div class="cgpa-summary-label">F (${outUnit})</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: F = W / (d × cos θ).</li>
            <li>Convert to SI: W = ${fmtNum(W, 4)} ${fWorkUnit.value} = ${smartFmt(J)} J; d = ${fmtNum(d, 4)} ${fDistanceUnit.value} = ${smartFmt(dM)} m.</li>
            ${angleMode === 'parallel' || theta === 0
              ? `<li>θ = 0°, so cos θ = 1.</li>`
              : `<li>θ = ${fmtNum(theta, 4)}°, so cos θ = ${fmtNum(cosT, 4)}.</li>`}
            <li>Force in N: ${smartFmt(J)} / (${smartFmt(dM)} × ${fmtNum(cosT, 4)}) = <strong>${smartFmt(FN)} N</strong>.</li>
            <li>In kN: ${smartFmt(FN)} / 1000 = <strong>${smartFmt(kN)} kN</strong>.</li>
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

    /* ============ Find distance ============ */
    function calcDistance() {
      const wRaw = dWork.value.trim(), fRaw = dForce.value.trim();
      if (wRaw === '') { showError(dWork, 'Enter the work.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (fRaw === '') { showError(dForce, 'Enter the force.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const W = parseNum(wRaw), F = parseNum(fRaw);
      if (!Number.isFinite(W)) { showError(dWork, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(F)) { showError(dForce, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (F <= 0) { showError(dForce, 'Force must be greater than 0 (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      let theta = 0, cosT = 1;
      if (angleMode === 'custom') {
        const tRaw = dTheta.value.trim();
        if (tRaw === '') { showError(dTheta, 'Enter the angle θ.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        theta = parseNum(tRaw);
        if (!Number.isFinite(theta)) { showError(dTheta, 'Enter a valid angle.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        cosT = Math.cos(theta * Math.PI / 180);
      }
      if (Math.abs(cosT) < 1e-9) {
        showError(angleMode === 'custom' ? dTheta : dWork,
          'cos θ = 0 (force perpendicular to displacement), so work is zero regardless of distance. Distance cannot be determined.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const J = workToJ(W, dWorkUnit.value);
      const FN = forceToN(F, dForceUnit.value);
      const dM = J / (FN * cosT);
      const dCm = dM * 100;

      const outUnit = dOutUnit.value;
      const shown = outUnit === 'm' ? dM : dCm;

      let ctx = [];
      ctx.push(`🔹 Distance: <strong>${smartFmt(shown)} ${outUnit}</strong> (${smartFmt(dM)} m).`);
      if (angleMode === 'parallel' || theta === 0) {
        ctx.push(`🔹 Force is parallel to displacement (θ = 0°), so cos θ = 1 and d = W / F.`);
      } else {
        ctx.push(`🔹 Only the component F cos θ = ${smartFmt(FN * cosT)} N contributes to work. Solving for the full distance gives d = W / (F × cos θ).`);
      }
      ctx.push(`🔹 Unit check: J / (N × dimensionless) = (N·m) / N = m ✓`);

      const html = `
        <div class="result-label">Distance (d = W / (F × cos θ))</div>
        <div class="cgpa-big-value">${smartFmt(shown)}<span class="cgpa-big-scale">${outUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${smartFmt(dM)} m</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Distance computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(W, 4)}</div>
            <div class="cgpa-summary-label">W (${dWorkUnit.value})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(F, 4)}</div>
            <div class="cgpa-summary-label">F (${dForceUnit.value})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${angleMode === 'parallel' ? '0°' : fmtNum(theta, 2) + '°'}</div>
            <div class="cgpa-summary-label">Angle θ</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${smartFmt(shown)}</div>
            <div class="cgpa-summary-label">d (${outUnit})</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: d = W / (F × cos θ).</li>
            <li>Convert to SI: W = ${fmtNum(W, 4)} ${dWorkUnit.value} = ${smartFmt(J)} J; F = ${fmtNum(F, 4)} ${dForceUnit.value} = ${smartFmt(FN)} N.</li>
            ${angleMode === 'parallel' || theta === 0
              ? `<li>θ = 0°, so cos θ = 1.</li>`
              : `<li>θ = ${fmtNum(theta, 4)}°, so cos θ = ${fmtNum(cosT, 4)}.</li>`}
            <li>Distance in m: ${smartFmt(J)} / (${smartFmt(FN)} × ${fmtNum(cosT, 4)}) = <strong>${smartFmt(dM)} m</strong>.</li>
            <li>In cm: ${smartFmt(dM)} × 100 = <strong>${smartFmt(dCm)} cm</strong>.</li>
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
      [wForce, wDistance, wTheta, fWork, fDistance, fTheta, dWork, dForce, dTheta].forEach(el => { if (el) el.value = ''; });
      [wForceUnit, fOutUnit, dForceUnit].forEach(el => { if (el) el.value = 'N'; });
      [wDistanceUnit, dOutUnit].forEach(el => { if (el) el.value = 'm'; });
      if (fDistanceUnit) fDistanceUnit.value = 'm';
      [wOutUnit, fWorkUnit, dWorkUnit].forEach(el => { if (el) el.value = 'J'; });
      mode = 'work';
      angleMode = 'parallel';
      modeBtns.forEach(b => {
        const on = b.dataset.mode === 'work';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      angleBtns.forEach(b => {
        const on = b.dataset.angle === 'parallel';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      panelWork.classList.remove('hidden');
      panelForce.classList.add('hidden');
      panelDistance.classList.add('hidden');
      wAngleRow.style.display = 'none';
      fAngleRow.style.display = 'none';
      dAngleRow.style.display = 'none';
      previewEl.innerHTML = 'Preview: enter force and distance';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

  })();
