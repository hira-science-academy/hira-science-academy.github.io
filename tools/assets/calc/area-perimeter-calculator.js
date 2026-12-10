'use strict';

/* area-perimeter-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/area-perimeter-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, parseNum, showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'area-perimeter-calculator';

    const shapeEl = document.getElementById('shape');
    const inputsArea = document.getElementById('inputs-area');
    const previewEl = document.getElementById('live-preview');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.getElementById('calc-section');
    const answerLive = document.getElementById('answer-live');

    let currentShape = 'rectangle';
    let lastResult = null;

    /* ---------- Reveal result (mobile-safe scroll, only on success) ---------- */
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
    function escapeHtml(s) {
      return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
    }

    /* ============ Per-shape field definitions ============ */
    const SHAPES = {
      rectangle: {
        label: 'Rectangle',
        fields: [
          { id: 'len', label: 'Length l', placeholder: 'e.g. 8', name: 'length' },
          { id: 'wid', label: 'Width w', placeholder: 'e.g. 5', name: 'width' }
        ]
      },
      square: {
        label: 'Square',
        fields: [
          { id: 'side', label: 'Side s', placeholder: 'e.g. 7', name: 'side' }
        ]
      },
      circle: {
        label: 'Circle',
        fields: [
          { id: 'radius', label: 'Radius r', placeholder: 'e.g. 5', name: 'radius' }
        ]
      },
      triangle: {
        label: 'Triangle',
        fields: [
          { id: 'base', label: 'Base b', placeholder: 'e.g. 12', name: 'base' },
          { id: 'height', label: 'Perpendicular height h', placeholder: 'e.g. 5', name: 'height' },
          { id: 'side2', label: 'Side 2 (optional, for perimeter)', placeholder: 'e.g. 6', name: 'side2', optional: true },
          { id: 'side3', label: 'Side 3 (optional, for perimeter)', placeholder: 'e.g. 8', name: 'side3', optional: true }
        ]
      },
      trapezoid: {
        label: 'Trapezoid',
        fields: [
          { id: 'p1', label: 'Parallel side a', placeholder: 'e.g. 10', name: 'side a' },
          { id: 'p2', label: 'Parallel side b', placeholder: 'e.g. 6', name: 'side b' },
          { id: 'theight', label: 'Perpendicular height h', placeholder: 'e.g. 4', name: 'height' },
          { id: 'leg1', label: 'Leg c (optional, for perimeter)', placeholder: 'e.g. 5', name: 'leg c', optional: true },
          { id: 'leg2', label: 'Leg d (optional, for perimeter)', placeholder: 'e.g. 5', name: 'leg d', optional: true }
        ]
      },
      parallelogram: {
        label: 'Parallelogram',
        fields: [
          { id: 'pbase', label: 'Base b', placeholder: 'e.g. 9', name: 'base' },
          { id: 'pside', label: 'Side s', placeholder: 'e.g. 5', name: 'side' },
          { id: 'pheight', label: 'Perpendicular height h', placeholder: 'e.g. 4', name: 'height' }
        ]
      }
    };

    /* ============ Render inputs ============ */
    function renderInputs() {
      const spec = SHAPES[currentShape];
      inputsArea.innerHTML = spec.fields.map(f => `
        <div>
          <label for="in-${f.id}" class="calc-label">${f.label}</label>
          <input type="text" inputmode="decimal" id="in-${f.id}" class="calc-input" placeholder="${f.placeholder}" autocomplete="off" data-name="${f.name}" data-optional="${f.optional ? 'true' : 'false'}" />
        </div>
      `).join('');
      inputsArea.querySelectorAll('input').forEach(el => el.addEventListener('input', renderPreview));
      renderPreview();
    }

    /* ============ Get current values ============ */
    function getValues() {
      const spec = SHAPES[currentShape];
      const vals = {};
      spec.fields.forEach(f => {
        const el = document.getElementById('in-' + f.id);
        vals[f.id] = el ? el.value.trim() : '';
      });
      return vals;
    }

    /* ============ Preview ============ */
    function renderPreview() {
      const spec = SHAPES[currentShape];
      const vals = getValues();
      const provided = spec.fields.filter(f => vals[f.id] !== '');
      if (provided.length === 0) {
        previewEl.innerHTML = 'Preview: fill in the dimensions';
        return;
      }
      const parts = provided.map(f => {
        const v = parseNum(vals[f.id]);
        return `${f.name} = ${Number.isFinite(v) ? fmtNum(v) : '?'}`;
      });
      previewEl.innerHTML = `${spec.label}: ${parts.map(p => `<span style="color:#0b1220;">${p}</span>`).join(', ')}`;
    }

    function readRequired() {
      const spec = SHAPES[currentShape];
      const out = {};
      let ok = true;
      spec.fields.forEach(f => {
        const el = document.getElementById('in-' + f.id);
        const raw = el ? el.value.trim() : '';
        if (f.optional && raw === '') {
          out[f.id] = null;
          return;
        }
        if (raw === '') {
          showError(el, `Enter ${f.name}.`);
          ok = false;
          return;
        }
        const v = parseNum(raw);
        if (!Number.isFinite(v)) {
          showError(el, `Enter a valid number for ${f.name}.`);
          ok = false;
          return;
        }
        if (v <= 0) {
          showError(el, `${f.name} must be positive.`);
          ok = false;
          return;
        }
        out[f.id] = v;
      });
      return { ok, v: out };
    }

    /* ============ Main calculate ============ */
    function calculate() {
      clearAllErrors(section);
      const { ok, v } = readRequired();
      if (!ok) { trackEvent(CALC_NAME, 'invalid_input'); return; }

      let area, perimeter, extraInfo = [];
      const L = SHAPES[currentShape].label;

      if (currentShape === 'rectangle') {
        area = v.len * v.wid;
        perimeter = 2 * (v.len + v.wid);
        const diag = Math.sqrt(v.len * v.len + v.wid * v.wid);
        extraInfo.push(`Diagonal d = √(l² + w²) = √(${fmtNum(v.len * v.len)} + ${fmtNum(v.wid * v.wid)}) = √${fmtNum(v.len * v.len + v.wid * v.wid)} ≈ <strong>${fmtNum(diag, 6)}</strong>`);
      } else if (currentShape === 'square') {
        area = v.side * v.side;
        perimeter = 4 * v.side;
        const diag = v.side * Math.SQRT2;
        extraInfo.push(`Diagonal d = s√2 = ${fmtNum(v.side)} × √2 ≈ <strong>${fmtNum(diag, 6)}</strong>`);
      } else if (currentShape === 'circle') {
        area = Math.PI * v.radius * v.radius;
        perimeter = 2 * Math.PI * v.radius;
        extraInfo.push(`Diameter d = 2r = <strong>${fmtNum(2 * v.radius)}</strong>`);
        extraInfo.push(`Area in exact form: π × r² = <strong>${fmtNum(v.radius * v.radius)}π</strong>`);
        extraInfo.push(`Circumference in exact form: 2πr = <strong>${fmtNum(2 * v.radius)}π</strong>`);
      } else if (currentShape === 'triangle') {
        area = 0.5 * v.base * v.height;
        if ((v.side2 !== null && v.height > v.side2) || (v.side3 !== null && v.height > v.side3)) {
          showError(document.getElementById('in-height'), 'The height cannot be longer than a side of the triangle.');
          trackEvent(CALC_NAME, 'invalid_input');
          return;
        }
        if (v.side2 !== null && v.side3 !== null) {
          if (v.side2 + v.side3 <= v.base || v.base + v.side3 <= v.side2 || v.base + v.side2 <= v.side3) {
            showError(document.getElementById('in-base'), 'The three sides do not form a valid triangle.');
            trackEvent(CALC_NAME, 'invalid_input');
            return;
          }
          perimeter = v.base + v.side2 + v.side3;
          extraInfo.push(`All three sides given, so perimeter = b + c + d = ${fmtNum(v.base)} + ${fmtNum(v.side2)} + ${fmtNum(v.side3)} = <strong>${fmtNum(perimeter)}</strong>`);
        } else {
          perimeter = null;
          extraInfo.push(`Perimeter requires the other two sides. Enter them in the optional fields, or leave blank to compute area only.`);
        }
      } else if (currentShape === 'trapezoid') {
        area = 0.5 * (v.p1 + v.p2) * v.theight;
        if ((v.leg1 !== null && v.theight > v.leg1) || (v.leg2 !== null && v.theight > v.leg2)) {
          showError(document.getElementById('in-theight'), 'The height cannot be longer than a leg of the trapezoid.');
          trackEvent(CALC_NAME, 'invalid_input');
          return;
        }
        if (v.leg1 !== null && v.leg2 !== null) {
          perimeter = v.p1 + v.p2 + v.leg1 + v.leg2;
          extraInfo.push(`Perimeter = a + b + c + d = ${fmtNum(v.p1)} + ${fmtNum(v.p2)} + ${fmtNum(v.leg1)} + ${fmtNum(v.leg2)} = <strong>${fmtNum(perimeter)}</strong>`);
        } else {
          perimeter = null;
          extraInfo.push(`Perimeter requires the two legs. Enter them in the optional fields, or leave blank to compute area only.`);
        }
      } else if (currentShape === 'parallelogram') {
        if (v.pheight > v.pside) {
          showError(document.getElementById('in-pheight'), 'The height cannot be longer than the slanted side s.');
          trackEvent(CALC_NAME, 'invalid_input');
          return;
        }
        area = v.pbase * v.pheight;
        perimeter = 2 * (v.pbase + v.pside);
      }

      const html = buildResultHTML(L, area, perimeter, v, extraInfo);
      showResult(resultPanel, html);

      lastResult = { shape: currentShape, v, area, perimeter };
      requestAnimationFrame(() => drawShape(currentShape, v, area, perimeter));

      trackEvent(CALC_NAME, 'calculate');
      announce(`Result: Area ${fmtNum(area, 4)} square units${perimeter !== null ? `, Perimeter ${fmtNum(perimeter, 4)} units` : ''}`);
    }

    /* ============ Result HTML ============ */
    function buildResultHTML(label, area, perimeter, v, extraInfo) {
      const areaStr = fmtNum(area, 6);
      const perimStr = perimeter !== null ? fmtNum(perimeter, 6) : '—';

      const perimLine = perimeter !== null
        ? `<div class="ap-big-card">
             <div class="ap-big-label">Perimeter</div>
             <div class="ap-big-value">${perimStr}<span class="ap-big-unit">units</span></div>
           </div>`
        : `<div class="ap-big-card" style="opacity:0.65;">
             <div class="ap-big-label">Perimeter</div>
             <div class="ap-big-value" style="font-size:1.125rem;color:#64748b;">Not computed</div>
             <div style="font-size:0.75rem;color:#94a3b8;margin-top:0.25rem;">Enter all sides to compute</div>
           </div>`;

      const summaryCards = [];
      summaryCards.push(`<div class="ap-summary-unit"><div class="ap-summary-value">${areaStr}</div><div class="ap-summary-label">Area</div></div>`);
      summaryCards.push(`<div class="ap-summary-unit"><div class="ap-summary-value">${perimStr}</div><div class="ap-summary-label">Perimeter</div></div>`);
      if (currentShape === 'circle') {
        summaryCards.push(`<div class="ap-summary-unit"><div class="ap-summary-value">${fmtNum(2 * v.radius)}</div><div class="ap-summary-label">Diameter</div></div>`);
        summaryCards.push(`<div class="ap-summary-unit"><div class="ap-summary-value">${fmtNum(v.radius * v.radius)}π</div><div class="ap-summary-label">Area (exact)</div></div>`);
      } else if (currentShape === 'rectangle') {
        const d = Math.sqrt(v.len * v.len + v.wid * v.wid);
        summaryCards.push(`<div class="ap-summary-unit"><div class="ap-summary-value">${fmtNum(d, 6)}</div><div class="ap-summary-label">Diagonal</div></div>`);
        summaryCards.push(`<div class="ap-summary-unit"><div class="ap-summary-value">${fmtNum(2 * (v.len + v.wid))}</div><div class="ap-summary-label">2(l + w)</div></div>`);
      } else if (currentShape === 'square') {
        const d = v.side * Math.SQRT2;
        summaryCards.push(`<div class="ap-summary-unit"><div class="ap-summary-value">${fmtNum(d, 6)}</div><div class="ap-summary-label">Diagonal</div></div>`);
        summaryCards.push(`<div class="ap-summary-unit"><div class="ap-summary-value">${fmtNum(v.side * v.side)}</div><div class="ap-summary-label">s²</div></div>`);
      } else if (currentShape === 'triangle') {
        summaryCards.push(`<div class="ap-summary-unit"><div class="ap-summary-value">${fmtNum(v.base)}</div><div class="ap-summary-label">Base</div></div>`);
        summaryCards.push(`<div class="ap-summary-unit"><div class="ap-summary-value">${fmtNum(v.height)}</div><div class="ap-summary-label">Height</div></div>`);
      } else if (currentShape === 'trapezoid') {
        summaryCards.push(`<div class="ap-summary-unit"><div class="ap-summary-value">${fmtNum((v.p1 + v.p2) / 2)}</div><div class="ap-summary-label">Average base</div></div>`);
        summaryCards.push(`<div class="ap-summary-unit"><div class="ap-summary-value">${fmtNum(v.theight)}</div><div class="ap-summary-label">Height</div></div>`);
      } else if (currentShape === 'parallelogram') {
        summaryCards.push(`<div class="ap-summary-unit"><div class="ap-summary-value">${fmtNum(v.pbase)}</div><div class="ap-summary-label">Base</div></div>`);
        summaryCards.push(`<div class="ap-summary-unit"><div class="ap-summary-value">${fmtNum(v.pheight)}</div><div class="ap-summary-label">Height</div></div>`);
      }

      const answerPlain = `Area = ${areaStr} square units${perimeter !== null ? `, Perimeter = ${perimStr} units` : ''}`;

      return `
        <div class="answer-box">
          <div class="answer-head">
            <span class="answer-heading">${label}</span>
            <button type="button" class="copy-btn" data-copy="${escapeHtml(answerPlain)}" aria-label="Copy answer">Copy answer</button>
          </div>
          <div class="ap-dual-result">
            <div class="ap-big-card">
              <div class="ap-big-label">Area</div>
              <div class="ap-big-value">${areaStr}<span class="ap-big-unit">units²</span></div>
            </div>
            ${perimLine}
          </div>
        </div>

        <div class="ap-summary">
          ${summaryCards.join('')}
        </div>

        <div class="shape-diagram-wrap">
          <canvas id="shape-canvas" aria-label="Diagram of the shape"></canvas>
        </div>

        <div class="steps-block" style="margin-top:1.5rem;">
          <details open>
            <summary>Show / Hide step-by-step working</summary>
            <div class="formula-label" style="margin-bottom:0.5rem;margin-top:0.75rem;">Calculation Breakdown</div>
            ${buildSteps(label, area, perimeter, v)}
          </details>
        </div>

        <div class="ap-context">
          <p>🔹 Shape: <strong>${label}</strong>.</p>
          <p>🔹 Area: <strong>${areaStr}</strong> square units.</p>
          ${perimeter !== null ? `<p>🔹 Perimeter: <strong>${perimStr}</strong> units.</p>` : ''}
          ${extraInfo.map(e => `<p>🔹 ${e}</p>`).join('')}
        </div>
      `;
    }

    /* ============ Step-by-step builder ============ */
    function buildSteps(label, area, perimeter, v) {
      const steps = [];
      if (currentShape === 'rectangle') {
        steps.push(`\\( \\text{Identify length l} = ${fmtNum(v.len)} \\text{\\ and\\ } \\text{width} w = ${fmtNum(v.wid)} \\).`);
        steps.push(`Area: \\( A = l \\times w = ${fmtNum(v.len)} \\times ${fmtNum(v.wid)} = \\mathbf{${fmtNum(area)}} \\).`);
        steps.push(`Perimeter: \\( P = 2 \\left(l + w\\right) = 2 \\left(${fmtNum(v.len)} + ${fmtNum(v.wid)}\\right) = 2 \\times ${fmtNum(v.len + v.wid)} = \\mathbf{${fmtNum(perimeter)}} \\).`);
      } else if (currentShape === 'square') {
        steps.push(`\\( \\text{Identify side s} = ${fmtNum(v.side)} \\).`);
        steps.push(`Area: \\( A = s^{2} = ${fmtNum(v.side)}^{2} = \\mathbf{${fmtNum(area)}} \\).`);
        steps.push(`Perimeter: \\( P = 4 s = 4 \\times ${fmtNum(v.side)} = \\mathbf{${fmtNum(perimeter)}} \\).`);
        steps.push(`Diagonal: \\( d = s \\sqrt{2} = ${fmtNum(v.side)} \\times 1.4142 \\ldots \\approx ${fmtNum(v.side * Math.SQRT2, 6)} \\).`);
      } else if (currentShape === 'circle') {
        steps.push(`\\( \\text{Identify radius r} = ${fmtNum(v.radius)} \\).`);
        steps.push(`Area: \\( A = \\pi r^{2} = \\pi \\times ${fmtNum(v.radius)}^{2} = \\pi \\times ${fmtNum(v.radius * v.radius)} = \\mathbf{${fmtNum(area, 6)}} \\).`);
        steps.push(`Circumference: \\( C = 2 \\pi r = 2 \\pi \\times ${fmtNum(v.radius)} = \\mathbf{${fmtNum(perimeter, 6)}} \\).`);
        steps.push(`Diameter: \\( d = 2 r = ${fmtNum(2 * v.radius)} \\).`);
      } else if (currentShape === 'triangle') {
        steps.push(`\\( \\text{Identify base b} = ${fmtNum(v.base)} \\text{\\ and\\ } \\text{perpendicular height} h = ${fmtNum(v.height)} \\).`);
        steps.push(`Area: \\( A = \\dfrac{1}{2} \\times b \\times h = \\dfrac{1}{2} \\times ${fmtNum(v.base)} \\times ${fmtNum(v.height)} = \\mathbf{${fmtNum(area)}} \\).`);
        if (perimeter !== null) {
          steps.push(`Perimeter: P = b + side2 + side3 = ${fmtNum(v.base)} + ${fmtNum(v.side2)} + ${fmtNum(v.side3)} = <strong>${fmtNum(perimeter)}</strong>.`);
        } else {
          steps.push(`Perimeter: requires all three sides. Enter the two optional sides to compute it.`);
        }
      } else if (currentShape === 'trapezoid') {
        steps.push(`\\( \\text{Identify parallel sides a} = ${fmtNum(v.p1)} ,\\; b = ${fmtNum(v.p2)} \\text{, and}\\; \\text{height} h = ${fmtNum(v.theight)} \\).`);
        steps.push(`Area: \\( A = \\dfrac{1}{2} \\times \\left(a + b\\right) \\times h = \\dfrac{1}{2} \\times \\left(${fmtNum(v.p1)} + ${fmtNum(v.p2)}\\right) \\times ${fmtNum(v.theight)} = \\dfrac{1}{2} \\times ${fmtNum(v.p1 + v.p2)} \\times ${fmtNum(v.theight)} = \\mathbf{${fmtNum(area)}} \\).`);
        if (perimeter !== null) {
          steps.push(`Perimeter: \\( P = a + b + c + d = ${fmtNum(v.p1)} + ${fmtNum(v.p2)} + ${fmtNum(v.leg1)} + ${fmtNum(v.leg2)} = \\mathbf{${fmtNum(perimeter)}} \\).`);
        } else {
          steps.push(`Perimeter: requires the two legs. Enter them to compute it.`);
        }
      } else if (currentShape === 'parallelogram') {
        steps.push(`Identify base b = ${fmtNum(v.pbase)}, side s = ${fmtNum(v.pside)}, and height h = ${fmtNum(v.pheight)}.`);
        steps.push(`Area: \\( A = b \\times h = ${fmtNum(v.pbase)} \\times ${fmtNum(v.pheight)} = \\mathbf{${fmtNum(area)}} \\).`);
        steps.push(`Perimeter: \\( P = 2 \\left(b + s\\right) = 2 \\left(${fmtNum(v.pbase)} + ${fmtNum(v.pside)}\\right) = \\mathbf{${fmtNum(perimeter)}} \\).`);
      }
      return `<ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol>`;
    }

    /* ============ Shape diagram ============ */
    function drawShape(shape, v, area, perimeter) {
      const canvas = document.getElementById('shape-canvas');
      if (!canvas) return;
      const wrap = canvas.parentElement;
      const W = wrap.clientWidth - 16, H = 260;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      ctx.font = "12px 'JetBrains Mono', monospace";
      ctx.fillStyle = '#0b1220';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (shape === 'rectangle' || shape === 'square') {
        const s = (shape === 'square') ? v.side : null;
        const l = s !== null ? s : v.len;
        const w = s !== null ? s : v.wid;
        drawRectShape(ctx, W, H, l, w, (shape === 'square' ? 's' : 'l'), (shape === 'square' ? 's' : 'w'));
      } else if (shape === 'circle') {
        drawCircleShape(ctx, W, H, v.radius);
      } else if (shape === 'triangle') {
        drawTriangleShape(ctx, W, H, v.base, v.height);
      } else if (shape === 'trapezoid') {
        drawTrapezoidShape(ctx, W, H, v.p1, v.p2, v.theight);
      } else if (shape === 'parallelogram') {
        drawParallelogramShape(ctx, W, H, v.pbase, v.pside, v.pheight);
      }
    }

    function drawRectShape(ctx, W, H, l, w, lLabel, wLabel) {
      const margin = 60;
      const availW = W - 2 * margin;
      const availH = H - 2 * margin;
      const ratio = l / w;
      let rw, rh;
      if (ratio > availW / availH) { rw = availW; rh = rw / ratio; }
      else { rh = availH; rw = rh * ratio; }
      const x = (W - rw) / 2;
      const y = (H - rh) / 2;

      ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
      ctx.fillRect(x, y, rw, rh);
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x, y, rw, rh);

      ctx.fillStyle = '#0b1220';
      ctx.fillText(`${lLabel} = ${fmtNum(l)}`, x + rw / 2, y - 14);
      ctx.save();
      ctx.translate(x - 14, y + rh / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(`${wLabel} = ${fmtNum(w)}`, 0, 0);
      ctx.restore();
    }

    function drawCircleShape(ctx, W, H, r) {
      const cx = W / 2, cy = H / 2;
      const maxR = Math.min(W, H) / 2 - 30;
      const scale = maxR / r;
      const drawR = r * scale;

      ctx.beginPath();
      ctx.arc(cx, cy, drawR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
      ctx.fill();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + drawR, cy);
      ctx.strokeStyle = '#8b5cf6';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#0b1220';
      ctx.fillText(`r = ${fmtNum(r)}`, cx + drawR / 2, cy - 10);
    }

    function drawTriangleShape(ctx, W, H, base, height) {
      const margin = 60;
      const availW = W - 2 * margin;
      const availH = H - 2 * margin;
      const ratio = base / height;
      let bw, hh;
      if (ratio > availW / availH) { bw = availW; hh = bw / ratio; }
      else { hh = availH; bw = hh * ratio; }
      const x0 = (W - bw) / 2;
      const y0 = (H + hh) / 2;
      const apexX = x0 + bw / 2;
      const apexY = y0 - hh;

      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + bw, y0);
      ctx.lineTo(apexX, apexY);
      ctx.closePath();
      ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
      ctx.fill();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#8b5cf6';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(apexX, apexY);
      ctx.lineTo(apexX, y0);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#0b1220';
      ctx.fillText(`b = ${fmtNum(base)}`, x0 + bw / 2, y0 + 16);
      ctx.fillText(`h = ${fmtNum(height)}`, apexX + 28, (apexY + y0) / 2);
    }

    function drawTrapezoidShape(ctx, W, H, a, b, h) {
      const margin = 60;
      const availW = W - 2 * margin;
      const availH = H - 2 * margin;
      const longest = Math.max(a, b);
      const ratio = longest / h;
      let lw, hh;
      if (ratio > availW / availH) { lw = availW; hh = lw / ratio; }
      else { hh = availH; lw = hh * ratio; }

      const scale = lw / longest;
      const aw = a * scale, bw = b * scale;
      const x0 = (W - Math.max(aw, bw)) / 2;
      const y0 = (H + hh) / 2;

      const bottomW = Math.max(aw, bw);
      const topW = Math.min(aw, bw);
      const topOffset = (bottomW - topW) / 2;

      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + bottomW, y0);
      ctx.lineTo(x0 + topOffset + topW, y0 - hh);
      ctx.lineTo(x0 + topOffset, y0 - hh);
      ctx.closePath();
      ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
      ctx.fill();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#0b1220';
      ctx.fillText(`a = ${fmtNum(bottomW === aw ? a : b)}`, x0 + bottomW / 2, y0 + 16);
      ctx.fillText(`b = ${fmtNum(bottomW === aw ? b : a)}`, x0 + topOffset + topW / 2, y0 - hh - 16);

      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#8b5cf6';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x0 + topOffset + topW / 2, y0 - hh);
      ctx.lineTo(x0 + topOffset + topW / 2, y0);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#8b5cf6';
      ctx.fillText(`h = ${fmtNum(h)}`, x0 + topOffset + topW / 2 + 40, y0 - hh / 2);
    }

    function drawParallelogramShape(ctx, W, H, b, s, h) {
      const margin = 60;
      const availW = W - 2 * margin;
      const availH = H - 2 * margin;
      const ratio = (b + s * 0.5) / h;
      let bw, hh;
      if (ratio > availW / availH) { bw = availW; hh = bw / ratio; }
      else { hh = availH; bw = hh * ratio; }

      const x0 = (W - bw) / 2;
      const y0 = (H + hh) / 2;
      const offset = bw * 0.2;

      ctx.beginPath();
      ctx.moveTo(x0 + offset, y0);
      ctx.lineTo(x0 + bw, y0);
      ctx.lineTo(x0 + bw - offset, y0 - hh);
      ctx.lineTo(x0, y0 - hh);
      ctx.closePath();
      ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
      ctx.fill();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#0b1220';
      ctx.fillText(`b = ${fmtNum(b)}`, x0 + offset + (bw - offset) / 2, y0 + 16);
      ctx.fillText(`s = ${fmtNum(s)}`, x0 + 30, y0 - hh / 2);
    }

    /* ============ Wiring ============ */
    shapeEl.addEventListener('change', () => {
      currentShape = shapeEl.value;
      renderInputs();
      hideResult(resultPanel);
      clearAllErrors(section);
      lastResult = null;
    });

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
      currentShape = 'rectangle';
      shapeEl.value = 'rectangle';
      renderInputs();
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
          drawShape(lastResult.shape, lastResult.v, lastResult.area, lastResult.perimeter);
        }
      }, 200);
    });


    // Init
    renderInputs();
  })();
  
