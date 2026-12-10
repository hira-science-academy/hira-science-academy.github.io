/* square-root-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'square-root-calculator';

    const radicandEl = document.getElementById('radicand');
    const rootIdxEl  = document.getElementById('rootindex');
    const calcBtn    = document.getElementById('calc-btn');
    const resetBtn   = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section    = document.querySelector('section[aria-label="Square root calculator inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    /* ============ HTML/LaTeX-style rendering helpers ============ */

    // Render a radical: n-th root of radicandHTML
    function radicalHTML(radicandHTML, rootIndex) {
      const idx = (rootIndex && rootIndex !== 2)
        ? `<span class="r-index">${rootIndex}</span>`
        : '';
      return `<span class="latex-radical">${idx}<span class="r-sign">√</span><span class="r-body">${radicandHTML}</span></span>`;
    }

    // Render a fraction: num / den
    function fracHTML(numHTML, denHTML, big) {
      const cls = 'latex-frac' + (big ? ' big' : '');
      return `<span class="${cls}"><span class="f-num">${numHTML}</span><span class="f-den">${denHTML}</span></span>`;
    }

    // Superscript
    function supHTML(baseHTML, expHTML) {
      return `${baseHTML}<span class="latex-sup">${expHTML}</span>`;
    }

    // ================================================================

    /* ---------- Prime factorisation ---------- */
    function primeFactorise(n) {
      const factors = {};
      if (n < 2) return factors;
      let x = n;
      let d = 2;
      while (d * d <= x) {
        while (x % d === 0) {
          factors[d] = (factors[d] || 0) + 1;
          x /= d;
        }
        d += (d === 2) ? 1 : 2;
      }
      if (x > 1) factors[x] = (factors[x] || 0) + 1;
      return factors;
    }

    function factorStringFromMap(factors) {
      const primes = Object.keys(factors).map(Number).sort((a, b) => a - b);
      if (primes.length === 0) return '1';
      return primes.map(p => {
        const e = factors[p];
        return e === 1 ? String(p) : `${p}^${e}`;
      }).join(' × ');
    }

    /* ---------- Simplify a radical n√x, return {outside, inside} ---------- */
    function simplifyRadical(n, x) {
      // Only for positive integer x
      if (x <= 0 || !Number.isInteger(x)) return { outside: 1, inside: x };
      const factors = primeFactorise(x);
      let outside = 1;
      let inside = 1;
      Object.keys(factors).map(Number).forEach(p => {
        const exp = factors[p];
        const outCount = Math.floor(exp / n);
        const remCount = exp % n;
        outside *= Math.pow(p, outCount);
        inside *= Math.pow(p, remCount);
      });
      return { outside, inside };
    }

    /* ---------- Formatting ---------- */
    function fmtInt(n) {
      return Number.isInteger(n) ? n.toLocaleString('en-US') : String(n);
    }

    function fmtDecimal(x, maxDecimals) {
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

    /* ---------- Main ---------- */
    function calculate() {
      clearAllErrors(section);

      const radStr = radicandEl.value.trim();
      const idxStr = rootIdxEl.value.trim();

      if (radStr === '') {
        showError(radicandEl, 'Enter a number.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      if (idxStr === '') {
        showError(rootIdxEl, 'Enter a root index (2 for square root).');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const x = parseNum(radStr);
      if (!Number.isFinite(x)) {
        showError(radicandEl, 'Enter a valid number.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const nRaw = parseNum(idxStr);
      if (!Number.isInteger(nRaw) || nRaw < 2 || nRaw > 10) {
        showError(rootIdxEl, 'Root index must be a whole number from 2 to 10.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      const n = nRaw;

      // Even root of negative
      if (x < 0 && n % 2 === 0) {
        showError(radicandEl, `An even root (index ${n}) of a negative number has no real solution.`);
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      // Compute the root
      const sign = x < 0 ? -1 : 1;
      const absX = Math.abs(x);
      const rootValue = sign * Math.pow(absX, 1 / n);

      // Perfect power?
      const isPerfect = Number.isInteger(x) && absX > 0
                       ? Math.pow(Math.round(Math.pow(absX, 1 / n)), n) === absX
                       : false;

      /* ---------- Build HTML result ---------- */

      // Big radical display of the input
      const bigRadicalHTML = `
        <span class="latex-radical big-radical">
          ${n !== 2 ? `<span class="r-index">${n}</span>` : ''}
          <span class="r-sign">√</span>
          <span class="r-body">${fmtInt(x)}</span>
        </span>
      `;

      // Display value: exact integer if perfect, else simplified radical (if possible), else decimal
      let displayValueHTML;
      let decimalNote = '';

      if (Number.isInteger(x) && isPerfect) {
        // Exact integer
        displayValueHTML = `<span style="font-weight:800;">${fmtInt(rootValue)}</span>`;
      } else if (Number.isInteger(x) && x > 0) {
        // Try to simplify radical
        const { outside, inside } = simplifyRadical(n, x);
        if (outside > 1) {
          // Mixed: outside × n√inside
          displayValueHTML = `
            <span style="display:inline-flex;align-items:center;gap:0.35em;">
              <span style="font-weight:800;">${outside}</span>
              ${radicalHTML(fmtInt(inside), n)}
            </span>
          `;
          decimalNote = `Decimal ≈ ${fmtDecimal(rootValue)}`;
        } else {
          // Fully simplified — inside === x
          displayValueHTML = radicalHTML(fmtInt(x), n);
          decimalNote = `Decimal ≈ ${fmtDecimal(rootValue)}`;
        }
      } else if (x < 0 && n % 2 === 1) {
        // Negative odd root
        displayValueHTML = `<span style="font-weight:800;">${fmtDecimal(rootValue)}</span>`;
      } else {
        // Non-integer radicand
        displayValueHTML = `<span style="font-weight:800;">${fmtDecimal(rootValue)}</span>`;
      }

      /* ---------- Steps ---------- */
      let stepsHtml;
      if (Number.isInteger(x) && x > 0) {
        const factors = primeFactorise(x);
        const factorStr = factorStringFromMap(factors);
        const { outside, inside } = simplifyRadical(n, x);

        let stepList = `
          <li>Prime factorisation of ${fmtInt(x)}: <strong>${factorStr}</strong>.</li>
        `;

        if (isPerfect) {
          stepList += `
            <li>Every prime appears a multiple of ${n} times → ${fmtInt(x)} is a perfect ${n === 2 ? 'square' : n === 3 ? 'cube' : n + '-th power'}.</li>
            <li>Take one factor from each group of ${n}: ${fmtInt(rootValue)}.</li>
            <li><strong>Result: ${n !== 2 ? `<sup>${n}</sup>` : ''}√${fmtInt(x)} = ${fmtInt(rootValue)}</strong></li>
          `;
        } else if (outside > 1) {
          stepList += `
            <li>Group primes in sets of ${n}. Each complete group can be pulled out of the radical.</li>
            <li>Pulled out: <strong>${outside}</strong>. Left inside: <strong>${inside}</strong>.</li>
            <li><strong>Result: ${n !== 2 ? `<sup>${n}</sup>` : ''}√${fmtInt(x)} = ${outside}${n !== 2 ? `<sup>${n}</sup>` : ''}√${inside} ≈ ${fmtDecimal(rootValue)}</strong></li>
          `;
        } else {
          stepList += `
            <li>No prime appears ${n} or more times → the radical cannot be simplified further.</li>
            <li><strong>Result: ${n !== 2 ? `<sup>${n}</sup>` : ''}√${fmtInt(x)} ≈ ${fmtDecimal(rootValue)}</strong></li>
          `;
        }

        stepsHtml = `<ol>${stepList}</ol>`;
      } else if (x < 0 && n % 2 === 1) {
        stepsHtml = `
          <ol>
            <li>The root index ${n} is odd, so the ${n}-th root of a negative number is defined.</li>
            <li>Compute the ${n}-th root of |x| = ${fmtInt(Math.abs(x))}: result ≈ ${fmtDecimal(Math.pow(Math.abs(x), 1 / n))}.</li>
            <li>Apply the sign: an odd root preserves the negative sign.</li>
            <li><strong>Result: ${n !== 2 ? `<sup>${n}</sup>` : ''}√(${fmtInt(x)}) = ${fmtDecimal(rootValue)}</strong></li>
          </ol>
        `;
      } else {
        stepsHtml = `
          <ol>
            <li>Radicand ${fmtInt(x)} is not a positive integer, so prime factorisation does not apply.</li>
            <li>Evaluate numerically: ${fmtInt(x)}<sup>1/${n}</sup>.</li>
            <li><strong>Result: ${fmtDecimal(rootValue)}</strong></li>
          </ol>
        `;
      }

      /* ---------- Summary cards ---------- */
      const radicalFormStr = (Number.isInteger(x) && x > 0 && !isPerfect && outsideFromSimplify(n, x) > 1)
        ? (() => {
            const { outside, inside } = simplifyRadical(n, x);
            return `${outside}${n !== 2 ? `<sup>${n}</sup>` : ''}√${inside}`;
          })()
        : (isPerfect ? fmtInt(rootValue) : '—');

      const squaredBack = Number.isFinite(rootValue)
        ? fmtDecimal(Math.pow(rootValue, n), 6)
        : '—';

      const html = `
        <div class="result-label">${n === 2 ? 'Square Root' : n === 3 ? 'Cube Root' : n + '-th Root'}</div>
        <div class="sqrt-result-value">
          ${bigRadicalHTML}
          <span style="font-weight:400;font-size:1.25rem;color:#64748b;">=</span>
          ${displayValueHTML}
        </div>
        ${decimalNote ? `<p style="font-size:0.8125rem;color:#64748b;margin-top:0.35rem;font-family:'JetBrains Mono',monospace;">${decimalNote}</p>` : ''}

        <div class="sqrt-summary">
          <div class="sqrt-summary-unit">
            <div class="sqrt-summary-value">${fmtInt(x)}</div>
            <div class="sqrt-summary-label">Radicand</div>
          </div>
          <div class="sqrt-summary-unit">
            <div class="sqrt-summary-value">${n}</div>
            <div class="sqrt-summary-label">Root index</div>
          </div>
          <div class="sqrt-summary-unit">
            <div class="sqrt-summary-value">${fmtDecimal(rootValue, 10)}</div>
            <div class="sqrt-summary-label">Decimal value</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          ${stepsHtml}
        </div>

        <div class="sqrt-context">
          <p>🔹 Expression: ${bigRadicalHTML}.</p>
          <p>🔹 Decimal value: <strong>${fmtDecimal(rootValue, 10)}</strong>.</p>
          <p>🔹 Verification: raise the result back to the power ${n}: (${fmtDecimal(rootValue, 6)})<sup>${n}</sup> ≈ <strong>${squaredBack}</strong>. ${Math.abs(Math.pow(rootValue, n) - x) < 1e-9 ? '✓ Matches the radicand.' : '(approximation due to floating point)'}</p>
          ${isPerfect ? `<p>🔹 ${fmtInt(x)} is a perfect ${n === 2 ? 'square' : n === 3 ? 'cube' : n + '-th power'}, so the root is exact.</p>` : ''}
          ${(Number.isInteger(x) && x > 0 && !isPerfect && outsideFromSimplify(n, x) > 1) ? `<p>🔹 The radical simplifies: ${n !== 2 ? `<sup>${n}</sup>` : ''}√${fmtInt(x)} = ${radicalFormStr}.</p>` : ''}
        </div>
      `;

      resultPanel.innerHTML = html;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    function outsideFromSimplify(n, x) {
      const r = simplifyRadical(n, x);
      return r.outside;
    }

    /* ---------- Wiring ---------- */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      radicandEl.value = '';
      rootIdxEl.value = '2';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

  })();
