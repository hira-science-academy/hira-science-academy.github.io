/* slope-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'slope-calculator';

    const x1El = document.getElementById('x1');
    const y1El = document.getElementById('y1');
    const x2El = document.getElementById('x2');
    const y2El = document.getElementById('y2');
    const previewEl = document.getElementById('live-preview');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.querySelector('section[aria-label="Slope calculator inputs"]');
    const siteNav = document.querySelector('.site-header');

    function fracHTML(numHTML, denHTML, big) {
      const cls = 'latex-frac' + (big ? ' big' : '');
      return `<span class="${cls}"><span class="f-num">${numHTML}</span><span class="f-den">${denHTML}</span></span>`;
    }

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

    function gcd(a, b) { a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b)); while (b) { const t = b; b = a % b; a = t; } return a || 1; }
    function decimalToFraction(x) {
      if (!Number.isFinite(x)) return null;
      if (Number.isInteger(x)) return { n: x, d: 1 };
      const sign = x < 0 ? -1 : 1; const v = Math.abs(x);
      let h1 = 1, h0 = 0, k1 = 0, k0 = 1; let b = v;
      const tol = 1e-9;
      for (let i = 0; i < 20; i++) {
        const a = Math.floor(b);
        const h2 = a * h1 + h0, k2 = a * k1 + k0;
        h0 = h1; h1 = h2; k0 = k1; k1 = k2;
        if (Math.abs(v - h1 / k1) < tol) break;
        const frac = b - a; if (frac < 1e-12) break; b = 1 / frac;
      }
      if (k1 === 0) return null;
      const g = gcd(h1, k1);
      return { n: sign * h1 / g, d: k1 / g };
    }

    resultPanel.addEventListener('click', (e) => {
      const btn = e.target.closest('.copy-btn');
      if (!btn) return;
      const text = btn.getAttribute('data-copy') || '';
      const done = () => { const o = btn.textContent; btn.textContent = 'Copied ✓'; btn.disabled = true; setTimeout(() => { btn.textContent = o; btn.disabled = false; }, 1400); };
      const fail = () => { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.top = '-9999px'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (_) {} document.body.removeChild(ta); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(fail); else fail();
    });

    /* Coordinates typed as fractions are shown as fractions, other numbers as decimals. */
    function coordFormat(rawValues) {
      if (!rawValues.some(FractionInput.isFraction)) return fmtNum;
      return (x) => FractionInput.text(x) || fmtNum(x);
    }

    function renderPreview() {
      const x1s = x1El.value.trim(), y1s = y1El.value.trim();
      const x2s = x2El.value.trim(), y2s = y2El.value.trim();
      const x1 = FractionInput.parse(x1s), y1 = FractionInput.parse(y1s), x2 = FractionInput.parse(x2s), y2 = FractionInput.parse(y2s);
      if (x1s === '' && y1s === '' && x2s === '' && y2s === '') { previewEl.innerHTML = 'Preview: fill the four coordinates'; return; }
      const show = coordFormat([x1s, y1s, x2s, y2s]);
      const p1 = (x1s !== '' && y1s !== '' && Number.isFinite(x1) && Number.isFinite(y1)) ? `(${show(x1)}, ${show(y1)})` : '(x₁, y₁)';
      const p2 = (x2s !== '' && y2s !== '' && Number.isFinite(x2) && Number.isFinite(y2)) ? `(${show(x2)}, ${show(y2)})` : '(x₂, y₂)';
      previewEl.innerHTML = `Points: <span style="color:#0b1220;">${p1}</span> and <span style="color:#0b1220;">${p2}</span>`;
    }
    [x1El, y1El, x2El, y2El].forEach(el => el.addEventListener('input', renderPreview));

    /* ============ Mobile Result Reveal ============ */
    const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function revealResult() {
      const box = resultPanel.querySelector('.answer-box') || resultPanel.querySelector('.slope-result-value');
      if (!box) return;
      const ae = document.activeElement;
      if (coarsePointer && ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) ae.blur();

      const run = (behavior) => {
        const vv = window.visualViewport;
        const vh = vv ? vv.height : window.innerHeight;
        const stickyH = (siteNav && getComputedStyle(siteNav).position === 'sticky') ? siteNav.offsetHeight : 0;
        const topLimit = stickyH + 8;
        const bottomLimit = vh - 80;
        const r = box.getBoundingClientRect();
        if (r.top >= topLimit && r.bottom <= bottomLimit) return;
        const delta = r.top - (stickyH + 12);
        window.scrollBy({ top: delta, left: 0, behavior: reduceMotion ? 'auto' : behavior });
      };
      requestAnimationFrame(() => {
        run('smooth');
        if (coarsePointer) setTimeout(() => run('auto'), 350);
      });
    }

    function announce(text) {
      const live = document.getElementById('answer-live');
      if (!live) return;
      live.textContent = '';
      setTimeout(() => { live.textContent = text; }, 60);
    }

    function calculate() {
      clearAllErrors(section);
      const readings = [
        { el: x1El, name: 'x₁' }, { el: y1El, name: 'y₁' },
        { el: x2El, name: 'x₂' }, { el: y2El, name: 'y₂' }
      ];
      let allFilled = true;
      readings.forEach(r => { if (r.el.value.trim() === '') { showError(r.el, `Enter ${r.name}.`); allFilled = false; } });
      if (!allFilled) { trackEvent(CALC_NAME, 'invalid_input'); return; }

      const x1 = FractionInput.parse(x1El.value), y1 = FractionInput.parse(y1El.value);
      const x2 = FractionInput.parse(x2El.value), y2 = FractionInput.parse(y2El.value);
      if (![x1, y1, x2, y2].every(Number.isFinite)) {
        readings.forEach(r => { if (!Number.isFinite(FractionInput.parse(r.el.value))) showError(r.el, 'Enter a number or a fraction such as 1/2.'); });
        trackEvent(CALC_NAME, 'invalid_input'); return;
      }

      const show = coordFormat([x1El.value, y1El.value, x2El.value, y2El.value]);
      const run = x2 - x1, rise = y2 - y1, EPS = 1e-12;

      if (Math.abs(run) < EPS) {
        if (Math.abs(rise) < EPS) { showError(x2El, 'The two points are identical — no unique line passes through a single point.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        
        const eqLatex = `x = ${show(x1)}`;
        const eqHTML = katex.renderToString(eqLatex, { throwOnError: false });
        
        const step2Math = katex.renderToString(`${show(y2)} - (${show(y1)}) = ${show(rise)}`, { throwOnError: false });
        const step4Math = katex.renderToString(`\\text{undefined}`, { throwOnError: false });

        const html = `
          <div class="result-label">Slope</div>
          <div class="slope-result-value" style="color:#0ea5e9;">Undefined (vertical line)</div>
          <div class="slope-summary">
            <div class="slope-summary-unit"><div class="slope-summary-value">${show(rise)}</div><div class="slope-summary-label">Rise (Δy)</div></div>
            <div class="slope-summary-unit"><div class="slope-summary-value">0</div><div class="slope-summary-label">Run (Δx)</div></div>
            <div class="slope-summary-unit"><div class="slope-summary-value">undefined</div><div class="slope-summary-label">Slope m</div></div>
          </div>
          <div class="steps-block">
            <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
            <ol>
              <li>Point 1: (${show(x1)}, ${show(y1)}), Point 2: (${show(x2)}, ${show(y2)}).</li>
              <li>Rise: y₂ − y₁ = ${step2Math}.</li>
              <li>Run: x₂ − x₁ = 0.</li>
              <li>Slope m = rise / run = ${show(rise)} / 0 → ${step4Math}.</li>
              <li>Division by zero is not allowed, so the line has no numerical slope.</li>
            </ol>
          </div>
          <div class="slope-context">
            <p>🔹 The line is <strong>vertical</strong>: all points on it share the same x-coordinate.</p>
            <p>🔹 Equation of the line: ${eqHTML}.</p>
            <p>🔹 Vertical lines cannot be written as y = mx + b because m is undefined.</p>
            <p>🔹 Segment length and midpoint are on the <a class="cluster-link" href="distance-calculator.html">distance</a> and <a class="cluster-link" href="midpoint-calculator.html">midpoint</a> calculators.</p>
          </div>`;
        resultPanel.innerHTML = html; showResult(resultPanel, html); trackEvent(CALC_NAME, 'calculate'); announce('Result: Undefined slope'); revealResult(); return;
      }

      const m = (rise / run) || 0;   // || 0 turns -0 into 0
      const b = (y1 - m * x1) || 0;
      const mFrac = decimalToFraction(m);
      const mExactHTML = (mFrac && Math.abs(mFrac.n) < 1e9 && mFrac.d < 1e9) ? (mFrac.d === 1 ? String(mFrac.n) : fracHTML(mFrac.n, mFrac.d, true)) : show(m);
      const bFrac = decimalToFraction(b);
      const bExactHTML = (bFrac && Math.abs(bFrac.n) < 1e9 && bFrac.d < 1e9) ? (bFrac.d === 1 ? String(bFrac.n) : fracHTML(bFrac.n, bFrac.d, false)) : show(b);
      const isHorizontal = Math.abs(rise) < EPS;

      let lineEqText;
      if (isHorizontal) { lineEqText = `y = ${show(y1)}`; }
      else {
        let mPart;
        if (mFrac && mFrac.d === 1) { if (m === 1) mPart = 'x'; else if (m === -1) mPart = '−x'; else mPart = `${show(m)}x`; }
        else {
          if (mFrac && Math.abs(mFrac.n) < 1e9 && mFrac.d < 1e9) {
            const numAbs = Math.abs(mFrac.n);
            mPart = fracHTML(numAbs, mFrac.d, false) + 'x';
            if (mFrac.n < 0) mPart = '−' + mPart;
          } else mPart = `${show(m)}x`;
        }
        let bPart = '';
        if (Math.abs(b) < EPS) bPart = '';
        else {
          const bAbs = bFrac && bFrac.d === 1 ? show(Math.abs(b)) : (bFrac && Math.abs(bFrac.n) < 1e9 && bFrac.d < 1e9 ? fracHTML(Math.abs(bFrac.n), bFrac.d, false) : show(Math.abs(b)));
          bPart = (b < 0 ? ' − ' : ' + ') + bAbs;
        }
        lineEqText = `y = ${mPart}${bPart}`;
      }

      const plainEq = isHorizontal ? `y = ${show(y1)}` : `y = ${show(m)}x ${b < 0 ? '- ' + show(Math.abs(b)) : '+ ' + show(b)}`;

      const mTex = (mFrac && mFrac.d !== 1 && mFrac.d < 1e6) ? `${mFrac.n < 0 ? '-' : ''}\\dfrac{${Math.abs(mFrac.n)}}{${mFrac.d}}` : show(m);

      // Pre-render math for steps and context
      const step2Math = katex.renderToString(`${show(y2)} - (${show(y1)}) = ${show(rise)}`, { throwOnError: false });
      const step3Math = katex.renderToString(`${show(x2)} - (${show(x1)}) = ${show(run)}`, { throwOnError: false });
      const step4Math = katex.renderToString(`\\dfrac{${show(rise)}}{${show(run)}} = ${mTex}`, { throwOnError: false });
      const step5Math = katex.renderToString(`${show(y1)} - (${show(m)})(${show(x1)}) = ${show(b)}`, { throwOnError: false });
      const step6Math = lineEqText;
      const step7Math = katex.renderToString(`(${show(m)})(${show(x2)}) + (${show(b)}) = ${show(m * x2 + b)}`, { throwOnError: false });

      const html = `
        <div class="result-label">Slope</div>
        <div style="display:flex;justify-content:flex-end;margin-bottom:.25rem;">
          <button type="button" class="copy-btn" data-copy="m = ${show(m)}; ${plainEq}" aria-label="Copy slope and equation">Copy answer</button>
        </div>
        <div class="slope-result-value">m = ${mExactHTML}</div>
        ${!Number.isInteger(m) ? `<p style="text-align:center;font-size:0.9375rem;color:#64748b;font-family:'JetBrains Mono',monospace;margin-top:0.35rem;">≈ ${fmtNum(m)}</p>` : ''}

        <div class="slope-summary">
          <div class="slope-summary-unit"><div class="slope-summary-value">${show(rise)}</div><div class="slope-summary-label">Rise (Δy)</div></div>
          <div class="slope-summary-unit"><div class="slope-summary-value">${show(run)}</div><div class="slope-summary-label">Run (Δx)</div></div>
          <div class="slope-summary-unit"><div class="slope-summary-value">${isHorizontal ? '0 (horizontal)' : (mFrac && mFrac.d === 1 ? show(m) : (mFrac ? mFrac.n + '/' + mFrac.d : show(m)))}</div><div class="slope-summary-label">Slope m</div></div>
          <div class="slope-summary-unit"><div class="slope-summary-value">${bFrac && bFrac.d === 1 ? show(b) : (bFrac ? bFrac.n + '/' + bFrac.d : show(b))}</div><div class="slope-summary-label">y-intercept b</div></div>
          <div class="slope-summary-unit"><div class="slope-summary-value">${fmtNum(Math.atan(m) * 180 / Math.PI, 4)}°</div><div class="slope-summary-label">Angle with x-axis</div></div>
          <div class="slope-summary-unit"><div class="slope-summary-value">${isHorizontal ? 'Horizontal' : 'Sloped'}</div><div class="slope-summary-label">Type</div></div>
        </div>

        <div class="graph-canvas-wrap">
          <canvas id="graph-canvas" aria-label="Graph of the line through the two points"></canvas>
          <div class="graph-legend">
            <span><span class="legend-dot" style="background:#0ea5e9;"></span>Point 1 (${show(x1)}, ${show(y1)})</span>
            <span><span class="legend-dot" style="background:#8b5cf6;"></span>Point 2 (${show(x2)}, ${show(y2)})</span>
            <span><span class="legend-dot" style="background:#10b981;"></span>Line ${lineEqText}</span>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Point 1: (${show(x1)}, ${show(y1)}), Point 2: (${show(x2)}, ${show(y2)}).</li>
            <li>Rise: y₂ − y₁ = ${step2Math}.</li>
            <li>Run: x₂ − x₁ = ${step3Math}.</li>
            <li>Slope: m = rise / run = ${step4Math}.</li>
            <li>y-intercept: b = y₁ − m·x₁ = ${step5Math}.</li>
            <li>Line equation (slope-intercept form): <strong>${step6Math}</strong>.</li>
            <li>Substitution check: plug in (${show(x2)}, ${show(y2)}): ${step7Math}, expected ${show(y2)} ${Math.abs(m * x2 + b - y2) < 1e-9 ? '✓' : '⚠'}.</li>
          </ol>
        </div>

        <div class="slope-context">
          <p>🔹 Slope m = <strong>${show(m)}</strong>, y-intercept b = <strong>${show(b)}</strong>.</p>
          <p>🔹 Line equation: <strong>${lineEqText}</strong>.</p>
          ${isHorizontal ? '<p>🔹 The line is horizontal — slope is exactly 0.</p>' : ''}
          <p>🔹 Angle with the positive x-axis: <strong>${fmtNum(Math.atan(m) * 180 / Math.PI, 4)}°</strong>.</p>
          <p>🔹 Segment length: <a class="cluster-link" href="distance-calculator.html">distance between two points calculator</a>. Halfway point: <a class="cluster-link" href="midpoint-calculator.html">midpoint calculator</a>. Rearranging y = mx + c for x: <a class="cluster-link" href="linear-equation-solver.html">linear equation solver</a>.</p>
        </div>`;

      resultPanel.innerHTML = html;
      showResult(resultPanel, html);
      requestAnimationFrame(() => drawGraph(x1, y1, x2, y2, m, b));
      trackEvent(CALC_NAME, 'calculate');
      announce('Slope: ' + show(m));
      revealResult();
    }

    function drawGraph(x1, y1, x2, y2, m, b) {
      const canvas = document.getElementById('graph-canvas');
      if (!canvas) return;
      const wrap = canvas.parentElement;
      const cssWidth = wrap.clientWidth - 16, cssHeight = 260;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(cssWidth * dpr); canvas.height = Math.floor(cssHeight * dpr);
      canvas.style.width = cssWidth + 'px'; canvas.style.height = cssHeight + 'px';
      const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const W = cssWidth, H = cssHeight; ctx.clearRect(0, 0, W, H);
      const xs = [x1, x2], ys = [y1, y2];
      let xMin = Math.min(...xs), xMax = Math.max(...xs);
      let yMin = Math.min(...ys), yMax = Math.max(...ys);
      if (Number.isFinite(b)) { yMin = Math.min(yMin, b, 0); yMax = Math.max(yMax, b, 0); } else { yMin = Math.min(yMin, 0); yMax = Math.max(yMax, 0); }
      xMin = Math.min(xMin, 0); xMax = Math.max(xMax, 0);
      let xPad = Math.max(Math.abs(xMax - xMin) * 0.2, 1);
      let yPad = Math.max(Math.abs(yMax - yMin) * 0.2, 1);
      xMin -= xPad; xMax += xPad; yMin -= yPad; yMax += yPad;
      const sx = (x) => ((x - xMin) / (xMax - xMin)) * W;
      const sy = (y) => H - ((y - yMin) / (yMax - yMin)) * H;
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1;
      for (let i = 0; i <= 10; i++) { const gx = (i / 10) * W, gy = (i / 10) * H; ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5;
      const axisY = sy(0), axisX = sx(0);
      if (axisY >= 0 && axisY <= H) { ctx.beginPath(); ctx.moveTo(0, axisY); ctx.lineTo(W, axisY); ctx.stroke(); }
      if (axisX >= 0 && axisX <= W) { ctx.beginPath(); ctx.moveTo(axisX, 0); ctx.lineTo(axisX, H); ctx.stroke(); }
      if (Number.isFinite(m) && Number.isFinite(b)) {
        ctx.strokeStyle = '#10b981'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(sx(xMin), sy(m * xMin + b)); ctx.lineTo(sx(xMax), sy(m * xMax + b)); ctx.stroke();
      }
      ctx.fillStyle = '#0ea5e9'; ctx.beginPath(); ctx.arc(sx(x1), sy(y1), 6, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#8b5cf6'; ctx.beginPath(); ctx.arc(sx(x2), sy(y2), 6, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#64748b'; ctx.font = "11px 'JetBrains Mono', monospace";
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (let i = 0; i <= 4; i++) { const xv = xMin + (i / 4) * (xMax - xMin); ctx.fillText(fmtAxisLabel(xv), sx(xv), H - 14); }
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (let i = 0; i <= 4; i++) { const yv = yMin + (i / 4) * (yMax - yMin); ctx.fillText(fmtAxisLabel(yv), 34, sy(yv)); }
    }
    function fmtAxisLabel(x) { if (Math.abs(x) < 1e-9) return '0'; const abs = Math.abs(x); if (abs >= 1000 || abs < 0.01) return x.toExponential(1); return (Math.round(x * 100) / 100).toString(); }

    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);
    FractionInput.bindKeys(document.getElementById('frac-keys'), [x1El, y1El, x2El, y2El]);
    resetBtn.addEventListener('click', () => { [x1El, y1El, x2El, y2El].forEach(el => { el.value = ''; }); renderPreview(); clearAllErrors(section); hideResult(resultPanel); trackEvent(CALC_NAME, 'reset'); });

    let resizeTimer;
    window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { const canvas = document.getElementById('graph-canvas'); if (canvas && resultPanel.classList.contains('is-visible')) calcBtn.click(); }, 250); });

    const btn = (document.getElementById('mobile-menu-button') || document.createElement('div'));
    const menu = (document.getElementById('mobile-menu') || document.createElement('div'));
    const io = (document.getElementById('menu-icon-open') || document.createElement('div'));
    const ic = (document.getElementById('menu-icon-close') || document.createElement('div'));
    if (btn) btn.addEventListener('click', () => { menu.classList.toggle('hidden'); if (io) io.classList.toggle('hidden'); if (ic) ic.classList.toggle('hidden'); });
    const btt = (document.getElementById('backToTop') || document.createElement('div'));
    window.addEventListener('scroll', () => { if (window.pageYOffset > 400) btt.classList.add('show'); else btt.classList.remove('show'); });
    btt.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

    PasteQuestion.bind((question) => {
      const res = PasteQuestion.points(question);
      if (res.error) return res;
      const p = res.points;
      [[x1El, p[0].x], [y1El, p[0].y], [x2El, p[1].x], [y2El, p[1].y]].forEach(([el, v]) => PasteQuestion.fill(el, v));
      return { message: 'Read as (' + p[0].x + ', ' + p[0].y + ') and (' + p[1].x + ', ' + p[1].y + '). Check that these match your question.' };
    }, calculate);
  })();
