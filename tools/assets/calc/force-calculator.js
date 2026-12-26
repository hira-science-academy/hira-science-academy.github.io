'use strict';

/* force-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/force-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'force-calculator';

    const modeBtns    = document.querySelectorAll('.mode-toggle button');
    const panelForce  = document.getElementById('panel-force');
    const panelMass   = document.getElementById('panel-mass');
    const panelAccel  = document.getElementById('panel-accel');
    const fMassEl     = document.getElementById('f-mass');
    const fAccelEl    = document.getElementById('f-accel');
    const mForceEl    = document.getElementById('m-force');
    const mAccelEl    = document.getElementById('m-accel');
    const aForceEl    = document.getElementById('a-force');
    const aMassEl     = document.getElementById('a-mass');
    const previewEl   = document.getElementById('live-preview');
    const calcBtn     = document.getElementById('calc-btn');
    const resetBtn    = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section     = document.querySelector('section[aria-label="Force calculator inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    let mode = 'force';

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

    /* Five decimals for everyday sizes, four significant figures for very small values. */
    function sig(x) {
      if (!Number.isFinite(x) || x === 0 || Math.abs(x) >= 0.01) return fmtNum(x, 5);
      return String(Number(x.toPrecision(4)));
    }

    /* ============ Units ============ */
    /* Every value is converted to SI (kg, m/s², N) before the formula is used. */
    const UNITS = {
      mass:  { kg: 1, g: 0.001, lb: 0.45359237 },
      accel: { ms2: 1, fts2: 0.3048, g: 9.80665 },
      force: { N: 1, kN: 1000, lbf: 4.4482216152605 }
    };
    const LABEL = { ms2: 'm/s²', fts2: 'ft/s²' };
    const TEX = { ms2: '\\text{m/s}^2', fts2: '\\text{ft/s}^2' };
    const label = (u) => LABEL[u] || u;
    const tex = (u) => TEX[u] || `\\text{${u}}`;
    const unitOf = (el) => document.getElementById(el.id + '-unit').value;
    const outUnits = {
      force: document.getElementById('f-out-unit'),
      mass: document.getElementById('m-out-unit'),
      accel: document.getElementById('a-out-unit')
    };

    function readSI(el, kind) { return parseNum(el.value.trim()) * UNITS[kind][unitOf(el)]; }
    function inOut(si, kind) { return si / UNITS[kind][outUnits[kind].value]; }

    /* "Convert to SI" step; empty when both values are already in SI units. */
    function siStep(rows) {
      const parts = rows.filter(([, el, kind]) => UNITS[kind][unitOf(el)] !== 1).map(([sym, el, kind]) => {
        const si = Object.keys(UNITS[kind])[0];
        return `\\( ${sym} = ${sig(parseNum(el.value))}\\ ${tex(unitOf(el))} = ${sig(readSI(el, kind))}\\ ${tex(si)} \\)`;
      });
      return parts.length ? `<li>Convert to SI: ${parts.join('; ')}.</li>` : '';
    }
    function outStep(si, kind) {
      const u = outUnits[kind].value;
      return UNITS[kind][u] === 1 ? '' : `<li>In ${label(u)}: <strong>${sig(inOut(si, kind))} ${label(u)}</strong>.</li>`;
    }

    /* ============ Mode switching ============ */
    modeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        modeBtns.forEach(b => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        panelForce.classList.toggle('hidden', mode !== 'force');
        panelMass.classList.toggle('hidden', mode !== 'mass');
        panelAccel.classList.toggle('hidden', mode !== 'accel');
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Preview ============ */
    function renderPreview() {
      if (mode === 'force') {
        const mRaw = fMassEl.value.trim();
        const aRaw = fAccelEl.value.trim();
        if (mRaw === '' && aRaw === '') { previewEl.innerHTML = 'Preview: enter mass and acceleration'; return; }
        const m = readSI(fMassEl, 'mass');
        const a = readSI(fAccelEl, 'accel');
        if (!Number.isFinite(m) || !Number.isFinite(a)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (m <= 0) { previewEl.innerHTML = 'Preview: mass must be greater than 0'; return; }
        const F = m * a;
        previewEl.innerHTML = `Preview: F = <span style="color:#0b1220;">${sig(inOut(F, 'force'))} ${label(outUnits.force.value)}</span>`;
      } else if (mode === 'mass') {
        const FRaw = mForceEl.value.trim();
        const aRaw = mAccelEl.value.trim();
        if (FRaw === '' && aRaw === '') { previewEl.innerHTML = 'Preview: enter force and acceleration'; return; }
        const F = readSI(mForceEl, 'force');
        const a = readSI(mAccelEl, 'accel');
        if (!Number.isFinite(F) || !Number.isFinite(a)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (a === 0) { previewEl.innerHTML = 'Preview: acceleration cannot be zero (division by zero)'; return; }
        const m = F / a;
        previewEl.innerHTML = `Preview: m = <span style="color:#0b1220;">${sig(inOut(m, 'mass'))} ${label(outUnits.mass.value)}</span>`;
      } else {
        const FRaw = aForceEl.value.trim();
        const mRaw = aMassEl.value.trim();
        if (FRaw === '' && mRaw === '') { previewEl.innerHTML = 'Preview: enter force and mass'; return; }
        const F = readSI(aForceEl, 'force');
        const m = readSI(aMassEl, 'mass');
        if (!Number.isFinite(F) || !Number.isFinite(m)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (m <= 0) { previewEl.innerHTML = 'Preview: mass must be greater than 0'; return; }
        const a = F / m;
        previewEl.innerHTML = `Preview: a = <span style="color:#0b1220;">${sig(inOut(a, 'accel'))} ${label(outUnits.accel.value)}</span>`;
      }
    }

    [fMassEl, fAccelEl, mForceEl, mAccelEl, aForceEl, aMassEl].forEach(el => {
      el.addEventListener('input', renderPreview);
    });
    section.querySelectorAll('select').forEach(el => {
      el.addEventListener('change', () => { clearAllErrors(section); hideResult(resultPanel); renderPreview(); });
    });

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      if (mode === 'force') calcForce();
      else if (mode === 'mass') calcMass();
      else calcAccel();
    }

    /* ============ Solve for force ============ */
    function calcForce() {
      const mRaw = fMassEl.value.trim();
      const aRaw = fAccelEl.value.trim();

      if (mRaw === '') { showError(fMassEl, 'Enter the mass.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (aRaw === '') { showError(fAccelEl, 'Enter the acceleration.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const m = readSI(fMassEl, 'mass');
      const a = readSI(fAccelEl, 'accel');

      if (!Number.isFinite(m)) { showError(fMassEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(a)) { showError(fAccelEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (m < 0) { showError(fMassEl, 'Mass cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (m === 0) { showError(fMassEl, 'Mass must be greater than 0.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const F = m * a;

      // Direction classification
      let directionText;
      if (F > 0) directionText = 'Force acts in the positive direction (along the acceleration).';
      else if (F < 0) directionText = 'Force is negative — it acts opposite to the chosen positive direction (braking / opposing motion).';
      else directionText = 'Zero force means zero acceleration — the body moves with constant velocity or stays at rest.';

      // Scale context
      let scaleNote = '';
      const absF = Math.abs(F);
      if (absF < 1) scaleNote = 'Small force — on the order of holding a light object.';
      else if (absF < 20) scaleNote = 'Everyday-light force — comparable to lifting a small bag.';
      else if (absF < 200) scaleNote = 'Moderate force — comparable to pushing a loaded trolley or holding a backpack.';
      else if (absF < 2000) scaleNote = 'Large force — comparable to the weight of a person or light machinery.';
      else if (absF < 20000) scaleNote = 'Very large force — comparable to vehicle-level forces.';
      else scaleNote = 'Extremely large force — industrial or rocket-scale.';

      const html = `
        <div class="result-label">Net force (F = ma)</div>
        <div class="cgpa-big-value" style="${F < 0 ? 'color:#b91c1c;' : ''}">${sig(inOut(F, 'force'))}<span class="cgpa-big-scale">${label(outUnits.force.value)}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${fmtNum(F, 6)} N</p>
        <div style="text-align:center;">
          <span class="status-badge ${F < 0 ? 'status-warn' : 'status-ok'}">${F < 0 ? '◆' : '✓'} ${F < 0 ? 'Negative — opposing direction' : 'Force computed'}</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${sig(m)}</div>
            <div class="cgpa-summary-label">Mass (kg)</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${sig(a)}</div>
            <div class="cgpa-summary-label">Accel (m/s²)</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${sig(F)}</div>
            <div class="cgpa-summary-label">Force (N)</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(F / 9.8, 3)}</div>
            <div class="cgpa-summary-label">≈ Equivalent kg wt.</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: \\( F = m a \\).</li>
            ${siStep([['m', fMassEl, 'mass'], ['a', fAccelEl, 'accel']])}
            <li>Substitute: \\( F = ${sig(m)} \\times ${sig(a)} \\).</li>
            <li>Compute: \\( F = \\mathbf{${sig(F)}\\ \\text{N}} \\).</li>
            ${outStep(F, 'force')}
            <li>Unit check: kg × m/s² = N ✓</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Net force: <strong>${sig(F)} N</strong>.</p>
          <p>🔹 ${directionText}</p>
          <p>🔹 Scale: <strong>${scaleNote}</strong></p>
          ${absF >= 1 && absF < 20000 ? `<p>🔹 Equivalently, this is the weight of roughly <strong>${fmtNum(Math.abs(F) / 9.8, 2)} kg</strong> at Earth's surface.</p>` : ''}
          <p>🔹 Remember: F is the <em>net</em> force. If several forces act, they must be combined first.</p>
        </div>
      `;

      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Solve for mass ============ */
    function calcMass() {
      const FRaw = mForceEl.value.trim();
      const aRaw = mAccelEl.value.trim();

      if (FRaw === '') { showError(mForceEl, 'Enter the force.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (aRaw === '') { showError(mAccelEl, 'Enter the acceleration.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const F = readSI(mForceEl, 'force');
      const a = readSI(mAccelEl, 'accel');

      if (!Number.isFinite(F)) { showError(mForceEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(a)) { showError(mAccelEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (a === 0) { showError(mAccelEl, 'Acceleration cannot be zero (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const m = F / a;

      let statusClass = 'status-ok', statusArrow = '✓', statusText = 'Mass computed';
      if (m < 0) { statusClass = 'status-alert'; statusArrow = '⚠'; statusText = 'Negative mass — check sign of F'; }
      else if (m < 0.01) { statusClass = 'status-warn'; statusArrow = '◆'; statusText = 'Very small mass'; }
      else if (m > 100000) { statusClass = 'status-warn'; statusArrow = '◆'; statusText = 'Extremely large mass'; }

      const html = `
        <div class="result-label">Mass (m = F / a)</div>
        <div class="cgpa-big-value" style="${m < 0 ? 'color:#b91c1c;' : ''}">${sig(inOut(m, 'mass'))}<span class="cgpa-big-scale">${label(outUnits.mass.value)}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${fmtNum(m, 6)} kg</p>
        <div style="text-align:center;">
          <span class="status-badge ${statusClass}">${statusArrow} ${statusText}</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${sig(F)}</div>
            <div class="cgpa-summary-label">Force (N)</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${sig(a)}</div>
            <div class="cgpa-summary-label">Accel (m/s²)</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${sig(m)}</div>
            <div class="cgpa-summary-label">Mass (kg)</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${sig(m * 9.8)}</div>
            <div class="cgpa-summary-label">Weight (N)</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: \\( F = m a \\to m = \\dfrac{F}{a} \\).</li>
            ${siStep([['F', mForceEl, 'force'], ['a', mAccelEl, 'accel']])}
            <li>Substitute: \\( m = \\dfrac{${sig(F)}}{${sig(a)}} \\).</li>
            <li>Compute: \\( m = \\mathbf{${sig(m)}\\ \\text{kg}} \\).</li>
            ${outStep(m, 'mass')}
            <li>Unit check: N / (m/s²) = (kg·m/s²) / (m/s²) = kg ✓</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Mass: <strong>${sig(m)} kg</strong>.</p>
          <p>🔹 Weight at Earth's surface: W = mg = ${sig(m)} × 9.8 = <strong>${sig(m * 9.8)} N</strong>.</p>
          ${m < 0 ? '<p>⚠️ A negative mass is physically meaningless — this usually means the force and acceleration have opposite signs. Check the direction convention you used.</p>' : ''}
          ${m >= 0 && m < 0.01 ? '<p>◆ Very small mass — likely a sub-gram object (a small insect, dust particle, or small component).</p>' : ''}
          ${m >= 0.01 && m < 1 ? '<p>🔹 Light mass — on the order of a small book, phone, or apple.</p>' : ''}
          ${m >= 1 && m < 100 ? '<p>🔹 Everyday mass — a person, backpack, or household object.</p>' : ''}
          ${m >= 100 && m < 2000 ? '<p>🔹 Heavy mass — small vehicle, large appliance, or industrial component.</p>' : ''}
          ${m >= 2000 ? '<p>🔹 Very heavy mass — vehicle or machinery scale.</p>' : ''}
          ${a < 0 ? '<p>🔹 Negative acceleration entered — the result carries the sign consistently. Physically, this means the body is decelerating in the chosen direction.</p>' : ''}
        </div>
      `;

      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Solve for acceleration ============ */
    function calcAccel() {
      const FRaw = aForceEl.value.trim();
      const mRaw = aMassEl.value.trim();

      if (FRaw === '') { showError(aForceEl, 'Enter the force.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (mRaw === '') { showError(aMassEl, 'Enter the mass.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const F = readSI(aForceEl, 'force');
      const m = readSI(aMassEl, 'mass');

      if (!Number.isFinite(F)) { showError(aForceEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(m)) { showError(aMassEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (m < 0) { showError(aMassEl, 'Mass cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (m === 0) { showError(aMassEl, 'Mass must be greater than 0 (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const a = F / m;

      let statusClass = 'status-ok', statusArrow = '✓', statusText = 'Acceleration computed';
      if (a < 0) { statusClass = 'status-warn'; statusArrow = '◆'; statusText = 'Negative — body decelerating'; }
      else if (a === 0) { statusClass = 'status-warn'; statusArrow = '◆'; statusText = 'Zero force → no acceleration'; }
      else if (a > 50) { statusClass = 'status-warn'; statusArrow = '◆'; statusText = 'Very high acceleration'; }

      // Compare to g
      const aOverG = Math.abs(a) / 9.8;

      const html = `
        <div class="result-label">Acceleration (a = F / m)</div>
        <div class="cgpa-big-value" style="${a < 0 ? 'color:#b91c1c;' : ''}">${sig(inOut(a, 'accel'))}<span class="cgpa-big-scale">${label(outUnits.accel.value)}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${fmtNum(a, 6)} m/s²</p>
        <div style="text-align:center;">
          <span class="status-badge ${statusClass}">${statusArrow} ${statusText}</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${sig(F)}</div>
            <div class="cgpa-summary-label">Force (N)</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${sig(m)}</div>
            <div class="cgpa-summary-label">Mass (kg)</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${sig(a)}</div>
            <div class="cgpa-summary-label">Accel (m/s²)</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(aOverG, 2)}</div>
            <div class="cgpa-summary-label">× g (9.8)</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: \\( F = m a \\to a = \\dfrac{F}{m} \\).</li>
            ${siStep([['F', aForceEl, 'force'], ['m', aMassEl, 'mass']])}
            <li>Substitute: \\( a = \\dfrac{${sig(F)}}{${sig(m)}} \\).</li>
            <li>Compute: \\( a = \\mathbf{${sig(a)} \\,\\text{m/s}^{2}} \\).</li>
            ${outStep(a, 'accel')}
            <li>Unit check: N / kg = (kg·m/s²) / kg = m/s² ✓</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Acceleration: <strong>${sig(a)} m/s²</strong>.</p>
          <p>🔹 This is <strong>${fmtNum(aOverG, 2)} ×</strong> the acceleration due to gravity (g = 9.8 m/s²).</p>
          ${a < 0 ? '<p>◆ Negative acceleration — the net force opposes the direction of motion, so the body is slowing down.</p>' : ''}
          ${a === 0 ? '<p>🔹 Zero acceleration — either there is no net force, or the mass is infinite. Real bodies at rest or in uniform motion have zero acceleration.</p>' : ''}
          ${a > 0 && a < 1 ? '<p>🔹 Gentle acceleration — passenger-comfortable range (elevators, trains at terminals).</p>' : ''}
          ${a >= 1 && a < 5 ? '<p>🔹 Everyday acceleration — a car pulling away from rest, or a lift starting up.</p>' : ''}
          ${a >= 5 && a < 20 ? '<p>🔹 Strong acceleration — sports car, aircraft on take-off run.</p>' : ''}
          ${a >= 20 && a < 100 ? '<p>🔹 High acceleration — projectile launches, sports impacts.</p>' : ''}
          ${a >= 100 ? '<p>⚠️ Very high acceleration — comparable to rocket or explosive-level forces. Sanity-check the inputs.</p>' : ''}
        </div>
      `;

      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Wiring ============ */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      [fMassEl, fAccelEl, mForceEl, mAccelEl, aForceEl, aMassEl].forEach(el => { el.value = ''; });
      section.querySelectorAll('select').forEach(el => { el.selectedIndex = 0; });
      mode = 'force';
      modeBtns.forEach(b => {
        const active = b.dataset.mode === 'force';
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      panelForce.classList.remove('hidden');
      panelMass.classList.add('hidden');
      panelAccel.classList.add('hidden');
      previewEl.innerHTML = 'Preview: enter mass and acceleration';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

  })();
  
