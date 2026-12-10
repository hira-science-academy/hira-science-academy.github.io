'use strict';

/* fraction-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/fraction-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, bindEnterKey, attachCopyButton, formatNumber, parseNum,
            gcd, showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'fraction-calculator';

    const aNumEl    = document.getElementById('a-num');
    const aDenEl    = document.getElementById('a-den');
    const bNumEl    = document.getElementById('b-num');
    const bDenEl    = document.getElementById('b-den');
    const showMixed = document.getElementById('show-mixed');
    const calcBtn   = document.getElementById('calc-btn');
    const resetBtn  = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section   = document.querySelector('section[aria-label="Fraction calculator inputs"]');
    const opButtons = document.querySelectorAll('.frac-op-toggle button');

    let operation = '+';

    attachCopyButton(resultPanel, CALC_NAME);

    opButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        operation = btn.dataset.op === '-' ? '−' : btn.dataset.op;   // the button carries an ASCII hyphen; the code compares with the real minus sign
        opButtons.forEach(b => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
      });
    });

    /* ---------- Fraction helpers ---------- */
    function makeFraction(n, d) {
      if (d === 0) throw new Error('Zero denominator');
      if (d < 0) { n = -n; d = -d; } // normalize sign to numerator
      return { n, d };
    }

    function simplify(n, d) {
      if (d === 0) throw new Error('Zero denominator');
      if (n === 0) return { n: 0, d: 1 };
      const g = gcd(Math.abs(n), Math.abs(d));
      let sn = n / g, sd = d / g;
      if (sd < 0) { sn = -sn; sd = -sd; }
      return { n: sn, d: sd };
    }

    function addFrac(f1, f2) { return simplify(f1.n * f2.d + f2.n * f1.d, f1.d * f2.d); }
    function subFrac(f1, f2) { return simplify(f1.n * f2.d - f2.n * f1.d, f1.d * f2.d); }
    function mulFrac(f1, f2) { return simplify(f1.n * f2.n, f1.d * f2.d); }
    function divFrac(f1, f2) {
      if (f2.n === 0) throw new Error('Division by zero fraction');
      return simplify(f1.n * f2.d, f1.d * f2.n);
    }

    function toMixed(f) {
      if (Math.abs(f.n) < f.d) return null;
      const sign = f.n < 0 ? -1 : 1;
      const absN = Math.abs(f.n);
      const whole = Math.floor(absN / f.d) * sign;
      const rem = absN % f.d;
      if (rem === 0) return { whole, n: 0, d: 1 };
      return { whole, n: rem, d: f.d };
    }

    /* ---------- HTML rendering helpers ---------- */
    function fracHTML(n, d, big) {
      const cls = 'frac-stack' + (big ? ' big' : '');
      return `<span class="${cls}"><span class="frac-num">${n}</span><span class="frac-den">${d}</span></span>`;
    }

    function mixedHTML(m) {
      if (m.n === 0) return `<span class="mixed">${m.whole}</span>`;
      const sign = m.whole < 0 ? '−' : '';
      const w = Math.abs(m.whole);
      return `<span class="mixed">${sign}${w}&nbsp;${fracHTML(m.n, m.d, false)}</span>`;
    }

    function decimalString(n, d) {
      const val = n / d;
      let s = val.toFixed(10);
      s = s.replace(/0+$/, '').replace(/\.$/, '');
      if (s.length > 12) s = val.toFixed(6) + '…';
      return s;
    }

    /* ---------- Read inputs ---------- */
    function readInputs() {
      clearAllErrors(section);
      const aN = parseNum(aNumEl.value);
      const aD = parseNum(aDenEl.value);
      const bN = parseNum(bNumEl.value);
      const bD = parseNum(bDenEl.value);

      let ok = true;
      if (!Number.isInteger(aN)) { showError(aNumEl, 'Enter a whole number.'); ok = false; }
      if (!Number.isInteger(aD)) { showError(aDenEl, 'Enter a whole number.'); ok = false; }
      else if (aD === 0)         { showError(aDenEl, 'Denominator cannot be zero.'); ok = false; }
      if (!Number.isInteger(bN)) { showError(bNumEl, 'Enter a whole number.'); ok = false; }
      if (!Number.isInteger(bD)) { showError(bDenEl, 'Enter a whole number.'); ok = false; }
      else if (bD === 0)         { showError(bDenEl, 'Denominator cannot be zero.'); ok = false; }

      return { ok, aN, aD, bN, bD };
    }

    /* ---------- Main calculation ---------- */
    function calculate() {
      const { ok, aN, aD, bN, bD } = readInputs();
      if (!ok) { trackEvent(CALC_NAME, 'invalid_input'); return; }

      const f1 = makeFraction(aN, aD);
      const f2 = makeFraction(bN, bD);

      const f1Disp = { n: aN, d: aD };
      const f2Disp = { n: bN, d: bD };

      let raw, result, steps;
      try {
        if (operation === '+') {
          raw = { n: aN * bD + bN * aD, d: aD * bD };
          result = addFrac(f1, f2);
          steps = buildAddSteps(f1Disp, f2Disp, raw, result);
        } else if (operation === '−') {
          raw = { n: aN * bD - bN * aD, d: aD * bD };
          result = subFrac(f1, f2);
          steps = buildSubSteps(f1Disp, f2Disp, raw, result);
        } else if (operation === '×') {
          raw = { n: aN * bN, d: aD * bD };
          result = mulFrac(f1, f2);
          steps = buildMulSteps(f1Disp, f2Disp, raw, result);
        } else {
          if (bN === 0) {
            showError(bNumEl, 'Cannot divide by a fraction whose numerator is zero.');
            trackEvent(CALC_NAME, 'invalid_input');
            return;
          }
          raw = { n: aN * bD, d: aD * bN };
          result = divFrac(f1, f2);
          steps = buildDivSteps(f1Disp, f2Disp, raw, result);
        }
      } catch (err) {
        showError(aDenEl, String(err.message || err));
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      let rawDisplay = { n: raw.n, d: raw.d };
      if (rawDisplay.d < 0) { rawDisplay.n = -rawDisplay.n; rawDisplay.d = -rawDisplay.d; }

      const mixed = toMixed(result);
      const showMixedChecked = showMixed.checked;
      const decStr = decimalString(result.n, result.d);

      let html = `
        <div class="result-label">Result</div>
        <div class="result-value">${fracHTML(result.n, result.d, true)}</div>
        <div class="frac-summary">
          <div class="frac-summary-unit">
            <div class="frac-summary-value">${fracHTML(result.n, result.d, false)}</div>
            <div class="frac-summary-label">Simplified</div>
          </div>
          <div class="frac-summary-unit">
            <div class="frac-summary-value">${decStr}</div>
            <div class="frac-summary-label">Decimal</div>
          </div>
          <div class="frac-summary-unit">
            <div class="frac-summary-value">${mixed && mixed.n !== 0 && showMixedChecked ? mixedHTML(mixed) : (mixed && mixed.n === 0 && showMixedChecked ? mixedHTML(mixed) : '—')}</div>
            <div class="frac-summary-label">Mixed</div>
          </div>
          <div class="frac-summary-unit">
            <div class="frac-summary-value">${fracHTML(rawDisplay.n, rawDisplay.d, false)}</div>
            <div class="frac-summary-label">Before simplify</div>
          </div>
        </div>
        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          ${steps}
        </div>
        <div class="frac-context">
          <p>🔹 Operation: <strong>${operation === '×' ? '×' : operation === '÷' ? '÷' : operation}</strong> between ${fracHTML(aN, aD, false)} and ${fracHTML(bN, bD, false)}.</p>
          <p>🔹 Result in lowest terms: <strong>${fracHTML(result.n, result.d, false)}</strong>${mixed && mixed.n !== 0 && showMixedChecked ? ` = <strong>${mixedHTML(mixed)}</strong>` : ''}.</p>
          <p>🔹 Decimal value: <strong>${decStr}</strong>.</p>
          ${Math.abs(result.n) >= result.d ? `<p>🔹 This is an improper fraction. ${showMixedChecked ? 'The mixed form is shown above.' : 'Tick "Show mixed-number form" to display it as a mixed number.'}</p>` : ''}
        </div>
      `;

      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    function buildAddSteps(f1, f2, raw, result) {
      const common = f1.d * f2.d;
      const conv1n = f1.n * f2.d;
      const conv2n = f2.n * f1.d;
      return `
        <ol>
          <li>Find a common denominator: \\( ${f1.d} \\times ${f2.d} = \\mathbf{${common}} \\).</li>
          <li>Convert the first fraction: ${fracHTML(f1.n, f1.d, false)} = ${fracHTML(conv1n, common, false)}.</li>
          <li>Convert the second fraction: ${fracHTML(f2.n, f2.d, false)} = ${fracHTML(conv2n, common, false)}.</li>
          <li>Add the numerators: \\( ${conv1n} + ${conv2n} = \\mathbf{${conv1n + conv2n}} \\).</li>
          <li>Result before simplification: ${fracHTML(raw.n, raw.d, false)}.</li>
          <li>Divide numerator and denominator by their GCD to get <strong>${fracHTML(result.n, result.d, false)}</strong>.</li>
        </ol>
      `;
    }

    function buildSubSteps(f1, f2, raw, result) {
      const common = f1.d * f2.d;
      const conv1n = f1.n * f2.d;
      const conv2n = f2.n * f1.d;
      return `
        <ol>
          <li>Find a common denominator: \\( ${f1.d} \\times ${f2.d} = \\mathbf{${common}} \\).</li>
          <li>Convert the first fraction: ${fracHTML(f1.n, f1.d, false)} = ${fracHTML(conv1n, common, false)}.</li>
          <li>Convert the second fraction: ${fracHTML(f2.n, f2.d, false)} = ${fracHTML(conv2n, common, false)}.</li>
          <li>Subtract the numerators: \\( ${conv1n} - \\left(${conv2n}\\right) = \\mathbf{${conv1n - conv2n}} \\).</li>
          <li>Result before simplification: ${fracHTML(raw.n, raw.d, false)}.</li>
          <li>Divide numerator and denominator by their GCD to get <strong>${fracHTML(result.n, result.d, false)}</strong>.</li>
        </ol>
      `;
    }

    function buildMulSteps(f1, f2, raw, result) {
      return `
        <ol>
          <li>Multiply numerators: \\( ${f1.n} \\times ${f2.n} = \\mathbf{${f1.n * f2.n}} \\).</li>
          <li>Multiply denominators: \\( ${f1.d} \\times ${f2.d} = \\mathbf{${f1.d * f2.d}} \\).</li>
          <li>Result before simplification: ${fracHTML(raw.n, raw.d, false)}.</li>
          <li>Divide numerator and denominator by their GCD to get <strong>${fracHTML(result.n, result.d, false)}</strong>.</li>
        </ol>
      `;
    }

    function buildDivSteps(f1, f2, raw, result) {
      return `
        <ol>
          <li>Rule: dividing by a fraction is the same as multiplying by its reciprocal.</li>
          <li>Reciprocal of ${fracHTML(f2.n, f2.d, false)} is ${fracHTML(f2.d, f2.n, false)}.</li>
          <li>Rewrite: ${fracHTML(f1.n, f1.d, false)} ÷ ${fracHTML(f2.n, f2.d, false)} = ${fracHTML(f1.n, f1.d, false)} × ${fracHTML(f2.d, f2.n, false)}.</li>
          <li>Multiply numerators: \\( ${f1.n} \\times ${f2.d} = \\mathbf{${f1.n * f2.d}} \\).</li>
          <li>Multiply denominators: \\( ${f1.d} \\times ${f2.n} = \\mathbf{${f1.d * f2.n}} \\).</li>
          <li>Result before simplification: ${fracHTML(raw.n, raw.d, false)}.</li>
          <li>Divide numerator and denominator by their GCD to get <strong>${fracHTML(result.n, result.d, false)}</strong>.</li>
        </ol>
      `;
    }

    /* ---------- Wiring ---------- */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      aNumEl.value = ''; aDenEl.value = '';
      bNumEl.value = ''; bDenEl.value = '';
      showMixed.checked = true;
      operation = '+';
      opButtons.forEach(b => {
        const active = b.dataset.op === '+';
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

  })();
  
