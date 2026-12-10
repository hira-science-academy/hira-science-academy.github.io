'use strict';

/* linear-equation-solver: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/linear-equation-solver.css). Helpers: assets/tools-common.js. */
function kxs(tex, opts) {
  if (window.katex) return window.katex.renderToString(tex, opts);
  return '<span>' + String(tex).replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</span>';
}

(function () {
        const { trackEvent, parseNum, showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'linear-equation-solver';

    const aEl = document.getElementById('coef-a');
    const bEl = document.getElementById('coef-b');
    const cEl = document.getElementById('coef-c');
    const eqPreview = document.getElementById('eq-preview');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.getElementById('calc-section');
    const answerLive = document.getElementById('answer-live');

    /* ---------- Reveal result (mobile-safe scroll, only on success) ---------- */
    const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;


    function announce(text) {
      if (!answerLive) return;
      answerLive.textContent = '';
      setTimeout(() => { answerLive.textContent = text; }, 60);
    }

    /* ---------- Copy button delegation ---------- */
    resultPanel.addEventListener('click', (e) => {
      const btn = e.target.closest ? e.target.closest('.copy-btn') : null;
      if (!btn) return;
      const text = btn.getAttribute('data-copy') || '';
      const done = () => { const o = btn.textContent; btn.textContent = 'Copied ✓'; btn.disabled = true; setTimeout(() => { btn.textContent = o; btn.disabled = false; }, 1400); };
      const fail = () => { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.top = '-9999px'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (_) {} document.body.removeChild(ta); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(fail); else fail();
    });

    function fmtNum(x, maxDecimals) {
      if (maxDecimals === undefined) maxDecimals = 8;
      if (!Number.isFinite(x)) return '—';
      if (Number.isInteger(x)) { if (Math.abs(x) < 1e15) return x.toLocaleString('en-US'); return x.toExponential(6); }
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
      let h1 = 1, h0 = 0, k1 = 0, k0 = 1; let b = v; const tol = 1e-9;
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

    function renderEqPreview() {
      const aStr = aEl.value.trim(), bStr = bEl.value.trim(), cStr = cEl.value.trim();
      const a = parseNum(aStr), b = parseNum(bStr), c = parseNum(cStr);
      if (aStr === '' && bStr === '' && cStr === '') { eqPreview.innerHTML = 'Equation: <span style="color:#0b1220;">a x + b = c</span>'; return; }
      let left = '';
      if (aStr !== '') { if (a === 1) left = 'x'; else if (a === -1) left = '−x'; else left = `${fmtNum(a)} x`; } else left = 'a x';
      if (bStr !== '') { if (b !== 0) { const bAbs = fmtNum(Math.abs(b)); left += (b < 0 ? ' − ' : ' + ') + bAbs; } } else left += ' + b';
      let right; if (cStr !== '') right = fmtNum(c); else right = 'c';
      eqPreview.innerHTML = `Equation: <span style="color:#0b1220;">${left} = ${right}</span>`;
    }
    aEl.addEventListener('input', renderEqPreview);
    bEl.addEventListener('input', renderEqPreview);
    cEl.addEventListener('input', renderEqPreview);

    function renderEqText(a, b, c) {
      let left = '';
      if (a === 1) left = 'x'; else if (a === -1) left = '−x'; else left = `${fmtNum(a)} x`;
      if (b !== 0) { const bAbs = fmtNum(Math.abs(b)); left += (b < 0 ? ' − ' : ' + ') + bAbs; }
      return `${left} = ${fmtNum(c)}`;
    }

    /* ---------- Graph Drawing ---------- */
    function drawGraph(container, a, b, c) {
      const canvas = document.createElement('canvas');
      canvas.width = 600; canvas.height = 300;
      canvas.style.width = '100%'; canvas.style.height = 'auto';
      
      const wrapper = document.createElement('div');
      wrapper.className = 'graph-container';
      wrapper.innerHTML = `<h4 style="font-size:0.875rem;font-weight:700;color:#334155;margin-bottom:0.5rem;">Graph of y = ${a}x + ${b}</h4>`;
      wrapper.appendChild(canvas);
      container.appendChild(wrapper);

      const ctx = canvas.getContext('2d');
      const w = canvas.width; const h = canvas.height;
      const padding = 40; const graphW = w - 2 * padding; const graphH = h - 2 * padding;

      let xMin = -10, xMax = 10;
      if (c !== undefined && a !== 0) {
        const sol = (c - b) / a;
        const range = Math.max(Math.abs(sol) * 1.5, 5);
        xMin = sol - range; xMax = sol + range;
      }

      const yAtXMin = a * xMin + b; const yAtXMax = a * xMax + b;
      let yMin = Math.min(yAtXMin, yAtXMax); let yMax = Math.max(yAtXMin, yAtXMax);
      const yPad = Math.max((yMax - yMin) * 0.2, 2);
      yMin -= yPad; yMax += yPad;
      if (yMin > 0) yMin = 0; if (yMax < 0) yMax = 0;

      const toCanvasX = (x) => padding + ((x - xMin) / (xMax - xMin)) * graphW;
      const toCanvasY = (y) => padding + graphH - ((y - yMin) / (yMax - yMin)) * graphH;

      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1;
      ctx.font = '10px Inter, sans-serif'; ctx.fillStyle = '#94a3b8';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';

      const stepX = (xMax - xMin) / 10;
      for (let x = Math.ceil(xMin / stepX) * stepX; x <= xMax; x += stepX) {
        const cx = toCanvasX(x);
        ctx.beginPath(); ctx.moveTo(cx, padding); ctx.lineTo(cx, padding + graphH); ctx.stroke();
        if (Math.abs(x) > 1e-5) ctx.fillText(x.toFixed(1), cx, padding + graphH + 4);
      }
      const stepY = (yMax - yMin) / 6;
      for (let y = Math.ceil(yMin / stepY) * stepY; y <= yMax; y += stepY) {
        const cy = toCanvasY(y);
        ctx.beginPath(); ctx.moveTo(padding, cy); ctx.lineTo(padding + graphW, cy); ctx.stroke();
        if (Math.abs(y) > 1e-5) ctx.fillText(y.toFixed(1), padding - 4, cy);
      }

      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5;
      if (yMin <= 0 && yMax >= 0) { const cy0 = toCanvasY(0); ctx.beginPath(); ctx.moveTo(padding, cy0); ctx.lineTo(padding + graphW, cy0); ctx.stroke(); }
      if (xMin <= 0 && xMax >= 0) { const cx0 = toCanvasX(0); ctx.beginPath(); ctx.moveTo(cx0, padding); ctx.lineTo(cx0, padding + graphH); ctx.stroke(); }

      ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(toCanvasX(xMin), toCanvasY(yAtXMin)); ctx.lineTo(toCanvasX(xMax), toCanvasY(yAtXMax)); ctx.stroke();

      if (a !== 0) {
        const sol = (c - b) / a; const solY = a * sol + b;
        const px = toCanvasX(sol); const py = toCanvasY(solY);
        
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 5]);
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, toCanvasY(0)); ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();

        ctx.fillStyle = '#0f172a'; ctx.font = 'bold 11px Inter, sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
        ctx.fillText(`(x = ${fmtNum(sol)}, y = ${fmtNum(solY)})`, px + 8, py - 8);
      }
    }

    function calculate() {
      clearAllErrors(section);
      const aStr = aEl.value.trim(), bStr = bEl.value.trim(), cStr = cEl.value.trim();
      let ok = true;
      if (aStr === '') { showError(aEl, 'Enter coefficient a.'); ok = false; }
      if (bStr === '') { showError(bEl, 'Enter constant b.'); ok = false; }
      if (cStr === '') { showError(cEl, 'Enter right-hand side c.'); ok = false; }
      if (!ok) { trackEvent(CALC_NAME, 'invalid_input'); return; }
      const a = parseNum(aStr), b = parseNum(bStr), c = parseNum(cStr);
      if (!Number.isFinite(a)) { showError(aEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(b)) { showError(bEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(c)) { showError(cEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      if (a === 0) {
        if (Math.abs(b - c) < 1e-12) {
          const answerPlain = 'Infinitely many solutions';
          const html = `
            <div class="answer-box">
              <div class="answer-head">
                <span class="answer-heading">Result</span>
                <button type="button" class="copy-btn" data-copy="${answerPlain}" aria-label="Copy result">Copy answer</button>
              </div>
              <div class="answer-value" style="color:#0ea5e9;font-size:1.75rem;">Infinitely many solutions</div>
            </div>
            <div class="lin-summary">
              <div class="lin-summary-unit"><div class="lin-summary-value">0</div><div class="lin-summary-label">a</div></div>
              <div class="lin-summary-unit"><div class="lin-summary-value">${fmtNum(b)}</div><div class="lin-summary-label">b</div></div>
              <div class="lin-summary-unit"><div class="lin-summary-value">${fmtNum(c)}</div><div class="lin-summary-label">c</div></div>
            </div>
            <div class="steps-block" style="margin-top:1.5rem;">
              <details open>
                <summary>Show / Hide step-by-step</summary>
                <div class="formula-label" style="margin-top:0.75rem;margin-bottom:0.5rem;">Why</div>
                <ol>
                  <li>With a = 0, the equation becomes \( 0 \cdot x + ${fmtNum(b)} = ${fmtNum(c)} \).</li>
                  <li>Which simplifies to \( ${fmtNum(b)} = ${fmtNum(c)} \).</li>
                  <li>Since \( ${fmtNum(b)} = ${fmtNum(c)} \) is a true statement, the equation is satisfied for <em>every</em> real value of x.</li>
                  <li><strong>Result: infinitely many solutions.</strong></li>
                </ol>
              </details>
            </div>
            <div class="lin-context">
              <p>🔹 The equation is an identity — both sides are always equal.</p>
              <p>🔹 Any value of x works. This is common when both sides simplify to the same expression.</p>
            </div>`;
          showResult(resultPanel, html);
          if (typeof renderMathInElement === 'function') renderMathInElement(resultPanel, { delimiters: [{left:'\(',right:'\)',display:false}], throwOnError: false });
          trackEvent(CALC_NAME, 'calculate');
          announce('Result: Infinitely many solutions.');
          return;
        } else {
          const answerPlain = 'No solution';
          const html = `
            <div class="answer-box">
              <div class="answer-head">
                <span class="answer-heading">Result</span>
                <button type="button" class="copy-btn" data-copy="${answerPlain}" aria-label="Copy result">Copy answer</button>
              </div>
              <div class="answer-value" style="color:#ef4444;font-size:1.75rem;">No solution</div>
            </div>
            <div class="lin-summary">
              <div class="lin-summary-unit"><div class="lin-summary-value">0</div><div class="lin-summary-label">a</div></div>
              <div class="lin-summary-unit"><div class="lin-summary-value">${fmtNum(b)}</div><div class="lin-summary-label">b</div></div>
              <div class="lin-summary-unit"><div class="lin-summary-value">${fmtNum(c)}</div><div class="lin-summary-label">c</div></div>
            </div>
            <div class="steps-block" style="margin-top:1.5rem;">
              <details open>
                <summary>Show / Hide step-by-step</summary>
                <div class="formula-label" style="margin-top:0.75rem;margin-bottom:0.5rem;">Why</div>
                <ol>
                  <li>With a = 0, the equation becomes \( 0 \cdot x + ${fmtNum(b)} = ${fmtNum(c)} \).</li>
                  <li>Which simplifies to \( ${fmtNum(b)} = ${fmtNum(c)} \).</li>
                  <li>Since \( ${fmtNum(b)} \neq ${fmtNum(c)} \), this is a false statement regardless of what x is.</li>
                  <li><strong>Result: no solution.</strong></li>
                </ol>
              </details>
            </div>
            <div class="lin-context">
              <p>🔹 The equation is a contradiction — the two sides can never be equal.</p>
              <p>🔹 No value of x can satisfy it.</p>
            </div>`;
          showResult(resultPanel, html);
          if (typeof renderMathInElement === 'function') renderMathInElement(resultPanel, { delimiters: [{left:'\(',right:'\)',display:false}], throwOnError: false });
          trackEvent(CALC_NAME, 'calculate');
          announce('Result: No solution.');
          return;
        }
      }

      const numerator = c - b;
      const x = numerator / a;
      const frac = decimalToFraction(x);
      let exactLatex;
      let copyValue;

      if (frac && Math.abs(frac.n) < 1e9 && frac.d < 1e9) {
        if (frac.d === 1) {
          exactLatex = String(frac.n);
          copyValue = String(frac.n);
        } else {
          exactLatex = `\\frac{${frac.n}}{${frac.d}}`;
          copyValue = `${frac.n}/${frac.d}`;
        }
      } else {
        exactLatex = fmtNum(x);
        copyValue = fmtNum(x);
      }

      const isIntegerAnswer = Number.isInteger(x);
      const isSimplified = frac && frac.d !== 1;

      // Pre-render KaTeX strings for the steps to ensure perfect display
      const katexA = kxs(fmtNum(a), { throwOnError: false });
      const katexB = kxs(fmtNum(b), { throwOnError: false });
      const katexC = kxs(fmtNum(c), { throwOnError: false });
      const katexNum = kxs(fmtNum(numerator), { throwOnError: false });
      const katexResult = kxs(exactLatex, { throwOnError: false });
      
      const step1Latex = kxs(`${renderEqText(a, b, c).replace(/[\\$]/g, '')}`, { throwOnError: false });
      const step2Latex = kxs(`${fmtNum(a)} x = ${fmtNum(c)} - (${fmtNum(b)}) = ${fmtNum(numerator)}`, { throwOnError: false });
      const step3Latex = kxs(`x = \\dfrac{${fmtNum(numerator)}}{${fmtNum(a)}}`, { throwOnError: false });
      const step4Latex = kxs(`x = ${exactLatex}`, { throwOnError: false });

      // Pre-render the context block math
      const contextEq = kxs(renderEqText(a, b, c).replace(/[\\$]/g, ''), { throwOnError: false });
      const contextCheckA = kxs(fmtNum(a), { throwOnError: false });
      const contextCheckX = kxs(fmtNum(x), { throwOnError: false });
      const contextCheckB = kxs(fmtNum(b), { throwOnError: false });
      const contextCheckRes = kxs(fmtNum(a * x + b), { throwOnError: false });
      const contextCheckC = kxs(fmtNum(c), { throwOnError: false });
      const contextSlope = kxs(`y = mx + c`, { throwOnError: false });
      const contextQuad = kxs(`a \\neq 0`, { throwOnError: false });

      const html = `
        <div class="answer-box">
          <div class="answer-head">
            <span class="answer-heading">Solution</span>
            <button type="button" class="copy-btn" data-copy="x = ${copyValue}" aria-label="Copy solution">Copy answer</button>
          </div>
          <div class="answer-value" id="main-answer-value"></div>
          ${!isIntegerAnswer ? `<p class="answer-subtext" id="main-answer-subtext"></p>` : ''}
        </div>

        <div class="lin-summary">
          <div class="lin-summary-unit"><div class="lin-summary-value">${fmtNum(a)}</div><div class="lin-summary-label">a</div></div>
          <div class="lin-summary-unit"><div class="lin-summary-value">${fmtNum(b)}</div><div class="lin-summary-label">b</div></div>
          <div class="lin-summary-unit"><div class="lin-summary-value">${fmtNum(c)}</div><div class="lin-summary-label">c</div></div>
        </div>

        <div class="steps-block" style="margin-top:1.5rem;">
          <details open>
            <summary>Show / Hide step-by-step</summary>
            <div class="formula-label" style="margin-top:0.75rem;margin-bottom:0.5rem;">Calculation Breakdown</div>
            <ol>
              <li>Start with the equation: ${step1Latex}.</li>
              <li>Subtract ${katexB} from both sides: ${step2Latex}.</li>
              <li>Divide both sides by ${katexA}: ${step3Latex}.</li>
              <li><strong>Result: ${step4Latex}</strong></li>
            </ol>
          </details>
        </div>

        <div class="lin-context">
          <p>🔹 Equation: ${contextEq}.</p>
          <p>🔹 Solution: x = <strong>${fmtNum(x)}</strong>${isSimplified ? ` (exact: ${frac.n}/${frac.d})` : ''}.</p>
          <p>🔹 Check: substitute x back — ${contextCheckA} × ${contextCheckX} + ${contextCheckB} = ${contextCheckRes}, and ${contextCheckRes} ${Math.abs(a * x + b - c) < 1e-9 ? '= ' : '≠ '}${contextCheckC} ${Math.abs(a * x + b - c) < 1e-9 ? '✓' : '⚠'}.</p>
          <p>🔹 Related tools: the <a class="cluster-link" href="slope-calculator.html">slope calculator</a> derives ${contextSlope}; the <a class="cluster-link" href="quadratic-solver.html">quadratic equation solver</a> handles the ${contextQuad} second-degree case.</p>
        </div>`;

      showResult(resultPanel, html);
      
      // Directly render KaTeX on the specific elements using the pure LaTeX string
      if (typeof katex !== 'undefined') {
        const ansVal = document.getElementById('main-answer-value');
        const ansSub = document.getElementById('main-answer-subtext');
        
        if (ansVal) {
          katex.render(`x = ${exactLatex}`, ansVal, { throwOnError: false, displayMode: false });
        }
        if (ansSub) {
          katex.render(`\\approx ${fmtNum(x)}`, ansSub, { throwOnError: false, displayMode: false });
        }
      } else {
        // KaTeX could not be loaded: still show the answer as plain text
        const ansVal = document.getElementById('main-answer-value');
        const ansSub = document.getElementById('main-answer-subtext');
        if (ansVal) ansVal.textContent = 'x = ' + copyValue;
        if (ansSub) ansSub.textContent = '\u2248 ' + fmtNum(x);
      }
      
      // Draw graph
      drawGraph(resultPanel, a, b, c);

      trackEvent(CALC_NAME, 'calculate');
      announce(`Result: x = ${copyValue}`);
    }

    calcBtn.addEventListener('click', calculate);

    // Enter-key fallback (covers all input fields)
    section.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return;
      const t = e.target;
      if (t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'SUMMARY') return;
      e.preventDefault();
      calcBtn.click();
    });

    resetBtn.addEventListener('click', () => {
      aEl.value = ''; bEl.value = ''; cEl.value = '';
      renderEqPreview();
      clearAllErrors(section);
      hideResult(resultPanel);
      if (answerLive) answerLive.textContent = '';
      trackEvent(CALC_NAME, 'reset');
    });

  })();
  
