'use strict';

/* distance-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/distance-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, parseNum, showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'distance-calculator';

    const x1El = document.getElementById('x1');
    const y1El = document.getElementById('y1');
    const x2El = document.getElementById('x2');
    const y2El = document.getElementById('y2');
    const previewEl = document.getElementById('live-preview');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.getElementById('calc-section');
    const answerLive = document.getElementById('answer-live');

    let lastResult = null;

    const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;


    function announce(text) {
      if (!answerLive) return;
      answerLive.textContent = '';
      setTimeout(() => { answerLive.textContent = text; }, 60);
    }

    function copyText(text, btn) {
      const done = () => {
        const old = btn.textContent;
        btn.textContent = 'Copied ✓';
        btn.disabled = true;
        setTimeout(() => { btn.textContent = old; btn.disabled = false; }, 1400);
      };
      const fail = () => {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) {}
        document.body.removeChild(ta);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(fail);
      } else { fail(); }
    }

    resultPanel.addEventListener('click', (e) => {
      const btn = e.target.closest('.copy-btn');
      if (!btn) return;
      copyText(btn.getAttribute('data-copy') || '', btn);
    });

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

    function simplifySqrt(n) {
      if (!Number.isFinite(n) || n < 0) return { outside: 1, inside: n };
      if (n === 0) return { outside: 0, inside: 1 };
      const intN = Math.round(n);
      if (Math.abs(intN - n) > 1e-9) return { outside: 1, inside: n };
      let outside = 1;
      let inside = intN;
      for (let i = 2; i * i <= inside; i++) {
        let count = 0;
        while (inside % (i * i) === 0) {
          inside /= i * i;
          count++;
        }
        outside *= Math.pow(i, count);
      }
      return { outside, inside };
    }

    function renderPreview() {
      const x1s = x1El.value.trim(), y1s = y1El.value.trim();
      const x2s = x2El.value.trim(), y2s = y2El.value.trim();
      const x1 = parseNum(x1s), y1 = parseNum(y1s), x2 = parseNum(x2s), y2 = parseNum(y2s);
      if (x1s === '' && y1s === '' && x2s === '' && y2s === '') {
        previewEl.innerHTML = 'Preview: fill the four coordinates';
        return;
      }
      const p1 = (x1s !== '' && y1s !== '' && Number.isFinite(x1) && Number.isFinite(y1)) ? `(${fmtNum(x1)}, ${fmtNum(y1)})` : '(x₁, y₁)';
      const p2 = (x2s !== '' && y2s !== '' && Number.isFinite(x2) && Number.isFinite(y2)) ? `(${fmtNum(x2)}, ${fmtNum(y2)})` : '(x₂, y₂)';
      previewEl.innerHTML = `Distance from <span style="color:#0b1220;">${p1}</span> to <span style="color:#0b1220;">${p2}</span>`;
    }

    [x1El, y1El, x2El, y2El].forEach(el => el.addEventListener('input', renderPreview));

    function calculate() {
      clearAllErrors(section);
      const readings = [
        { el: x1El, name: 'x₁' }, { el: y1El, name: 'y₁' },
        { el: x2El, name: 'x₂' }, { el: y2El, name: 'y₂' }
      ];
      let allFilled = true;
      readings.forEach(r => {
        if (r.el.value.trim() === '') { showError(r.el, `Enter ${r.name}.`); allFilled = false; }
      });
      if (!allFilled) { trackEvent(CALC_NAME, 'invalid_input'); return; }

      const x1 = parseNum(x1El.value), y1 = parseNum(y1El.value);
      const x2 = parseNum(x2El.value), y2 = parseNum(y2El.value);

      if (![x1, y1, x2, y2].every(Number.isFinite)) {
        readings.forEach(r => { if (!Number.isFinite(parseNum(r.el.value))) showError(r.el, 'Enter a valid number.'); });
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const dx = x2 - x1, dy = y2 - y1;
      const dx2 = dx * dx, dy2 = dy * dy;
      const sumSq = dx2 + dy2;
      const d = Math.sqrt(sumSq);

      // Secondary results: midpoint and slope
      const mpx = (x1 + x2) / 2, mpy = (y1 + y2) / 2;
      const slopeText = Math.abs(dx) < 1e-12 ? 'undefined (vertical)' : fmtNum(dy / dx, 6);
      const midText = `(${fmtNum(mpx, 6)}, ${fmtNum(mpy, 6)})`;

      const sumSqInt = Math.round(sumSq);
      const isPerfect = Math.abs(sumSqInt - sumSq) < 1e-9 && Math.abs(Math.sqrt(sumSqInt) - Math.round(Math.sqrt(sumSqInt))) < 1e-9;

      let exactAnswer, exactHTML;
      if (isPerfect) {
        exactAnswer = String(Math.round(Math.sqrt(sumSqInt)));
        exactHTML = `<span style="font-weight:800;">${exactAnswer}</span>`;
      } else if (Math.abs(sumSqInt - sumSq) < 1e-9) {
        const simp = simplifySqrt(sumSqInt);
        if (simp.outside === 1) { exactAnswer = `√${sumSqInt}`; exactHTML = `<span style="font-weight:800;">√${sumSqInt}</span>`; }
        else { exactAnswer = `${simp.outside}√${simp.inside}`; exactHTML = `<span style="font-weight:800;">${simp.outside}√${simp.inside}</span>`; }
      } else {
        exactAnswer = fmtNum(d, 10);
        exactHTML = `<span style="font-weight:800;">${exactAnswer}</span>`;
      }

      const decimalLine = !isPerfect && Math.abs(sumSqInt - sumSq) < 1e-9
        ? `<p style="text-align:center;font-size:0.9375rem;color:#64748b;font-family:'JetBrains Mono',monospace;margin-top:0.35rem;">≈ ${fmtNum(d, 10)}</p>` : '';

      const isHorizontal = Math.abs(dy) < 1e-12;
      const isVertical = Math.abs(dx) < 1e-12;
      const isSamePoint = isHorizontal && isVertical;
      let segType = 'Diagonal';
      if (isSamePoint) segType = 'Same point';
      else if (isHorizontal) segType = 'Horizontal';
      else if (isVertical) segType = 'Vertical';

      const sumSqDisplay = isPerfect ? `${sumSqInt}` : (Math.abs(sumSqInt - sumSq) < 1e-9 ? `${sumSqInt}` : fmtNum(sumSq, 6));
      const simpForText = Math.abs(sumSqInt - sumSq) < 1e-9 ? simplifySqrt(sumSqInt) : null;
      let radicalSteps;
      if (isPerfect) radicalSteps = `<li>\\( \\sqrt{${sumSqInt}} = \\mathbf{${Math.round(Math.sqrt(sumSqInt))}} \\) (perfect square).</li>`;
      else if (simpForText) {
        if (simpForText.outside === 1) radicalSteps = `<li>√${sumSqInt} is already in simplest form (no perfect square factor).</li>`;
        else radicalSteps = `<li>\\( \\sqrt{${sumSqInt}} = \\sqrt{${simpForText.outside * simpForText.outside} \\times ${simpForText.inside}} = ${simpForText.outside} \\sqrt{${simpForText.inside}} \\).</li>`;
      } else radicalSteps = `<li>\\( \\sqrt{${fmtNum(sumSq, 6)}} \\approx ${fmtNum(d, 10)} \\).</li>`;

      const html = `
        <div class="answer-box">
          <div class="answer-head">
            <span class="answer-heading">Distance</span>
            <button type="button" class="copy-btn" data-copy="d = ${exactAnswer}" aria-label="Copy answer">Copy answer</button>
          </div>
          <div class="answer-value">d = ${exactHTML}</div>
          ${decimalLine}
        </div>

        <div class="dist-summary">
          <div class="dist-summary-unit"><div class="dist-summary-value">${fmtNum(dx)}</div><div class="dist-summary-label">Δx</div></div>
          <div class="dist-summary-unit"><div class="dist-summary-value">${fmtNum(dy)}</div><div class="dist-summary-label">Δy</div></div>
          <div class="dist-summary-unit"><div class="dist-summary-value">${sumSqDisplay}</div><div class="dist-summary-label">Δx² + Δy²</div></div>
          <div class="dist-summary-unit"><div class="dist-summary-value">${segType}</div><div class="dist-summary-label">Segment</div></div>
          <div class="dist-summary-unit"><div class="dist-summary-value">${fmtNum(d, 6)}</div><div class="dist-summary-label">Decimal value</div></div>
          <div class="dist-summary-unit"><div class="dist-summary-value">${isPerfect ? 'Exact integer' : (simpForText ? 'Exact radical' : 'Decimal only')}</div><div class="dist-summary-label">Form</div></div>
        </div>

        <div class="graph-canvas-wrap">
          <canvas id="graph-canvas" aria-label="Graph showing the two points and the segment between them"></canvas>
          <div class="graph-legend">
            <span><span class="legend-dot" style="background:#0ea5e9;"></span>Point 1 (${fmtNum(x1)}, ${fmtNum(y1)})</span>
            <span><span class="legend-dot" style="background:#8b5cf6;"></span>Point 2 (${fmtNum(x2)}, ${fmtNum(y2)})</span>
            <span><span class="legend-dot" style="background:#10b981;"></span>Segment d</span>
          </div>
        </div>

        <div class="dist-context" style="background:linear-gradient(135deg,#f5f3ff 0%,#ede9fe 100%);border-color:#c4b5fd;">
          <p>🔹 Midpoint of the two points: <strong>${midText}</strong> — open the <a class="cluster-link" href="midpoint-calculator.html">midpoint calculator</a> to see the step-by-step working.</p>
          <p>🔹 Slope of the line through the two points: <strong>${slopeText}</strong> — open the <a class="cluster-link" href="slope-calculator.html">slope calculator</a> for the equation y = mx + c and the graph of the full line.</p>
          ${!isSamePoint ? `<p>🔹 Given the slope and the midpoint, the line equation y = mx + c can be rearranged and solved with the <a class="cluster-link" href="linear-equation-solver.html">linear equation solver</a>.</p>` : ''}
        </div>

        <div class="steps-block" style="margin-top:1.5rem;">
          <details open>
            <summary>Show / Hide step-by-step working</summary>
            <div class="formula-label" style="margin-bottom:0.5rem;margin-top:0.75rem;">Calculation Breakdown</div>
            <ol>
              <li>Points: P₁ = (${fmtNum(x1)}, ${fmtNum(y1)}), P₂ = (${fmtNum(x2)}, ${fmtNum(y2)}).</li>
              <li>Horizontal difference: \\( \\Delta x = x_{2} - x_{1} = ${fmtNum(x2)} - \\left(${fmtNum(x1)}\\right) = \\mathbf{${fmtNum(dx)}} \\).</li>
              <li>Vertical difference: \\( \\Delta y = y_{2} - y_{1} = ${fmtNum(y2)} - \\left(${fmtNum(y1)}\\right) = \\mathbf{${fmtNum(dy)}} \\).</li>
              <li>Square them: \\( \\Delta x^{2} = ${fmtNum(dx2)} ,\\; \\Delta y^{2} = ${fmtNum(dy2)} \\).</li>
              <li>Sum: \\( \\Delta x^{2} + \\Delta y^{2} = \\mathbf{${sumSqDisplay}} \\).</li>
              ${radicalSteps}
              <li>Substitution check: \\( d^{2} = ${fmtNum(sumSq)} \\to d \\approx ${fmtNum(d, 10)} \\).</li>
            </ol>
          </details>
        </div>

        <div class="dist-context">
          <p>🔹 Distance between the two points: <strong>${fmtNum(d, 10)}</strong>.</p>
          ${isPerfect ? `<p>🔹 The exact value is the integer <strong>${Math.round(Math.sqrt(sumSqInt))}</strong>.</p>` : (simpForText ? `<p>🔹 The exact value is <strong>${simpForText.outside === 1 ? '√' + simpForText.inside : simpForText.outside + '√' + simpForText.inside}</strong>, which is irrational.</p>` : '')}
          ${isHorizontal ? '<p>🔹 The points have the same y-coordinate, so the segment is horizontal and the distance equals |Δx|.</p>' : ''}
          ${isVertical ? '<p>🔹 The points have the same x-coordinate, so the segment is vertical and the distance equals |Δy|.</p>' : ''}
        </div>
      `;

      showResult(resultPanel, html);

      lastResult = { x1, y1, x2, y2 };
      requestAnimationFrame(() => drawGraph(x1, y1, x2, y2));
      trackEvent(CALC_NAME, 'calculate');
      announce(`Result: Distance is ${fmtNum(d, 6)}`);
    }

    function drawGraph(x1, y1, x2, y2) {
      const canvas = document.getElementById('graph-canvas');
      if (!canvas) return;
      const wrap = canvas.parentElement;
      const cssWidth = wrap.clientWidth - 16;
      const cssHeight = 280;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(cssWidth * dpr);
      canvas.height = Math.floor(cssHeight * dpr);
      canvas.style.width = cssWidth + 'px';
      canvas.style.height = cssHeight + 'px';
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const W = cssWidth, H = cssHeight;
      ctx.clearRect(0, 0, W, H);

      let xMin = Math.min(x1, x2, 0), xMax = Math.max(x1, x2, 0);
      let yMin = Math.min(y1, y2, 0), yMax = Math.max(y1, y2, 0);
      if (xMax - xMin < 1e-9) { xMin -= 1; xMax += 1; }
      if (yMax - yMin < 1e-9) { yMin -= 1; yMax += 1; }
      const xPad = Math.max((xMax - xMin) * 0.2, 1);
      const yPad = Math.max((yMax - yMin) * 0.2, 1);
      xMin -= xPad; xMax += xPad; yMin -= yPad; yMax += yPad;

      const sx = (x) => ((x - xMin) / (xMax - xMin)) * W;
      const sy = (y) => H - ((y - yMin) / (yMax - yMin)) * H;

      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1;
      for (let i = 0; i <= 10; i++) {
        const gx = (i / 10) * W, gy = (i / 10) * H;
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
      }

      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5;
      const axisY = sy(0), axisX = sx(0);
      if (axisY >= 0 && axisY <= H) { ctx.beginPath(); ctx.moveTo(0, axisY); ctx.lineTo(W, axisY); ctx.stroke(); }
      if (axisX >= 0 && axisX <= W) { ctx.beginPath(); ctx.moveTo(axisX, 0); ctx.lineTo(axisX, H); ctx.stroke(); }

      ctx.strokeStyle = '#cbd5e1'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(sx(x1), sy(y1)); ctx.lineTo(sx(x2), sy(y1)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx(x2), sy(y1)); ctx.lineTo(sx(x2), sy(y2)); ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = '#10b981'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(sx(x1), sy(y1)); ctx.lineTo(sx(x2), sy(y2)); ctx.stroke();

      ctx.fillStyle = '#0ea5e9'; ctx.beginPath(); ctx.arc(sx(x1), sy(y1), 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();

      ctx.fillStyle = '#8b5cf6'; ctx.beginPath(); ctx.arc(sx(x2), sy(y2), 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();

      ctx.fillStyle = '#64748b'; ctx.font = "11px 'JetBrains Mono', monospace";
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (let i = 0; i <= 4; i++) {
        const xv = xMin + (i / 4) * (xMax - xMin);
        ctx.fillText(fmtAxisLabel(xv), sx(xv), H - 14);
      }
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (let i = 0; i <= 4; i++) {
        const yv = yMin + (i / 4) * (yMax - yMin);
        ctx.fillText(fmtAxisLabel(yv), 34, sy(yv));
      }
    }

    function fmtAxisLabel(x) {
      if (Math.abs(x) < 1e-9) return '0';
      const abs = Math.abs(x);
      if (abs >= 1000 || abs < 0.01) return x.toExponential(1);
      return (Math.round(x * 100) / 100).toString();
    }

    calcBtn.addEventListener('click', calculate);
    section.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return;
      const t = e.target;
      if (t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'SUMMARY') return;
      e.preventDefault();
      calcBtn.click();
    });

    resetBtn.addEventListener('click', () => {
      [x1El, y1El, x2El, y2El].forEach(el => { el.value = ''; });
      lastResult = null;
      renderPreview();
      clearAllErrors(section);
      hideResult(resultPanel);
      if (answerLive) answerLive.textContent = '';
      trackEvent(CALC_NAME, 'reset');
    });

    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (lastResult && resultPanel.classList.contains('is-visible')) {
          drawGraph(lastResult.x1, lastResult.y1, lastResult.x2, lastResult.y2);
        }
      }, 200);
    });


    PasteQuestion.bind((question) => {
      const res = PasteQuestion.points(question);
      if (res.error) return res;
      const p = res.points;
      if (p.some(pt => (pt.x + pt.y).includes('/'))) return { error: 'Please use decimals here, for example 0.5 in place of 1/2.' };
      [[x1El, p[0].x], [y1El, p[0].y], [x2El, p[1].x], [y2El, p[1].y]].forEach(([el, v]) => PasteQuestion.fill(el, v));
      return { message: 'Read as (' + p[0].x + ', ' + p[0].y + ') and (' + p[1].x + ', ' + p[1].y + '). Check that these match your question.' };
    }, calculate);
  })();
  
