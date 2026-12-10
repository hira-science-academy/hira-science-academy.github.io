'use strict';

/* density-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/density-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'density-calculator';

    /* Mode toggle */
    const modeBtns     = document.querySelectorAll('.mode-toggle button');
    const panelDensity = document.getElementById('panel-density');
    const panelMass    = document.getElementById('panel-mass');
    const panelVolume  = document.getElementById('panel-volume');

    /* Density inputs */
    const dMass     = document.getElementById('d-mass'), dMassUnit = document.getElementById('d-mass-unit');
    const dVolume   = document.getElementById('d-volume'), dVolumeUnit = document.getElementById('d-volume-unit');
    const dOutUnit  = document.getElementById('d-out-unit');

    /* Mass inputs */
    const mDensity  = document.getElementById('m-density'), mDensityUnit = document.getElementById('m-density-unit');
    const mVolume   = document.getElementById('m-volume'), mVolumeUnit = document.getElementById('m-volume-unit');
    const mOutUnit  = document.getElementById('m-out-unit');

    /* Volume inputs */
    const vMass     = document.getElementById('v-mass'), vMassUnit = document.getElementById('v-mass-unit');
    const vDensity  = document.getElementById('v-density'), vDensityUnit = document.getElementById('v-density-unit');
    const vOutUnit  = document.getElementById('v-out-unit');

    const previewEl = document.getElementById('live-preview');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.querySelector('section[aria-label="Density calculator inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    let mode = 'density';

    /* ============ Unit conversions ============ */
    // All to SI: mass to kg, volume to m³, density to kg/m³
    const MASS_TO_KG = { g: 0.001, kg: 1 };
    const VOL_TO_M3  = { cm3: 1e-6, m3: 1, L: 0.001, mL: 1e-6 };
    const DENS_TO_KGM3 = { gcm3: 1000, kgm3: 1 };

    function massToKg(v, u) { return v * MASS_TO_KG[u]; }
    function volToM3(v, u) { return v * VOL_TO_M3[u]; }
    function densToKgm3(v, u) { return v * DENS_TO_KGM3[u]; }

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

    /* ============ Material matching ============ */
    // Density thresholds are in g/cm³
    const MATERIALS = [
      { name: 'Air (20 °C)',         densGcm3: 0.0012 },
      { name: 'Cork',                densGcm3: 0.24 },
      { name: 'Pine wood',           densGcm3: 0.40 },
      { name: 'Petrol / gasoline',   densGcm3: 0.70 },
      { name: 'Ice (0 °C)',          densGcm3: 0.92 },
      { name: 'Water (4 °C)',        densGcm3: 1.000 },
      { name: 'Sea water',           densGcm3: 1.03 },
      { name: 'Sulphuric acid',      densGcm3: 1.84 },
      { name: 'Aluminium',           densGcm3: 2.70 },
      { name: 'Iron / steel',        densGcm3: 7.87 },
      { name: 'Copper',              densGcm3: 8.96 },
      { name: 'Lead',                densGcm3: 11.30 },
      { name: 'Mercury',             densGcm3: 13.60 },
      { name: 'Gold',                densGcm3: 19.30 },
      { name: 'Osmium',              densGcm3: 22.60 }
    ];

    function bestMatch(densGcm3) {
      if (!Number.isFinite(densGcm3) || densGcm3 <= 0) return null;
      let best = null, bestDiff = Infinity;
      for (const m of MATERIALS) {
        const diff = Math.abs(m.densGcm3 - densGcm3) / m.densGcm3;
        if (diff < bestDiff) { bestDiff = diff; best = m; }
      }
      return { material: best, relDiff: bestDiff };
    }

    function highlightMaterial(densGcm3) {
      const tbody = document.getElementById('material-tbody');
      if (!tbody) return;
      Array.from(tbody.children).forEach(tr => tr.classList.remove('match'));
      const m = bestMatch(densGcm3);
      if (!m || m.relDiff > 0.05) return; // only highlight within ±5%
      Array.from(tbody.children).forEach(tr => {
        const d = parseFloat(tr.getAttribute('data-density'));
        if (Math.abs(d - m.material.densGcm3) / m.material.densGcm3 < 1e-6) tr.classList.add('match');
      });
    }

    function clearMaterialHighlight() {
      const tbody = document.getElementById('material-tbody');
      if (!tbody) return;
      Array.from(tbody.children).forEach(tr => tr.classList.remove('match'));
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
        panelDensity.classList.toggle('hidden', mode !== 'density');
        panelMass.classList.toggle('hidden', mode !== 'mass');
        panelVolume.classList.toggle('hidden', mode !== 'volume');
        clearAllErrors(section);
        clearMaterialHighlight();
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Preview ============ */
    function renderPreview() {
      if (mode === 'density') {
        const mRaw = dMass.value.trim(), vRaw = dVolume.value.trim();
        if (!mRaw && !vRaw) { previewEl.innerHTML = 'Preview: enter mass and volume'; return; }
        const m = parseNum(mRaw), v = parseNum(vRaw);
        if (!Number.isFinite(m) || !Number.isFinite(v)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (m < 0) { previewEl.innerHTML = 'Preview: mass cannot be negative'; return; }
        if (v <= 0) { previewEl.innerHTML = 'Preview: volume must be greater than 0 (division by zero)'; return; }
        const mKg = massToKg(m, dMassUnit.value);
        const vM3 = volToM3(v, dVolumeUnit.value);
        const densKgm3 = mKg / vM3;
        const densGcm3 = densKgm3 / 1000;
        const shown = dOutUnit.value === 'gcm3' ? densGcm3 : densKgm3;
        const unit = dOutUnit.value === 'gcm3' ? 'g/cm³' : 'kg/m³';
        previewEl.innerHTML = `Preview: ρ = <span style="color:#0b1220;">${fmtNum(round3(shown), 5)} ${unit}</span>`;
      } else if (mode === 'mass') {
        const rRaw = mDensity.value.trim(), vRaw = mVolume.value.trim();
        if (!rRaw && !vRaw) { previewEl.innerHTML = 'Preview: enter density and volume'; return; }
        const r = parseNum(rRaw), v = parseNum(vRaw);
        if (!Number.isFinite(r) || !Number.isFinite(v)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (r <= 0) { previewEl.innerHTML = 'Preview: density must be greater than 0'; return; }
        if (v < 0) { previewEl.innerHTML = 'Preview: volume cannot be negative'; return; }
        const densKgm3 = densToKgm3(r, mDensityUnit.value);
        const vM3 = volToM3(v, mVolumeUnit.value);
        const mKg = densKgm3 * vM3;
        const mG = mKg * 1000;
        const shown = mOutUnit.value === 'g' ? mG : mKg;
        previewEl.innerHTML = `Preview: m = <span style="color:#0b1220;">${fmtNum(round3(shown), 5)} ${mOutUnit.value}</span>`;
      } else {
        const mRaw = vMass.value.trim(), rRaw = vDensity.value.trim();
        if (!mRaw && !rRaw) { previewEl.innerHTML = 'Preview: enter mass and density'; return; }
        const m = parseNum(mRaw), r = parseNum(rRaw);
        if (!Number.isFinite(m) || !Number.isFinite(r)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (r <= 0) { previewEl.innerHTML = 'Preview: density must be greater than 0 (division by zero)'; return; }
        if (m < 0) { previewEl.innerHTML = 'Preview: mass cannot be negative'; return; }
        const mKg = massToKg(m, vMassUnit.value);
        const densKgm3 = densToKgm3(r, vDensityUnit.value);
        const vM3 = mKg / densKgm3;
        const vCm3 = vM3 * 1e6;
        const vL = vM3 * 1000;
        const vML = vCm3;
        const shownVal = vOutUnit.value === 'cm3' ? vCm3 : vOutUnit.value === 'm3' ? vM3 : vOutUnit.value === 'L' ? vL : vML;
        previewEl.innerHTML = `Preview: V = <span style="color:#0b1220;">${fmtNum(round3(shownVal), 5)} ${vOutUnit.value}</span>`;
      }
    }

    [dMass, dVolume, mDensity, mVolume, vMass, vDensity].forEach(el => {
      el.addEventListener('input', renderPreview);
    });
    [dMassUnit, dVolumeUnit, dOutUnit, mDensityUnit, mVolumeUnit, mOutUnit,
     vMassUnit, vDensityUnit, vOutUnit].forEach(el => {
      el.addEventListener('change', () => { clearAllErrors(section); clearMaterialHighlight(); hideResult(resultPanel); renderPreview(); });
    });

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      if (mode === 'density') calcDensity();
      else if (mode === 'mass') calcMass();
      else calcVolume();
    }

    /* ============ Find density ============ */
    function calcDensity() {
      const mRaw = dMass.value.trim(), vRaw = dVolume.value.trim();
      if (mRaw === '') { showError(dMass, 'Enter the mass.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (vRaw === '') { showError(dVolume, 'Enter the volume.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const m = parseNum(mRaw), v = parseNum(vRaw);
      if (!Number.isFinite(m)) { showError(dMass, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(v)) { showError(dVolume, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (m < 0) { showError(dMass, 'Mass cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (m === 0) { showError(dMass, 'Mass must be greater than 0.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (v <= 0) { showError(dVolume, 'Volume must be greater than 0 (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const mKg = massToKg(m, dMassUnit.value);
      const vM3 = volToM3(v, dVolumeUnit.value);
      const densKgm3 = mKg / vM3;
      const densGcm3 = densKgm3 / 1000;

      const shownDens = dOutUnit.value === 'gcm3' ? densGcm3 : densKgm3;
      const shownUnit = dOutUnit.value === 'gcm3' ? 'g/cm³' : 'kg/m³';
      const otherDens = dOutUnit.value === 'gcm3' ? densKgm3 : densGcm3;
      const otherUnit = dOutUnit.value === 'gcm3' ? 'kg/m³' : 'g/cm³';

      const shownDensR = shownDens < 1 ? round6(shownDens) : round3(shownDens);
      const otherDensR = otherDens < 1 ? round6(otherDens) : round3(otherDens);

      // Materials matching
      const match = bestMatch(densGcm3);
      let matchText = '';
      let badgeClass = 'status-ok', badgeArrow = '✓', badgeText = 'Density computed';
      if (match && match.relDiff < 0.05) {
        badgeArrow = '✓';
        badgeText = `Likely ${match.material.name}`;
      } else if (match && match.relDiff < 0.15) {
        badgeClass = 'status-warn';
        badgeArrow = '◆';
        badgeText = `Closest match: ${match.material.name} (±${(match.relDiff * 100).toFixed(0)}%)`;
      } else {
        badgeClass = 'status-warn';
        badgeArrow = '◆';
        badgeText = 'No close material match';
      }

      let matchLine = '';
      if (match && match.relDiff < 0.05) {
        matchLine = `🟢 The computed density matches <strong>${escapeHtml(match.material.name)}</strong> within ±5%. It is very likely this material.`;
      } else if (match && match.relDiff < 0.15) {
        matchLine = `🟡 The closest material match is <strong>${escapeHtml(match.material.name)}</strong> (about ${(match.relDiff * 100).toFixed(0)}% different) — the sample might be a variant or an alloy.`;
      } else {
        matchLine = `🔹 No material in the reference table is within 15% of this value. The sample may be a mixture, an alloy, a porous solid, or the units might be off.`;
      }

      const html = `
        <div class="result-label">Density (ρ = m / V)</div>
        <div class="cgpa-big-value">${fmtNum(shownDensR, 6)}<span class="cgpa-big-scale">${shownUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Equivalent: ${fmtNum(otherDensR, 6)} ${otherUnit}</p>
        <div style="text-align:center;">
          <span class="status-badge ${badgeClass}">${badgeArrow} ${badgeText}</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(m, 4)}</div>
            <div class="cgpa-summary-label">Mass (${dMassUnit.value})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(v, 4)}</div>
            <div class="cgpa-summary-label">Volume (${dVolumeUnit.value})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(shownDensR, 5)}</div>
            <div class="cgpa-summary-label">ρ (${shownUnit})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(otherDensR, 5)}</div>
            <div class="cgpa-summary-label">ρ (${otherUnit})</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: \\( \\rho = \\dfrac{m}{V} \\).</li>
            <li>Convert to SI: \\( m = ${fmtNum(m, 4)} ${dMassUnit.value} = ${fmtNum(mKg, 6)} \\text{kg} \\); \\( V = ${fmtNum(v, 4)} ${dVolumeUnit.value} = ${fmtNum(vM3, 8)} m^{3} \\).</li>
            <li>Density in kg/m³: \\( \\dfrac{${fmtNum(mKg, 6)}}{${fmtNum(vM3, 8)}} = \\mathbf{${fmtNum(round3(densKgm3), 4)} \\,\\text{kg/m}^{3}} \\).</li>
            <li>Density in g/cm³: \\( \\dfrac{${fmtNum(round3(densKgm3), 4)}}{1000} = \\mathbf{${fmtNum(round3(densGcm3), 5)} \\,\\text{g/cm}^{3}} \\).</li>
            <li>Result in your chosen unit: <strong>${fmtNum(shownDensR, 6)} ${shownUnit}</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Density: <strong>${fmtNum(shownDensR, 6)} ${shownUnit}</strong> (${fmtNum(otherDensR, 6)} ${otherUnit}).</p>
          <p>${matchLine}</p>
          <p>🔹 Unit consistency: 1 g/cm³ = 1000 kg/m³.</p>
          <p>🔹 Density is a material property — it does not depend on the size of the sample, only on what the substance is.</p>
        </div>
      `;
      showResult(resultPanel, html);
      highlightMaterial(densGcm3);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Find mass ============ */
    function calcMass() {
      const rRaw = mDensity.value.trim(), vRaw = mVolume.value.trim();
      if (rRaw === '') { showError(mDensity, 'Enter the density.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (vRaw === '') { showError(mVolume, 'Enter the volume.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const r = parseNum(rRaw), v = parseNum(vRaw);
      if (!Number.isFinite(r)) { showError(mDensity, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(v)) { showError(mVolume, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (r <= 0) { showError(mDensity, 'Density must be greater than 0.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (v < 0) { showError(mVolume, 'Volume cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const densKgm3 = densToKgm3(r, mDensityUnit.value);
      const vM3 = volToM3(v, mVolumeUnit.value);
      const mKg = densKgm3 * vM3;
      const mG = mKg * 1000;
      const shown = mOutUnit.value === 'g' ? mG : mKg;
      const shownR = shown < 1 ? round6(shown) : round3(shown);
      const otherUnit = mOutUnit.value === 'g' ? 'kg' : 'g';
      const otherVal = mOutUnit.value === 'g' ? mKg : mG;
      const otherR = otherVal < 1 ? round6(otherVal) : round3(otherVal);

      const html = `
        <div class="result-label">Mass (m = ρ × V)</div>
        <div class="cgpa-big-value">${fmtNum(shownR, 6)}<span class="cgpa-big-scale">${mOutUnit.value}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Equivalent: ${fmtNum(otherR, 6)} ${otherUnit}</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Mass computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(r, 4)}</div>
            <div class="cgpa-summary-label">ρ (${mDensityUnit.value === 'gcm3' ? 'g/cm³' : 'kg/m³'})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(v, 4)}</div>
            <div class="cgpa-summary-label">V (${mVolumeUnit.value})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(shownR, 5)}</div>
            <div class="cgpa-summary-label">m (${mOutUnit.value})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(otherR, 5)}</div>
            <div class="cgpa-summary-label">m (${otherUnit})</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: \\( m = \\rho \\times V \\).</li>
            <li>Convert to SI: \\( \\rho = ${fmtNum(r, 4)} ${mDensityUnit.value === 'gcm3' ? 'g/cm³' : 'kg/m³'} = ${fmtNum(round3(densKgm3), 4)} \\,\\text{kg/m}^{3} \\); \\( V = ${fmtNum(v, 4)} ${mVolumeUnit.value} = ${fmtNum(vM3, 8)} m^{3} \\).</li>
            <li>Mass in kg: ${fmtNum(round3(densKgm3), 4)} × ${fmtNum(vM3, 8)} = <strong>${fmtNum(mKg < 1 ? round6(mKg) : round3(mKg), 6)} kg</strong>.</li>
            <li>Mass in g: ${fmtNum(mKg < 1 ? round6(mKg) : round3(mKg), 6)} × 1000 = <strong>${fmtNum(mG < 1 ? round6(mG) : round3(mG), 6)} g</strong>.</li>
            <li>Result in your chosen unit: <strong>${fmtNum(shownR, 6)} ${mOutUnit.value}</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Mass: <strong>${fmtNum(shownR, 6)} ${mOutUnit.value}</strong> (${fmtNum(otherR, 6)} ${otherUnit}).</p>
          <p>🔹 This is the mass of a body of the chosen material occupying the given volume.</p>
          <p>🔹 To double-check the units: kg/m³ × m³ = kg ✓ (or g/cm³ × cm³ = g ✓).</p>
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Find volume ============ */
    function calcVolume() {
      const mRaw = vMass.value.trim(), rRaw = vDensity.value.trim();
      if (mRaw === '') { showError(vMass, 'Enter the mass.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (rRaw === '') { showError(vDensity, 'Enter the density.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const m = parseNum(mRaw), r = parseNum(rRaw);
      if (!Number.isFinite(m)) { showError(vMass, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(r)) { showError(vDensity, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (m < 0) { showError(vMass, 'Mass cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (r <= 0) { showError(vDensity, 'Density must be greater than 0 (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const mKg = massToKg(m, vMassUnit.value);
      const densKgm3 = densToKgm3(r, vDensityUnit.value);
      const vM3 = mKg / densKgm3;
      const vCm3 = vM3 * 1e6;
      const vL = vM3 * 1000;
      const vML = vCm3;

      const shownVal = vOutUnit.value === 'cm3' ? vCm3 : vOutUnit.value === 'm3' ? vM3 : vOutUnit.value === 'L' ? vL : vML;
      const shownR = shownVal < 1 ? round6(shownVal) : round3(shownVal);

      const html = `
        <div class="result-label">Volume (V = m / ρ)</div>
        <div class="cgpa-big-value">${fmtNum(shownR, 6)}<span class="cgpa-big-scale">${vOutUnit.value}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Equivalent: ${fmtNum(round3(vCm3), 4)} cm³ · ${fmtNum(round6(vM3), 8)} m³ · ${fmtNum(round3(vL), 4)} L · ${fmtNum(round3(vML), 4)} mL</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Volume computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(m, 4)}</div>
            <div class="cgpa-summary-label">m (${vMassUnit.value})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(r, 4)}</div>
            <div class="cgpa-summary-label">ρ (${vDensityUnit.value === 'gcm3' ? 'g/cm³' : 'kg/m³'})</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(round3(vCm3), 4)}</div>
            <div class="cgpa-summary-label">V (cm³)</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(round6(vM3), 6)}</div>
            <div class="cgpa-summary-label">V (m³)</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: \\( V = \\dfrac{m}{\\rho} \\).</li>
            <li>Convert to SI: \\( m = ${fmtNum(m, 4)} ${vMassUnit.value} = ${fmtNum(mKg, 6)} \\text{kg} ;\\; \\rho = ${fmtNum(r, 4)} ${vDensityUnit.value === 'gcm3' ? 'g/cm³' : 'kg/m³'} = ${fmtNum(round3(densKgm3), 4)} \\,\\text{kg/m}^{3} \\).</li>
            <li>Volume in m³: \\( \\dfrac{${fmtNum(mKg, 6)}}{${fmtNum(round3(densKgm3), 4)}} = \\mathbf{${fmtNum(round6(vM3), 8)} m^{3}} \\).</li>
            <li>Volume in cm³: \\( ${fmtNum(round6(vM3), 8)} \\times 10^{6} = \\mathbf{${fmtNum(round3(vCm3), 4)} \\text{cm}^{3}} \\).</li>
            <li>Volume in litres: \\( \\dfrac{${fmtNum(round3(vCm3), 4)}}{1000} = \\mathbf{${fmtNum(round3(vL), 4)} L} \\).</li>
            <li>Result in your chosen unit: <strong>${fmtNum(shownR, 6)} ${vOutUnit.value}</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Volume: <strong>${fmtNum(shownR, 6)} ${vOutUnit.value}</strong>.</p>
          <p>🔹 Equivalent in other units: <strong>${fmtNum(round3(vCm3), 4)} cm³ · ${fmtNum(round6(vM3), 8)} m³ · ${fmtNum(round3(vL), 4)} L · ${fmtNum(round3(vML), 4)} mL</strong>.</p>
          <p>🔹 Unit note: 1 cm³ = 1 mL, 1 L = 1000 cm³ = 1000 mL, 1 m³ = 10⁶ cm³.</p>
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Wiring ============ */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      [dMass, dVolume, mDensity, mVolume, vMass, vDensity].forEach(el => { el.value = ''; });
      [dMassUnit, mOutUnit, vMassUnit].forEach(el => { if (el) el.value = 'g'; });
      [dVolumeUnit, vOutUnit].forEach(el => { if (el) el.value = 'cm3'; });
      if (mDensityUnit) mDensityUnit.value = 'gcm3';
      if (mVolumeUnit) mVolumeUnit.value = 'cm3';
      if (vDensityUnit) vDensityUnit.value = 'gcm3';
      if (dOutUnit) dOutUnit.value = 'gcm3';
      mode = 'density';
      modeBtns.forEach(b => {
        const on = b.dataset.mode === 'density';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      panelDensity.classList.remove('hidden');
      panelMass.classList.add('hidden');
      panelVolume.classList.add('hidden');
      previewEl.innerHTML = 'Preview: enter mass and volume';
      clearAllErrors(section);
      clearMaterialHighlight();
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

  })();
  
