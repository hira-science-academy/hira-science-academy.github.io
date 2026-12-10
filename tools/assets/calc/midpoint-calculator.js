/* midpoint-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, parseNum, showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'midpoint-calculator';

    const x1El = document.getElementById('x1');
    const y1El = document.getElementById('y1');
    const x2El = document.getElementById('x2');
    const y2El = document.getElementById('y2');
    const pxEl = document.getElementById('px');
    const pyEl = document.getElementById('py');
    const mxEl = document.getElementById('mx');
    const myEl = document.getElementById('my');
    const previewEl = document.getElementById('live-preview');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.getElementById('calc-section');
    const siteNav = document.querySelector('.site-header');
    const answerLive = document.getElementById('answer-live');
    const modeBtns = document.querySelectorAll('.mode-toggle button');
    const panelMidpoint = document.getElementById('panel-midpoint');
    const panelEndpoint = document.getElementById('panel-endpoint');

    let mode = 'midpoint';
    let lastResult = null;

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
        const o = btn.textContent;
        btn.textContent = 'Copied ✓';
        btn.disabled = true;
        setTimeout(() => { btn.textContent = o; btn.disabled = false; }, 1400);
      };
      const fail = () => {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (_) {}
        document.body.removeChild(ta);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(fail);
      else fail();
    }

    resultPanel.addEventListener('click', (e) => {
      const btn = e.target.closest ? e.target.closest('.copy-btn') : null;
      if (!btn) return;
      copyText(btn.getAttribute('data-copy') || '', btn);
    });

    function fmtNum(x, maxDecimals) {
      if (maxDecimals === undefined) maxDecimals = 6;
      if (!Number.isFinite(x)) return '—';
      if (Number.isInteger(x)) { if (Math.abs(x) < 1e15) return x.toLocaleString('en-US'); return x.toExponential(6); }
      const abs = Math.abs(x);
      if (abs < 1e-6 || abs >= 1e12) return x.toExponential(6);
      let s = x.toFixed(maxDecimals).replace(/0+$/, '');
      if (s.endsWith('.')) s = s.slice(0, -1);
      return s;
    }
    function gcd(a, b) { a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b)); while (b) { const t = b; b = a % b; a = t; } return a || 1; }
    function decimalToFraction(x) {
      if (!Number.isFinite(x)) return null;
      if (Number.isInteger(x)) return { n: x, d: 1 };
      const sign = x < 0 ? -1 : 1;
      const v = Math.abs(x);
      let h1 = 1, h0 = 0, k1 = 0, k0 = 1, b = v;
      for (let i = 0; i < 20; i++) {
        const a = Math.floor(b);
        const h2 = a * h1 + h0, k2 = a * k1 + k0;
        h0 = h1; h1 = h2; k0 = k1; k1 = k2;
        if (Math.abs(v - h1 / k1) < 1e-9) break;
        const frac = b - a; if (frac < 1e-12) break; b = 1 / frac;
      }
      if (k1 === 0) return null;
      const g = gcd(h1, k1);
      return { n: sign * h1 / g, d: k1 / g };
    }
    function formatCoord(x) {
      if (!Number.isFinite(x)) return '—';
      if (Number.isInteger(x)) return String(x);
      const frac = decimalToFraction(x);
      if (frac && Math.abs(frac.n) < 1e6 && frac.d < 1e6 && frac.d !== 1) return `${frac.n}/${frac.d}`;
      return fmtNum(x, 6);
    }

    modeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        modeBtns.forEach(b => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        panelMidpoint.classList.toggle('hidden', mode !== 'midpoint');
        panelEndpoint.classList.toggle('hidden', mode !== 'endpoint');
        clearAllErrors(section);
        hideResult(resultPanel);
        lastResult = null;
        renderPreview();
      });
    });

    function renderPreview() {
      if (mode === 'midpoint') {
        const x1s = x1El.value.trim(), y1s = y1El.value.trim();
        const x2s = x2El.value.trim(), y2s = y2El.value.trim();
        const x1 = parseNum(x1s), y1 = parseNum(y1s), x2 = parseNum(x2s), y2 = parseNum(y2s);
        if (x1s === '' && y1s === '' && x2s === '' && y2s === '') { previewEl.innerHTML = 'Preview: fill the four coordinates'; return; }
        const p1 = (x1s !== '' && y1s !== '' && Number.isFinite(x1) && Number.isFinite(y1)) ? `(${fmtNum(x1)}, ${fmtNum(y1)})` : '(x₁, y₁)';
        const p2 = (x2s !== '' && y2s !== '' && Number.isFinite(x2) && Number.isFinite(y2)) ? `(${fmtNum(x2)}, ${fmtNum(y2)})` : '(x₂, y₂)';
        previewEl.innerHTML = `Midpoint of <span style="color:#0b1220;">${p1}</span> and <span style="color:#0b1220;">${p2}</span>`;
      } else {
        const pxs = pxEl.value.trim(), pys = pyEl.value.trim();
        const mxs = mxEl.value.trim(), mys = myEl.value.trim();
        const px = parseNum(pxs), py = parseNum(pys), mx = parseNum(mxs), my = parseNum(mys);
        if (pxs === '' && pys === '' && mxs === '' && mys === '') { previewEl.innerHTML = 'Preview: fill the known endpoint and midpoint'; return; }
        const pStr = (pxs !== '' && pys !== '' && Number.isFinite(px) && Number.isFinite(py)) ? `(${fmtNum(px)}, ${fmtNum(py)})` : 'P';
        const mStr = (mxs !== '' && mys !== '' && Number.isFinite(mx) && Number.isFinite(my)) ? `(${fmtNum(mx)}, ${fmtNum(my)})` : 'M';
        previewEl.innerHTML = `Find endpoint Q given P = <span style="color:#0b1220;">${pStr}</span> and midpoint M = <span style="color:#0b1220;">${mStr}</span>`;
      }
    }

    [x1El, y1El, x2El, y2El, pxEl, pyEl, mxEl, myEl].forEach(el => el.addEventListener('input', renderPreview));

    function calculate() {
      clearAllErrors(section);
      if (mode === 'midpoint') calcMidpoint(); else calcEndpoint();
    }

    function calcMidpoint() {
      const readings = [
        { el: x1El, name: 'x₁' }, { el: y1El, name: 'y₁' },
        { el: x2El, name: 'x₂' }, { el: y2El, name: 'y₂' }
      ];
      let ok = true;
      readings.forEach(r => { if (r.el.value.trim() === '') { showError(r.el, `Enter ${r.name}.`); ok = false; } });
      if (!ok) { trackEvent(CALC_NAME, 'invalid_input'); return; }
      const x1 = parseNum(x1El.value), y1 = parseNum(y1El.value);
      const x2 = parseNum(x2El.value), y2 = parseNum(y2El.value);
      if (![x1, y1, x2, y2].every(Number.isFinite)) {
        readings.forEach(r => { if (!Number.isFinite(parseNum(r.el.value))) showError(r.el, 'Enter a valid number.'); });
        trackEvent(CALC_NAME, 'invalid_input'); return;
      }

      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const mxStr = formatCoord(mx), myStr = formatCoord(my);
      const dx = x2 - x1, dy = y2 - y1;
      const segLen = Math.sqrt(dx * dx + dy * dy);

      const answerText = `M = (${mxStr}, ${myStr})`;

      const html = `
        <div class="answer-box">
          <div class="answer-head">
            <span class="answer-heading">Result</span>
            <button type="button" class="copy-btn" data-copy="${answerText}" aria-label="Copy answer">Copy answer</button>
          </div>
          <div class="answer-value">M = (${mxStr}, ${myStr})</div>
        </div>

        <div class="mid-summary">
          <div class="mid-summary-unit"><div class="mid-summary-value">${fmtNum(x1)}</div><div class="mid-summary-label">x₁</div></div>
          <div class="mid-summary-unit"><div class="mid-summary-value">${fmtNum(y1)}</div><div class="mid-summary-label">y₁</div></div>
          <div class="mid-summary-unit"><div class="mid-summary-value">${fmtNum(x2)}</div><div class="mid-summary-label">x₂</div></div>
          <div class="mid-summary-unit"><div class="mid-summary-value">${fmtNum(y2)}</div><div class="mid-summary-label">y₂</div></div>
          <div class="mid-summary-unit"><div class="mid-summary-value">(${mxStr}, ${myStr})</div><div class="mid-summary-label">Midpoint</div></div>
          <div class="mid-summary-unit"><div class="mid-summary-value">${fmtNum(segLen, 6)}</div><div class="mid-summary-label">Segment length</div></div>
        </div>

        <div class="graph-canvas-wrap">
          <canvas id="graph-canvas" aria-label="Graph showing endpoints and midpoint with ordered-pair labels"></canvas>
          <div class="graph-legend">
            <span><span class="legend-dot" style="background:#0ea5e9;"></span>P₁ (${fmtNum(x1)}, ${fmtNum(y1)})</span>
            <span><span class="legend-dot" style="background:#8b5cf6;"></span>P₂ (${fmtNum(x2)}, ${fmtNum(y2)})</span>
            <span><span class="legend-dot" style="background:#10b981;"></span>M (${mxStr}, ${myStr})</span>
          </div>
        </div>

        <div class="steps-block" style="margin-top:1.5rem;">
          <details open>
            <summary>Show / Hide step-by-step working</summary>
            <div class="formula-label" style="margin-top:0.75rem;margin-bottom:0.5rem;">Calculation Breakdown</div>
            <ol>
              <li>Endpoints: P₁ = (${fmtNum(x1)}, ${fmtNum(y1)}), P₂ = (${fmtNum(x2)}, ${fmtNum(y2)}).</li>
              <li>x-coordinate: (x₁ + x₂) / 2 = (${fmtNum(x1)} + ${fmtNum(x2)}) / 2 = ${fmtNum(x1 + x2)} / 2 = <strong>${mxStr}</strong>.</li>
              <li>y-coordinate: (y₁ + y₂) / 2 = (${fmtNum(y1)} + ${fmtNum(y2)}) / 2 = ${fmtNum(y1 + y2)} / 2 = <strong>${myStr}</strong>.</li>
              <li>Midpoint M = <strong>(${mxStr}, ${myStr})</strong>.</li>
              <li>Check: distance from M to P₁ = ${fmtNum(Math.sqrt(Math.pow(mx - x1, 2) + Math.pow(my - y1, 2)), 6)}, distance from M to P₂ = ${fmtNum(Math.sqrt(Math.pow(mx - x2, 2) + Math.pow(my - y2, 2)), 6)}. They match ✓</li>
            </ol>
          </details>
        </div>

        <div class="mid-context">
          <p>🔹 The midpoint divides the segment into two equal halves.</p>
          <p>🔹 Total segment length = <strong>${fmtNum(segLen, 8)}</strong>, so each half is <strong>${fmtNum(segLen / 2, 8)}</strong>. See the <a class="cluster-link" href="distance-calculator.html">distance between two points calculator</a> for the full distance formula.</p>
          <p>🔹 The midpoint is the average of the two endpoints — it lies exactly halfway along the segment.</p>
        </div>`;

      resultPanel.innerHTML = html;
      showResult(resultPanel, html);

      lastResult = { mode: 'midpoint', x1, y1, x2, y2, mx, my };
      requestAnimationFrame(() => drawGraphMidpoint(x1, y1, x2, y2, mx, my));

      trackEvent(CALC_NAME, 'calculate');
      announce(`Result: Midpoint M = (${mxStr}, ${myStr}).`);
      revealResult();
    }

    function calcEndpoint() {
      const readings = [
        { el: pxEl, name: 'x₁' }, { el: pyEl, name: 'y₁' },
        { el: mxEl, name: 'mx' }, { el: myEl, name: 'my' }
      ];
      let ok = true;
      readings.forEach(r => { if (r.el.value.trim() === '') { showError(r.el, `Enter ${r.name}.`); ok = false; } });
      if (!ok) { trackEvent(CALC_NAME, 'invalid_input'); return; }
      const px = parseNum(pxEl.value), py = parseNum(pyEl.value);
      const mx = parseNum(mxEl.value), my = parseNum(myEl.value);
      if (![px, py, mx, my].every(Number.isFinite)) {
        readings.forEach(r => { if (!Number.isFinite(parseNum(r.el.value))) showError(r.el, 'Enter a valid number.'); });
        trackEvent(CALC_NAME, 'invalid_input'); return;
      }

      const qx = 2 * mx - px;
      const qy = 2 * my - py;
      const qxStr = formatCoord(qx), qyStr = formatCoord(qy);
      const dx = qx - px, dy = qy - py;
      const segLen = Math.sqrt(dx * dx + dy * dy);

      const answerText = `Q = (${qxStr}, ${qyStr})`;

      const html = `
        <div class="answer-box">
          <div class="answer-head">
            <span class="answer-heading">Missing endpoint</span>
            <button type="button" class="copy-btn" data-copy="${answerText}" aria-label="Copy answer">Copy answer</button>
          </div>
          <div class="answer-value">Q = (${qxStr}, ${qyStr})</div>
        </div>

        <div class="mid-summary">
          <div class="mid-summary-unit"><div class="mid-summary-value">${fmtNum(px)}</div><div class="mid-summary-label">x₁ (known)</div></div>
          <div class="mid-summary-unit"><div class="mid-summary-value">${fmtNum(py)}</div><div class="mid-summary-label">y₁ (known)</div></div>
          <div class="mid-summary-unit"><div class="mid-summary-value">${fmtNum(mx)}</div><div class="mid-summary-label">mx</div></div>
          <div class="mid-summary-unit"><div class="mid-summary-value">${fmtNum(my)}</div><div class="mid-summary-label">my</div></div>
          <div class="mid-summary-unit"><div class="mid-summary-value">(${qxStr}, ${qyStr})</div><div class="mid-summary-label">Q (unknown)</div></div>
          <div class="mid-summary-unit"><div class="mid-summary-value">${fmtNum(segLen, 6)}</div><div class="mid-summary-label">Segment length</div></div>
        </div>

        <div class="graph-canvas-wrap">
          <canvas id="graph-canvas" aria-label="Graph showing known endpoint, midpoint, and missing endpoint with ordered-pair labels"></canvas>
          <div class="graph-legend">
            <span><span class="legend-dot" style="background:#0ea5e9;"></span>P (${fmtNum(px)}, ${fmtNum(py)})</span>
            <span><span class="legend-dot" style="background:#10b981;"></span>M (${fmtNum(mx)}, ${fmtNum(my)})</span>
            <span><span class="legend-dot" style="background:#f59e0b;"></span>Q (${qxStr}, ${qyStr})</span>
          </div>
        </div>

        <div class="steps-block" style="margin-top:1.5rem;">
          <details open>
            <summary>Show / Hide step-by-step working</summary>
            <div class="formula-label" style="margin-top:0.75rem;margin-bottom:0.5rem;">Calculation Breakdown</div>
            <ol>
              <li>Known endpoint: P = (${fmtNum(px)}, ${fmtNum(py)}).</li>
              <li>Midpoint: M = (${fmtNum(mx)}, ${fmtNum(my)}).</li>
              <li>Reverse midpoint formula: Q = 2M − P.</li>
              <li>x-coordinate: qx = 2 × mx − x₁ = 2 × ${fmtNum(mx)} − ${fmtNum(px)} = ${fmtNum(2 * mx)} − ${fmtNum(px)} = <strong>${qxStr}</strong>.</li>
              <li>y-coordinate: qy = 2 × my − y₁ = 2 × ${fmtNum(my)} − ${fmtNum(py)} = ${fmtNum(2 * my)} − ${fmtNum(py)} = <strong>${qyStr}</strong>.</li>
              <li><strong>Q = (${qxStr}, ${qyStr})</strong>.</li>
              <li>Check: midpoint of P and Q = ((${fmtNum(px)} + ${fmtNum(qx)}) / 2, (${fmtNum(py)} + ${fmtNum(qy)}) / 2) = (${fmtNum((px + qx) / 2)}, ${fmtNum((py + qy) / 2)}) ${Math.abs((px + qx) / 2 - mx) < 1e-9 && Math.abs((py + qy) / 2 - my) < 1e-9 ? '= M ✓' : '⚠'}.</li>
            </ol>
          </details>
        </div>

        <div class="mid-context">
          <p>🔹 The unknown endpoint Q = (${qxStr}, ${qyStr}).</p>
          <p>🔹 Total segment length P → Q = <strong>${fmtNum(segLen, 8)}</strong>, half of which is <strong>${fmtNum(segLen / 2, 8)}</strong> (see the <a class="cluster-link" href="distance-calculator.html">distance calculator</a>).</p>
          <p>🔹 The midpoint is the average of the endpoints, so the missing endpoint is found by doubling the midpoint and subtracting the known endpoint.</p>
        </div>`;

      resultPanel.innerHTML = html;
      showResult(resultPanel, html);

      lastResult = { mode: 'endpoint', px, py, mx, my, qx, qy };
      requestAnimationFrame(() => drawGraphEndpoint(px, py, mx, my, qx, qy));

      trackEvent(CALC_NAME, 'calculate');
      announce(`Result: Missing endpoint Q = (${qxStr}, ${qyStr}).`);
      revealResult();
    }

    /* ---------- Canvas setup and drawing ---------- */
    function setupCanvas() {
      const canvas = document.getElementById('graph-canvas');
      if (!canvas) return null;
      const wrap = canvas.parentElement;
      const cssWidth = wrap.clientWidth - 16, cssHeight = 320;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(cssWidth * dpr);
      canvas.height = Math.floor(cssHeight * dpr);
      canvas.style.width = cssWidth + 'px';
      canvas.style.height = cssHeight + 'px';
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssWidth, cssHeight);
      return { canvas, ctx, W: cssWidth, H: cssHeight };
    }
    function computeScales(xs, ys, W, H) {
      let xMin = Math.min(...xs, 0), xMax = Math.max(...xs, 0);
      let yMin = Math.min(...ys, 0), yMax = Math.max(...ys, 0);
      if (xMax - xMin < 1e-9) { xMin -= 1; xMax += 1; }
      if (yMax - yMin < 1e-9) { yMin -= 1; yMax += 1; }
      const xPad = Math.max((xMax - xMin) * 0.25, 1);
      const yPad = Math.max((yMax - yMin) * 0.25, 1);
      xMin -= xPad; xMax += xPad; yMin -= yPad; yMax += yPad;
      const sx = x => ((x - xMin) / (xMax - xMin)) * W;
      const sy = y => H - ((y - yMin) / (yMax - yMin)) * H;
      return { sx, sy };
    }
    function drawGrid(ctx, W, H, sx, sy) {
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
    }
    function drawSegment(ctx, sx, sy, x1, y1, x2, y2, color, dash) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      if (dash) ctx.setLineDash(dash); else ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(sx(x1), sy(y1)); ctx.lineTo(sx(x2), sy(y2)); ctx.stroke();
      ctx.setLineDash([]);
    }
    function drawPoint(ctx, sx, sy, x, y, color, radius, label, labelOffset) {
      radius = radius || 6;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(sx(x), sy(y), radius, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      if (label) {
        const dx = (labelOffset && labelOffset.dx) || 0;
        const dy = (labelOffset && labelOffset.dy) || -14;
        ctx.font = "bold 12px 'JetBrains Mono', monospace";
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const px = sx(x) + dx, py = sy(y) + dy;
        const tw = ctx.measureText(label).width;
        // background pill
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        const padX = 6, padY = 3, r = 4;
        const bx = px - tw / 2 - padX, by = py - 8 - padY;
        const bw = tw + padX * 2, bh = 16 + padY * 2;
        // rounded rect
        ctx.beginPath();
        ctx.moveTo(bx + r, by);
        ctx.lineTo(bx + bw - r, by);
        ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + r);
        ctx.lineTo(bx + bw, by + bh - r);
        ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - r, by + bh);
        ctx.lineTo(bx + r, by + bh);
        ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - r);
        ctx.lineTo(bx, by + r);
        ctx.quadraticCurveTo(bx, by, bx + r, by);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.stroke();
        // text
        ctx.fillStyle = color;
        ctx.fillText(label, px, py);
      }
    }
    function drawHalfMarker(ctx, sx, sy, x1, y1, x2, y2) {
      // Small "1/2" ticks along the segment at each quarter of the way
      const mx1 = x1 + (x2 - x1) * 0.25;
      const my1 = y1 + (y2 - y1) * 0.25;
      const mx2 = x1 + (x2 - x1) * 0.75;
      const my2 = y1 + (y2 - y1) * 0.75;
      const tickDx = -(y2 - y1), tickDy = (x2 - x1);
      const len = Math.hypot(tickDx, tickDy) || 1;
      const ux = tickDx / len * 6, uy = tickDy / len * 6;
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.8;
      [ [mx1, my1], [mx2, my2] ].forEach(([x, y]) => {
        ctx.beginPath();
        ctx.moveTo(sx(x) - ux, sy(y) - uy);
        ctx.lineTo(sx(x) + ux, sy(y) + uy);
        ctx.stroke();
      });
    }

    function drawGraphMidpoint(x1, y1, x2, y2, mx, my) {
      const s = setupCanvas();
      if (!s) return;
      const { ctx, W, H } = s;
      const { sx, sy } = computeScales([x1, x2, mx], [y1, y2, my], W, H);
      drawGrid(ctx, W, H, sx, sy);
      drawSegment(ctx, sx, sy, x1, y1, x2, y2, '#10b981');
      drawHalfMarker(ctx, sx, sy, x1, y1, x2, y2);
      drawPoint(ctx, sx, sy, x1, y1, '#0ea5e9', 7, `P₁ (${fmtNum(x1)}, ${fmtNum(y1)})`, { dx: 0, dy: -18 });
      drawPoint(ctx, sx, sy, x2, y2, '#8b5cf6', 7, `P₂ (${fmtNum(x2)}, ${fmtNum(y2)})`, { dx: 0, dy: -18 });
      drawPoint(ctx, sx, sy, mx, my, '#10b981', 8, `M (${formatCoord(mx)}, ${formatCoord(my)})`, { dx: 0, dy: 18 });
    }

    function drawGraphEndpoint(px, py, mx, my, qx, qy) {
      const s = setupCanvas();
      if (!s) return;
      const { ctx, W, H } = s;
      const { sx, sy } = computeScales([px, mx, qx], [py, my, qy], W, H);
      drawGrid(ctx, W, H, sx, sy);
      // Segment P → Q
      drawSegment(ctx, sx, sy, px, py, qx, qy, '#94a3b8', [5, 5]);
      // Solid half segments to emphasize equality
      drawSegment(ctx, sx, sy, px, py, mx, my, '#10b981');
      drawSegment(ctx, sx, sy, mx, my, qx, qy, '#10b981');
      drawHalfMarker(ctx, sx, sy, px, py, qx, qy);
      drawPoint(ctx, sx, sy, px, py, '#0ea5e9', 7, `P (${fmtNum(px)}, ${fmtNum(py)})`, { dx: 0, dy: -18 });
      drawPoint(ctx, sx, sy, qx, qy, '#f59e0b', 7, `Q (${formatCoord(qx)}, ${formatCoord(qy)})`, { dx: 0, dy: -18 });
      drawPoint(ctx, sx, sy, mx, my, '#10b981', 8, `M (${formatCoord(mx)}, ${formatCoord(my)})`, { dx: 0, dy: 18 });
    }

    calcBtn.addEventListener('click', calculate);

    // Enter-key fallback (covers all inputs)
    section.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return;
      const t = e.target;
      if (t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'SUMMARY') return;
      e.preventDefault();
      calcBtn.click();
    });

    resetBtn.addEventListener('click', () => {
      [x1El, y1El, x2El, y2El, pxEl, pyEl, mxEl, myEl].forEach(el => { el.value = ''; });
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
        if (!lastResult || !resultPanel.classList.contains('is-visible')) return;
        if (lastResult.mode === 'midpoint') drawGraphMidpoint(lastResult.x1, lastResult.y1, lastResult.x2, lastResult.y2, lastResult.mx, lastResult.my);
        else drawGraphEndpoint(lastResult.px, lastResult.py, lastResult.mx, lastResult.my, lastResult.qx, lastResult.qy);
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
