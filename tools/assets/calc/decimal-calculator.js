'use strict';

/* decimal-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/decimal-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, bindEnterKey, attachCopyButton, parseNum, gcd,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'decimal-calculator';

    const inputA    = document.getElementById('input-a');
    const inputB    = document.getElementById('input-b');
    const precision = document.getElementById('precision');
    const calcBtn   = document.getElementById('calc-btn');
    const resetBtn  = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section   = document.querySelector('section[aria-label="Decimal calculator inputs"]');
    const opButtons = document.querySelectorAll('.dec-op-toggle button');

    let operation = '+';

    attachCopyButton(resultPanel, CALC_NAME);

    opButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        operation = btn.dataset.op;
        opButtons.forEach(b => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
      });
    });

    /* ============ Helpers — all string-safe ============ */

    // Count decimal digits in a numeric string or number.
    function countDecimals(input) {
      const s = String(input).trim();
      const dot = s.indexOf('.');
      if (dot === -1) return 0;
      // Guard against scientific notation like "1e-7"
      if (s.indexOf('e') !== -1 || s.indexOf('E') !== -1) {
        const n = Number(s);
        if (!Number.isFinite(n)) return 0;
        // Fallback: stringify with high precision and count again
        const fixed = n.toFixed(20).replace(/0+$/, '');
        const d2 = fixed.indexOf('.');
        return d2 === -1 ? 0 : fixed.length - d2 - 1;
      }
      return s.length - dot - 1;
    }

    // Pad a numeric string with trailing zeros so it has exactly targetDecimals.
    function padNumber(input, targetDecimals) {
      let s = String(input).trim();
      if (s.indexOf('.') === -1) s += '.';
      const have = countDecimals(s);
      if (have >= targetDecimals) return s;
      return s + '0'.repeat(targetDecimals - have);
    }

    // Trim trailing zeros from a decimal string, but keep at least one digit after the dot.
    // Always coerces input to string — the previous version failed when passed a number.
    function trimZeros(input) {
      const s = String(input);
      if (s.indexOf('.') === -1) return s;
      const trimmed = s.replace(/0+$/, '');
      // If everything after the dot was zeros, drop the dot too
      if (trimmed.endsWith('.')) return trimmed.slice(0, -1);
      return trimmed;
    }

    // Round a number to N decimals and return a fixed-string.
    function roundTo(n, decimals) {
      if (!Number.isFinite(n)) return '0';
      const f = Math.pow(10, decimals);
      const rounded = Math.round((n + Number.EPSILON) * f) / f;
      if (Math.abs(rounded) >= 1e21) return rounded.toExponential(10);
      return rounded.toFixed(decimals);
    }

    // Continued-fraction based approximation to a simple rational.
    function toFraction(value) {
      if (!Number.isFinite(value)) return null;
      const sign = value < 0 ? -1 : 1;
      const x = Math.abs(value);
      if (x === 0) return { n: 0, d: 1 };
      if (Number.isInteger(x)) return { n: sign * x, d: 1 };

      let h1 = 1, h0 = 0, k1 = 0, k0 = 1;
      let b = x;
      const maxIter = 25;
      const tol = 1e-10;
      for (let i = 0; i < maxIter; i++) {
        const a = Math.floor(b);
        const h2 = a * h1 + h0;
        const k2 = a * k1 + k0;
        h0 = h1; h1 = h2;
        k0 = k1; k1 = k2;
        if (Math.abs(x - h1 / k1) < tol) break;
        const frac = b - a;
        if (frac < 1e-12) break;
        b = 1 / frac;
      }
      const g = gcd(Math.abs(h1), Math.abs(k1)) || 1;
      return { n: sign * h1 / g, d: k1 / g };
    }

    function fractionHTML(n, d) {
      return `<span style="display:inline-flex;flex-direction:column;align-items:center;vertical-align:middle;font-family:'JetBrains Mono',monospace;font-weight:600;line-height:1.1;font-size:0.95em;margin:0 0.3em;">
        <span style="border-bottom:2px solid #0b1220;padding:0 0.25em 0.05em 0.25em;">${n}</span>
        <span style="padding:0.05em 0.25em 0 0.25em;">${d}</span>
      </span>`;
    }

    // Build a monospaced alignment diagram: aStr on top, bStr below with op, then a rule, then resStr.
    function alignForDisplay(aStr, bStr, op, resStr) {
      const a = String(aStr);
      const b = String(bStr);
      const r = String(resStr);
      const w = Math.max(a.length, b.length + 2, r.length) + 1;
      const pad = (s) => ' '.repeat(Math.max(0, w - s.length)) + s;
      const opLine = ' '.repeat(Math.max(0, w - b.length - 2)) + op + ' ' + b;
      return [
        pad(a),
        opLine,
        '-'.repeat(w),
        pad(r)
      ].join('\n');
    }

    /* ============ Exact arithmetic on the typed digits (no floating-point error) ============ */
    const PLAIN = /^[+-]?(\d+\.?\d*|\.\d+)$/;
    function toScaled(str) {
      const s = str.replace(/^\+/, '');
      const places = countDecimals(s);
      const digits = s.replace('.', '').replace('-', '');
      return { big: BigInt(digits) * (s[0] === '-' ? -1n : 1n), places: places };
    }
    function fromScaled(big, places) {
      const neg = big < 0n;
      const digits = (neg ? -big : big).toString().padStart(places + 1, '0');
      const out = places ? digits.slice(0, -places) + '.' + digits.slice(-places) : digits;
      return trimZeros((neg ? '-' : '') + out);
    }
    /* Exact answer for + − × as text, or null when it cannot be done this way (division, 1e5 notation). */
    function exactText(aStr, bStr, op) {
      const x = aStr.replace(/,/g, ''), y = bStr.replace(/,/g, '');
      if (op === '÷' || !PLAIN.test(x) || !PLAIN.test(y)) return null;
      const a = toScaled(x), b = toScaled(y);
      if (op === '×') return fromScaled(a.big * b.big, a.places + b.places);
      const places = Math.max(a.places, b.places);
      const A = a.big * 10n ** BigInt(places - a.places), B = b.big * 10n ** BigInt(places - b.places);
      return fromScaled(op === '+' ? A + B : A - B, places);
    }

    /* ============ Input validation ============ */
    function readInputs() {
      clearAllErrors(section);
      const aStr = inputA.value.trim();
      const bStr = inputB.value.trim();
      const a = parseNum(aStr);
      const b = parseNum(bStr);

      let ok = true;
      if (aStr === '' || !Number.isFinite(a)) { showError(inputA, 'Enter a valid decimal number.'); ok = false; }
      if (bStr === '' || !Number.isFinite(b)) { showError(inputB, 'Enter a valid decimal number.'); ok = false; }
      return { ok, aStr, bStr, a, b };
    }

    /* ============ Step builders ============ */
    function buildAddSubSteps(aStr, bStr, a, b, result, isSub) {
      const maxDec = Math.max(countDecimals(aStr), countDecimals(bStr));
      const aPad = padNumber(aStr, maxDec);
      const bPad = padNumber(bStr, maxDec);
      const opSym = isSub ? '−' : '+';
      const resultStr = trimZeros(roundTo(result, Math.max(maxDec, 10)));
      const alignLines = alignForDisplay(aPad, bPad, opSym, resultStr);

      return `
        <ol>
          <li>Count decimal digits: ${countDecimals(aStr)} and ${countDecimals(bStr)}. Pad both to <strong>${maxDec}</strong> decimal place${maxDec === 1 ? '' : 's'} with trailing zeros.</li>
          <li>Padded values: <code>${aPad}</code> ${opSym} <code>${bPad}</code>.</li>
          <li>Align the decimal points and ${isSub ? 'subtract' : 'add'} column by column.</li>
          <li>Place the decimal point in the answer directly below the others.</li>
          <li><strong>Result: ${resultStr}</strong></li>
        </ol>
        <div class="alignment-block">${alignLines}</div>
      `;
    }

    function buildMulSteps(aStr, bStr, a, b, result, aDec, bDec) {
      const aInt = Math.round(a * Math.pow(10, aDec));
      const bInt = Math.round(b * Math.pow(10, bDec));
      const totalDec = aDec + bDec;
      const resultStr = trimZeros(roundTo(result, Math.max(totalDec, 10)));
      return `
        <ol>
          <li>Remove the decimal points: <code>${aInt}</code> × <code>${bInt}</code> = <strong>${aInt * bInt}</strong>.</li>
          <li>Count the total decimal digits in both factors: \\( ${aDec} + ${bDec} = \\mathbf{${totalDec}} \\).</li>
          <li>Place the decimal point <strong>${totalDec}</strong> digit${totalDec === 1 ? '' : 's'} from the right of the product.</li>
          <li><strong>Result: ${resultStr}</strong></li>
        </ol>
      `;
    }

    function buildDivSteps(aStr, bStr, a, b, result, aDec, bDec) {
      const shift = bDec;
      const aShifted = a * Math.pow(10, shift);
      const bShifted = b * Math.pow(10, shift);
      /* Only the divisor has to become a whole number; the first number may keep its decimals. */
      const aShiftedText = trimZeros(aShifted.toFixed(Math.min(20, Math.max(0, aDec - bDec))));
      const bShiftedInt = Math.round(bShifted);
      const resultStr = trimZeros(roundTo(result, 10));

      return `
        <ol>
          <li>${shift === 0 ? 'The divisor is already a whole number, so no decimal point has to move.' : `The divisor has ${bDec} decimal digit${bDec === 1 ? '' : 's'}. Shift the decimal point in both numbers <strong>${shift}</strong> place${shift === 1 ? '' : 's'} to the right.`}</li>
          <li>${shift === 0 ? 'Expression' : 'New expression'}: <code>${aShiftedText}</code> ÷ <code>${bShiftedInt}</code>.</li>
          <li>Divide as whole numbers and put the decimal point in the answer directly above its place in the first number.</li>
          <li><strong>Result: ${resultStr}</strong></li>
        </ol>
      `;
    }

    /* ============ Main calculation ============ */
    function calculate() {
      const { ok, aStr, bStr, a, b } = readInputs();
      if (!ok) { trackEvent(CALC_NAME, 'invalid_input'); return; }

      const aDec = countDecimals(aStr);
      const bDec = countDecimals(bStr);
      const prec = parseInt(precision.value, 10);

      let exact;
      let stepHtml;

      if (operation === '+') {
        exact = a + b;
        stepHtml = buildAddSubSteps(aStr, bStr, a, b, exact, false);
      } else if (operation === '-') {
        exact = a - b;
        stepHtml = buildAddSubSteps(aStr, bStr, a, b, exact, true);
      } else if (operation === '×') {
        exact = a * b;
        stepHtml = buildMulSteps(aStr, bStr, a, b, exact, aDec, bDec);
      } else if (operation === '÷') {
        if (b === 0) {
          showError(inputB, 'Cannot divide by zero.');
          trackEvent(CALC_NAME, 'invalid_input');
          return;
        }
        exact = a / b;
        stepHtml = buildDivSteps(aStr, bStr, a, b, exact, aDec, bDec);
      } else {
        return;
      }

      // Rounded display
      const roundedStr = trimZeros(roundTo(exact, prec));
      // Exact text for + − ×; a division that never ends is shown to about 16 digits
      const exactStr = exactText(aStr, bStr, operation) || trimZeros(String(exact));

      // Fraction approximation
      const frac = toFraction(exact);
      const fracBlock = (frac && Math.abs(exact) < 1e12)
        ? (frac.d === 1 ? String(frac.n) : fractionHTML(frac.n, frac.d))
        : '—';

      // A decimal ends only when its fraction has a bottom number built from 2s and 5s
      const terminates = operation !== '÷' || (!!frac && (() => {
        let d = frac.d;
        while (d % 2 === 0) d /= 2;
        while (d % 5 === 0) d /= 5;
        return d === 1;
      })());

      let html = `
        <div class="result-label">Result (rounded to ${prec} decimal place${prec === 1 ? '' : 's'})</div>
        <div class="dec-result-value">${roundedStr}</div>
        <div class="dec-summary">
          <div class="dec-summary-unit">
            <div class="dec-summary-value">${exactStr}</div>
            <div class="dec-summary-label">${terminates ? 'Exact answer' : 'Answer (does not end)'}</div>
          </div>
          <div class="dec-summary-unit">
            <div class="dec-summary-value">${roundedStr}</div>
            <div class="dec-summary-label">Rounded</div>
          </div>
          <div class="dec-summary-unit">
            <div class="dec-summary-value">${fracBlock}</div>
            <div class="dec-summary-label">As fraction</div>
          </div>
        </div>
        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          ${stepHtml}
        </div>
        <div class="dec-context">
          <p>🔹 Operation: <strong>${aStr}</strong> ${operation} <strong>${bStr}</strong>.</p>
          <p>🔹 ${terminates ? 'Exact decimal value' : 'Decimal value'}: <strong>${exactStr}</strong>.</p>
          <p>🔹 Rounded to <strong>${prec}</strong> decimal place${prec === 1 ? '' : 's'}: <strong>${roundedStr}</strong>.</p>
          ${terminates ? `<p>🔹 This is a terminating decimal and can be written exactly as a fraction.</p>` : `<p>🔹 This decimal never ends, so the fraction is the exact way to write it.</p>`}
        </div>
      `;

      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Wiring ============ */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      inputA.value = '';
      inputB.value = '';
      precision.value = '6';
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


    PasteQuestion.bind((question) => {
      const res = PasteQuestion.arithmetic(question);
      if (res.error) return res;
      PasteQuestion.fill(inputA, res.a); PasteQuestion.fill(inputB, res.b);
      opButtons.forEach(b => { if (b.dataset.op === res.op) b.click(); });
      return { message: 'Read as ' + res.a + ' ' + res.op + ' ' + res.b + '.' };
    }, calculate);
  })();
  
