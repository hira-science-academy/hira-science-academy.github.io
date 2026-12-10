/* proportion-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum, gcd,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'proportion-calculator';

    const aEl = document.getElementById('p-a');
    const bEl = document.getElementById('p-b');
    const cEl = document.getElementById('p-c');
    const xEl = document.getElementById('p-x');
    const calcBtn  = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.querySelector('section[aria-label="Proportion calculator inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    /* ---------- Read raw strings and identify the blank ---------- */
    function readAll() {
      // Returns { a, b, c, x, aRaw, bRaw, cRaw, xRaw, blank: 'a'|'b'|'c'|'x'|null, filledCount }
      const aRaw = aEl.value.trim();
      const bRaw = bEl.value.trim();
      const cRaw = cEl.value.trim();
      const xRaw = xEl.value.trim();
      const blanks = [aRaw, bRaw, cRaw, xRaw].filter(v => v === '').length;
      let blank = null;
      if (aRaw === '') blank = 'a';
      else if (bRaw === '') blank = 'b';
      else if (cRaw === '') blank = 'c';
      else if (xRaw === '') blank = 'x';

      return {
        aRaw, bRaw, cRaw, xRaw,
        a: parseNum(aRaw),
        b: parseNum(bRaw),
        c: parseNum(cRaw),
        x: parseNum(xRaw),
        blank,
        blanks,
        filledCount: 4 - blanks
      };
    }

    function fmtNumber(n) {
      if (!Number.isFinite(n)) return '—';
      if (Number.isInteger(n)) return String(n);
      let s = n.toFixed(6).replace(/0+$/, '');
      if (s.endsWith('.')) s = s.slice(0, -1);
      return s;
    }

    function ratioDecimal(n, d) {
      if (d === 0) return NaN;
      return n / d;
    }

    function simplifyRatio(n, d) {
      if (d === 0) return null;
      if (n === 0) return { n: 0, d: 1 };
      const g = gcd(Math.abs(n), Math.abs(d)) || 1;
      let sn = n / g, sd = d / g;
      if (sd < 0) { sn = -sn; sd = -sd; }
      return { n: sn, d: sd };
    }

    /* ---------- Main ---------- */
    function calculate() {
      clearAllErrors(section);
      const r = readAll();

      /* Case 0 — all four blank */
      if (r.blanks === 4) {
        showError(aEl, 'Fill in three of the four values.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      /* Case 1 — all four filled: verify */
      if (r.blanks === 0) {
        verifyProportion(r);
        return;
      }

      /* Case 2 — more than one blank */
      if (r.blanks > 1) {
        // Point to the first blank
        const firstBlankEl = r.blank === 'a' ? aEl
                           : r.blank === 'b' ? bEl
                           : r.blank === 'c' ? cEl
                           : xEl;
        showError(firstBlankEl, 'Leave only one field blank.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      /* Case 3 — exactly one blank: solve */
      // Identify which fields are numbers
      const present = {
        a: r.blank === 'a' ? null : r.a,
        b: r.blank === 'b' ? null : r.b,
        c: r.blank === 'c' ? null : r.c,
        x: r.blank === 'x' ? null : r.x
      };

      // Validate non-blank fields are numeric
      let invalid = false;
      if (present.a !== null && !Number.isFinite(present.a)) { showError(aEl, 'Enter a valid number.'); invalid = true; }
      if (present.b !== null && !Number.isFinite(present.b)) { showError(bEl, 'Enter a valid number.'); invalid = true; }
      if (present.c !== null && !Number.isFinite(present.c)) { showError(cEl, 'Enter a valid number.'); invalid = true; }
      if (present.x !== null && !Number.isFinite(present.x)) { showError(xEl, 'Enter a valid number.'); invalid = true; }
      if (invalid) { trackEvent(CALC_NAME, 'invalid_input'); return; }

      let solvedValue;
      let solvedName = r.blank;

      try {
        if (r.blank === 'x') {
          // a : b = c : x -> x = (b*c) / a
          if (present.a === 0) throw new Error('The value of "a" cannot be zero when solving for x.');
          if (present.b === 0 && present.c === 0) throw new Error('The proportion is degenerate with b = c = 0.');
          solvedValue = (present.b * present.c) / present.a;
        } else if (r.blank === 'a') {
          // a : b = c : x -> a = (b*c) / x
          if (present.x === 0) throw new Error('The value of "x" cannot be zero when solving for a.');
          solvedValue = (present.b * present.c) / present.x;
        } else if (r.blank === 'b') {
          // a : b = c : x -> b = (a*x) / c
          if (present.c === 0) throw new Error('The value of "c" cannot be zero when solving for b.');
          solvedValue = (present.a * present.x) / present.c;
        } else if (r.blank === 'c') {
          // a : b = c : x -> c = (a*x) / b
          if (present.b === 0) throw new Error('The value of "b" cannot be zero when solving for c.');
          solvedValue = (present.a * present.x) / present.b;
        }
      } catch (err) {
        const el = r.blank === 'x' ? aEl
                 : r.blank === 'a' ? xEl
                 : r.blank === 'b' ? cEl
                 : bEl;
        showError(el, String(err.message || err));
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      if (!Number.isFinite(solvedValue)) {
        showError(xEl, 'The calculation did not produce a finite number.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      // Fill in the solved value into the "present" object for display & checking
      present[solvedName] = solvedValue;

      // Build display strings
      const aDisp = fmtNumber(present.a);
      const bDisp = fmtNumber(present.b);
      const cDisp = fmtNumber(present.c);
      const xDisp = fmtNumber(present.x);

      // Simplify both ratios for the check
      const simp1 = simplifyRatio(present.a, present.b);
      const simp2 = simplifyRatio(present.c, present.x);
      const dec1 = ratioDecimal(present.a, present.b);
      const dec2 = ratioDecimal(present.c, present.x);
      const checkPass = Number.isFinite(dec1) && Number.isFinite(dec2) && Math.abs(dec1 - dec2) < 1e-9;

      // Human-readable cross-multiplication steps depend on which was unknown
      const stepList = buildSteps(r.blank, present);

      const html = `
        <div class="result-label">Solved Value</div>
        <div class="prop-result-value">${solvedName} = ${fmtNumber(solvedValue)}</div>

        <div class="prop-summary">
          <div class="prop-summary-unit">
            <div class="prop-summary-value">${aDisp} : ${bDisp}</div>
            <div class="prop-summary-label">First ratio</div>
          </div>
          <div class="prop-summary-unit">
            <div class="prop-summary-value">${cDisp} : ${xDisp}</div>
            <div class="prop-summary-label">Second ratio</div>
          </div>
          <div class="prop-summary-unit">
            <div class="prop-summary-value">${fmtNumber(dec1)}</div>
            <div class="prop-summary-label">Decimal 1</div>
          </div>
          <div class="prop-summary-unit">
            <div class="prop-summary-value">${fmtNumber(dec2)}</div>
            <div class="prop-summary-label">Decimal 2</div>
          </div>
          <div class="prop-summary-unit">
            <div class="prop-summary-value">${simp1 ? simp1.n + ' : ' + simp1.d : '—'}</div>
            <div class="prop-summary-label">Ratio 1 simplified</div>
          </div>
          <div class="prop-summary-unit">
            <div class="prop-summary-value">${simp2 ? simp2.n + ' : ' + simp2.d : '—'}</div>
            <div class="prop-summary-label">Ratio 2 simplified</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          ${stepList}
        </div>

        <div class="prop-context">
          <p>🔹 Final proportion: <strong>${aDisp} : ${bDisp} = ${cDisp} : ${xDisp}</strong>.</p>
          <p>🔹 Cross-check: ${aDisp} × ${xDisp} = <strong>${fmtNumber(present.a * present.x)}</strong>; ${bDisp} × ${cDisp} = <strong>${fmtNumber(present.b * present.c)}</strong>. ${checkPass ? '✓ They match — the proportion holds.' : '⚠ They do not match — check your inputs.'}</p>
          <p>🔹 ${checkPass ? 'Both ratios simplify to the same lowest-terms form.' : 'The two ratios are not equivalent.'}</p>
        </div>
      `;

      resultPanel.innerHTML = html;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ---------- Verify mode (all four filled) ---------- */
    function verifyProportion(r) {
      if (!Number.isFinite(r.a) || !Number.isFinite(r.b) ||
          !Number.isFinite(r.c) || !Number.isFinite(r.x)) {
        showError(aEl, 'All four fields must be valid numbers to verify.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      if (r.b === 0) { showError(bEl, 'The value of "b" cannot be zero.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (r.x === 0) { showError(xEl, 'The value of "x" cannot be zero.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const crossL = r.a * r.x;
      const crossR = r.b * r.c;
      const dec1 = r.a / r.b;
      const dec2 = r.c / r.x;
      const match = Math.abs(crossL - crossR) < 1e-9;

      const simp1 = simplifyRatio(r.a, r.b);
      const simp2 = simplifyRatio(r.c, r.x);

      const html = `
        <div class="result-label">Proportion Check</div>
        <div class="prop-result-value" style="color:${match ? '#10b981' : '#ef4444'};">
          ${match ? '✓ The proportion holds' : '✗ The proportion does not hold'}
        </div>

        <div class="prop-summary">
          <div class="prop-summary-unit">
            <div class="prop-summary-value">${fmtNumber(r.a)} × ${fmtNumber(r.x)}</div>
            <div class="prop-summary-label">Outer product</div>
          </div>
          <div class="prop-summary-unit">
            <div class="prop-summary-value">${fmtNumber(r.b)} × ${fmtNumber(r.c)}</div>
            <div class="prop-summary-label">Inner product</div>
          </div>
          <div class="prop-summary-unit">
            <div class="prop-summary-value">${fmtNumber(crossL)}</div>
            <div class="prop-summary-label">= Left</div>
          </div>
          <div class="prop-summary-unit">
            <div class="prop-summary-value">${fmtNumber(crossR)}</div>
            <div class="prop-summary-label">= Right</div>
          </div>
          <div class="prop-summary-unit">
            <div class="prop-summary-value">${fmtNumber(dec1)}</div>
            <div class="prop-summary-label">a ÷ b</div>
          </div>
          <div class="prop-summary-unit">
            <div class="prop-summary-value">${fmtNumber(dec2)}</div>
            <div class="prop-summary-label">c ÷ x</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step verification</div>
          <ol>
            <li>Proportion: ${fmtNumber(r.a)} : ${fmtNumber(r.b)} = ${fmtNumber(r.c)} : ${fmtNumber(r.x)}.</li>
            <li>Outer product: ${fmtNumber(r.a)} × ${fmtNumber(r.x)} = <strong>${fmtNumber(crossL)}</strong>.</li>
            <li>Inner product: ${fmtNumber(r.b)} × ${fmtNumber(r.c)} = <strong>${fmtNumber(crossR)}</strong>.</li>
            <li>${match ? 'The two products are equal.' : 'The two products are not equal.'}</li>
            <li><strong>${match ? 'The proportion is valid.' : 'The proportion is not valid.'}</strong></li>
          </ol>
        </div>

        <div class="prop-context">
          <p>🔹 Ratio 1 simplified: <strong>${simp1 ? simp1.n + ' : ' + simp1.d : '—'}</strong>.</p>
          <p>🔹 Ratio 2 simplified: <strong>${simp2 ? simp2.n + ' : ' + simp2.d : '—'}</strong>.</p>
          <p>🔹 Decimal values: ${fmtNumber(dec1)} and ${fmtNumber(dec2)}. ${Math.abs(dec1 - dec2) < 1e-9 ? 'They match.' : 'They differ.'}</p>
        </div>
      `;

      resultPanel.innerHTML = html;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ---------- Steps builder for the solve case ---------- */
    function buildSteps(unknown, p) {
      const a = fmtNumber(p.a), b = fmtNumber(p.b), c = fmtNumber(p.c), x = fmtNumber(p.x);

      if (unknown === 'x') {
        return `
          <ol>
            <li>Proportion: a : b = c : x, with a = ${a}, b = ${b}, c = ${c}.</li>
            <li>Cross-multiply: ${a} × x = ${b} × ${c}.</li>
            <li>Simplify the right side: ${a}x = ${fmtNumber(p.b * p.c)}.</li>
            <li>Divide both sides by ${a}: x = ${fmtNumber(p.b * p.c)} ÷ ${a}.</li>
            <li><strong>x = ${x}</strong></li>
          </ol>
        `;
      }
      if (unknown === 'a') {
        return `
          <ol>
            <li>Proportion: a : b = c : x, with b = ${b}, c = ${c}, x = ${x}.</li>
            <li>Cross-multiply: a × ${x} = ${b} × ${c}.</li>
            <li>Simplify the right side: ${x}a = ${fmtNumber(p.b * p.c)}.</li>
            <li>Divide both sides by ${x}: a = ${fmtNumber(p.b * p.c)} ÷ ${x}.</li>
            <li><strong>a = ${a}</strong></li>
          </ol>
        `;
      }
      if (unknown === 'b') {
        return `
          <ol>
            <li>Proportion: a : b = c : x, with a = ${a}, c = ${c}, x = ${x}.</li>
            <li>Cross-multiply: ${a} × ${x} = b × ${c}.</li>
            <li>Simplify the left side: ${fmtNumber(p.a * p.x)} = ${c}b.</li>
            <li>Divide both sides by ${c}: b = ${fmtNumber(p.a * p.x)} ÷ ${c}.</li>
            <li><strong>b = ${b}</strong></li>
          </ol>
        `;
      }
      // unknown === 'c'
      return `
        <ol>
          <li>Proportion: a : b = c : x, with a = ${a}, b = ${b}, x = ${x}.</li>
          <li>Cross-multiply: ${a} × ${x} = ${b} × c.</li>
          <li>Simplify the left side: ${fmtNumber(p.a * p.x)} = ${b}c.</li>
          <li>Divide both sides by ${b}: c = ${fmtNumber(p.a * p.x)} ÷ ${b}.</li>
          <li><strong>c = ${c}</strong></li>
        </ol>
      `;
    }

    /* ---------- Wiring ---------- */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      [aEl, bEl, cEl, xEl].forEach(el => { el.value = ''; });
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

  })();
