/* triangle-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'triangle-calculator';

    const aEl = document.getElementById('side-a');
    const bEl = document.getElementById('side-b');
    const cEl = document.getElementById('side-c');
    const previewEl = document.getElementById('live-preview');
    const bannerEl = document.getElementById('inequality-banner');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.querySelector('section[aria-label="Triangle calculator inputs"]');
    const siteNav = document.querySelector('.site-header');
    const answerLive = document.getElementById('answer-live');

    let lastResult = null;

    attachCopyButton(resultPanel, CALC_NAME);

    /* ---------- Reveal result (mobile-safe scroll, only on success) ---------- */
    const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function revealResult() {
      const box = resultPanel.querySelector('.answer-box');
      if (!box) return;
      const ae = document.activeElement;
      if (coarsePointer && ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) ae.blur(); // close keyboard
      const run = (behavior) => {
        const vv = window.visualViewport;
        const vh = vv ? vv.height : window.innerHeight;
        const stickyH = (siteNav && getComputedStyle(siteNav).position === 'sticky') ? siteNav.offsetHeight : 0;
        const topLimit = stickyH + 8;
        const bottomLimit = vh - 80;
        const r = box.getBoundingClientRect();
        if (r.top >= topLimit && r.bottom <= bottomLimit) return;
        window.scrollBy({ top: r.top - (stickyH + 12), left: 0, behavior: reduceMotion ? 'auto' : behavior });
      };
      requestAnimationFrame(() => {
        run('smooth');
        if (coarsePointer) setTimeout(() => run('auto'), 350);
      });
    }

    function announce(text) {
      if (!answerLive) return;
      answerLive.textContent = '';
      setTimeout(() => { answerLive.textContent = text; }, 60);
    }

    /* ============ Number formatting ============ */
    function fmtNum(x, maxDecimals) {
      if (maxDecimals === undefined) maxDecimals = 6;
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

    /* ============ Simplify a square root ============ */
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

    /* ============ Preview ============ */
    function renderPreview() {
      const as = aEl.value.trim(), bs = bEl.value.trim(), cs = cEl.value.trim();
      const a = parseNum(as), b = parseNum(bs), c = parseNum(cs);
      bannerEl.classList.remove('is-visible');
      bannerEl.textContent = '';

      if (as === '' && bs === '' && cs === '') {
        previewEl.innerHTML = 'Preview: enter three sides';
        return;
      }
      if (as === '' || bs === '' || cs === '') {
        previewEl.innerHTML = 'Preview: fill all three sides';
        return;
      }
      if (![a, b, c].every(Number.isFinite)) {
        previewEl.innerHTML = 'Preview: sides must be valid numbers';
        return;
      }
      if (a <= 0 || b <= 0 || c <= 0) {
        previewEl.innerHTML = 'Preview: sides must be positive';
        return;
      }
      const sorted = [a, b, c].sort((x, y) => x - y);
      if (sorted[0] + sorted[1] <= sorted[2]) {
        previewEl.innerHTML = `Preview: <span style="color:#b91c1c;">${fmtNum(a)}, ${fmtNum(b)}, ${fmtNum(c)} cannot form a triangle</span>`;
        bannerEl.textContent = `Triangle inequality fails: ${fmtNum(sorted[0])} + ${fmtNum(sorted[1])} = ${fmtNum(sorted[0] + sorted[1])} ≤ ${fmtNum(sorted[2])}. A triangle with these sides does not exist.`;
        bannerEl.classList.add('is-visible');
        return;
      }
      previewEl.innerHTML = `Preview: sides a = <span style="color:#0b1220;">${fmtNum(a)}</span>, b = <span style="color:#0b1220;">${fmtNum(b)}</span>, c = <span style="color:#0b1220;">${fmtNum(c)}</span>`;
    }

    [aEl, bEl, cEl].forEach(el => el.addEventListener('input', renderPreview));

    /* ============ Main ============ */
    function calculate() {
      clearAllErrors(section);
      bannerEl.classList.remove('is-visible');
      bannerEl.textContent = '';

      const readings = [
        { el: aEl, name: 'Side a' },
        { el: bEl, name: 'Side b' },
        { el: cEl, name: 'Side c' }
      ];
      let allFilled = true;
      readings.forEach(r => {
        if (r.el.value.trim() === '') { showError(r.el, `Enter ${r.name}.`); allFilled = false; }
      });
      if (!allFilled) { trackEvent(CALC_NAME, 'invalid_input'); return; }

      const a = parseNum(aEl.value);
      const b = parseNum(bEl.value);
      const c = parseNum(cEl.value);

      if (![a, b, c].every(Number.isFinite)) {
        readings.forEach(r => {
          if (!Number.isFinite(parseNum(r.el.value))) showError(r.el, 'Enter a valid number.');
        });
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      if (a <= 0 || b <= 0 || c <= 0) {
        (a <= 0 ? aEl : b <= 0 ? bEl : cEl).focus();
        readings.forEach(r => {
          const v = parseNum(r.el.value);
          if (v <= 0) showError(r.el, 'Side length must be positive.');
        });
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const sorted = [a, b, c].sort((x, y) => x - y);
      if (sorted[0] + sorted[1] <= sorted[2]) {
        bannerEl.textContent = `Triangle inequality fails: ${fmtNum(sorted[0])} + ${fmtNum(sorted[1])} = ${fmtNum(sorted[0] + sorted[1])} ≤ ${fmtNum(sorted[2])}. No triangle with these sides exists.`;
        bannerEl.classList.add('is-visible');
        showError(cEl, 'These sides cannot form a triangle.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      /* ============ Compute ============ */
      const P = a + b + c;
      const s = P / 2;
      const heronProduct = s * (s - a) * (s - b) * (s - c);
      const area = Math.sqrt(heronProduct);

      const A = Math.acos(Math.max(-1, Math.min(1, (b * b + c * c - a * a) / (2 * b * c)))) * 180 / Math.PI;
      const B = Math.acos(Math.max(-1, Math.min(1, (a * a + c * c - b * b) / (2 * a * c)))) * 180 / Math.PI;
      const C = 180 - A - B;

      /* ============ Classification ============ */
      const EPS = 1e-9;
      const sidesEqual = (x, y) => Math.abs(x - y) < EPS;

      let bySides;
      if (sidesEqual(a, b) && sidesEqual(b, c)) bySides = 'Equilateral';
      else if (sidesEqual(a, b) || sidesEqual(b, c) || sidesEqual(a, c)) bySides = 'Isosceles';
      else bySides = 'Scalene';

      const [x, y, z] = sorted;
      const lhs = x * x + y * y;
      const rhs = z * z;
      let byAngles;
      let pythNote;
      if (Math.abs(lhs - rhs) < EPS * Math.max(1, rhs)) {
        byAngles = 'Right';
        pythNote = `${fmtNum(x)}^2 + ${fmtNum(y)}^2 = ${fmtNum(lhs)} = ${fmtNum(z)}^2`;
      } else if (lhs > rhs) {
        byAngles = 'Acute';
        pythNote = `${fmtNum(x)}^2 + ${fmtNum(y)}^2 = ${fmtNum(lhs)} > ${fmtNum(z)}^2 = ${fmtNum(rhs)}`;
      } else {
        byAngles = 'Obtuse';
        pythNote = `${fmtNum(x)}^2 + ${fmtNum(y)}^2 = ${fmtNum(lhs)} < ${fmtNum(z)}^2 = ${fmtNum(rhs)}`;
      }

      const badgeClass = `tri-type-${byAngles.toLowerCase()}`;
      const sidesBadgeClass = `tri-type-${bySides.toLowerCase()}`;

      /* ============ Exact area if perfect square ============ */
      const areaInt = Math.round(area * area);
      const isAreaPerfect = Math.abs(areaInt - heronProduct) < 1e-9 && Math.abs(Math.sqrt(areaInt) - Math.round(Math.sqrt(areaInt))) < 1e-9;
      let areaHTML;
      let areaPlain;
      if (isAreaPerfect) {
        areaHTML = `\\[ ${Math.round(Math.sqrt(areaInt))} \\]`;
        areaPlain = String(Math.round(Math.sqrt(areaInt)));
      } else if (Math.abs(areaInt - heronProduct) < 1e-9) {
        const simp = simplifySqrt(areaInt);
        if (simp.outside === 1) {
          areaHTML = `\\[ \\sqrt{${areaInt}} \\]`;
          areaPlain = `sqrt(${areaInt})`;
        } else {
          areaHTML = `\\[ ${simp.outside}\\sqrt{${simp.inside}} \\]`;
          areaPlain = `${simp.outside} sqrt(${simp.inside})`;
        }
      } else {
        areaHTML = `\\[ ${fmtNum(area, 6)} \\]`;
        areaPlain = fmtNum(area, 6);
      }

      /* ============ Render ============ */
      const html = `
        <div class="answer-box">
          <div class="answer-head">
            <span class="answer-heading">Area</span>
            <button type="button" class="copy-btn" data-copy="${areaPlain}" aria-label="Copy answer">Copy answer</button>
          </div>
          <div class="answer-value">${areaHTML}</div>
          ${!isAreaPerfect ? `<p style="text-align:center;font-size:0.9375rem;color:#64748b;font-family:'JetBrains Mono',monospace;margin-top:0.35rem;">\\(\\approx ${fmtNum(area, 10)}\\)</p>` : ''}
        </div>

        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;justify-content:center;margin-top:1rem;">
          <span class="tri-type-badge ${sidesBadgeClass}">${bySides}</span>
          <span class="tri-type-badge ${badgeClass}">${byAngles}</span>
        </div>

        <div class="tri-summary">
          <div class="tri-summary-unit">
            <div class="tri-summary-value">\\( ${fmtNum(a)} \\)</div>
            <div class="tri-summary-label">Side a</div>
          </div>
          <div class="tri-summary-unit">
            <div class="tri-summary-value">\\( ${fmtNum(b)} \\)</div>
            <div class="tri-summary-label">Side b</div>
          </div>
          <div class="tri-summary-unit">
            <div class="tri-summary-value">\\( ${fmtNum(c)} \\)</div>
            <div class="tri-summary-label">Side c</div>
          </div>
          <div class="tri-summary-unit">
            <div class="tri-summary-value">\\( ${fmtNum(P)} \\)</div>
            <div class="tri-summary-label">Perimeter</div>
          </div>
          <div class="tri-summary-unit">
            <div class="tri-summary-value">\\( ${fmtNum(s)} \\)</div>
            <div class="tri-summary-label">Semi-perimeter</div>
          </div>
          <div class="tri-summary-unit">
            <div class="tri-summary-value">\\( ${fmtNum(A, 4)}^\\circ \\)</div>
            <div class="tri-summary-label">Angle A</div>
          </div>
          <div class="tri-summary-unit">
            <div class="tri-summary-value">\\( ${fmtNum(B, 4)}^\\circ \\)</div>
            <div class="tri-summary-label">Angle B</div>
          </div>
          <div class="tri-summary-unit">
            <div class="tri-summary-value">\\( ${fmtNum(C, 4)}^\\circ \\)</div>
            <div class="tri-summary-label">Angle C</div>
          </div>
        </div>

        <div class="graph-canvas-wrap">
          <canvas id="graph-canvas" aria-label="Graph of the triangle"></canvas>
        </div>

        <div class="steps-block mt-6">
          <details open>
            <summary>Show / Hide step-by-step working</summary>
            <div class="formula-label" style="margin:0.5rem 0;">Calculation Breakdown</div>
            <ol class="mt-2 space-y-2 text-[0.95rem]">
              <li>Triangle inequality check: \\( ${fmtNum(sorted[0])} + ${fmtNum(sorted[1])} = ${fmtNum(sorted[0] + sorted[1])} > ${fmtNum(sorted[2])} \\) ✓. Valid triangle.</li>
              <li>Perimeter: \\( P = a + b + c = ${fmtNum(a)} + ${fmtNum(b)} + ${fmtNum(c)} = ${fmtNum(P)} \\).</li>
              <li>Semi-perimeter: \\( s = P / 2 = ${fmtNum(s)} \\).</li>
              <li>Heron's formula: \\( A = \\sqrt{s(s - a)(s - b)(s - c)} = \\sqrt{${fmtNum(s)} \\times ${fmtNum(s - a)} \\times ${fmtNum(s - b)} \\times ${fmtNum(s - c)}} = \\sqrt{${fmtNum(heronProduct, 6)}} \\approx ${fmtNum(area, 8)} \\).</li>
              <li>Angle A (opposite side a): \\( \\cos A = \\frac{b^2 + c^2 - a^2}{2bc} = \\frac{${fmtNum(b * b)} + ${fmtNum(c * c)} - ${fmtNum(a * a)}}{${fmtNum(2 * b * c)}} = ${fmtNum((b * b + c * c - a * a) / (2 * b * c), 6)} \\). So \\( A = \\arccos(\\dots) = ${fmtNum(A, 4)}^\\circ \\).</li>
              <li>Angle B (opposite side b): similarly, \\( B = ${fmtNum(B, 4)}^\\circ \\).</li>
              <li>Angle C (opposite side c): \\( C = 180^\\circ - A - B = ${fmtNum(C, 4)}^\\circ \\).</li>
              <li>Angle sum check: \\( A + B + C = ${fmtNum(A + B + C, 4)}^\\circ \\). Should be exactly \\(180^\\circ\\).</li>
              <li>By sides: <strong>${bySides}</strong>.</li>
              <li>By angles (Pythagorean check): \\( ${pythNote} \\), so <strong>${byAngles}</strong>.</li>
            </ol>
          </details>
        </div>

        <div class="tri-context">
          <p>🔹 Classification: <strong>${bySides}</strong> by sides, <strong>${byAngles}</strong> by angles.</p>
          <p>🔹 Angles: \\( A = ${fmtNum(A, 4)}^\\circ \\), \\( B = ${fmtNum(B, 4)}^\\circ \\), \\( C = ${fmtNum(C, 4)}^\\circ \\).</p>
          <p>🔹 Area \\(\\approx ${fmtNum(area, 8)}\\) square units. Perimeter \\(= ${fmtNum(P)}\\).</p>
          ${byAngles === 'Right' ? '<p>🔹 This is a right triangle — the Pythagorean relation holds exactly.</p>' : ''}
        </div>
      `;

      resultPanel.innerHTML = html;
      showResult(resultPanel, html);

      // Crucial: Tell KaTeX to render the newly injected math in the result panel
      if (typeof renderMathInElement === 'function') {
        renderMathInElement(resultPanel, {
          delimiters: [
            {left: '$$', right: '$$', display: true},
            {left: '$', right: '$', display: false},
            {left: '\\(', right: '\\)', display: false},
            {left: '\\[', right: '\\]', display: true}
          ],
          throwOnError: false
        });
      }

      lastResult = { a, b, c, A, B, C, area };
      requestAnimationFrame(() => drawTriangle(a, b, c, A, B, C));
      
      announce(`Result: Area is ${fmtNum(area, 4)} square units.`);
      revealResult();

      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Graph renderer ============ */
    function drawTriangle(a, b, c, Adeg, Bdeg, Cdeg) {
      const canvas = document.getElementById('graph-canvas');
      if (!canvas) return;
      const wrap = canvas.parentElement;
      const W = wrap.clientWidth - 16;
      const H = 300;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const xA = (c * c + a * a - b * b) / (2 * a);
      const yA = Math.sqrt(Math.max(0, c * c - xA * xA));

      const pts = [
        { x: 0, y: 0, label: 'B' },
        { x: a, y: 0, label: 'C' },
        { x: xA, y: yA, label: 'A' }
      ];

      const xs = pts.map(p => p.x);
      const ys = pts.map(p => p.y);
      let xMin = Math.min(...xs), xMax = Math.max(...xs);
      let yMin = Math.min(...ys), yMax = Math.max(...ys);
      const pad = Math.max(xMax - xMin, yMax - yMin) * 0.18 + 0.5;
      xMin -= pad; xMax += pad; yMin -= pad; yMax += pad;

      const sx = (x) => ((x - xMin) / (xMax - xMin)) * W;
      const sy = (y) => H - ((y - yMin) / (yMax - yMin)) * H;

      ctx.beginPath();
      ctx.moveTo(sx(pts[0].x), sy(pts[0].y));
      ctx.lineTo(sx(pts[1].x), sy(pts[1].y));
      ctx.lineTo(sx(pts[2].x), sy(pts[2].y));
      ctx.closePath();
      ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
      ctx.fill();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      pts.forEach((p, i) => {
        const colors = ['#0ea5e9', '#8b5cf6', '#10b981'];
        ctx.fillStyle = colors[i];
        ctx.beginPath();
        ctx.arc(sx(p.x), sy(p.y), 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      });

      ctx.font = "12px 'JetBrains Mono', monospace";
      ctx.fillStyle = '#0b1220';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const midBC = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      ctx.fillText(`a = ${fmtNum(a)}`, sx(midBC.x), sy(midBC.y) + 18);

      const midAC = { x: (pts[1].x + pts[2].x) / 2, y: (pts[1].y + pts[2].y) / 2 };
      ctx.fillText(`b = ${fmtNum(b)}`, sx(midAC.x) + 25, sy(midAC.y));

      const midAB = { x: (pts[0].x + pts[2].x) / 2, y: (pts[0].y + pts[2].y) / 2 };
      ctx.fillText(`c = ${fmtNum(c)}`, sx(midAB.x) - 25, sy(midAB.y));

      ctx.font = "bold 14px 'Montserrat', sans-serif";
      ctx.fillStyle = '#0b1220';
      const offsets = [{ dx: -14, dy: 14 }, { dx: 14, dy: 14 }, { dx: 0, dy: -16 }];
      pts.forEach((p, i) => {
        ctx.fillText(p.label, sx(p.x) + offsets[i].dx, sy(p.y) + offsets[i].dy);
      });
    }

    /* ============ Wiring ============ */
    calcBtn.addEventListener('click', calculate);

    // Explicit fallback for Enter key across all inputs
    section.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return;
      const t = e.target;
      if (t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'SUMMARY') return;
      e.preventDefault();
      calcBtn.click();
    });

    // Copy button delegation
    resultPanel.addEventListener('click', (e) => {
      const btn = e.target.closest('.copy-btn');
      if (!btn) return;
      copyText(btn.getAttribute('data-copy') || '', btn);
    });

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

    resetBtn.addEventListener('click', () => {
      [aEl, bEl, cEl].forEach(el => { el.value = ''; });
      lastResult = null;
      previewEl.innerHTML = 'Preview: enter three sides';
      bannerEl.classList.remove('is-visible');
      bannerEl.textContent = '';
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
          drawTriangle(lastResult.a, lastResult.b, lastResult.c, lastResult.A, lastResult.B, lastResult.C);
        }
      }, 200);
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
