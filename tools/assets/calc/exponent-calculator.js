'use strict';

/* exponent-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/exponent-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'exponent-calculator';

    const baseEl     = document.getElementById('base');
    const exponentEl = document.getElementById('exponent');
    const calcBtn    = document.getElementById('calc-btn');
    const resetBtn   = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section    = document.querySelector('section[aria-label="Exponent calculator inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    /* ---------- GCD for simplifying the fractional exponent ---------- */
    function gcd(a, b) {
      a = Math.abs(a); b = Math.abs(b);
      while (b) { const t = b; b = a % b; a = t; }
      return a;
    }

    /* ---------- Try to express a decimal as a simple fraction m/n ---------- */
    function decimalToFraction(x) {
      // Returns {n, d} such that n/d ≈ x with small integers, or null if not applicable.
      if (!Number.isFinite(x)) return null;
      if (Number.isInteger(x)) return { n: x, d: 1 };
      // Continued fraction expansion
      const sign = x < 0 ? -1 : 1;
      let v = Math.abs(x);
      let h1 = 1, h0 = 0, k1 = 0, k0 = 1;
      let b = v;
      const tol = 1e-9;
      for (let i = 0; i < 20; i++) {
        const a = Math.floor(b);
        const h2 = a * h1 + h0;
        const k2 = a * k1 + k0;
        h0 = h1; h1 = h2;
        k0 = k1; k1 = k2;
        if (Math.abs(v - h1 / k1) < tol) break;
        const frac = b - a;
        if (frac < 1e-12) break;
        b = 1 / frac;
      }
      if (k1 === 0) return null;
      const g = gcd(h1, k1) || 1;
      return { n: sign * h1 / g, d: k1 / g };
    }

    /* ---------- Format a number for display ---------- */
    function fmtNumber(x, maxDecimals) {
      if (maxDecimals === undefined) maxDecimals = 10;
      if (!Number.isFinite(x)) return '—';
      if (Number.isInteger(x)) {
        if (Math.abs(x) < 1e15) return x.toLocaleString('en-US');
        return x.toExponential(6);
      }
      const abs = Math.abs(x);
      if (abs < 1e-6 || abs >= 1e12) return x.toExponential(6);
      let s = x.toFixed(maxDecimals);
      s = s.replace(/0+$/, '');
      if (s.endsWith('.')) s = s.slice(0, -1);
      return s;
    }

    /* Real power. JavaScript gives NaN for (-8)^(1/3), so an odd root of a negative base is taken from its size. */
    function realPower(a, n) {
      if (a < 0 && !Number.isInteger(n)) {
        const f = decimalToFraction(n);
        if (f && f.d % 2 === 1) return (f.n % 2 === 0 ? 1 : -1) * Math.pow(-a, n);
      }
      return Math.pow(a, n);
    }

    /* ---------- Main ---------- */
    function calculate() {
      clearAllErrors(section);

      const baseStr = baseEl.value.trim();
      const expStr  = exponentEl.value.trim();

      if (baseStr === '') {
        showError(baseEl, 'Enter a base value.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      if (expStr === '') {
        showError(exponentEl, 'Enter an exponent.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const a = FractionInput.parse(baseStr);
      const n = FractionInput.parse(expStr);

      if (!Number.isFinite(a)) {
        showError(baseEl, 'Enter a number or a fraction such as 1/2.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      if (!Number.isFinite(n)) {
        showError(exponentEl, 'Enter a number or a fraction such as 2/3.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      /* -------- Case analysis and validation -------- */

      // 0^0 is indeterminate
      if (a === 0 && n === 0) {
        showError(exponentEl, '0^0 is indeterminate — it has no defined value.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      // 0^negative is division by zero
      if (a === 0 && n < 0) {
        showError(baseEl, '0 cannot be raised to a negative power (would divide by zero).');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      // Negative base raised to a fractional exponent
      if (a < 0 && !Number.isInteger(n)) {
        // Attempt to see if the exponent simplifies to a fraction with odd denominator
        const frac = decimalToFraction(n);
        if (!frac || frac.d % 2 === 0) {
          showError(baseEl, 'A negative base can only be raised to a fractional power when the exponent reduces to an odd-denominator fraction (like 1/3 or 2/3).');
          trackEvent(CALC_NAME, 'invalid_input');
          return;
        }
      }

      // Compute the result
      let result = realPower(a, n);
      if (!Number.isInteger(n)) {
        /* 8^(2/3) is 4, not 3.9999999999999996 */
        const near = Math.round(result);
        if (near !== 0 && Math.abs(result - near) < 1e-12 * Math.abs(near) * 100) result = near;
      }

      if (!Number.isFinite(result)) {
        showError(exponentEl, 'The result is too large to represent (overflow). Try a smaller exponent.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      /* -------- Build the steps -------- */
      const stepsHtml = buildSteps(a, n, result);
      const frac = decimalToFraction(n);

      /* -------- Context lines -------- */
      const contextLines = [];
      /* Show a fraction as it was typed: 1/3, not 0.3333333333 */
      const typed = expStr.includes('/') && !Number.isInteger(n) ? decimalToFraction(n) : null;
      const nText = typed && typed.d <= 1000 ? `${typed.n}/${typed.d}` : fmtNumber(n);
      contextLines.push(`🔹 Expression: <strong>${fmtNumber(a)}</strong> raised to the power <strong>${nText}</strong>.`);
      contextLines.push(`🔹 Result: <strong>${fmtNumber(result)}</strong>.`);

      if (n === 0) {
        contextLines.push(`🔹 Any non-zero base to the power 0 equals <strong>1</strong>. This follows from the quotient law a^n ÷ a^n = a^0.`);
      } else if (n === 1) {
        contextLines.push(`🔹 Any base to the power 1 equals the base itself.`);
      } else if (n < 0) {
        contextLines.push(`🔹 A negative exponent means the reciprocal of the positive power: a^(−n) = 1 / a^n.`);
      } else if (!Number.isInteger(n) && frac && frac.d === 2) {
        contextLines.push(`🔹 The exponent is ${frac.n}/2: the bottom number 2 means a square root.`);
      } else if (!Number.isInteger(n) && frac && frac.d === 3) {
        contextLines.push(`🔹 The exponent is ${frac.n}/3: the bottom number 3 means a cube root.`);
      }

      if (a < 0) {
        contextLines.push(`🔹 The base is negative. ${Number.isInteger(n) ? (n % 2 === 0 ? 'Even exponent → positive result.' : 'Odd exponent → negative result.') : 'The fractional exponent reduces to an odd denominator, so the real root exists.'}`);
      }

      const reciprocalLine = (Number.isFinite(result) && result !== 0)
        ? `<p>🔹 Reciprocal 1 / (a^n): <strong>${fmtNumber(1 / result)}</strong>.</p>`
        : '';

      const html = `
        <div class="result-label">Result</div>
        <div class="exp-result-value">${a < 0 ? `(${fmtNumber(a)})` : fmtNumber(a)} ^ ${nText.includes('/') ? `(${nText})` : nText} = ${fmtNumber(result)}</div>

        <div class="exp-summary">
          <div class="exp-summary-unit">
            <div class="exp-summary-value">${fmtNumber(a)}</div>
            <div class="exp-summary-label">Base</div>
          </div>
          <div class="exp-summary-unit">
            <div class="exp-summary-value">${nText}</div>
            <div class="exp-summary-label">Exponent</div>
          </div>
          <div class="exp-summary-unit">
            <div class="exp-summary-value">${fmtNumber(result)}</div>
            <div class="exp-summary-label">Result</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          ${stepsHtml}
        </div>

        <div class="exp-context">
          ${contextLines.map(l => `<p>${l}</p>`).join('')}
          ${reciprocalLine}
        </div>
      `;

      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ---------- Step generation ---------- */
    function buildSteps(a, n, result) {
      // Zero exponent
      if (n === 0) {
        return `
          <ol>
            <li>By the quotient law of exponents, a^n ÷ a^n = a^(n−n) = a^0.</li>
            <li>Any non-zero quantity divided by itself is 1.</li>
            <li>\\( \\text{Therefore} ${fmtNumber(a)}^{0} = \\mathbf{1} \\).</li>
          </ol>
        `;
      }

      // Positive integer exponent — show repeated multiplication (compact if large)
      if (Number.isInteger(n) && n > 0) {
        if (n <= 10) {
          const factors = Array(Math.abs(n)).fill(fmtNumber(a)).join(' × ');
          return `
            <ol>
              <li>Definition of a positive integer exponent: multiply the base by itself n times.</li>
              <li>\\( ${fmtNumber(a)}^{${n}} = ${factors} \\).</li>
              <li>Multiply sequentially to get <strong>${fmtNumber(result)}</strong>.</li>
            </ol>
          `;
        } else {
          // Show grouping hint without writing out all factors
          return `
            <ol>
              <li>Definition: ${fmtNumber(a)}^${n} means multiplying ${fmtNumber(a)} by itself ${n} times.</li>
              <li>Use the power law to reduce the work: \\( ${fmtNumber(a)}^{${n}} = \\left(${fmtNumber(a)}^{${Math.floor(n / 2)}}\\right)^{2} \\times ${fmtNumber(a)}^{${n % 2}} \\).</li>
              <li>Compute iteratively: \\( \\text{result} = \\mathbf{${fmtNumber(result)}} \\).</li>
            </ol>
          `;
        }
      }

      // Negative integer exponent
      if (Number.isInteger(n) && n < 0) {
        const posExp = -n;
        const posResult = Math.pow(a, posExp);
        return `
          <ol>
            <li>Negative exponent rule: \\( a^{\\left(- n\\right)} = \\dfrac{1}{a^{n}} \\).</li>
            <li>So ${fmtNumber(a)}^(${n}) = 1 / ${fmtNumber(a)}^${posExp}.</li>
            <li>Compute the denominator: \\( ${fmtNumber(a)}^{${posExp}} = \\mathbf{${fmtNumber(posResult)}} \\).</li>
            <li>Take the reciprocal: \\( \\dfrac{1}{${fmtNumber(posResult)}} = \\mathbf{${fmtNumber(result)}} \\).</li>
          </ol>
        `;
      }

      // Fractional exponent
      const frac = decimalToFraction(n);
      if (frac && frac.d !== 1) {
        const { n: mn, d: dd } = frac;

        // If numerator is 1, it's a pure root
        if (Math.abs(mn) === 1) {
          const rootStr = dd === 2 ? 'square root' : dd === 3 ? 'cube root' : `${dd}-th root`;
          return `
            <ol>
              <li>The exponent is ${mn}/${dd}.</li>
              <li>a^(1/${dd}) means the ${rootStr} of a.${mn < 0 ? ' The minus sign means 1 divided by that root.' : ''}</li>
              <li>The ${rootStr} of ${fmtNumber(a)} is ${fmtNumber(realPower(a, 1 / dd))}.</li>
              <li>Result: <strong>${fmtNumber(result)}</strong>.</li>
            </ol>
          `;
        }
        return `
          <ol>
            <li>The exponent is ${mn}/${dd}.</li>
            <li>Split: \\( a^{\\left(\\dfrac{${mn}}{${dd}}\\right)} = \\left(a^{\\left(\\dfrac{1}{${dd}}\\right)}\\right)^{${mn}} \\).</li>
            <li>First compute the ${dd}-th root of ${fmtNumber(a)}: ${fmtNumber(realPower(a, 1 / dd))}.</li>
            <li>Then raise to the power ${mn}: <strong>${fmtNumber(result)}</strong>.</li>
          </ol>
        `;
      }

      // Non-integer, non-simple fraction
      return `
        <ol>
          <li>Exponent ${fmtNumber(n)} is not a simple fraction.</li>
          <li>The expression is evaluated numerically as ${fmtNumber(a)}^${fmtNumber(n)}.</li>
          <li>Result: <strong>${fmtNumber(result)}</strong>.</li>
        </ol>
      `;
    }

    /* ---------- Wiring ---------- */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      baseEl.value = '';
      exponentEl.value = '';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

  })();
  
