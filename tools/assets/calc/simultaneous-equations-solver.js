/* simultaneous-equations-solver: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'simultaneous-equations-solver';

    const a1El = document.getElementById('a1');
    const b1El = document.getElementById('b1');
    const c1El = document.getElementById('c1');
    const a2El = document.getElementById('a2');
    const b2El = document.getElementById('b2');
    const c2El = document.getElementById('c2');
    const previewEl = document.getElementById('system-preview');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.querySelector('section[aria-label="Simultaneous equations inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    /* ============ LaTeX-style helpers ============ */
    function fracHTML(numHTML, denHTML, big) {
      const cls = 'latex-frac' + (big ? ' big' : '');
      return `<span class="${cls}"><span class="f-num">${numHTML}</span><span class="f-den">${denHTML}</span></span>`;
    }
    function detMatrixHTML(a, b, c, d, big) {
      const cls = 'det-matrix' + (big ? ' det-big' : '');
      return `<span class="${cls}"><span>${a}</span><span>${b}</span><span>${c}</span><span>${d}</span></span>`;
    }

    /* ============ Number formatting ============ */
    function fmtNum(x, maxDecimals) {
      if (maxDecimals === undefined) maxDecimals = 8;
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

    /* ============ Fraction utilities ============ */
    function gcd(a, b) {
      a = Math.abs(Math.round(a));
      b = Math.abs(Math.round(b));
      while (b) { const t = b; b = a % b; a = t; }
      return a || 1;
    }

    function decimalToFraction(x) {
      if (!Number.isFinite(x)) return null;
      if (Number.isInteger(x)) return { n: x, d: 1 };
      const sign = x < 0 ? -1 : 1;
      const v = Math.abs(x);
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
      const g = gcd(h1, k1);
      return { n: sign * h1 / g, d: k1 / g };
    }

    /* ============ Equation text ============ */
    function eqText(a, b, c, varFirst, varSecond) {
      const parts = [];
      if (a === 1) parts.push(varFirst);
      else if (a === -1) parts.push('−' + varFirst);
      else if (a === 0) { /* skip */ }
      else parts.push(`${fmtNum(a)} ${varFirst}`);
      if (b !== 0) {
        const bAbs = fmtNum(Math.abs(b));
        const term = (Math.abs(b) === 1 ? '' : bAbs + ' ') + varSecond;
        parts.push((b < 0 ? '− ' : '+ ') + term);
      }
      if (parts.length === 0) parts.push('0');
      return `${parts.join(' ')} = ${fmtNum(c)}`;
    }

    /* ============ Preview ============ */
    function renderPreview() {
      const a1s = a1El.value.trim(), b1s = b1El.value.trim(), c1s = c1El.value.trim();
      const a2s = a2El.value.trim(), b2s = b2El.value.trim(), c2s = c2El.value.trim();
      const a1 = parseNum(a1s), b1 = parseNum(b1s), c1 = parseNum(c1s);
      const a2 = parseNum(a2s), b2 = parseNum(b2s), c2 = parseNum(c2s);
      if (a1s === '' && b1s === '' && c1s === '' && a2s === '' && b2s === '' && c2s === '') {
        previewEl.innerHTML = 'System preview: fill the six coefficients';
        return;
      }
      const eq1 = (a1s !== '' && b1s !== '' && c1s !== '' && Number.isFinite(a1) && Number.isFinite(b1) && Number.isFinite(c1))
        ? eqText(a1, b1, c1, 'x', 'y') : 'a₁x + b₁y = c₁';
      const eq2 = (a2s !== '' && b2s !== '' && c2s !== '' && Number.isFinite(a2) && Number.isFinite(b2) && Number.isFinite(c2))
        ? eqText(a2, b2, c2, 'x', 'y') : 'a₂x + b₂y = c₂';
      previewEl.innerHTML = `System: <span style="color:#0b1220;">${eq1}</span> &nbsp; and &nbsp; <span style="color:#0b1220;">${eq2}</span>`;
    }

    [a1El, b1El, c1El, a2El, b2El, c2El].forEach(el => el.addEventListener('input', renderPreview));

    /* ============ Main ============ */
    function calculate() {
      clearAllErrors(section);

      const readings = [
        { el: a1El, name: 'a₁' },
        { el: b1El, name: 'b₁' },
        { el: c1El, name: 'c₁' },
        { el: a2El, name: 'a₂' },
        { el: b2El, name: 'b₂' },
        { el: c2El, name: 'c₂' }
      ];

      let allFilled = true;
      readings.forEach(r => {
        if (r.el.value.trim() === '') {
          showError(r.el, `Enter ${r.name}.`);
          allFilled = false;
        }
      });
      if (!allFilled) { trackEvent(CALC_NAME, 'invalid_input'); return; }

      const a1 = parseNum(a1El.value);
      const b1 = parseNum(b1El.value);
      const c1 = parseNum(c1El.value);
      const a2 = parseNum(a2El.value);
      const b2 = parseNum(b2El.value);
      const c2 = parseNum(c2El.value);

      if (![a1, b1, c1, a2, b2, c2].every(Number.isFinite)) {
        readings.forEach(r => {
          if (!Number.isFinite(parseNum(r.el.value))) showError(r.el, 'Enter a valid number.');
        });
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const D  = a1 * b2 - a2 * b1;
      const Dx = c1 * b2 - c2 * b1;
      const Dy = a1 * c2 - a2 * c1;

      const EPS = 1e-12;

      /* ====== Case: unique solution ====== */
      if (Math.abs(D) > EPS) {
        const x = Dx / D;
        const y = Dy / D;

        const xFrac = decimalToFraction(x);
        const yFrac = decimalToFraction(y);
        const xExact = xFrac && Math.abs(xFrac.n) < 1e9 && xFrac.d < 1e9
          ? (xFrac.d === 1 ? String(xFrac.n) : fracHTML(xFrac.n, xFrac.d, true))
          : fmtNum(x);
        const yExact = yFrac && Math.abs(yFrac.n) < 1e9 && yFrac.d < 1e9
          ? (yFrac.d === 1 ? String(yFrac.n) : fracHTML(yFrac.n, yFrac.d, true))
          : fmtNum(y);

        const lhs1 = a1 * x + b1 * y;
        const lhs2 = a2 * x + b2 * y;
        const ok1 = Math.abs(lhs1 - c1) < 1e-9;
        const ok2 = Math.abs(lhs2 - c2) < 1e-9;

        const html = `
          <div class="result-label">Solution</div>
          <div class="sim-result-pair">
            <div class="sim-result-card">
              <div class="sim-result-label">x</div>
              <div class="sim-result-value">${xExact}</div>
              ${!Number.isInteger(x) ? `<div style="font-size:0.75rem;color:#64748b;font-family:'JetBrains Mono',monospace;margin-top:0.25rem;">≈ ${fmtNum(x)}</div>` : ''}
            </div>
            <div class="sim-result-card">
              <div class="sim-result-label">y</div>
              <div class="sim-result-value">${yExact}</div>
              ${!Number.isInteger(y) ? `<div style="font-size:0.75rem;color:#64748b;font-family:'JetBrains Mono',monospace;margin-top:0.25rem;">≈ ${fmtNum(y)}</div>` : ''}
            </div>
          </div>

          <div class="sim-summary">
            <div class="sim-summary-unit">
              <div class="sim-summary-value">${fmtNum(D)}</div>
              <div class="sim-summary-label">D</div>
            </div>
            <div class="sim-summary-unit">
              <div class="sim-summary-value">${fmtNum(Dx)}</div>
              <div class="sim-summary-label">Dₓ</div>
            </div>
            <div class="sim-summary-unit">
              <div class="sim-summary-value">${fmtNum(Dy)}</div>
              <div class="sim-summary-label">D_y</div>
            </div>
            <div class="sim-summary-unit">
              <div class="sim-summary-value">Unique</div>
              <div class="sim-summary-label">Case</div>
            </div>
          </div>

          <div class="steps-block">
            <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
            <ol>
              <li>System: <strong>${eqText(a1, b1, c1, 'x', 'y')}</strong> and <strong>${eqText(a2, b2, c2, 'x', 'y')}</strong>.</li>
              <li>D = a₁b₂ − a₂b₁ = (${fmtNum(a1)})(${fmtNum(b2)}) − (${fmtNum(a2)})(${fmtNum(b1)}) = <strong>${fmtNum(D)}</strong>.</li>
              <li>Dₓ = c₁b₂ − c₂b₁ = (${fmtNum(c1)})(${fmtNum(b2)}) − (${fmtNum(c2)})(${fmtNum(b1)}) = <strong>${fmtNum(Dx)}</strong>.</li>
              <li>D_y = a₁c₂ − a₂c₁ = (${fmtNum(a1)})(${fmtNum(c2)}) − (${fmtNum(a2)})(${fmtNum(c1)}) = <strong>${fmtNum(Dy)}</strong>.</li>
              <li>D ≠ 0 → unique solution.</li>
              <li>x = Dₓ / D = ${fmtNum(Dx)} / ${fmtNum(D)} = <strong>${fmtNum(x)}</strong>.</li>
              <li>y = D_y / D = ${fmtNum(Dy)} / ${fmtNum(D)} = <strong>${fmtNum(y)}</strong>.</li>
            </ol>
          </div>

          <div class="sim-context">
            <p>🔹 Substitution check (equation 1): ${fmtNum(a1)}(${fmtNum(x)}) + ${fmtNum(b1)}(${fmtNum(y)}) = ${fmtNum(lhs1)}, expected ${fmtNum(c1)} ${ok1 ? '✓' : '⚠'}.</p>
            <p>🔹 Substitution check (equation 2): ${fmtNum(a2)}(${fmtNum(x)}) + ${fmtNum(b2)}(${fmtNum(y)}) = ${fmtNum(lhs2)}, expected ${fmtNum(c2)} ${ok2 ? '✓' : '⚠'}.</p>
            <p>🔹 Determinant D = ${fmtNum(D)} ≠ 0 → the two lines intersect at exactly one point.</p>
          </div>
        `;

        resultPanel.innerHTML = html;
        showResult(resultPanel, html);
        trackEvent(CALC_NAME, 'calculate');
        return;
      }

      /* ====== Case: D = 0 ====== */
      const consistent = Math.abs(Dx) < EPS && Math.abs(Dy) < EPS;

      if (consistent) {
        const html = `
          <div class="result-label">Result</div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:1.5rem;font-weight:700;color:#0ea5e9;text-align:center;padding:0.5rem 0;">
            Infinitely many solutions
          </div>

          <div class="sim-summary">
            <div class="sim-summary-unit">
              <div class="sim-summary-value">0</div>
              <div class="sim-summary-label">D</div>
            </div>
            <div class="sim-summary-unit">
              <div class="sim-summary-value">0</div>
              <div class="sim-summary-label">Dₓ</div>
            </div>
            <div class="sim-summary-unit">
              <div class="sim-summary-value">0</div>
              <div class="sim-summary-label">D_y</div>
            </div>
            <div class="sim-summary-unit">
              <div class="sim-summary-value">Infinite</div>
              <div class="sim-summary-label">Case</div>
            </div>
          </div>

          <div class="steps-block">
            <div class="formula-label" style="margin-bottom:0.5rem;">Why</div>
            <ol>
              <li>System: <strong>${eqText(a1, b1, c1, 'x', 'y')}</strong> and <strong>${eqText(a2, b2, c2, 'x', 'y')}</strong>.</li>
              <li>D = a₁b₂ − a₂b₁ = <strong>0</strong>.</li>
              <li>Dₓ = c₁b₂ − c₂b₁ = <strong>0</strong>.</li>
              <li>D_y = a₁c₂ − a₂c₁ = <strong>0</strong>.</li>
              <li>All three determinants are zero → the two equations are <em>dependent</em>.</li>
              <li>Every solution of the first equation satisfies the second, and vice versa.</li>
            </ol>
          </div>

          <div class="sim-context">
            <p>🔹 The two lines coincide — they are the same line.</p>
            <p>🔹 Any point (x, y) on that line is a solution.</p>
            <p>🔹 Example: if the first line is x + y = 3, then (0, 3), (1, 2), (2, 1) are all solutions.</p>
          </div>
        `;
        resultPanel.innerHTML = html;
        showResult(resultPanel, html);
        trackEvent(CALC_NAME, 'calculate');
        return;
      }

      const html = `
        <div class="result-label">Result</div>
        <div style="font-family:'JetBrains Mono',monospace;font-size:1.5rem;font-weight:700;color:#ef4444;text-align:center;padding:0.5rem 0;">
          No solution
        </div>

        <div class="sim-summary">
          <div class="sim-summary-unit">
            <div class="sim-summary-value">0</div>
            <div class="sim-summary-label">D</div>
          </div>
          <div class="sim-summary-unit">
            <div class="sim-summary-value">${fmtNum(Dx)}</div>
            <div class="sim-summary-label">Dₓ</div>
          </div>
          <div class="sim-summary-unit">
            <div class="sim-summary-value">${fmtNum(Dy)}</div>
            <div class="sim-summary-label">D_y</div>
          </div>
          <div class="sim-summary-unit">
            <div class="sim-summary-value">None</div>
            <div class="sim-summary-label">Case</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Why</div>
          <ol>
            <li>System: <strong>${eqText(a1, b1, c1, 'x', 'y')}</strong> and <strong>${eqText(a2, b2, c2, 'x', 'y')}</strong>.</li>
            <li>D = a₁b₂ − a₂b₁ = <strong>0</strong>.</li>
            <li>Dₓ = ${fmtNum(Dx)}, D_y = ${fmtNum(Dy)}. At least one is non-zero.</li>
            <li>Since D = 0 but not both of Dₓ, D_y are zero, the system is <em>inconsistent</em>.</li>
            <li>No pair (x, y) can satisfy both equations simultaneously.</li>
          </ol>
        </div>

        <div class="sim-context">
          <p>🔹 The two lines are parallel and distinct — they never intersect.</p>
          <p>🔹 Adding or subtracting the equations leads to a false statement like 0 = ${fmtNum(Math.abs(Dx) > Math.abs(Dy) ? Dx : Dy)}.</p>
          <p>🔹 If a problem reduces to this case, re-check the coefficients — often a sign or transcription error is the cause.</p>
        </div>
      `;
      resultPanel.innerHTML = html;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Wiring ============ */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      [a1El, b1El, c1El, a2El, b2El, c2El].forEach(el => { el.value = ''; });
      renderPreview();
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

    const btn = (document.getElementById('mobile-menu-button') || document.createElement('div'));
    const menu = (document.getElementById('mobile-menu') || document.createElement('div'));
    const io = (document.getElementById('menu-icon-open') || document.createElement('div'));
    const ic = (document.getElementById('menu-icon-close') || document.createElement('div'));
    if (btn) btn.addEventListener('click', () => {
      menu.classList.toggle('hidden');
      if (io) io.classList.toggle('hidden');
      if (ic) ic.classList.toggle('hidden');
    });
    const btt = (document.getElementById('backToTop') || document.createElement('div'));
    window.addEventListener('scroll', () => {
      if (window.pageYOffset > 400) btt.classList.add('show');
      else btt.classList.remove('show');
    });
    btt.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  })();
