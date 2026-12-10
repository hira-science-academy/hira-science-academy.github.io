'use strict';

/* circle-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/circle-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'circle-calculator';

    const knownTypeEl = document.getElementById('known-type');
    const knownValueEl = document.getElementById('known-value');
    const knownLabelEl = document.getElementById('known-value-label');
    const previewEl = document.getElementById('live-preview');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.querySelector('section[aria-label="Circle calculator inputs"]');

    let lastResult = null;

    attachCopyButton(resultPanel, CALC_NAME);

    /* ============ LaTeX helpers ============ */
    function fracHTML(numHTML, denHTML, big) {
      const cls = 'latex-frac' + (big ? ' big' : '');
      return `<span class="${cls}"><span class="f-num">${numHTML}</span><span class="f-den">${denHTML}</span></span>`;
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

    /* ============ Exact π form — try to write r² π as kπ for small k, if k is nice ============ */
    function piExact(value) {
      // Try to express value as k × π for nice k.
      // If value/π is close to a small integer, half-integer, quarter-integer, or simple fraction, return the string.
      if (!Number.isFinite(value)) return null;
      const ratio = value / Math.PI;
      // Try small integer denominators up to 12
      for (let d = 1; d <= 12; d++) {
        const num = ratio * d;
        if (Math.abs(num - Math.round(num)) < 1e-9) {
          const n = Math.round(num);
          if (n === 0) return '0';
          if (d === 1) return `${n}π`;
          return `${n}π/${d}`;
        }
      }
      // Try simple square roots? Not supported here. Return null.
      return null;
    }

    /* ============ Known type change ============ */
    const KNOWN_LABELS = {
      r: 'Radius r',
      d: 'Diameter d',
      C: 'Circumference C',
      A: 'Area A'
    };
    const KNOWN_PLACEHOLDERS = {
      r: 'e.g. 5',
      d: 'e.g. 10',
      C: 'e.g. 31.4159',
      A: 'e.g. 78.5398'
    };

    knownTypeEl.addEventListener('change', () => {
      const t = knownTypeEl.value;
      knownLabelEl.textContent = KNOWN_LABELS[t];
      knownValueEl.placeholder = KNOWN_PLACEHOLDERS[t];
      knownValueEl.value = '';
      previewEl.innerHTML = 'Preview: enter the value you know';
      hideResult(resultPanel);
      clearAllErrors(section);
      lastResult = null;
    });

    /* ============ Preview ============ */
    function renderPreview() {
      const t = knownTypeEl.value;
      const raw = knownValueEl.value.trim();
      if (raw === '') {
        previewEl.innerHTML = 'Preview: enter the value you know';
        return;
      }
      const v = parseNum(raw);
      if (!Number.isFinite(v)) {
        previewEl.innerHTML = 'Preview: enter a valid number';
        return;
      }
      previewEl.innerHTML = `Find all other circle measurements given ${KNOWN_LABELS[t]} = <span style="color:#0b1220;">${fmtNum(v)}</span>`;
    }
    knownValueEl.addEventListener('input', renderPreview);

    /* ============ Main ============ */
    function calculate() {
      clearAllErrors(section);
      const t = knownTypeEl.value;
      const raw = knownValueEl.value.trim();

      if (raw === '') {
        showError(knownValueEl, `Enter the ${KNOWN_LABELS[t].toLowerCase()}.`);
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      const v = parseNum(raw);
      if (!Number.isFinite(v)) {
        showError(knownValueEl, 'Enter a valid number.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      if (v <= 0) {
        showError(knownValueEl, 'Value must be positive.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      // Compute all four from the known value
      let r, d, C, A;
      let stepHTML;

      if (t === 'r') {
        r = v;
        d = 2 * r;
        C = 2 * Math.PI * r;
        A = Math.PI * r * r;
        stepHTML = `
          <ol>
            <li>Known: \\( \\text{radius r} = ${fmtNum(r)} \\).</li>
            <li>Diameter: \\( d = 2 r = 2 \\times ${fmtNum(r)} = \\mathbf{${fmtNum(d)}} \\).</li>
            <li>Circumference: \\( C = 2 \\pi r = 2 \\times \\pi \\times ${fmtNum(r)} = \\mathbf{${fmtNum(C, 8)}} \\).</li>
            <li>Area: \\( A = \\pi r^{2} = \\pi \\times ${fmtNum(r)}^{2} = \\pi \\times ${fmtNum(r * r)} = \\mathbf{${fmtNum(A, 8)}} \\).</li>
          </ol>
        `;
      } else if (t === 'd') {
        d = v;
        r = d / 2;
        C = Math.PI * d;
        A = Math.PI * d * d / 4;
        stepHTML = `
          <ol>
            <li>Known: \\( \\text{diameter d} = ${fmtNum(d)} \\).</li>
            <li>Radius: \\( r = \\dfrac{d}{2} = \\dfrac{${fmtNum(d)}}{2} = \\mathbf{${fmtNum(r)}} \\).</li>
            <li>Circumference: \\( C = \\pi d = \\pi \\times ${fmtNum(d)} = \\mathbf{${fmtNum(C, 8)}} \\).</li>
            <li>Area: \\( A = \\dfrac{\\pi d^{2}}{4} = \\dfrac{\\pi \\times ${fmtNum(d * d)}}{4} = \\mathbf{${fmtNum(A, 8)}} \\).</li>
          </ol>
        `;
      } else if (t === 'C') {
        C = v;
        r = C / (2 * Math.PI);
        d = 2 * r;
        A = Math.PI * r * r;
        stepHTML = `
          <ol>
            <li>Known: \\( \\text{circumference C} = ${fmtNum(C)} \\).</li>
            <li>Radius: \\( r = \\dfrac{C}{2 \\pi} = \\dfrac{${fmtNum(C)}}{2 \\pi} \\approx \\mathbf{${fmtNum(r, 8)}} \\).</li>
            <li>Diameter: \\( d = 2 r = \\mathbf{${fmtNum(d, 8)}} \\).</li>
            <li>Area: \\( A = \\pi r^{2} = \\pi \\times ${fmtNum(r, 8)}^{2} \\approx \\mathbf{${fmtNum(A, 8)}} \\).</li>
          </ol>
        `;
      } else {
        A = v;
        r = Math.sqrt(A / Math.PI);
        d = 2 * r;
        C = 2 * Math.PI * r;
        stepHTML = `
          <ol>
            <li>Known: \\( \\text{area A} = ${fmtNum(A)} \\).</li>
            <li>Radius: \\( r = \\sqrt{\\dfrac{A}{\\pi}} = \\sqrt{\\dfrac{${fmtNum(A)}}{\\pi}} \\approx \\mathbf{${fmtNum(r, 8)}} \\).</li>
            <li>Diameter: \\( d = 2 r = \\mathbf{${fmtNum(d, 8)}} \\).</li>
            <li>Circumference: \\( C = 2 \\pi r = \\mathbf{${fmtNum(C, 8)}} \\).</li>
          </ol>
        `;
      }

      // Exact π forms where nice
      const cExact = piExact(C);
      const aExact = piExact(A);
      const dExact = piExact(d);
      const rExact = piExact(r);

      const exactBadge = (val) => val ? `<div style="font-size:0.6875rem;color:#64748b;font-family:'JetBrains Mono',monospace;margin-top:0.15rem;">${val}</div>` : '';

      const html = `
        <div class="result-label">Results</div>
        <div class="circ-quad-result">
          <div class="circ-big-card ${t === 'r' ? 'is-answer' : ''}">
            <div class="circ-big-label">Radius (r)</div>
            <div class="circ-big-value">${fmtNum(r, 6)}<span class="circ-big-unit">units</span></div>
            ${exactBadge(rExact)}
          </div>
          <div class="circ-big-card ${t === 'd' ? 'is-answer' : ''}">
            <div class="circ-big-label">Diameter (d)</div>
            <div class="circ-big-value">${fmtNum(d, 6)}<span class="circ-big-unit">units</span></div>
            ${exactBadge(dExact)}
          </div>
          <div class="circ-big-card ${t === 'C' ? 'is-answer' : ''}">
            <div class="circ-big-label">Circumference (C)</div>
            <div class="circ-big-value">${fmtNum(C, 6)}<span class="circ-big-unit">units</span></div>
            ${exactBadge(cExact)}
          </div>
          <div class="circ-big-card ${t === 'A' ? 'is-answer' : ''}">
            <div class="circ-big-label">Area (A)</div>
            <div class="circ-big-value">${fmtNum(A, 6)}<span class="circ-big-unit">units²</span></div>
            ${exactBadge(aExact)}
          </div>
        </div>

        <div class="circle-diagram-wrap">
          <canvas id="circle-canvas" aria-label="Diagram of the circle drawn to scale"></canvas>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          ${stepHTML}
        </div>

        <div class="circ-context">
          <p>🔹 Given <strong>${KNOWN_LABELS[t]} = ${fmtNum(v)}</strong>, the full circle is determined.</p>
          <p>🔹 Diameter is always twice the radius; circumference is π times the diameter; area is π times the square of the radius.</p>
          <p>🔹 Exact values where applicable: C = ${cExact || fmtNum(C, 8) + ' (no simple π multiple)'}, A = ${aExact || fmtNum(A, 8) + ' (no simple π multiple)'}.</p>
          <p>🔹 Decimal approximations use π ≈ 3.14159265358979.</p>
        </div>
      `;

      showResult(resultPanel, html);

      lastResult = { r, d, C, A };
      requestAnimationFrame(() => drawCircle(r));

      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Circle diagram ============ */
    function drawCircle(radius) {
      const canvas = document.getElementById('circle-canvas');
      if (!canvas) return;
      const wrap = canvas.parentElement;
      const W = wrap.clientWidth - 16, H = 280;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const cx = W / 2, cy = H / 2;
      const maxR = Math.min(W, H) / 2 - 30;

      // We always draw the circle scaled to fill the canvas (so its relative size on the canvas is normalised).
      // This is a visualisation aid, not an exact scale against a background grid.
      const drawR = maxR;

      // Fill
      ctx.beginPath();
      ctx.arc(cx, cy, drawR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
      ctx.fill();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Centre dot
      ctx.fillStyle = '#0b1220';
      ctx.beginPath();
      ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Radius line
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + drawR, cy);
      ctx.strokeStyle = '#8b5cf6';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Diameter line (dashed, thin)
      ctx.beginPath();
      ctx.moveTo(cx - drawR, cy);
      ctx.lineTo(cx + drawR, cy);
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);

      // Radius label
      ctx.fillStyle = '#8b5cf6';
      ctx.font = "bold 13px 'JetBrains Mono', monospace";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`r = ${fmtNum(radius, 4)}`, cx + drawR / 2, cy - 12);

      // Centre label
      ctx.fillStyle = '#0b1220';
      ctx.font = "11px 'JetBrains Mono', monospace";
      ctx.fillText('centre', cx, cy + 16);
    }

    /* ============ Wiring ============ */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      knownTypeEl.value = 'r';
      knownLabelEl.textContent = KNOWN_LABELS['r'];
      knownValueEl.placeholder = KNOWN_PLACEHOLDERS['r'];
      knownValueEl.value = '';
      previewEl.innerHTML = 'Preview: enter the value you know';
      hideResult(resultPanel);
      clearAllErrors(section);
      lastResult = null;
      trackEvent(CALC_NAME, 'reset');
    });

    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (lastResult && resultPanel.classList.contains('is-visible')) {
          drawCircle(lastResult.r);
        }
      }, 200);
    });

  })();
  
