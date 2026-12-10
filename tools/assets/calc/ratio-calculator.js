/* ratio-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum, gcd,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'ratio-calculator';

    const calcBtn   = document.getElementById('calc-btn');
    const resetBtn  = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section   = document.querySelector('section[aria-label="Ratio calculator inputs"]');
    const modeBtns  = document.querySelectorAll('.ratio-mode-toggle button');

    const panelSimplify = document.getElementById('panel-simplify');
    const panelCompare  = document.getElementById('panel-compare');
    const panelMissing  = document.getElementById('panel-missing');

    const sA = document.getElementById('s-a');
    const sB = document.getElementById('s-b');
    const cA1 = document.getElementById('c-a1');
    const cB1 = document.getElementById('c-b1');
    const cA2 = document.getElementById('c-a2');
    const cB2 = document.getElementById('c-b2');
    const mA = document.getElementById('m-a');
    const mB = document.getElementById('m-b');
    const mC = document.getElementById('m-c');

    let mode = 'simplify';

    attachCopyButton(resultPanel, CALC_NAME);

    modeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        modeBtns.forEach(b => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        panelSimplify.classList.toggle('hidden', mode !== 'simplify');
        panelCompare.classList.toggle('hidden', mode !== 'compare');
        panelMissing.classList.toggle('hidden', mode !== 'missing');
        clearAllErrors(section);
        hideResult(resultPanel);
      });
    });

    /* ---------- Helpers ---------- */
    function parseIntStrict(str) {
      const s = String(str).trim();
      if (s === '') return NaN;
      // Allow optional leading minus, digits only — no decimals in ratios
      if (!/^-?\d+$/.test(s)) return NaN;
      return parseInt(s, 10);
    }

    function readNum(el, name) {
      const v = parseIntStrict(el.value);
      if (!Number.isFinite(v)) {
        showError(el, 'Enter a whole number.');
        return null;
      }
      return v;
    }

    function fmtInt(n) {
      return Number.isInteger(n) ? n.toLocaleString('en-US') : String(n);
    }

    /* ---------- Simplify mode ---------- */
    function calcSimplify() {
      const a = readNum(sA, 'First term');
      const b = readNum(sB, 'Second term');
      if (a === null || b === null) { trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (a === 0 && b === 0) {
        showError(sA, 'Both terms cannot be zero — the ratio is undefined.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      const g = gcd(Math.abs(a), Math.abs(b)) || 1;
      const sa = a / g;
      const sb = b / g;

      const html = `
        <div class="result-label">Simplified Ratio</div>
        <div class="ratio-display">${sa} : ${sb}</div>
        <div class="ratio-summary">
          <div class="ratio-summary-unit">
            <div class="ratio-summary-value">${a} : ${b}</div>
            <div class="ratio-summary-label">Original</div>
          </div>
          <div class="ratio-summary-unit">
            <div class="ratio-summary-value">${g}</div>
            <div class="ratio-summary-label">GCD</div>
          </div>
          <div class="ratio-summary-unit">
            <div class="ratio-summary-value">${sa} : ${sb}</div>
            <div class="ratio-summary-label">Simplified</div>
          </div>
        </div>
        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Find gcd(${Math.abs(a)}, ${Math.abs(b)}) using Euclid's algorithm: <strong>${g}</strong>.</li>
            <li>Divide both terms by ${g}: ${a} ÷ ${g} = ${sa}, and ${b} ÷ ${g} = ${sb}.</li>
            <li><strong>Simplified ratio: ${sa} : ${sb}</strong></li>
          </ol>
        </div>
        <div class="ratio-context">
          <p>🔹 Decimal value of ${a} : ${b} is <strong>${(a / b).toFixed(6).replace(/0+$/, '').replace(/\.$/, '')}</strong>.</p>
          <p>🔹 Decimal value of ${sa} : ${sb} is <strong>${(sa / sb).toFixed(6).replace(/0+$/, '').replace(/\.$/, '')}</strong>. Same value — the ratio is unchanged.</p>
          <p>🔹 Every equivalent ratio of ${sa} : ${sb} is obtained by multiplying both terms by the same integer.</p>
        </div>
      `;
      resultPanel.innerHTML = html;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ---------- Compare mode ---------- */
    function calcCompare() {
      const a1 = readNum(cA1, 'First ratio left');
      const b1 = readNum(cB1, 'First ratio right');
      const a2 = readNum(cA2, 'Second ratio left');
      const b2 = readNum(cB2, 'Second ratio right');
      if (a1 === null || b1 === null || a2 === null || b2 === null) {
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      if (b1 === 0) { showError(cB1, 'Denominator cannot be zero.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (b2 === 0) { showError(cB2, 'Denominator cannot be zero.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const v1 = a1 / b1;
      const v2 = a2 / b2;
      const cross1 = a1 * b2;
      const cross2 = a2 * b1;

      let verdict, verdictClass;
      if (Math.abs(v1 - v2) < 1e-12) {
        verdict = 'The two ratios are equal.';
        verdictClass = '#0ea5e9';
      } else if (v1 > v2) {
        verdict = `${a1} : ${b1} is the greater ratio.`;
        verdictClass = '#10b981';
      } else {
        verdict = `${a2} : ${b2} is the greater ratio.`;
        verdictClass = '#10b981';
      }

      const fmt = (n) => n.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');

      const html = `
        <div class="result-label">Comparison Result</div>
        <div class="ratio-display" style="font-size:1.25rem;color:${verdictClass};">${verdict}</div>
        <div class="ratio-summary">
          <div class="ratio-summary-unit">
            <div class="ratio-summary-value">${a1} : ${b1}</div>
            <div class="ratio-summary-label">First ratio</div>
          </div>
          <div class="ratio-summary-unit">
            <div class="ratio-summary-value">${fmt(v1)}</div>
            <div class="ratio-summary-label">First decimal</div>
          </div>
          <div class="ratio-summary-unit">
            <div class="ratio-summary-value">${a2} : ${b2}</div>
            <div class="ratio-summary-label">Second ratio</div>
          </div>
          <div class="ratio-summary-unit">
            <div class="ratio-summary-value">${fmt(v2)}</div>
            <div class="ratio-summary-label">Second decimal</div>
          </div>
          <div class="ratio-summary-unit">
            <div class="ratio-summary-value">${cross1}</div>
            <div class="ratio-summary-label">${a1} × ${b2}</div>
          </div>
          <div class="ratio-summary-unit">
            <div class="ratio-summary-value">${cross2}</div>
            <div class="ratio-summary-label">${a2} × ${b1}</div>
          </div>
        </div>
        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Convert each ratio to a decimal: ${a1} ÷ ${b1} = <strong>${fmt(v1)}</strong> and ${a2} ÷ ${b2} = <strong>${fmt(v2)}</strong>.</li>
            <li>Cross-multiplication check: ${a1} × ${b2} = <strong>${cross1}</strong>; ${a2} × ${b1} = <strong>${cross2}</strong>.</li>
            <li>${cross1 > cross2 ? `Since ${cross1} &gt; ${cross2}, the first ratio is greater.` : cross1 < cross2 ? `Since ${cross1} &lt; ${cross2}, the second ratio is greater.` : `Since ${cross1} = ${cross2}, the ratios are equal.`}</li>
            <li><strong>${verdict}</strong></li>
          </ol>
        </div>
        <div class="ratio-context">
          <p>🔹 Ratio ${a1} : ${b1} as decimal = <strong>${fmt(v1)}</strong>.</p>
          <p>🔹 Ratio ${a2} : ${b2} as decimal = <strong>${fmt(v2)}</strong>.</p>
          <p>🔹 Cross-multiplication is an integer-only check: no rounding errors from decimals.</p>
        </div>
      `;
      resultPanel.innerHTML = html;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ---------- Missing value mode ---------- */
    function calcMissing() {
      const a = readNum(mA, 'a');
      const b = readNum(mB, 'b');
      const c = readNum(mC, 'c');
      if (a === null || b === null || c === null) { trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (a === 0) {
        showError(mA, 'The value of "a" cannot be zero — division by zero in cross-multiplication.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      const x = (b * c) / a;

      const xDisplay = Number.isInteger(x) ? String(x) : x.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');

      const html = `
        <div class="result-label">Missing Value</div>
        <div class="ratio-display">x = ${xDisplay}</div>
        <div class="ratio-summary">
          <div class="ratio-summary-unit">
            <div class="ratio-summary-value">${a} : ${b}</div>
            <div class="ratio-summary-label">First ratio</div>
          </div>
          <div class="ratio-summary-unit">
            <div class="ratio-summary-value">${c} : ${xDisplay}</div>
            <div class="ratio-summary-label">Second ratio</div>
          </div>
          <div class="ratio-summary-unit">
            <div class="ratio-summary-value">${xDisplay}</div>
            <div class="ratio-summary-label">Value of x</div>
          </div>
        </div>
        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Proportion: ${a} : ${b} = ${c} : x.</li>
            <li>Cross-multiply: ${a} × x = ${b} × ${c}.</li>
            <li>Simplify: ${a}x = ${b * c}.</li>
            <li>Divide both sides by ${a}: x = ${b * c} ÷ ${a}.</li>
            <li><strong>Result: x = ${xDisplay}</strong></li>
          </ol>
        </div>
        <div class="ratio-context">
          <p>🔹 Check: the second ratio ${c} : ${xDisplay} should be equivalent to ${a} : ${b}.</p>
          <p>🔹 Decimal of first ratio: <strong>${(a / b).toFixed(6).replace(/0+$/, '').replace(/\.$/, '')}</strong>.</p>
          <p>🔹 Decimal of second ratio: <strong>${(c / x).toFixed(6).replace(/0+$/, '').replace(/\.$/, '')}</strong>. Same value, so the proportion holds.</p>
        </div>
      `;
      resultPanel.innerHTML = html;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ---------- Dispatch ---------- */
    function calculate() {
      clearAllErrors(section);
      if (mode === 'simplify') calcSimplify();
      else if (mode === 'compare') calcCompare();
      else calcMissing();
    }

    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      [sA, sB, cA1, cB1, cA2, cB2, mA, mB, mC].forEach(el => { el.value = ''; });
      mode = 'simplify';
      modeBtns.forEach(b => {
        const active = b.dataset.mode === 'simplify';
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      panelSimplify.classList.remove('hidden');
      panelCompare.classList.add('hidden');
      panelMissing.classList.add('hidden');
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

  })();
