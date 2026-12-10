/* pythagorean-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'pythagorean-calculator';

    const cAEl = document.getElementById('c-a');
    const cBEl = document.getElementById('c-b');
    const aCEl = document.getElementById('a-c');
    const aBEl = document.getElementById('a-b');
    const bCEl = document.getElementById('b-c');
    const bAEl = document.getElementById('b-a');

    const previewEl = document.getElementById('live-preview');
    const errorBanner = document.getElementById('error-banner');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.getElementById('calc-section');
    const siteNav = document.querySelector('.site-header');
    const answerLive = document.getElementById('answer-live');
    const modeBtns = document.querySelectorAll('.mode-toggle button');

    const panelC = document.getElementById('panel-c');
    const panelA = document.getElementById('panel-a');
    const panelB = document.getElementById('panel-b');

    let mode = 'c';
    let lastResult = null;

    attachCopyButton(resultPanel, CALC_NAME);

    /* ---------- Reveal result (mobile-safe scroll, only on success) ---------- */
    const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function revealResult() {
      const box = resultPanel.querySelector('.answer-box');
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

    /* ============ Simplify √n = outside √inside ============ */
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

    /* ============ Pythagorean triples ============ */
    const TRIPLES = [
      [3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25],
      [20, 21, 29], [9, 40, 41], [12, 35, 37], [11, 60, 61],
      [28, 45, 53], [16, 63, 65], [33, 56, 65], [48, 55, 73],
      [13, 84, 85], [36, 77, 85], [39, 80, 89], [65, 72, 97]
    ];

    function isTriple(a, b, c) {
      const sorted = [a, b, c].sort((x, y) => x - y);
      for (const t of TRIPLES) {
        const [ta, tb, tc] = t;
        const scaleCandidates = [sorted[0] / ta, sorted[1] / tb, sorted[2] / tc];
        const avg = scaleCandidates.reduce((x, y) => x + y, 0) / 3;
        if (Math.abs(avg - Math.round(avg * 1e9) / 1e9) > 1e-6) continue;
        if (Math.abs(ta * avg - sorted[0]) < 1e-6 &&
            Math.abs(tb * avg - sorted[1]) < 1e-6 &&
            Math.abs(tc * avg - sorted[2]) < 1e-6) {
          return { base: t, multiplier: avg };
        }
      }
      return null;
    }

    /* ============ Mode switching ============ */
    modeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.find;
        modeBtns.forEach(b => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        panelC.classList.toggle('hidden', mode !== 'c');
        panelA.classList.toggle('hidden', mode !== 'a');
        panelB.classList.toggle('hidden', mode !== 'b');
        clearAllErrors(section);
        hideResult(resultPanel);
        errorBanner.classList.remove('is-visible');
        errorBanner.textContent = '';
        lastResult = null;
        renderPreview();
      });
    });

    /* ============ Preview ============ */
    function renderPreview() {
      if (mode === 'c') {
        const as = cAEl.value.trim(), bs = cBEl.value.trim();
        const a = parseNum(as), b = parseNum(bs);
        if (as === '' && bs === '') { previewEl.innerHTML = 'Preview: enter the two legs'; return; }
        const aStr = Number.isFinite(a) ? fmtNum(a) : '?';
        const bStr = Number.isFinite(b) ? fmtNum(b) : '?';
        previewEl.innerHTML = `Find hypotenuse c given a = <span style="color:#0b1220;">${aStr}</span>, b = <span style="color:#0b1220;">${bStr}</span>`;
      } else if (mode === 'a') {
        const cs = aCEl.value.trim(), bs = aBEl.value.trim();
        const c = parseNum(cs), b = parseNum(bs);
        if (cs === '' && bs === '') { previewEl.innerHTML = 'Preview: enter hypotenuse and known leg'; return; }
        const cStr = Number.isFinite(c) ? fmtNum(c) : '?';
        const bStr = Number.isFinite(b) ? fmtNum(b) : '?';
        previewEl.innerHTML = `Find leg a given c = <span style="color:#0b1220;">${cStr}</span>, b = <span style="color:#0b1220;">${bStr}</span>`;
      } else {
        const cs = bCEl.value.trim(), as = bAEl.value.trim();
        const c = parseNum(cs), a = parseNum(as);
        if (cs === '' && as === '') { previewEl.innerHTML = 'Preview: enter hypotenuse and known leg'; return; }
        const cStr = Number.isFinite(c) ? fmtNum(c) : '?';
        const aStr = Number.isFinite(a) ? fmtNum(a) : '?';
        previewEl.innerHTML = `Find leg b given c = <span style="color:#0b1220;">${cStr}</span>, a = <span style="color:#0b1220;">${aStr}</span>`;
      }
    }
    [cAEl, cBEl, aCEl, aBEl, bCEl, bAEl].forEach(el => el.addEventListener('input', renderPreview));

    /* ============ Main calculate ============ */
    function calculate() {
      clearAllErrors(section);
      errorBanner.classList.remove('is-visible');
      errorBanner.textContent = '';

      if (mode === 'c') {
        const as = cAEl.value.trim(), bs = cBEl.value.trim();
        if (as === '') { showError(cAEl, 'Enter leg a.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (bs === '') { showError(cBEl, 'Enter leg b.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        const a = parseNum(as), b = parseNum(bs);
        if (!Number.isFinite(a)) { showError(cAEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (!Number.isFinite(b)) { showError(cBEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (a <= 0) { showError(cAEl, 'Leg must be positive.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (b <= 0) { showError(cBEl, 'Leg must be positive.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

        const cSq = a * a + b * b;
        const c = Math.sqrt(cSq);
        renderResult('c', a, b, c, cSq);
      } else if (mode === 'a') {
        const cs = aCEl.value.trim(), bs = aBEl.value.trim();
        if (cs === '') { showError(aCEl, 'Enter hypotenuse c.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (bs === '') { showError(aBEl, 'Enter known leg b.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        const c = parseNum(cs), b = parseNum(bs);
        if (!Number.isFinite(c)) { showError(aCEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (!Number.isFinite(b)) { showError(aBEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (c <= 0) { showError(aCEl, 'Hypotenuse must be positive.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (b <= 0) { showError(aBEl, 'Leg must be positive.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (c <= b) {
          errorBanner.textContent = `Hypotenuse must be longer than the leg. You entered c = ${fmtNum(c)} ≤ b = ${fmtNum(b)}. No real right triangle exists with these measurements.`;
          errorBanner.classList.add('is-visible');
          showError(aCEl, 'Hypotenuse must be greater than the other leg.');
          trackEvent(CALC_NAME, 'invalid_input');
          return;
        }

        const aSq = c * c - b * b;
        const a = Math.sqrt(aSq);
        renderResult('a', a, b, c, aSq);
      } else {
        const cs = bCEl.value.trim(), as = bAEl.value.trim();
        if (cs === '') { showError(bCEl, 'Enter hypotenuse c.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (as === '') { showError(bAEl, 'Enter known leg a.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        const c = parseNum(cs), a = parseNum(as);
        if (!Number.isFinite(c)) { showError(bCEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (!Number.isFinite(a)) { showError(bAEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (c <= 0) { showError(bCEl, 'Hypotenuse must be positive.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (a <= 0) { showError(bAEl, 'Leg must be positive.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (c <= a) {
          errorBanner.textContent = `Hypotenuse must be longer than the leg. You entered c = ${fmtNum(c)} ≤ a = ${fmtNum(a)}. No real right triangle exists with these measurements.`;
          errorBanner.classList.add('is-visible');
          showError(bCEl, 'Hypotenuse must be greater than the other leg.');
          trackEvent(CALC_NAME, 'invalid_input');
          return;
        }

        const bSq = c * c - a * a;
        const b = Math.sqrt(bSq);
        renderResult('b', a, b, c, bSq);
      }
    }

    /* ============ Result renderer ============ */
    function renderResult(unknown, a, b, c, sqValue) {
      const unknownValue = unknown === 'c' ? c : (unknown === 'a' ? a : b);
      const unknownLabel = unknown === 'c' ? 'c (hypotenuse)' : (unknown === 'a' ? 'a (leg)' : 'b (leg)');

      const sqInt = Math.round(sqValue);
      const isPerfect = Math.abs(sqInt - sqValue) < 1e-9 && Math.abs(Math.sqrt(sqInt) - Math.round(Math.sqrt(sqInt))) < 1e-9;

      let exactHTML;
      let exactPlain;
      if (isPerfect) {
        exactHTML = `<span style="font-weight:800;">${Math.round(Math.sqrt(sqInt))}</span>`;
        exactPlain = `${Math.round(Math.sqrt(sqInt))}`;
      } else if (Math.abs(sqInt - sqValue) < 1e-9) {
        const simp = simplifySqrt(sqInt);
        if (simp.outside === 1) {
          exactHTML = `<span style="font-weight:800;">√${sqInt}</span>`;
          exactPlain = `√${sqInt}`;
        } else {
          exactHTML = `<span style="font-weight:800;">${simp.outside}√${simp.inside}</span>`;
          exactPlain = `${simp.outside}√${simp.inside}`;
        }
      } else {
        exactHTML = `<span style="font-weight:800;">${fmtNum(unknownValue, 6)}</span>`;
        exactPlain = fmtNum(unknownValue, 6);
      }

      const isIrrational = !isPerfect;
      const triple = isPerfect ? isTriple(a, b, c) : null;

      let stepsHTML = '';
      if (unknown === 'c') {
        stepsHTML = `
          <ol>
            <li>Known legs: a = ${fmtNum(a)}, b = ${fmtNum(b)}.</li>
            <li>Apply Pythagoras: c² = a² + b² = ${fmtNum(a)}² + ${fmtNum(b)}².</li>
            <li>Square each: a² = ${fmtNum(a * a)}, b² = ${fmtNum(b * b)}.</li>
            <li>Sum: c² = ${fmtNum(a * a)} + ${fmtNum(b * b)} = <strong>${fmtNum(a * a + b * b)}</strong>.</li>
            <li>Take the square root: c = √${fmtNum(a * a + b * b)}${isPerfect ? ` = <strong>${Math.round(c)}</strong>` : (Math.abs(sqInt - sqValue) < 1e-9 ? ` = <strong>${simplifySqrt(sqInt).outside === 1 ? '' : simplifySqrt(sqInt).outside}√${simplifySqrt(sqInt).inside}</strong>` : ` ≈ <strong>${fmtNum(c, 8)}</strong>`)}.</li>
            <li>Check: a² + b² = ${fmtNum(a * a + b * b)}, and c² = ${fmtNum(c * c, 6)}. They match ${Math.abs(c * c - (a * a + b * b)) < 1e-9 ? '✓' : '⚠'}</li>
          </ol>
        `;
      } else if (unknown === 'a') {
        stepsHTML = `
          <ol>
            <li>Known: hypotenuse c = ${fmtNum(c)}, known leg b = ${fmtNum(b)}.</li>
            <li>Rearranged Pythagoras: a² = c² − b².</li>
            <li>Square each: c² = ${fmtNum(c * c)}, b² = ${fmtNum(b * b)}.</li>
            <li>Difference: a² = ${fmtNum(c * c)} − ${fmtNum(b * b)} = <strong>${fmtNum(c * c - b * b)}</strong>.</li>
            <li>Take the square root: a = √${fmtNum(c * c - b * b)}${isPerfect ? ` = <strong>${Math.round(a)}</strong>` : ` ≈ <strong>${fmtNum(a, 8)}</strong>`}.</li>
            <li>Check: a² + b² = ${fmtNum(a * a + b * b, 6)}, and c² = ${fmtNum(c * c, 6)}. They match ${Math.abs(a * a + b * b - c * c) < 1e-9 ? '✓' : '⚠'}</li>
          </ol>
        `;
      } else {
        stepsHTML = `
          <ol>
            <li>Known: hypotenuse c = ${fmtNum(c)}, known leg a = ${fmtNum(a)}.</li>
            <li>Rearranged Pythagoras: b² = c² − a².</li>
            <li>Square each: c² = ${fmtNum(c * c)}, a² = ${fmtNum(a * a)}.</li>
            <li>Difference: b² = ${fmtNum(c * c)} − ${fmtNum(a * a)} = <strong>${fmtNum(c * c - a * a)}</strong>.</li>
            <li>Take the square root: b = √${fmtNum(c * c - a * a)}${isPerfect ? ` = <strong>${Math.round(b)}</strong>` : ` ≈ <strong>${fmtNum(b, 8)}</strong>`}.</li>
            <li>Check: a² + b² = ${fmtNum(a * a + b * b, 6)}, and c² = ${fmtNum(c * c, 6)}. They match ${Math.abs(a * a + b * b - c * c) < 1e-9 ? '✓' : '⚠'}</li>
          </ol>
        `;
      }

      let tripleBadgeHTML = '';
      if (triple) {
        tripleBadgeHTML = `<div style="text-align:center;"><span class="pyth-triple-badge">Pythagorean triple: (${fmtNum(triple.base[0] * triple.multiplier)}, ${fmtNum(triple.base[1] * triple.multiplier)}, ${fmtNum(triple.base[2] * triple.multiplier)})</span></div>`;
      }

      const answerPlain = `${unknown} = ${exactPlain} (≈ ${fmtNum(unknownValue, 10)})`;

      const html = `
        <div class="answer-box">
          <div class="answer-head">
            <span class="answer-heading">${unknownLabel} = ${isPerfect ? Math.round(unknownValue) : fmtNum(unknownValue, 8)}</span>
            <button type="button" class="copy-btn" data-copy="${answerPlain}" aria-label="Copy answer">Copy answer</button>
          </div>
          <div class="answer-value">${unknown} = ${exactHTML}</div>
          ${isIrrational ? `<p style="text-align:center;font-size:0.9375rem;color:#64748b;font-family:'JetBrains Mono',monospace;margin-top:0.35rem;">≈ ${fmtNum(unknownValue, 10)}</p>` : ''}
          ${tripleBadgeHTML}
        </div>

        <div class="pyth-summary">
          <div class="pyth-summary-unit">
            <div class="pyth-summary-value">${fmtNum(a)}</div>
            <div class="pyth-summary-label">Leg a</div>
          </div>
          <div class="pyth-summary-unit">
            <div class="pyth-summary-value">${fmtNum(b)}</div>
            <div class="pyth-summary-label">Leg b</div>
          </div>
          <div class="pyth-summary-unit">
            <div class="pyth-summary-value">${fmtNum(c, 6)}</div>
            <div class="pyth-summary-label">Hypotenuse c</div>
          </div>
        </div>

        <div class="tri-diagram-wrap">
          <canvas id="tri-canvas" role="img" aria-label="Right triangle diagram with legs a = ${fmtNum(a, 4)}, b = ${fmtNum(b, 4)} and hypotenuse c = ${fmtNum(c, 4)}"></canvas>
        </div>

        <div class="steps-block" style="margin-top:1.5rem;">
          <details open>
            <summary>Show / Hide step-by-step working</summary>
            <div class="formula-label" style="margin-bottom:0.5rem;margin-top:0.75rem;">Calculation Breakdown</div>
            ${stepsHTML}
          </details>
        </div>

        <div class="pyth-context">
          <p>🔹 The right angle is between legs a and b; the hypotenuse c is opposite the right angle and is the longest side.</p>
          <p>🔹 Verification: a² + b² = ${fmtNum(a * a + b * b, 6)}, c² = ${fmtNum(c * c, 6)}. ${Math.abs(a * a + b * b - c * c) < 1e-9 ? 'They match ✓' : 'Mismatch ⚠'}</p>
          ${isPerfect ? `<p>🔹 The result is exact: ${unknown} = ${Math.round(unknownValue)}.</p>` : `<p>🔹 The result is irrational: ${unknown} = √${sqInt}${simplifySqrt(sqInt).outside > 1 ? ` = ${simplifySqrt(sqInt).outside}√${simplifySqrt(sqInt).inside}` : ''}, approximately ${fmtNum(unknownValue, 10)}.</p>`}
        </div>
      `;

      resultPanel.innerHTML = html;
      showResult(resultPanel, html);

      lastResult = { a, b, c, unknown };
      requestAnimationFrame(() => drawTriangle(a, b, c, unknown));

      trackEvent(CALC_NAME, 'calculate');
      announce(`Result: ${unknown} = ${exactPlain}, approximately ${fmtNum(unknownValue, 6)}`);
      revealResult();
    }

    /* ============ Triangle diagram ============ */
    function drawTriangle(a, b, c, unknown) {
      const canvas = document.getElementById('tri-canvas');
      if (!canvas) return;
      const wrap = canvas.parentElement;
      const W = wrap.clientWidth - 16, H = 300;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const marginX = 60, marginY = 50;
      const availW = W - 2 * marginX;
      const availH = H - 2 * marginY;
      const ratio = a / b;
      let drawA, drawB;
      if (ratio > availW / availH) { drawA = availW; drawB = drawA / ratio; }
      else { drawB = availH; drawA = drawB * ratio; }

      const x0 = (W - drawA) / 2;
      const y0 = (H + drawB) / 2;

      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + drawA, y0);
      ctx.lineTo(x0, y0 - drawB);
      ctx.closePath();
      ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
      ctx.fill();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      const rAngle = 14;
      ctx.beginPath();
      ctx.moveTo(x0 + rAngle, y0);
      ctx.lineTo(x0 + rAngle, y0 - rAngle);
      ctx.lineTo(x0, y0 - rAngle);
      ctx.strokeStyle = '#0b1220';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = "bold 13px 'JetBrains Mono', monospace";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = unknown === 'a' ? '#10b981' : '#0b1220';
      ctx.fillText(`a = ${fmtNum(a, 4)}`, x0 + drawA / 2, y0 + 18);

      ctx.save();
      ctx.translate(x0 - 24, y0 - drawB / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = unknown === 'b' ? '#10b981' : '#0b1220';
      ctx.fillText(`b = ${fmtNum(b, 4)}`, 0, 0);
      ctx.restore();

      const mx = (x0 + drawA + x0) / 2;
      const my = (y0 + y0 - drawB) / 2;
      const angle = Math.atan2(-drawB, -drawA);
      const perpAngle = angle + Math.PI / 2;
      const off = 22;
      const lx = mx + off * Math.cos(perpAngle);
      const ly = my + off * Math.sin(perpAngle);
      ctx.fillStyle = unknown === 'c' ? '#10b981' : '#0b1220';
      ctx.fillText(`c = ${fmtNum(c, 4)}`, lx, ly);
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

    resetBtn.addEventListener('click', () => {
      [cAEl, cBEl, aCEl, aBEl, bCEl, bAEl].forEach(el => { el.value = ''; });
      mode = 'c';
      modeBtns.forEach(b => {
        const active = b.dataset.find === 'c';
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      panelC.classList.remove('hidden');
      panelA.classList.add('hidden');
      panelB.classList.add('hidden');
      previewEl.innerHTML = 'Preview: enter the two known sides';
      errorBanner.classList.remove('is-visible');
      errorBanner.textContent = '';
      hideResult(resultPanel);
      clearAllErrors(section);
      lastResult = null;
      if (answerLive) answerLive.textContent = '';
      trackEvent(CALC_NAME, 'reset');
    });

    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (lastResult && resultPanel.classList.contains('is-visible')) {
          drawTriangle(lastResult.a, lastResult.b, lastResult.c, lastResult.unknown);
        }
      }, 200);
    });


    // Initial preview
    renderPreview();
  })();
