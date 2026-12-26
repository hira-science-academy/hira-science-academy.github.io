'use strict';

/* acceleration-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/acceleration-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, bindEnterKey, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'acceleration-calculator';

    /* Top-level mode */
    const modeBtns     = document.querySelectorAll('.mode-toggle[aria-label="Calculation mode"] button');
    const panelBasic   = document.getElementById('panel-basic');
    const panelMotion  = document.getElementById('panel-motion');

    /* Basic sub-mode */
    const solveBtns    = document.querySelectorAll('.mode-toggle[aria-label="Solve for"] button');
    const basicPanelA  = document.getElementById('basic-panel-a');
    const basicPanelV  = document.getElementById('basic-panel-v');
    const basicPanelT  = document.getElementById('basic-panel-t');

    /* Basic-a inputs */
    const aU = document.getElementById('a-u'), aUUnit = document.getElementById('a-u-unit');
    const aV = document.getElementById('a-v'), aVUnit = document.getElementById('a-v-unit');
    const aT = document.getElementById('a-t'), aTUnit = document.getElementById('a-t-unit');
    const aOutUnit = document.getElementById('a-out-unit');

    /* Basic-v inputs */
    const vU = document.getElementById('v-u'), vUUnit = document.getElementById('v-u-unit');
    const vA = document.getElementById('v-a'), vAUnit = document.getElementById('v-a-unit');
    const vT = document.getElementById('v-t'), vTUnit = document.getElementById('v-t-unit');
    const vOutUnit = document.getElementById('v-out-unit');

    /* Basic-t inputs */
    const tU = document.getElementById('t-u'), tUUnit = document.getElementById('t-u-unit');
    const tV = document.getElementById('t-v'), tVUnit = document.getElementById('t-v-unit');
    const tA = document.getElementById('t-a'), tAUnit = document.getElementById('t-a-unit');
    const tOutUnit = document.getElementById('t-out-unit');

    /* Motion sub-tabs */
    const eqBtns      = document.querySelectorAll('.sub-tabs button');
    const eqPanelVuat = document.getElementById('eq-panel-vuat');
    const eqPanelSut  = document.getElementById('eq-panel-sut');
    const eqPanelV2   = document.getElementById('eq-panel-v2');

    /* eq1: v = u + at */
    const eq1U = document.getElementById('eq1-u'), eq1UUnit = document.getElementById('eq1-u-unit');
    const eq1A = document.getElementById('eq1-a'), eq1AUnit = document.getElementById('eq1-a-unit');
    const eq1T = document.getElementById('eq1-t'), eq1TUnit = document.getElementById('eq1-t-unit');
    const eq1Out = document.getElementById('eq1-out');

    /* eq2: s = ut + ½at² */
    const eq2U = document.getElementById('eq2-u'), eq2UUnit = document.getElementById('eq2-u-unit');
    const eq2A = document.getElementById('eq2-a'), eq2AUnit = document.getElementById('eq2-a-unit');
    const eq2T = document.getElementById('eq2-t'), eq2TUnit = document.getElementById('eq2-t-unit');
    const eq2Out = document.getElementById('eq2-out');

    /* eq3: v² = u² + 2as */
    const eq3U = document.getElementById('eq3-u'), eq3UUnit = document.getElementById('eq3-u-unit');
    const eq3A = document.getElementById('eq3-a'), eq3AUnit = document.getElementById('eq3-a-unit');
    const eq3S = document.getElementById('eq3-s'), eq3SUnit = document.getElementById('eq3-s-unit');
    const eq3Out = document.getElementById('eq3-out');

    const previewEl = document.getElementById('live-preview');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.querySelector('section[aria-label="Acceleration calculator inputs"]');

    let mode = 'basic';
    let basicSolve = 'a';
    let eqTab = 'vuat';

    /* ============ Unit conversion ============ */
    const SPEED_TO_MS = { ms: 1, kmh: 1000 / 3600, mph: 0.44704, fts: 0.3048 };
    const ACC_TO_MS2  = { ms2: 1, fts2: 0.3048, g: 9.80665 };
    const SPEED_LABEL = { ms: 'm/s', kmh: 'km/h', mph: 'mph', fts: 'ft/s' };
    const ACC_LABEL   = { ms2: 'm/s²', fts2: 'ft/s²', g: 'g' };
    const ACC_TEX     = { ms2: '\\text{m/s}^2', fts2: '\\text{ft/s}^2', g: 'g' };
    const TIME_TO_S   = { s: 1, min: 60, h: 3600 };
    const DIST_TO_M   = { m: 1, km: 1000, ft: 0.3048, mi: 1609.344 };
    function vToMps(v, u) { return v * SPEED_TO_MS[u]; }
    function vFromMps(v, u) { return v / SPEED_TO_MS[u]; }
    function aToMs2(v, u) { return v * ACC_TO_MS2[u]; }
    function aFromMs2(v, u) { return v / ACC_TO_MS2[u]; }
    function tToS(v, u) { return v * TIME_TO_S[u]; }
    function tFromS(v, u) { return v / TIME_TO_S[u]; }
    function dToM(v, u) { return v * DIST_TO_M[u]; }
    function dFromM(v, u) { return v / DIST_TO_M[u]; }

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
    function escapeHtml(s) {
      return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
    }
    function escapeAttr(s) { return escapeHtml(s); }
    function gMultiple(a) {
      if (!Number.isFinite(a)) return '—';
      return (Math.abs(a) / 9.8).toFixed(2);
    }
    function accelScale(a) {
      const x = Math.abs(a);
      if (x === 0) return 'no acceleration — constant velocity';
      if (x < 1) return 'gentle (passenger-comfortable)';
      if (x < 3) return 'modest (everyday car)';
      if (x < 6) return 'strong (sports car / hard braking)';
      if (x < 15) return 'very strong (comparable to free fall)';
      if (x < 50) return 'violent (rocket / sports impact)';
      if (x < 500) return 'extreme (injury-level forces)';
      return 'extreme (ballistic / artillery range)';
    }

    /* "Convert to SI" step; empty when every value is already in SI units.
       rows: [symbol, typed value, unit (TeX), SI value, SI unit (TeX)] */
    function siStep(rows) {
      const parts = rows.filter(r => r[2] !== r[4])
        .map(r => `$${r[0]} = ${fmtNum(r[1], 4)}\\ ${r[2]} = ${fmtNum(r[3], 5)}\\ ${r[4]}$`);
      return parts.length ? `<li>Convert to SI: ${parts.join('; ')}.</li>` : '';
    }
    function speedRow(sym, typed, unit) { return [sym, typed, `\\text{${SPEED_LABEL[unit]}}`, vToMps(typed, unit), '\\text{m/s}']; }
    function accRow(typed, unit) { return ['a', typed, ACC_TEX[unit], aToMs2(typed, unit), ACC_TEX.ms2]; }
    function timeRow(typed, unit) { return ['t', typed, `\\text{${unit}}`, tToS(typed, unit), '\\text{s}']; }
    function distRow(typed, unit) { return ['s', typed, `\\text{${unit}}`, dToM(typed, unit), '\\text{m}']; }

    /* KaTeX helpers (pre-render math for the dynamic result) */
    function katexInline(tex) {
      if (typeof katex !== 'undefined') {
        try { return katex.renderToString(tex, { throwOnError: false, displayMode: false }); }
        catch (e) { return tex; }
      }
      return tex;
    }
    function katexDisplay(tex) {
      if (typeof katex !== 'undefined') {
        try { return katex.renderToString(tex, { throwOnError: false, displayMode: true }); }
        catch (e) { return tex; }
      }
      return tex;
    }


    /* ---------- Copy result button: delegated listener ---------- */
    resultPanel.addEventListener('click', function (e) {
      const btn = e.target.closest ? e.target.closest('.copy-result-btn') : null;
      if (!btn) return;
      const text = btn.getAttribute('data-copy') || '';
      const done = function () {
        btn.textContent = 'Copied ✓';
        btn.classList.add('copied');
        trackEvent(CALC_NAME, 'copy_result');
        setTimeout(function () {
          btn.textContent = 'Copy Result';
          btn.classList.remove('copied');
        }, 1800);
      };
      const fallback = function () {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '0';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (err) { /* ignore */ }
        document.body.removeChild(ta);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else {
        fallback();
      }
    });

    /* ============ Show Result ============ */
    function showCalcResult(bodyHtml, copyText) {
      const wrapper = document.createElement('div');
      // We strictly build the HTML here, ensuring the button is at the top.
      wrapper.innerHTML = `
        <div class="result-head">
          <div class="result-head-main">${bodyHtml}</div>
          <button type="button" class="copy-result-btn" data-copy="${escapeAttr(copyText)}" title="Copy the result to the clipboard">Copy Result</button>
        </div>
      `;
      const finalHtml = wrapper.innerHTML;
      resultPanel.innerHTML = finalHtml;
      // Call ToolsCommon.showResult to handle visibility (but NOT re-render innerHTML)
      showResult(resultPanel, finalHtml);
      // Manually render any math in the newly injected HTML
      if (typeof renderMathInElement === 'function') {
        try {
          renderMathInElement(resultPanel, {
            delimiters: [
              {left: '$$', right: '$$', display: true},
              {left: '$', right: '$', display: false},
              {left: '\\(', right: '\\)', display: false},
              {left: '\\[', right: '\\]', display: true}
            ],
            throwOnError: false
          });
        } catch (e) { /* ignore */ }
      }
    }

    /* ============ Top-level mode switch ============ */
    modeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        modeBtns.forEach(b => {
          const on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        panelBasic.classList.toggle('hidden', mode !== 'basic');
        panelMotion.classList.toggle('hidden', mode !== 'motion');
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Basic sub-mode switch ============ */
    solveBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        basicSolve = btn.dataset.solve;
        solveBtns.forEach(b => {
          const on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        basicPanelA.classList.toggle('hidden', basicSolve !== 'a');
        basicPanelV.classList.toggle('hidden', basicSolve !== 'v');
        basicPanelT.classList.toggle('hidden', basicSolve !== 't');
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Equations-of-motion sub-tab switch ============ */
    eqBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        eqTab = btn.dataset.eq;
        eqBtns.forEach(b => {
          const on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        eqPanelVuat.classList.toggle('hidden', eqTab !== 'vuat');
        eqPanelSut.classList.toggle('hidden', eqTab !== 'sut');
        eqPanelV2.classList.toggle('hidden', eqTab !== 'v2');
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Preview ============ */
    function renderPreview() {
      if (mode === 'basic') {
        if (basicSolve === 'a') {
          const uRaw = aU.value.trim(), vRaw = aV.value.trim(), tRaw = aT.value.trim();
          if (!uRaw && !vRaw && !tRaw) { previewEl.innerHTML = 'Preview: enter initial velocity, final velocity and time'; return; }
          const u = parseNum(uRaw), v = parseNum(vRaw), t = parseNum(tRaw);
          if (![u, v, t].every(Number.isFinite)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
          const uMs = vToMps(u, aUUnit.value), vMs = vToMps(v, aVUnit.value);
          const tS = tToS(t, aTUnit.value);
          if (tS <= 0) { previewEl.innerHTML = 'Preview: time must be greater than 0'; return; }
          const a = (vMs - uMs) / tS;
          previewEl.innerHTML = `Preview: a = <span style="color:#0b1220;">${fmtNum(round3(aFromMs2(a, aOutUnit.value)), 4)} ${ACC_LABEL[aOutUnit.value]}</span>`;
        } else if (basicSolve === 'v') {
          const uRaw = vU.value.trim(), aRaw = vA.value.trim(), tRaw = vT.value.trim();
          if (!uRaw && !aRaw && !tRaw) { previewEl.innerHTML = 'Preview: enter initial velocity, acceleration and time'; return; }
          const u = parseNum(uRaw), a = aToMs2(parseNum(aRaw), vAUnit.value), t = parseNum(tRaw);
          if (![u, a, t].every(Number.isFinite)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
          const uMs = vToMps(u, vUUnit.value);
          const tS = tToS(t, vTUnit.value);
          const vMs = uMs + a * tS;
          const shown = vFromMps(vMs, vOutUnit.value);
          const unit = SPEED_LABEL[vOutUnit.value];
          previewEl.innerHTML = `Preview: v = <span style="color:#0b1220;">${fmtNum(round3(shown), 4)} ${unit}</span>`;
        } else {
          const uRaw = tU.value.trim(), vRaw = tV.value.trim(), aRaw = tA.value.trim();
          if (!uRaw && !vRaw && !aRaw) { previewEl.innerHTML = 'Preview: enter initial velocity, final velocity and acceleration'; return; }
          const u = parseNum(uRaw), v = parseNum(vRaw), a = aToMs2(parseNum(aRaw), tAUnit.value);
          if (![u, v, a].every(Number.isFinite)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
          const uMs = vToMps(u, tUUnit.value), vMs = vToMps(v, tVUnit.value);
          if (a === 0) { previewEl.innerHTML = 'Preview: acceleration cannot be zero (division by zero)'; return; }
          const tS = (vMs - uMs) / a;
          const shown = tFromS(tS, tOutUnit.value);
          const unit = tOutUnit.value;
          previewEl.innerHTML = `Preview: t = <span style="color:#0b1220;">${fmtNum(round3(shown), 4)} ${unit}</span>`;
        }
      } else {
        if (eqTab === 'vuat') {
          const uRaw = eq1U.value.trim(), aRaw = eq1A.value.trim(), tRaw = eq1T.value.trim();
          if (!uRaw && !aRaw && !tRaw) { previewEl.innerHTML = 'Preview: enter u, a and t'; return; }
          const u = parseNum(uRaw), a = aToMs2(parseNum(aRaw), eq1AUnit.value), t = parseNum(tRaw);
          if (![u, a, t].every(Number.isFinite)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
          const uMs = vToMps(u, eq1UUnit.value);
          const tS = tToS(t, eq1TUnit.value);
          const vMs = uMs + a * tS;
          const shown = vFromMps(vMs, eq1Out.value);
          const unit = SPEED_LABEL[eq1Out.value];
          previewEl.innerHTML = `Preview: v = <span style="color:#0b1220;">${fmtNum(round3(shown), 4)} ${unit}</span>`;
        } else if (eqTab === 'sut') {
          const uRaw = eq2U.value.trim(), aRaw = eq2A.value.trim(), tRaw = eq2T.value.trim();
          if (!uRaw && !aRaw && !tRaw) { previewEl.innerHTML = 'Preview: enter u, a and t'; return; }
          const u = parseNum(uRaw), a = aToMs2(parseNum(aRaw), eq2AUnit.value), t = parseNum(tRaw);
          if (![u, a, t].every(Number.isFinite)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
          const uMs = vToMps(u, eq2UUnit.value);
          const tS = tToS(t, eq2TUnit.value);
          const sM = uMs * tS + 0.5 * a * tS * tS;
          const shown = dFromM(sM, eq2Out.value);
          const unit = eq2Out.value;
          previewEl.innerHTML = `Preview: s = <span style="color:#0b1220;">${fmtNum(round3(shown), 4)} ${unit}</span>`;
        } else {
          const uRaw = eq3U.value.trim(), aRaw = eq3A.value.trim(), sRaw = eq3S.value.trim();
          if (!uRaw && !aRaw && !sRaw) { previewEl.innerHTML = 'Preview: enter u, a and s'; return; }
          const u = parseNum(uRaw), a = aToMs2(parseNum(aRaw), eq3AUnit.value), s = parseNum(sRaw);
          if (![u, a, s].every(Number.isFinite)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
          const uMs = vToMps(u, eq3UUnit.value);
          const sM = dToM(s, eq3SUnit.value);
          const v2 = uMs * uMs + 2 * a * sM;
          if (v2 < 0) { previewEl.innerHTML = 'Preview: u² + 2as is negative — no real final velocity'; return; }
          const vMs = Math.sqrt(v2);
          const shown = vFromMps(vMs, eq3Out.value);
          const unit = SPEED_LABEL[eq3Out.value];
          previewEl.innerHTML = `Preview: v = <span style="color:#0b1220;">${fmtNum(round3(shown), 4)} ${unit}</span>`;
        }
      }
    }

    /* Attach preview listeners */
    [aU, aUUnit, aV, aVUnit, aT, aTUnit, aOutUnit,
     vAUnit, tAUnit, eq1AUnit, eq2AUnit, eq3AUnit,
     vU, vUUnit, vA, vT, vTUnit, vOutUnit,
     tU, tUUnit, tV, tVUnit, tA, tOutUnit,
     eq1U, eq1UUnit, eq1A, eq1T, eq1TUnit, eq1Out,
     eq2U, eq2UUnit, eq2A, eq2T, eq2TUnit, eq2Out,
     eq3U, eq3UUnit, eq3A, eq3S, eq3SUnit, eq3Out].forEach(el => {
      if (!el) return;
      el.addEventListener('input', renderPreview);
      el.addEventListener('change', () => { hideResult(resultPanel); clearAllErrors(section); renderPreview(); });
    });

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      if (mode === 'basic') {
        if (basicSolve === 'a') calcBasicA();
        else if (basicSolve === 'v') calcBasicV();
        else calcBasicT();
      } else {
        if (eqTab === 'vuat') calcEq1();
        else if (eqTab === 'sut') calcEq2();
        else calcEq3();
      }
    }

    /* ---------- Basic: find a ---------- */
    function calcBasicA() {
      const uRaw = aU.value.trim(), vRaw = aV.value.trim(), tRaw = aT.value.trim();
      if (!uRaw) { showError(aU, 'Enter the initial velocity.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!vRaw) { showError(aV, 'Enter the final velocity.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!tRaw) { showError(aT, 'Enter the time.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const u = parseNum(uRaw), v = parseNum(vRaw), t = parseNum(tRaw);
      if (!Number.isFinite(u)) { showError(aU, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(v)) { showError(aV, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(t)) { showError(aT, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (t <= 0) { showError(aT, 'Time must be greater than 0 (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const uMs = vToMps(u, aUUnit.value);
      const vMs = vToMps(v, aVUnit.value);
      const tS = tToS(t, aTUnit.value);
      const a = (vMs - uMs) / tS;
      const ar = round3(a);
      const uMsR = round3(uMs), vMsR = round3(vMs), tSR = round3(tS);

      let statusClass = 'status-ok', arrow = '✓', text = 'Acceleration computed';
      if (a === 0) { statusClass = 'status-ok'; arrow = '◆'; text = 'Zero acceleration — constant velocity'; }
      else if (a < 0) { statusClass = 'status-warn'; arrow = '◆'; text = 'Negative — decelerating'; }
      else if (Math.abs(a) > 50) { statusClass = 'status-warn'; arrow = '⚠'; text = 'Very high acceleration'; }

      const kFormula = katexDisplay('a = \\frac{v - u}{t}');
      const kSubst = katexDisplay(`a = \\frac{${fmtNum(vMsR, 4)} - ${fmtNum(uMsR, 4)}}{${fmtNum(tSR, 4)}} = ${fmtNum(ar, 4)}\\ \\text{m/s}^2`);
      const outUnit = aOutUnit.value;
      const shown = round3(aFromMs2(a, outUnit));
      const kResult = katexInline(`a = ${fmtNum(shown, 4)}\\ ${ACC_TEX[outUnit]}`);

      const bodyHtml = `
        <div class="result-label">Acceleration (a = (v − u) / t)</div>
        <div class="cgpa-big-value" style="${a < 0 ? 'color:#b45309;' : ''}">${fmtNum(shown, 4)}<span class="cgpa-big-scale">${ACC_LABEL[outUnit]}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${fmtNum(a, 6)} m/s² &nbsp;·&nbsp; ${gMultiple(a)} × g</p>
        <div style="text-align:center;">
          <span class="status-badge ${statusClass}">${arrow} ${text}</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(uMsR, 4)}</div><div class="cgpa-summary-label">u (m/s)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(vMsR, 4)}</div><div class="cgpa-summary-label">v (m/s)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(tSR, 4)}</div><div class="cgpa-summary-label">t (s)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(ar, 4)}</div><div class="cgpa-summary-label">a (m/s²)</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <div style="text-align:center;margin-bottom:0.5rem;">${kFormula}</div>
          <ol>
            <li>Convert to SI: $u = ${fmtNum(u, 4)}\\ \\text{${SPEED_LABEL[aUUnit.value]}} = ${fmtNum(uMsR, 4)}\\ \\text{m/s}$; $v = ${fmtNum(v, 4)}\\ \\text{${SPEED_LABEL[aVUnit.value]}} = ${fmtNum(vMsR, 4)}\\ \\text{m/s}$; $t = ${fmtNum(t, 4)}\\ \\text{${aTUnit.value}} = ${fmtNum(tSR, 4)}\\ \\text{s}$.</li>
            <li>Velocity change: $v - u = ${fmtNum(vMsR, 4)} - ${fmtNum(uMsR, 4)} = ${fmtNum(round3(vMs - uMs), 4)}\\ \\text{m/s}$.</li>
            <li>Acceleration: ${kSubst}</li>
            ${outUnit === 'ms2' ? '' : `<li>In ${ACC_LABEL[outUnit]}: ${kResult}</li>`}
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Acceleration: ${kResult} (${gMultiple(a)} × g).</p>
          <p>🔹 Scale: <strong>${accelScale(a)}</strong>.</p>
          ${a < 0 ? '<p>◆ Negative acceleration — the body is decelerating (v &lt; u).</p>' : ''}
          ${a === 0 ? '<p>🔹 Zero acceleration — the velocity did not change over the given time.</p>' : ''}
          ${a > 0 ? '<p>🔹 Positive acceleration — the body is speeding up in the positive direction.</p>' : ''}
        </div>
      `;
      showCalcResult(bodyHtml, `Acceleration a = ${fmtNum(shown, 4)} ${ACC_LABEL[outUnit]} (${gMultiple(a)} × g)`);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ---------- Basic: find v ---------- */
    function calcBasicV() {
      const uRaw = vU.value.trim(), aRaw = vA.value.trim(), tRaw = vT.value.trim();
      if (!uRaw) { showError(vU, 'Enter the initial velocity.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!aRaw) { showError(vA, 'Enter the acceleration.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!tRaw) { showError(vT, 'Enter the time.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const u = parseNum(uRaw), a = aToMs2(parseNum(aRaw), vAUnit.value), t = parseNum(tRaw);
      if (!Number.isFinite(u)) { showError(vU, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(a)) { showError(vA, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(t)) { showError(vT, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (t < 0) { showError(vT, 'Time cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const uMs = vToMps(u, vUUnit.value);
      const tS = tToS(t, vTUnit.value);
      const vMs = uMs + a * tS;
      const shown = vFromMps(vMs, vOutUnit.value);
      const shownUnit = SPEED_LABEL[vOutUnit.value];
      const otherUnit = vOutUnit.value === 'ms' ? 'km/h' : 'm/s';
      const otherVal = vFromMps(vMs, vOutUnit.value === 'ms' ? 'kmh' : 'ms');

      const kFormula = katexDisplay('v = u + at');
      const kSubst = katexDisplay(`v = ${fmtNum(round3(uMs), 4)} + ${fmtNum(a, 5)}\\times ${fmtNum(round3(tS), 4)} = ${fmtNum(round3(vMs), 4)}\\ \\text{m/s}`);
      const kResult = katexInline(`v = ${fmtNum(round3(shown), 4)}\\ \\text{${shownUnit}}`);

      const bodyHtml = `
        <div class="result-label">Final velocity (v = u + at)</div>
        <div class="cgpa-big-value">${fmtNum(round3(shown), 4)}<span class="cgpa-big-scale">${shownUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Equivalent: ${fmtNum(round3(otherVal), 4)} ${otherUnit}</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Final velocity computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(round3(uMs), 3)}</div><div class="cgpa-summary-label">u (m/s)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(a, 3)}</div><div class="cgpa-summary-label">a (m/s²)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(round3(tS), 3)}</div><div class="cgpa-summary-label">t (s)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(round3(shown), 3)}</div><div class="cgpa-summary-label">v (${shownUnit})</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <div style="text-align:center;margin-bottom:0.5rem;">${kFormula}</div>
          <ol>
            <li>Convert to SI: $u = ${fmtNum(u, 4)}\\ \\text{${SPEED_LABEL[vUUnit.value]}} = ${fmtNum(round3(uMs), 4)}\\ \\text{m/s}$; $t = ${fmtNum(t, 4)}\\ \\text{${vTUnit.value}} = ${fmtNum(round3(tS), 4)}\\ \\text{s}$.</li>
            ${siStep([accRow(parseNum(aRaw), vAUnit.value)])}
            <li>Substitute: ${kSubst}</li>
            <li>In ${shownUnit}: ${kResult}</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Final velocity: ${kResult} (= ${fmtNum(round3(otherVal), 4)} ${otherUnit}).</p>
          <p>🔹 Velocity change: ${fmtNum(round3(vMs - uMs), 4)} m/s over ${fmtNum(round3(tS), 4)} s.</p>
          ${a < 0 ? '<p>◆ Negative acceleration — the body is slowing down, so v is less than u.</p>' : ''}
        </div>
      `;
      showCalcResult(bodyHtml, `Final velocity v = ${fmtNum(round3(shown), 4)} ${shownUnit}`);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ---------- Basic: find t ---------- */
    function calcBasicT() {
      const uRaw = tU.value.trim(), vRaw = tV.value.trim(), aRaw = tA.value.trim();
      if (!uRaw) { showError(tU, 'Enter the initial velocity.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!vRaw) { showError(tV, 'Enter the final velocity.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!aRaw) { showError(tA, 'Enter the acceleration.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const u = parseNum(uRaw), v = parseNum(vRaw), a = aToMs2(parseNum(aRaw), tAUnit.value);
      if (!Number.isFinite(u)) { showError(tU, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(v)) { showError(tV, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(a)) { showError(tA, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (a === 0) { showError(tA, 'Acceleration cannot be zero (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const uMs = vToMps(u, tUUnit.value);
      const vMs = vToMps(v, tVUnit.value);
      const tS = (vMs - uMs) / a;
      const shown = tFromS(tS, tOutUnit.value);
      const outUnitLabel = tOutUnit.value === 's' ? 's' : tOutUnit.value === 'min' ? 'min' : 'h';
      const tMin = tS / 60, tH = tS / 3600;
      const pretty = (() => {
        if (tS < 60) return `${fmtNum(round3(tS), 3)} s`;
        if (tS < 3600) return `${Math.floor(tMin)} min ${fmtNum(round3(tS - Math.floor(tMin) * 60), 1)} s`;
        return `${Math.floor(tH)} h ${Math.floor(tMin - Math.floor(tH) * 60)} min`;
      })();

      let statusClass = 'status-ok', arrow = '✓', text = 'Time computed';
      if (tS < 0) { statusClass = 'status-alert'; arrow = '⚠'; text = 'Negative time — check signs of u, v, a'; }

      const kFormula = katexDisplay('t = \\frac{v - u}{a}');
      const kSubst = katexDisplay(`t = \\frac{${fmtNum(round3(vMs), 4)} - ${fmtNum(round3(uMs), 4)}}{${fmtNum(a, 5)}} = ${fmtNum(round3(tS), 4)}\\ \\text{s}`);
      const kResult = katexInline(`t = ${fmtNum(round3(shown), 4)}\\ \\text{${outUnitLabel}}`);

      const bodyHtml = `
        <div class="result-label">Time (t = (v − u) / a)</div>
        <div class="cgpa-big-value" style="${tS < 0 ? 'color:#b91c1c;' : ''}">${fmtNum(round3(shown), 4)}<span class="cgpa-big-scale">${outUnitLabel}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">≈ ${pretty}</p>
        <div style="text-align:center;">
          <span class="status-badge ${statusClass}">${arrow} ${text}</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(round3(uMs), 3)}</div><div class="cgpa-summary-label">u (m/s)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(round3(vMs), 3)}</div><div class="cgpa-summary-label">v (m/s)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(a, 3)}</div><div class="cgpa-summary-label">a (m/s²)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(round3(tS), 4)}</div><div class="cgpa-summary-label">t (s)</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <div style="text-align:center;margin-bottom:0.5rem;">${kFormula}</div>
          <ol>
            ${siStep([speedRow('u', u, tUUnit.value), speedRow('v', v, tVUnit.value), accRow(parseNum(aRaw), tAUnit.value)])}
            <li>Velocity change: $v - u = ${fmtNum(round3(vMs), 4)} - ${fmtNum(round3(uMs), 4)} = ${fmtNum(round3(vMs - uMs), 4)}\\ \\text{m/s}$.</li>
            <li>Substitute: ${kSubst}</li>
            <li>In your chosen unit: ${kResult} (≈ ${pretty}).</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Time: ${kResult} (${fmtNum(round3(tS), 3)} s · ${fmtNum(round3(tMin), 3)} min · ${fmtNum(round3(tH), 4)} h).</p>
          <p>🔹 Human-readable: <strong>${pretty}</strong>.</p>
          ${tS < 0 ? '<p>⚠️ Negative time is not physically meaningful — this usually means the acceleration sign is inconsistent with the velocity change (e.g. accelerating while v &lt; u).</p>' : ''}
          ${tS === 0 ? '<p>🔹 Zero time means v = u. The velocities are equal, so no time is needed to change velocity.</p>' : ''}
        </div>
      `;
      showCalcResult(bodyHtml, `Time t = ${fmtNum(round3(shown), 4)} ${outUnitLabel} (≈ ${pretty})`);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ---------- Equation 1: v = u + at ---------- */
    function calcEq1() {
      const uRaw = eq1U.value.trim(), aRaw = eq1A.value.trim(), tRaw = eq1T.value.trim();
      if (!uRaw) { showError(eq1U, 'Enter u.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!aRaw) { showError(eq1A, 'Enter a.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!tRaw) { showError(eq1T, 'Enter t.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const u = parseNum(uRaw), a = aToMs2(parseNum(aRaw), eq1AUnit.value), t = parseNum(tRaw);
      if (!Number.isFinite(u)) { showError(eq1U, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(a)) { showError(eq1A, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(t)) { showError(eq1T, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (t < 0) { showError(eq1T, 'Time cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const uMs = vToMps(u, eq1UUnit.value);
      const tS = tToS(t, eq1TUnit.value);
      const vMs = uMs + a * tS;
      const shown = vFromMps(vMs, eq1Out.value);
      const shownUnit = SPEED_LABEL[eq1Out.value];

      const kFormula = katexDisplay('v = u + at');
      const kSubst = katexDisplay(`v = ${fmtNum(round3(uMs), 3)} + ${fmtNum(a, 5)}\\times ${fmtNum(round3(tS), 3)} = ${fmtNum(round3(vMs), 4)}\\ \\text{m/s}`);
      const kResult = katexInline(`v = ${fmtNum(round3(shown), 4)}\\ \\text{${shownUnit}}`);

      const bodyHtml = `
        <div class="result-label">Final velocity (v = u + at)</div>
        <div class="cgpa-big-value">${fmtNum(round3(shown), 4)}<span class="cgpa-big-scale">${shownUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${fmtNum(vMs, 6)} m/s</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ v computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(round3(uMs), 3)}</div><div class="cgpa-summary-label">u (m/s)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(a, 3)}</div><div class="cgpa-summary-label">a (m/s²)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(round3(tS), 3)}</div><div class="cgpa-summary-label">t (s)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(round3(shown), 3)}</div><div class="cgpa-summary-label">v (${shownUnit})</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <div style="text-align:center;margin-bottom:0.5rem;">${kFormula}</div>
          <ol>
            ${siStep([speedRow('u', u, eq1UUnit.value), accRow(parseNum(aRaw), eq1AUnit.value), timeRow(t, eq1TUnit.value)])}
            <li>Substitute: ${kSubst}</li>
            <li>In ${shownUnit}: ${kResult}</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Final velocity: ${kResult}.</p>
          <p>🔹 First equation of motion — valid for constant acceleration.</p>
        </div>
      `;
      showCalcResult(bodyHtml, `Final velocity v = ${fmtNum(round3(shown), 4)} ${shownUnit}`);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ---------- Equation 2: s = ut + ½at² ---------- */
    function calcEq2() {
      const uRaw = eq2U.value.trim(), aRaw = eq2A.value.trim(), tRaw = eq2T.value.trim();
      if (!uRaw) { showError(eq2U, 'Enter u.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!aRaw) { showError(eq2A, 'Enter a.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!tRaw) { showError(eq2T, 'Enter t.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const u = parseNum(uRaw), a = aToMs2(parseNum(aRaw), eq2AUnit.value), t = parseNum(tRaw);
      if (!Number.isFinite(u)) { showError(eq2U, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(a)) { showError(eq2A, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(t)) { showError(eq2T, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (t < 0) { showError(eq2T, 'Time cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const uMs = vToMps(u, eq2UUnit.value);
      const tS = tToS(t, eq2TUnit.value);
      const term1 = uMs * tS;
      const term2 = 0.5 * a * tS * tS;
      const sM = term1 + term2;
      const shown = dFromM(sM, eq2Out.value);
      const shownUnit = eq2Out.value;

      const kFormula = katexDisplay('s = ut + \\tfrac{1}{2}at^2');
      const kSubst = katexDisplay(`s = ${fmtNum(round3(uMs), 3)}\\times ${fmtNum(round3(tS), 3)} + \\tfrac{1}{2}\\times ${fmtNum(a, 5)}\\times ${fmtNum(round3(tS), 3)}^2 = ${fmtNum(round3(sM), 4)}\\ \\text{m}`);
      const kResult = katexInline(`s = ${fmtNum(round3(shown), 4)}\\ \\text{${shownUnit}}`);

      const bodyHtml = `
        <div class="result-label">Displacement (s = ut + ½at²)</div>
        <div class="cgpa-big-value">${fmtNum(round3(shown), 4)}<span class="cgpa-big-scale">${shownUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${fmtNum(sM, 6)} m</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ Displacement computed</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(round3(uMs), 3)}</div><div class="cgpa-summary-label">u (m/s)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(a, 3)}</div><div class="cgpa-summary-label">a (m/s²)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(round3(tS), 3)}</div><div class="cgpa-summary-label">t (s)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(round3(shown), 3)}</div><div class="cgpa-summary-label">s (${shownUnit})</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <div style="text-align:center;margin-bottom:0.5rem;">${kFormula}</div>
          <ol>
            ${siStep([speedRow('u', u, eq2UUnit.value), accRow(parseNum(aRaw), eq2AUnit.value), timeRow(t, eq2TUnit.value)])}
            <li>First term $ut = ${fmtNum(round3(uMs), 3)}\\times ${fmtNum(round3(tS), 3)} = ${fmtNum(round3(term1), 4)}\\ \\text{m}$.</li>
            <li>Second term $\\tfrac{1}{2}at^2 = \\tfrac{1}{2}\\times ${fmtNum(a, 5)}\\times ${fmtNum(round3(tS), 3)}^2 = ${fmtNum(round3(term2), 4)}\\ \\text{m}$.</li>
            <li>Substitute: ${kSubst}</li>
            <li>In ${shownUnit}: ${kResult}</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Displacement: ${kResult}.</p>
          <p>🔹 Contributions: <strong>${fmtNum(round3(term1), 3)} m</strong> from the initial velocity, and <strong>${fmtNum(round3(term2), 3)} m</strong> from the acceleration.</p>
          <p>🔹 Second equation of motion — valid for constant acceleration.</p>
        </div>
      `;
      showCalcResult(bodyHtml, `Displacement s = ${fmtNum(round3(shown), 4)} ${shownUnit}`);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ---------- Equation 3: v² = u² + 2as ---------- */
    function calcEq3() {
      const uRaw = eq3U.value.trim(), aRaw = eq3A.value.trim(), sRaw = eq3S.value.trim();
      if (!uRaw) { showError(eq3U, 'Enter u.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!aRaw) { showError(eq3A, 'Enter a.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!sRaw) { showError(eq3S, 'Enter s.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const u = parseNum(uRaw), a = aToMs2(parseNum(aRaw), eq3AUnit.value), s = parseNum(sRaw);
      if (!Number.isFinite(u)) { showError(eq3U, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(a)) { showError(eq3A, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(s)) { showError(eq3S, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      const uMs = vToMps(u, eq3UUnit.value);
      const sM = dToM(s, eq3SUnit.value);
      const u2 = uMs * uMs;
      const twoAs = 2 * a * sM;
      const v2 = u2 + twoAs;
      if (v2 < 0) {
        showError(eq3U, 'u² + 2as is negative — no real final velocity exists. The body would stop before covering this displacement.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      const vMs = Math.sqrt(v2);
      const shown = vFromMps(vMs, eq3Out.value);
      const shownUnit = SPEED_LABEL[eq3Out.value];

      const kFormula = katexDisplay('v^2 = u^2 + 2as');
      const kSubst = katexDisplay(`v = \\sqrt{${fmtNum(round3(u2), 4)} + 2\\times ${fmtNum(a, 5)}\\times ${fmtNum(round3(sM), 3)}} = \\sqrt{${fmtNum(round3(v2), 4)}} = ${fmtNum(round3(vMs), 4)}\\ \\text{m/s}`);
      const kResult = katexInline(`v = ${fmtNum(round3(shown), 4)}\\ \\text{${shownUnit}}`);

      const bodyHtml = `
        <div class="result-label">Final velocity (v² = u² + 2as)</div>
        <div class="cgpa-big-value">${fmtNum(round3(shown), 4)}<span class="cgpa-big-scale">${shownUnit}</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${fmtNum(vMs, 6)} m/s</p>
        <div style="text-align:center;">
          <span class="status-badge status-ok">✓ v computed (no time needed)</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(round3(uMs), 3)}</div><div class="cgpa-summary-label">u (m/s)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(a, 3)}</div><div class="cgpa-summary-label">a (m/s²)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(round3(sM), 3)}</div><div class="cgpa-summary-label">s (m)</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(round3(shown), 3)}</div><div class="cgpa-summary-label">v (${shownUnit})</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <div style="text-align:center;margin-bottom:0.5rem;">${kFormula}</div>
          <ol>
            ${siStep([speedRow('u', u, eq3UUnit.value), accRow(parseNum(aRaw), eq3AUnit.value), distRow(s, eq3SUnit.value)])}
            <li>$u^2 = ${fmtNum(round3(uMs), 3)}^2 = ${fmtNum(round3(u2), 4)}$.</li>
            <li>$2as = 2\\times ${fmtNum(a, 5)}\\times ${fmtNum(round3(sM), 3)} = ${fmtNum(round3(twoAs), 4)}$.</li>
            <li>Substitute: ${kSubst}</li>
            <li>In ${shownUnit}: ${kResult}</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Final velocity: ${kResult}.</p>
          <p>🔹 Third equation of motion — valid for constant acceleration; no time is needed.</p>
          ${a < 0 ? '<p>◆ Negative acceleration — this is deceleration; v is less than u.</p>' : ''}
        </div>
      `;
      showCalcResult(bodyHtml, `Final velocity v = ${fmtNum(round3(shown), 4)} ${shownUnit}`);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Wiring ============ */
    calcBtn.addEventListener('click', calculate);

    // Attach explicit keydown handler to every input and textarea in the section
    section.querySelectorAll('input[type="text"], textarea').forEach(function (el) {
      el.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          const isTextarea = el.tagName === 'TEXTAREA';
          const ctrlOrCmd = ev.ctrlKey || ev.metaKey;
          if (!isTextarea || ctrlOrCmd) {
            ev.preventDefault();
            calculate();
            calcBtn.click(); // fire button click as a backup
          }
        }
      });
    });

    resetBtn.addEventListener('click', () => {
      [aU, aV, aT, vU, vA, vT, tU, tV, tA,
       eq1U, eq1A, eq1T, eq2U, eq2A, eq2T, eq3U, eq3A, eq3S].forEach(el => { if (el) el.value = ''; });
      clearAllErrors(section);
      hideResult(resultPanel);
      renderPreview();
      trackEvent(CALC_NAME, 'reset');
    });


    
  })();
  
