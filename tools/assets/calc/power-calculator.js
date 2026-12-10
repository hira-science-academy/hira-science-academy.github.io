/* power-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'power-calculator';

    /* Top-level type toggle */
    const typeBtns   = document.querySelectorAll('.mode-toggle button');
    const mechSection = document.getElementById('mech-section');
    const elecSection = document.getElementById('elec-section');

    /* Mechanical sub-tabs */
    const msolveBtns = document.querySelectorAll('.sub-tabs[aria-label="Mechanical solve mode"] button');
    const mechP = document.getElementById('mech-p');
    const mechW = document.getElementById('mech-w');
    const mechT = document.getElementById('mech-t');

    /* Electrical sub-tabs */
    const esolveBtns = document.querySelectorAll('.sub-tabs[aria-label="Electrical solve mode"] button');
    const elecP = document.getElementById('elec-p');
    const elecV = document.getElementById('elec-v');
    const elecI = document.getElementById('elec-i');

    /* Mechanical-P inputs */
    const mpWork = document.getElementById('mp-work'), mpWorkUnit = document.getElementById('mp-work-unit');
    const mpTime = document.getElementById('mp-time'), mpTimeUnit = document.getElementById('mp-time-unit');
    const mpOut  = document.getElementById('mp-out');

    /* Mechanical-W inputs */
    const mwPower = document.getElementById('mw-power'), mwPowerUnit = document.getElementById('mw-power-unit');
    const mwTime  = document.getElementById('mw-time'),  mwTimeUnit  = document.getElementById('mw-time-unit');
    const mwOut   = document.getElementById('mw-out');

    /* Mechanical-t inputs */
    const mtWork = document.getElementById('mt-work'), mtWorkUnit = document.getElementById('mt-work-unit');
    const mtPower = document.getElementById('mt-power'), mtPowerUnit = document.getElementById('mt-power-unit');
    const mtOut = document.getElementById('mt-out');

    /* Electrical-P inputs */
    const epVolt = document.getElementById('ep-volt'), epVoltUnit = document.getElementById('ep-volt-unit');
    const epCurrent = document.getElementById('ep-current'), epCurrentUnit = document.getElementById('ep-current-unit');
    const epOut = document.getElementById('ep-out');

    /* Electrical-V inputs */
    const evPower = document.getElementById('ev-power'), evPowerUnit = document.getElementById('ev-power-unit');
    const evCurrent = document.getElementById('ev-current'), evCurrentUnit = document.getElementById('ev-current-unit');
    const evOut = document.getElementById('ev-out');

    /* Electrical-I inputs */
    const eiPower = document.getElementById('ei-power'), eiPowerUnit = document.getElementById('ei-power-unit');
    const eiVolt = document.getElementById('ei-volt'), eiVoltUnit = document.getElementById('ei-volt-unit');
    const eiOut = document.getElementById('ei-out');

    const previewEl = document.getElementById('live-preview');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.querySelector('section[aria-label="Power calculator inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    let type = 'mech';
    let msolve = 'p';
    let esolve = 'p';

    /* ============ Unit conversions ============ */
    const WORK_TO_J = { J: 1, kJ: 1000 };
    const TIME_TO_S = { s: 1, min: 60, h: 3600 };
    const POWER_TO_W = { W: 1, kW: 1000, hp: 746 };
    const VOLT_TO_V = { V: 1, kV: 1000 };
    const CURR_TO_A = { A: 1, mA: 0.001 };

    function workToJ(v, u) { return v * WORK_TO_J[u]; }
    function timeToS(v, u) { return v * TIME_TO_S[u]; }
    function powerToW(v, u) { return v * POWER_TO_W[u]; }
    function voltToV(v, u) { return v * VOLT_TO_V[u]; }
    function currToA(v, u) { return v * CURR_TO_A[u]; }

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

    function powerScale(w) {
      const a = Math.abs(w);
      if (a < 0.01) return 'sub-watt (electronic device)';
      if (a < 1) return 'milliwatt range (sensor, indicator)';
      if (a < 20) return 'low-power electronics or LED bulb';
      if (a < 200) return 'household light appliance (fan, fridge)';
      if (a < 500) return 'human-sustained power (metabolic + effort)';
      if (a < 2000) return 'heavy household appliance (kettle, microwave)';
      if (a < 10000) return 'industrial motor / small engine';
      if (a < 100000) return 'vehicle engine range';
      if (a < 1e6) return 'large engine or small generator';
      if (a < 1e8) return 'locomotive, ship or aircraft engine';
      return 'power plant or jet engine scale';
    }

    function powerComparison(w) {
      const a = Math.abs(w);
      const refs = [
        { label: 'an LED indicator (0.1 W)', value: 0.1 },
        { label: 'an LED bulb (10 W)', value: 10 },
        { label: 'a ceiling fan (75 W)', value: 75 },
        { label: 'a refrigerator (150 W)', value: 150 },
        { label: 'an electric kettle (1500 W)', value: 1500 },
        { label: 'a small car engine at full throttle (75 kW)', value: 75000 },
        { label: 'a diesel locomotive (3 MW)', value: 3e6 }
      ];
      for (const r of refs) {
        const ratio = a / r.value;
        if (ratio >= 0.5 && ratio <= 2) {
          if (ratio > 1) return `about ${ratio.toFixed(1)} × the power of ${r.label}`;
          return `about 1/${(1 / ratio).toFixed(1)} of the power of ${r.label}`;
        }
      }
      return '';
    }

    /* ============ Top-level type toggle ============ */
    typeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        type = btn.dataset.type;
        typeBtns.forEach(b => {
          const on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        mechSection.classList.toggle('hidden', type !== 'mech');
        elecSection.classList.toggle('hidden', type !== 'elec');
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Mechanical sub-tabs ============ */
    msolveBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        msolve = btn.dataset.msolve;
        msolveBtns.forEach(b => {
          const on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        mechP.classList.toggle('hidden', msolve !== 'p');
        mechW.classList.toggle('hidden', msolve !== 'w');
        mechT.classList.toggle('hidden', msolve !== 't');
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Electrical sub-tabs ============ */
    esolveBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        esolve = btn.dataset.esolve;
        esolveBtns.forEach(b => {
          const on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        elecP.classList.toggle('hidden', esolve !== 'p');
        elecV.classList.toggle('hidden', esolve !== 'v');
        elecI.classList.toggle('hidden', esolve !== 'i');
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Preview ============ */
    function renderPreview() {
      if (type === 'mech') {
        if (msolve === 'p') {
          const wRaw = mpWork.value.trim(), tRaw = mpTime.value.trim();
          if (!wRaw && !tRaw) { previewEl.innerHTML = 'Preview: enter work and time'; return; }
          const W = parseNum(wRaw), t = parseNum(tRaw);
          if (!Number.isFinite(W) || !Number.isFinite(t)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
          if (t <= 0) { previewEl.innerHTML = 'Preview: time must be greater than 0 (division by zero)'; return; }
          const J = workToJ(W, mpWorkUnit.value);
          const tS = timeToS(t, mpTimeUnit.value);
          const w = J / tS;
          const shown = mpOut.value === 'W' ? w : mpOut.value === 'kW' ? w / 1000 : w / 746;
          previewEl.innerHTML = `Preview: P = <span style="color:#0b1220;">${smartFmt(shown)} ${mpOut.value}</span>`;
        } else if (msolve === 'w') {
          const pRaw = mwPower.value.trim(), tRaw = mwTime.value.trim();
          if (!pRaw && !tRaw) { previewEl.innerHTML = 'Preview: enter power and time'; return; }
          const p = parseNum(pRaw), t = parseNum(tRaw);
          if (!Number.isFinite(p) || !Number.isFinite(t)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
          const w = powerToW(p, mwPowerUnit.value);
          const tS = timeToS(t, mwTimeUnit.value);
          const J = w * tS;
          const shown = mwOut.value === 'J' ? J : J / 1000;
          previewEl.innerHTML = `Preview: W = <span style="color:#0b1220;">${smartFmt(shown)} ${mwOut.value}</span>`;
        } else {
          const wRaw = mtWork.value.trim(), pRaw = mtPower.value.trim();
          if (!wRaw && !pRaw) { previewEl.innerHTML = 'Preview: enter work and power'; return; }
          const W = parseNum(wRaw), p = parseNum(pRaw);
          if (!Number.isFinite(W) || !Number.isFinite(p)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
          const w = powerToW(p, mtPowerUnit.value);
          if (w <= 0) { previewEl.innerHTML = 'Preview: power must be greater than 0 (division by zero)'; return; }
          const J = workToJ(W, mtWorkUnit.value);
          const tS = J / w;
          const shown = mtOut.value === 's' ? tS : mtOut.value === 'min' ? tS / 60 : tS / 3600;
          previewEl.innerHTML = `Preview: t = <span style="color:#0b1220;">${smartFmt(shown)} ${mtOut.value}</span>`;
        }
      } else {
        if (esolve === 'p') {
          const vRaw = epVolt.value.trim(), iRaw = epCurrent.value.trim();
          if (!vRaw && !iRaw) { previewEl.innerHTML = 'Preview: enter voltage and current'; return; }
          const V = parseNum(vRaw), I = parseNum(iRaw);
          if (!Number.isFinite(V) || !Number.isFinite(I)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
          const VV = voltToV(V, epVoltUnit.value);
          const IA = currToA(I, epCurrentUnit.value);
          const w = VV * IA;
          const shown = epOut.value === 'W' ? w : w / 1000;
          previewEl.innerHTML = `Preview: P = <span style="color:#0b1220;">${smartFmt(shown)} ${epOut.value}</span>`;
        } else if (esolve === 'v') {
          const pRaw = evPower.value.trim(), iRaw = evCurrent.value.trim();
          if (!pRaw && !iRaw) { previewEl.innerHTML = 'Preview: enter power and current'; return; }
          const p = parseNum(pRaw), I = parseNum(iRaw);
          if (!Number.isFinite(p) || !Number.isFinite(I)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
          const w = powerToW(p, evPowerUnit.value);
          const IA = currToA(I, evCurrentUnit.value);
          if (IA === 0) { previewEl.innerHTML = 'Preview: current must be greater than 0 (division by zero)'; return; }
          const VV = w / IA;
          const shown = evOut.value === 'V' ? VV : VV / 1000;
          previewEl.innerHTML = `Preview: V = <span style="color:#0b1220;">${smartFmt(shown)} ${evOut.value}</span>`;
        } else {
          const pRaw = eiPower.value.trim(), vRaw = eiVolt.value.trim();
          if (!pRaw && !vRaw) { previewEl.innerHTML = 'Preview: enter power and voltage'; return; }
          const p = parseNum(pRaw), V = parseNum(vRaw);
          if (!Number.isFinite(p) || !Number.isFinite(V)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
          const w = powerToW(p, eiPowerUnit.value);
          const VV = voltToV(V, eiVoltUnit.value);
          if (VV === 0) { previewEl.innerHTML = 'Preview: voltage must be greater than 0 (division by zero)'; return; }
          const IA = w / VV;
          const shown = eiOut.value === 'A' ? IA : IA * 1000;
          previewEl.innerHTML = `Preview: I = <span style="color:#0b1220;">${smartFmt(shown)} ${eiOut.value}</span>`;
        }
      }
    }

    /* Attach preview listeners */
    [mpWork, mpTime, mwPower, mwTime, mtWork, mtPower,
     epVolt, epCurrent, evPower, evCurrent, eiPower, eiVolt].forEach(el => {
      if (el) el.addEventListener('input', renderPreview);
    });
    [mpWorkUnit, mpTimeUnit, mpOut, mwPowerUnit, mwTimeUnit, mwOut,
     mtWorkUnit, mtPowerUnit, mtOut,
     epVoltUnit, epCurrentUnit, epOut, evPowerUnit, evCurrentUnit, evOut,
     eiPowerUnit, eiVoltUnit, eiOut].forEach(el => {
      if (el) el.addEventListener('change', () => { clearAllErrors(section); hideResult(resultPanel); renderPreview(); });
    });

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      if (type === 'mech') {
        if (msolve === 'p') calcMechP();
        else if (msolve === 'w') calcMechW();
        else calcMechT();
      } else {
        if (esolve === 'p') calcElecP();
        else if (esolve === 'v') calcElecV();
        else calcElecI();
      }
    }

    /* ---------- Mechanical: find P ---------- */
    function calcMechP() {
      const wRaw = mpWork.value.trim(), tRaw = mpTime.value.trim();
      if (wRaw === '') { showError(mpWork, 'Enter the work.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (tRaw === '') { showError(mpTime, 'Enter the time.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const W = parseNum(wRaw), t = parseNum(tRaw);
      if (!Number.isFinite(W)) { showError(mpWork, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(t)) { showError(mpTime, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (t <= 0) { showError(mpTime, 'Time must be greater than 0 (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const J = workToJ(W, mpWorkUnit.value);
      const tS = timeToS(t, mpTimeUnit.value);
      const w = J / tS;
      const kW = w / 1000;
      const hp = w / 746;
      const outUnit = mpOut.value;
      const shown = outUnit === 'W' ? w : outUnit === 'kW' ? kW : hp;

      let statusClass = 'status-ok', arrow = '✓', text = 'Power computed';
      if (w < 0) { statusClass = 'status-warn'; arrow = '◆'; text = 'Negative power (energy removed)'; }
      else if (w === 0) { statusClass = 'status-warn'; arrow = '◆'; text = 'Zero power (no work over this time)'; }

      const scale = powerScale(w);
      const comp = powerComparison(w);

      let ctx = [];
      ctx.push(`🔹 Power: <strong>${smartFmt(shown)} ${outUnit}</strong> (= ${smartFmt(w)} W · ${smartFmt(kW)} kW · ${smartFmt(hp)} hp).`);
      ctx.push(`🔹 Scale: this is in the <strong>${scale}</strong>.`);
      if (comp) ctx.push(`🔹 That is ${comp}.`);

      const html = `
        <div class="result-label">Mechanical power (P = W / t)</div>
        <div class="cgpa-big-value" style="${w < 0 ? 'color:#b45309;' : ''}">${smartFmt(shown)}<span class="cgpa-big-scale">${outUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${smartFmt(w)} W</p>
        <div style="text-align:center;">
          <span class="status-badge ${statusClass}">${arrow} ${text}</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(W, 4)}</div><div class="cgpa-summary-label">W (${mpWorkUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(t, 4)}</div><div class="cgpa-summary-label">t (${mpTimeUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(shown)}</div><div class="cgpa-summary-label">P (${outUnit})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(w)}</div><div class="cgpa-summary-label">P (W)</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: P = W / t.</li>
            <li>Convert to SI: W = ${fmtNum(W, 4)} ${mpWorkUnit.value} = ${smartFmt(J)} J; t = ${fmtNum(t, 4)} ${mpTimeUnit.value} = ${smartFmt(tS)} s.</li>
            <li>Power in W: ${smartFmt(J)} / ${smartFmt(tS)} = <strong>${smartFmt(w)} W</strong>.</li>
            <li>In kW: ${smartFmt(w)} / 1000 = <strong>${smartFmt(kW)} kW</strong>.</li>
            <li>In hp: ${smartFmt(w)} / 746 = <strong>${smartFmt(hp)} hp</strong>.</li>
            <li>Result in your chosen unit: <strong>${smartFmt(shown)} ${outUnit}</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          ${ctx.map(l => `<p>${l}</p>`).join('')}
          <p>🔹 Unit check: J / s = W ✓</p>
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ---------- Mechanical: find W ---------- */
    function calcMechW() {
      const pRaw = mwPower.value.trim(), tRaw = mwTime.value.trim();
      if (pRaw === '') { showError(mwPower, 'Enter the power.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (tRaw === '') { showError(mwTime, 'Enter the time.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const p = parseNum(pRaw), t = parseNum(tRaw);
      if (!Number.isFinite(p)) { showError(mwPower, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(t)) { showError(mwTime, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const w = powerToW(p, mwPowerUnit.value);
      const tS = timeToS(t, mwTimeUnit.value);
      const J = w * tS;
      const kJ = J / 1000;
      const outUnit = mwOut.value;
      const shown = outUnit === 'J' ? J : kJ;

      const html = `
        <div class="result-label">Work (W = P × t)</div>
        <div class="cgpa-big-value">${smartFmt(shown)}<span class="cgpa-big-scale">${outUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${smartFmt(J)} J</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Work computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(p, 4)}</div><div class="cgpa-summary-label">P (${mwPowerUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(t, 4)}</div><div class="cgpa-summary-label">t (${mwTimeUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(shown)}</div><div class="cgpa-summary-label">W (${outUnit})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(J)}</div><div class="cgpa-summary-label">W (J)</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: W = P × t.</li>
            <li>Convert to SI: P = ${fmtNum(p, 4)} ${mwPowerUnit.value} = ${smartFmt(w)} W; t = ${fmtNum(t, 4)} ${mwTimeUnit.value} = ${smartFmt(tS)} s.</li>
            <li>Work in J: ${smartFmt(w)} × ${smartFmt(tS)} = <strong>${smartFmt(J)} J</strong>.</li>
            <li>In kJ: ${smartFmt(J)} / 1000 = <strong>${smartFmt(kJ)} kJ</strong>.</li>
            <li>Result in your chosen unit: <strong>${smartFmt(shown)} ${outUnit}</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Work: <strong>${smartFmt(shown)} ${outUnit}</strong> (${smartFmt(J)} J).</p>
          <p>🔹 Unit check: W × s = J ✓</p>
          <p>🔹 To compare to a household electricity bill: ${smartFmt(J / 3.6e6)} kWh.</p>
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ---------- Mechanical: find t ---------- */
    function calcMechT() {
      const wRaw = mtWork.value.trim(), pRaw = mtPower.value.trim();
      if (wRaw === '') { showError(mtWork, 'Enter the work.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (pRaw === '') { showError(mtPower, 'Enter the power.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const W = parseNum(wRaw), p = parseNum(pRaw);
      if (!Number.isFinite(W)) { showError(mtWork, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(p)) { showError(mtPower, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const w = powerToW(p, mtPowerUnit.value);
      if (w <= 0) { showError(mtPower, 'Power must be greater than 0 (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const J = workToJ(W, mtWorkUnit.value);
      const tS = J / w;
      const tMin = tS / 60;
      const tH = tS / 3600;
      const outUnit = mtOut.value;
      const shown = outUnit === 's' ? tS : outUnit === 'min' ? tMin : tH;

      let pretty = '';
      if (tS < 60) pretty = `${fmtNum(round3(tS), 3)} s`;
      else if (tS < 3600) pretty = `${Math.floor(tMin)} min ${fmtNum(round3(tS - Math.floor(tMin) * 60), 1)} s`;
      else pretty = `${Math.floor(tH)} h ${Math.floor(tMin - Math.floor(tH) * 60)} min`;

      const html = `
        <div class="result-label">Time (t = W / P)</div>
        <div class="cgpa-big-value">${smartFmt(shown)}<span class="cgpa-big-scale">${outUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">≈ ${pretty}</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Time computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(W, 4)}</div><div class="cgpa-summary-label">W (${mtWorkUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(p, 4)}</div><div class="cgpa-summary-label">P (${mtPowerUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(tS)}</div><div class="cgpa-summary-label">t (s)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(tMin)}</div><div class="cgpa-summary-label">t (min)</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: P = W / t → t = W / P.</li>
            <li>Convert to SI: W = ${fmtNum(W, 4)} ${mtWorkUnit.value} = ${smartFmt(J)} J; P = ${fmtNum(p, 4)} ${mtPowerUnit.value} = ${smartFmt(w)} W.</li>
            <li>Time in s: ${smartFmt(J)} / ${smartFmt(w)} = <strong>${smartFmt(tS)} s</strong>.</li>
            <li>In minutes: ${smartFmt(tS)} / 60 = <strong>${smartFmt(tMin)} min</strong>.</li>
            <li>In hours: ${smartFmt(tS)} / 3600 = <strong>${smartFmt(tH)} h</strong>.</li>
            <li>Result in your chosen unit: <strong>${smartFmt(shown)} ${outUnit}</strong> (≈ ${pretty}).</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Time: <strong>${smartFmt(shown)} ${outUnit}</strong> (≈ ${pretty}).</p>
          <p>🔹 Unit check: J / W = (N·m) / (J/s) = s ✓</p>
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ---------- Electrical: find P ---------- */
    function calcElecP() {
      const vRaw = epVolt.value.trim(), iRaw = epCurrent.value.trim();
      if (vRaw === '') { showError(epVolt, 'Enter the voltage.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (iRaw === '') { showError(epCurrent, 'Enter the current.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const V = parseNum(vRaw), I = parseNum(iRaw);
      if (!Number.isFinite(V)) { showError(epVolt, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(I)) { showError(epCurrent, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const VV = voltToV(V, epVoltUnit.value);
      const IA = currToA(I, epCurrentUnit.value);
      const w = VV * IA;
      const kW = w / 1000;
      const outUnit = epOut.value;
      const shown = outUnit === 'W' ? w : kW;

      const scale = powerScale(w);
      const comp = powerComparison(w);

      let ctx = [];
      ctx.push(`🔹 Power: <strong>${smartFmt(shown)} ${outUnit}</strong> (= ${smartFmt(w)} W · ${smartFmt(kW)} kW).`);
      ctx.push(`🔹 Scale: this is in the <strong>${scale}</strong>.`);
      if (comp) ctx.push(`🔹 That is ${comp}.`);
      ctx.push(`🔹 This is the power delivered to the load. For resistive loads, P = I²R and P = V²/R give the same result.`);

      const html = `
        <div class="result-label">Electrical power (P = V × I)</div>
        <div class="cgpa-big-value">${smartFmt(shown)}<span class="cgpa-big-scale">${outUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${smartFmt(w)} W</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Electrical power computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(V, 4)}</div><div class="cgpa-summary-label">V (${epVoltUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(I, 4)}</div><div class="cgpa-summary-label">I (${epCurrentUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(shown)}</div><div class="cgpa-summary-label">P (${outUnit})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(w)}</div><div class="cgpa-summary-label">P (W)</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: P = V × I.</li>
            <li>Convert to SI: V = ${fmtNum(V, 4)} ${epVoltUnit.value} = ${smartFmt(VV)} V; I = ${fmtNum(I, 4)} ${epCurrentUnit.value} = ${smartFmt(IA)} A.</li>
            <li>Power in W: ${smartFmt(VV)} × ${smartFmt(IA)} = <strong>${smartFmt(w)} W</strong>.</li>
            <li>In kW: ${smartFmt(w)} / 1000 = <strong>${smartFmt(kW)} kW</strong>.</li>
            <li>Result in your chosen unit: <strong>${smartFmt(shown)} ${outUnit}</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          ${ctx.map(l => `<p>${l}</p>`).join('')}
          <p>🔹 Unit check: V × A = W ✓</p>
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ---------- Electrical: find V ---------- */
    function calcElecV() {
      const pRaw = evPower.value.trim(), iRaw = evCurrent.value.trim();
      if (pRaw === '') { showError(evPower, 'Enter the power.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (iRaw === '') { showError(evCurrent, 'Enter the current.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const p = parseNum(pRaw), I = parseNum(iRaw);
      if (!Number.isFinite(p)) { showError(evPower, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(I)) { showError(evCurrent, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const w = powerToW(p, evPowerUnit.value);
      const IA = currToA(I, evCurrentUnit.value);
      if (IA === 0) { showError(evCurrent, 'Current must be greater than 0 (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const VV = w / IA;
      const kV = VV / 1000;
      const outUnit = evOut.value;
      const shown = outUnit === 'V' ? VV : kV;

      const html = `
        <div class="result-label">Voltage (V = P / I)</div>
        <div class="cgpa-big-value">${smartFmt(shown)}<span class="cgpa-big-scale">${outUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${smartFmt(VV)} V</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Voltage computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(p, 4)}</div><div class="cgpa-summary-label">P (${evPowerUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(I, 4)}</div><div class="cgpa-summary-label">I (${evCurrentUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(shown)}</div><div class="cgpa-summary-label">V (${outUnit})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(VV)}</div><div class="cgpa-summary-label">V (V)</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: P = V × I → V = P / I.</li>
            <li>Convert to SI: P = ${fmtNum(p, 4)} ${evPowerUnit.value} = ${smartFmt(w)} W; I = ${fmtNum(I, 4)} ${evCurrentUnit.value} = ${smartFmt(IA)} A.</li>
            <li>Voltage in V: ${smartFmt(w)} / ${smartFmt(IA)} = <strong>${smartFmt(VV)} V</strong>.</li>
            <li>In kV: ${smartFmt(VV)} / 1000 = <strong>${smartFmt(kV)} kV</strong>.</li>
            <li>Result in your chosen unit: <strong>${smartFmt(shown)} ${outUnit}</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Voltage: <strong>${smartFmt(shown)} ${outUnit}</strong> (${smartFmt(VV)} V).</p>
          <p>🔹 Unit check: W / A = V ✓</p>
          <p>🔹 Household mains is typically 220–240 V in Pakistan. Values much above or below that suggest an unusual circuit or a different voltage standard.</p>
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ---------- Electrical: find I ---------- */
    function calcElecI() {
      const pRaw = eiPower.value.trim(), vRaw = eiVolt.value.trim();
      if (pRaw === '') { showError(eiPower, 'Enter the power.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (vRaw === '') { showError(eiVolt, 'Enter the voltage.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const p = parseNum(pRaw), V = parseNum(vRaw);
      if (!Number.isFinite(p)) { showError(eiPower, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(V)) { showError(eiVolt, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const w = powerToW(p, eiPowerUnit.value);
      const VV = voltToV(V, eiVoltUnit.value);
      if (VV === 0) { showError(eiVolt, 'Voltage must be greater than 0 (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const IA = w / VV;
      const mA = IA * 1000;
      const outUnit = eiOut.value;
      const shown = outUnit === 'A' ? IA : mA;

      const html = `
        <div class="result-label">Current (I = P / V)</div>
        <div class="cgpa-big-value">${smartFmt(shown)}<span class="cgpa-big-scale">${outUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${smartFmt(IA)} A</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Current computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(p, 4)}</div><div class="cgpa-summary-label">P (${eiPowerUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(V, 4)}</div><div class="cgpa-summary-label">V (${eiVoltUnit.value})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(shown)}</div><div class="cgpa-summary-label">I (${outUnit})</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(IA)}</div><div class="cgpa-summary-label">I (A)</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: P = V × I → I = P / V.</li>
            <li>Convert to SI: P = ${fmtNum(p, 4)} ${eiPowerUnit.value} = ${smartFmt(w)} W; V = ${fmtNum(V, 4)} ${eiVoltUnit.value} = ${smartFmt(VV)} V.</li>
            <li>Current in A: ${smartFmt(w)} / ${smartFmt(VV)} = <strong>${smartFmt(IA)} A</strong>.</li>
            <li>In mA: ${smartFmt(IA)} × 1000 = <strong>${smartFmt(mA)} mA</strong>.</li>
            <li>Result in your chosen unit: <strong>${smartFmt(shown)} ${outUnit}</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Current: <strong>${smartFmt(shown)} ${outUnit}</strong> (${smartFmt(IA)} A).</p>
          <p>🔹 Unit check: W / V = A ✓</p>
          <p>🔹 Household circuits are typically protected by 10 A or 16 A breakers. High-current devices (air conditioners, water pumps) draw 5–10 A and often need dedicated circuits.</p>
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Wiring ============ */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      [mpWork, mpTime, mwPower, mwTime, mtWork, mtPower,
       epVolt, epCurrent, evPower, evCurrent, eiPower, eiVolt].forEach(el => { if (el) el.value = ''; });
      [mpWorkUnit, mwOut, mtWorkUnit].forEach(el => { if (el) el.value = 'J'; });
      [mpTimeUnit, mwTimeUnit, mtOut].forEach(el => { if (el) el.value = 's'; });
      [mpOut, mwPowerUnit, mtPowerUnit, epOut, evPowerUnit, eiPowerUnit].forEach(el => { if (el) el.value = 'W'; });
      [epVoltUnit, evOut, eiVoltUnit].forEach(el => { if (el) el.value = 'V'; });
      [epCurrentUnit, evCurrentUnit, eiOut].forEach(el => { if (el) el.value = 'A'; });
      type = 'mech';
      msolve = 'p';
      esolve = 'p';
      typeBtns.forEach(b => {
        const on = b.dataset.type === 'mech';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      msolveBtns.forEach(b => {
        const on = b.dataset.msolve === 'p';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      esolveBtns.forEach(b => {
        const on = b.dataset.esolve === 'p';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      mechSection.classList.remove('hidden');
      elecSection.classList.add('hidden');
      mechP.classList.remove('hidden');
      mechW.classList.add('hidden');
      mechT.classList.add('hidden');
      elecP.classList.remove('hidden');
      elecV.classList.add('hidden');
      elecI.classList.add('hidden');
      previewEl.innerHTML = 'Preview: enter work and time';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

  })();
