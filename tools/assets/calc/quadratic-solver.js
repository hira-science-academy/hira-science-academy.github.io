'use strict';

/* Quadratic solver: calculation and result building only.
   Design: assets/tools-ui.css + assets/calc/quadratic-solver.css. Helpers: assets/tools-common.js. */
(function () {
    const { trackEvent, bindEnterKey, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'quadratic-solver';

    const aEl = document.getElementById('coef-a');
    const bEl = document.getElementById('coef-b');
    const cEl = document.getElementById('coef-c');
    const eqPreview = document.getElementById('eq-preview');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const answerLive = document.getElementById('answer-live');
    const section = document.getElementById('tool-inputs');

    const SAFE = Number.MAX_SAFE_INTEGER;
    function gcdInt(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { const t = a % b; a = b; b = t; } return a || 1; }
    function lcmInt(a, b) { return Math.abs(a / gcdInt(a, b) * b); }
    function reduceFrac(n, d) { if (d < 0) { n = -n; d = -d; } const g = gcdInt(n, d); return { n: n / g, d: d / g }; }
    function F(n) { return { n: n, d: 1 }; }
    function fmul(x, y) { return reduceFrac(x.n * y.n, x.d * y.d); }
    function fdiv(x, y) { return reduceFrac(x.n * y.d, x.d * y.n); }
    function fsub(x, y) { return reduceFrac(x.n * y.d - y.n * x.d, x.d * y.d); }
    function fneg(x) { return { n: -x.n, d: x.d }; }
    function fabs(x) { return { n: Math.abs(x.n), d: x.d }; }
    function fsafe(x) { return x && Number.isSafeInteger(x.n) && Number.isSafeInteger(x.d); }
    function signed(n) { return n < 0 ? '−' + Math.abs(n) : String(n); }
    function fracText(f) { return f.d === 1 ? signed(f.n) : signed(f.n) + '/' + f.d; }
    function fracHTML(numHTML, denHTML, big) {
      return `<span class="latex-frac${big ? ' big' : ''}"><span class="f-num">${numHTML}</span><span class="f-den">${denHTML}</span></span>`;
    }
    function fracStacked(f, big) { return f.d === 1 ? signed(f.n) : fracHTML(signed(f.n), String(f.d), big); }
    function radicalHTML(inner) { return `<span class="latex-radical"><span class="r-sign">√</span><span class="r-body">${inner}</span></span>`; }

    function simplifyRadical(n) {
      let outside = 1, inside = n;
      for (let i = 2; i * i <= inside; i++) { while (inside % (i * i) === 0) { inside /= i * i; outside *= i; } }
      return { outside, inside };
    }

    function parseDec(t) {
      const m = t.match(/^([+-]?)(\d*)(?:\.(\d*))?$/);
      if (!m) return null;
      const ip = m[2] || '', dp = m[3] || '';
      if (ip === '' && dp === '') return null;
      if (dp.length > 9) return null;
      const num = Number((ip + dp).replace(/^0+(?=\d)/, '') || '0');
      if (!Number.isSafeInteger(num)) return null;
      return reduceFrac((m[1] === '-' ? -1 : 1) * num, Math.pow(10, dp.length));
    }
    function parseRational(raw) {
      const s = raw.trim().replace(/[−–]/g, '-').replace(/\s+/g, '');
      if (s === '') return null;
      const parts = s.split('/');
      if (parts.length > 2) return null;
      const first = parseDec(parts[0]);
      if (!first) return null;
      if (parts.length === 1) return first;
      const second = parseDec(parts[1]);
      if (!second || second.n === 0) return null;
      return reduceFrac(first.n * second.d, first.d * second.n);
    }
    function readCoef(el) {
      const raw = el.value.trim();
      if (raw === '') return { empty: true };
      const fr = parseRational(raw);
      if (fr && fsafe(fr)) return { frac: fr, num: fr.n / fr.d };
      if (/\/\s*[-+−]?(0+(\.0*)?|\.0+)$/.test(raw)) return { invalid: true, zeroDen: true };
      const v = parseNum(raw.replace(/[−–]/g, '-'));
      return Number.isFinite(v) ? { num: v } : { invalid: true };
    }

    function fmtNum(x, maxDecimals) {
      if (maxDecimals === undefined) maxDecimals = 6;
      if (!Number.isFinite(x)) return '—';
      let s;
      if (Number.isInteger(x)) s = Math.abs(x) < 1e15 ? String(x) : x.toExponential(6);
      else if (Math.abs(x) < 1e-6 || Math.abs(x) >= 1e12) s = x.toExponential(6);
      else { s = x.toFixed(maxDecimals); if (s.indexOf('.') !== -1) s = s.replace(/0+$/, '').replace(/\.$/, ''); }
      if (s === '-0') s = '0';
      return s.replace(/^-/, '−');
    }
    function escapeHtml(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
    function escapeAttr(s) { return escapeHtml(s).replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }

    function eqText(ca, cb, cc) {
      const part = (c, letter, first, name) => {
        if (c.empty) return (first ? '' : ' + ') + name + letter;
        if (c.invalid) return (first ? '' : ' + ') + '?' + letter;
        const zero = c.frac ? c.frac.n === 0 : c.num === 0;
        if (zero) return '';
        const neg = c.frac ? c.frac.n < 0 : c.num < 0;
        const absTxt = c.frac ? fracText(fabs(c.frac)) : fmtNum(Math.abs(c.num));
        const isOne = c.frac ? (c.frac.n === 1 || c.frac.n === -1) && c.frac.d === 1 : Math.abs(c.num) === 1;
        const wrapped = c.frac && c.frac.d !== 1 ? '(' + absTxt + ')' : absTxt;
        const body = letter ? (isOne ? letter : wrapped + letter) : absTxt;
        if (first) return (neg ? '−' : '') + body;
        return (neg ? ' − ' : ' + ') + body;
      };
      return part(ca, 'x²', true, 'a') + part(cb, 'x', false, 'b') + part(cc, '', false, 'c');
    }
    function renderEqPreview() {
      const ca = readCoef(aEl), cb = readCoef(bEl), cc = readCoef(cEl);
      if (ca.empty && cb.empty && cc.empty) { eqPreview.textContent = 'Equation: \\(a x^2 + b x + c = 0\\)'; ToolsCommon.typeset(eqPreview); return; }
      eqPreview.textContent = 'Equation: ' + eqText(ca, cb, cc) + ' = 0';
    }
    [aEl, bEl, cEl].forEach(el => el.addEventListener('input', () => { clearAllErrors(section); renderEqPreview(); }));

    document.querySelectorAll('.tu-sign').forEach(btn => {
      btn.addEventListener('click', () => {
        const el = document.getElementById(btn.dataset.target);
        const cur = el.value.trim().replace(/[−–]/g, '-');
        el.value = cur.startsWith('-') ? cur.slice(1) : '-' + cur;
        el.focus();
        clearAllErrors(section);
        renderEqPreview();
      });
    });

    document.querySelectorAll('.tu-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        aEl.value = chip.dataset.a; bEl.value = chip.dataset.b; cEl.value = chip.dataset.c;
        clearAllErrors(section);
        renderEqPreview();
        calculate();
      });
    });

    function stableRoots(a, b, c, D) {
      const sq = Math.sqrt(D);
      const q = -0.5 * (b + (b >= 0 ? 1 : -1) * sq);
      if (q === 0) return { plus: 0, minus: 0 };
      const viaQ = q / a, viaC = c / q;
      return b < 0 ? { plus: viaQ, minus: viaC } : { plus: viaC, minus: viaQ };
    }
    function approxEq(x, y) { return Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x), Math.abs(y)); }
    function tick(x, y) { return approxEq(x, y) ? ' ✓' : ''; }

    function announce(text) {
      answerLive.textContent = '';
      setTimeout(() => { answerLive.textContent = text; }, 60);
    }

    /* ---------- Inline SVG parabola graph ---------- */
    function niceStep(range, targetTicks) {
      if (!(range > 0)) return 1;
      const raw = range / targetTicks;
      const mag = Math.pow(10, Math.floor(Math.log10(raw)));
      const norm = raw / mag;
      let step;
      if (norm <= 1) step = 1;
      else if (norm <= 2) step = 2;
      else if (norm <= 5) step = 5;
      else step = 10;
      return step * mag;
    }
    function fmtAxis(v, step) {
      const absStep = Math.abs(step);
      let dec = 0;
      if (absStep < 1) dec = Math.min(6, Math.ceil(-Math.log10(absStep)));
      let s = v.toFixed(dec);
      if (s.indexOf('.') !== -1) s = s.replace(/0+$/, '').replace(/\.$/, '');
      if (s === '-0') s = '0';
      return s.replace(/^-/, '−');
    }
    function polyText(a, b, c) {
      const t = (v, s) => { const m = Math.abs(v); return (m === 1 && s ? '' : fmtNum(m)) + s; };
      let out = '';
      [[a, 'x²'], [b, 'x'], [c, '']].forEach(([v, s]) => {
        if (v === 0) return;
        out += (out ? (v < 0 ? ' − ' : ' + ') : (v < 0 ? '−' : '')) + t(v, s);
      });
      return out || '0';
    }
    function buildGraph(a, b, c, rootXs) {
      if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || a === 0) return '';
      const W = 560, H = 360;
      const padL = 44, padR = 18, padT = 18, padB = 34;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const h = -b / (2 * a);
      const k = c - (b * b) / (4 * a);
      const realRoots = (rootXs || []).filter(v => Number.isFinite(v));
      const xs = [h, 0, ...realRoots];
      let xMin = Math.min(...xs) - 1;
      let xMax = Math.max(...xs) + 1;
      if (!(xMax > xMin)) { xMin = h - 2; xMax = h + 2; }
      const xSpan = xMax - xMin;

      const samples = [];
      const N = 160;
      let yMin = Infinity, yMax = -Infinity;
      for (let i = 0; i <= N; i++) {
        const xv = xMin + (xSpan * i) / N;
        const yv = a * xv * xv + b * xv + c;
        samples.push([xv, yv]);
        if (yv < yMin) yMin = yv;
        if (yv > yMax) yMax = yv;
      }
      const yAtZero = c;
      const yLoAnchor = Math.min(yMin, 0, k);
      const yHiAnchor = Math.max(yMax, 0, k, yAtZero);
      let yLo = yLoAnchor, yHi = yHiAnchor;
      const yPad = Math.max(1e-9, (yHi - yLo) * 0.08);
      yLo -= yPad; yHi += yPad;
      if (yHi - yLo < 1) { const mid = (yHi + yLo) / 2; yLo = mid - 1; yHi = mid + 1; }

      const sx = xv => padL + ((xv - xMin) / (xMax - xMin)) * plotW;
      const sy = yv => padT + (1 - (yv - yLo) / (yHi - yLo)) * plotH;

      const xStep = niceStep(xMax - xMin, 8);
      const yStep = niceStep(yHi - yLo, 6);

      let grid = '';
      const xTicks = [];
      const xStart = Math.ceil(xMin / xStep) * xStep;
      for (let t = xStart; t <= xMax + 1e-9; t += xStep) xTicks.push(t);
      xTicks.forEach(t => {
        const X = sx(t);
        grid += `<line class="grid-line" x1="${X.toFixed(2)}" y1="${padT}" x2="${X.toFixed(2)}" y2="${(padT + plotH).toFixed(2)}"/>`;
        grid += `<text class="tick-label" x="${X.toFixed(2)}" y="${(padT + plotH + 16).toFixed(2)}" text-anchor="middle">${fmtAxis(t, xStep)}</text>`;
      });
      const yTicks = [];
      const yStart = Math.ceil(yLo / yStep) * yStep;
      for (let t = yStart; t <= yHi + 1e-9; t += yStep) yTicks.push(t);
      yTicks.forEach(t => {
        const Y = sy(t);
        grid += `<line class="grid-line" x1="${padL}" y1="${Y.toFixed(2)}" x2="${(padL + plotW).toFixed(2)}" y2="${Y.toFixed(2)}"/>`;
        grid += `<text class="tick-label" x="${(padL - 6).toFixed(2)}" y="${(Y + 3).toFixed(2)}" text-anchor="end">${fmtAxis(t, yStep)}</text>`;
      });

      const x0 = sx(0), y0 = sy(0);
      const xAxisY = (0 >= yLo && 0 <= yHi) ? y0 : (0 > yHi ? padT + plotH : padT);
      const yAxisX = (0 >= xMin && 0 <= xMax) ? x0 : (0 > xMax ? padL + plotW : padL);

      let axis = '';
      axis += `<line class="axis-line" x1="${padL}" y1="${xAxisY.toFixed(2)}" x2="${(padL + plotW).toFixed(2)}" y2="${xAxisY.toFixed(2)}"/>`;
      axis += `<line class="axis-line" x1="${yAxisX.toFixed(2)}" y1="${padT}" x2="${yAxisX.toFixed(2)}" y2="${(padT + plotH).toFixed(2)}"/>`;
      axis += `<text class="axis-label" x="${(padL + plotW + 2).toFixed(2)}" y="${(xAxisY - 6).toFixed(2)}" text-anchor="end">x</text>`;
      axis += `<text class="axis-label" x="${(yAxisX + 6).toFixed(2)}" y="${(padT + 10).toFixed(2)}">y</text>`;

      let path = '';
      samples.forEach(([xv, yv], i) => {
        const X = sx(xv), Y = sy(yv);
        path += (i === 0 ? 'M' : 'L') + X.toFixed(2) + ' ' + Y.toFixed(2) + ' ';
      });

      const sym = `<line class="symmetry" x1="${sx(h).toFixed(2)}" y1="${padT}" x2="${sx(h).toFixed(2)}" y2="${(padT + plotH).toFixed(2)}"/>`;

      let markers = '';
      markers += `<circle class="vertex-dot" cx="${sx(h).toFixed(2)}" cy="${sy(k).toFixed(2)}" r="5"/>`;
      markers += `<text class="point-label" x="${(sx(h) + 8).toFixed(2)}" y="${(sy(k) - 8).toFixed(2)}">Vertex (${fmtNum(h, 4)}, ${fmtNum(k, 4)})</text>`;

      if (0 >= xMin && 0 <= xMax) {
        markers += `<circle class="yint-dot" cx="${x0.toFixed(2)}" cy="${sy(c).toFixed(2)}" r="4.5"/>`;
        markers += `<text class="point-label" x="${(x0 + 8).toFixed(2)}" y="${(sy(c) + 14).toFixed(2)}">(0, ${fmtNum(c, 4)})</text>`;
      }
      realRoots.forEach((r, idx) => {
        if (r < xMin || r > xMax) return;
        markers += `<circle class="root-dot" cx="${sx(r).toFixed(2)}" cy="${sy(0).toFixed(2)}" r="4.5"/>`;
        const above = idx % 2 === 0;
        markers += `<text class="point-label" x="${(sx(r) + 6).toFixed(2)}" y="${(sy(0) + (above ? -10 : 18)).toFixed(2)}">${fmtNum(r, 4)}</text>`;
      });

      const ariaLabel = realRoots.length
        ? `Graph of y = ${polyText(a, b, c)}: parabola with vertex at (${fmtNum(h, 4)}, ${fmtNum(k, 4)}) and x-intercepts at ${realRoots.map(r => fmtNum(r, 4)).join(' and ')}.`
        : `Graph of y = ${polyText(a, b, c)}: parabola with vertex at (${fmtNum(h, 4)}, ${fmtNum(k, 4)}) that does not cross the x-axis (no real roots).`;

      const hasReal = realRoots.length > 0;
      const legend = `
        <div class="graph-legend" aria-hidden="true">
          <span><i style="background:#0284c7"></i>y = ax² + bx + c</span>
          <span><i style="background:#8b5cf6"></i>Vertex / axis of symmetry</span>
          ${hasReal ? '<span><i style="background:#047857"></i>x-intercepts (real roots)</span>' : ''}
          <span><i style="background:#b45309"></i>y-intercept</span>
        </div>`;

      const note = !hasReal
        ? `<p class="graph-note">The discriminant is negative, so the parabola never crosses the x-axis — the complex roots have no graph point. The vertex still shows the minimum or maximum value.</p>`
        : (realRoots.length === 1
            ? `<p class="graph-note">The parabola touches the x-axis once at the repeated root, so the vertex sits exactly on the axis.</p>`
            : '');

      return `
        <div class="tu-graph">
          <p class="graph-title">Graph of y = ${escapeHtml(polyText(a, b, c))}</p>
          <svg class="graph-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeAttr(ariaLabel)}" preserveAspectRatio="xMidYMid meet">
            ${grid}
            ${axis}
            ${sym}
            <path class="parabola" d="${path.trim()}"/>
            ${markers}
          </svg>
          ${legend}
          ${note}
        </div>`;
    }

    function calculate() {
      clearAllErrors(section);
      const ca = readCoef(aEl), cb = readCoef(bEl), cc = readCoef(cEl);
      let ok = true;
      [[ca, aEl, 'a'], [cb, bEl, 'b'], [cc, cEl, 'c']].forEach(([c, el, name]) => {
        if (c.empty) { showError(el, `Enter coefficient ${name}.`); ok = false; }
        else if (c.invalid) { showError(el, c.zeroDen ? 'The denominator cannot be 0.' : 'Enter a number or fraction, such as 2, −3.5 or 1/2.'); ok = false; }
      });
      if (!ok) { trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (ca.num === 0) {
        showError(aEl, 'a cannot be 0. The equation would be linear, not quadratic. Use the Linear Equation Solver.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      let exact = null;
      if (ca.frac && cb.frac && cc.frac) {
        const L = lcmInt(lcmInt(ca.frac.d, cb.frac.d), cc.frac.d);
        let A = ca.frac.n * (L / ca.frac.d), B = cb.frac.n * (L / cb.frac.d), C = cc.frac.n * (L / cc.frac.d);
        const g = gcdInt(gcdInt(A, B), C);
        A /= g; B /= g; C /= g;
        if (Math.max(Math.abs(A), Math.abs(B), Math.abs(C)) <= 1e7) exact = { A, B, C, L, g };
      }

      const html = exact ? buildExact(ca, cb, cc, exact) : buildNumeric(ca.num, cb.num, cc.num);
      showResult(resultPanel, html);          // renders maths and scrolls to the result on phones when needed
      trackEvent(CALC_NAME, 'calculate');

      const copyBtn = resultPanel.querySelector('.copy-answer-btn');
      if (copyBtn) announce('Solution: ' + copyBtn.dataset.copy.replace(/-/g, '−'));
    }

    resultPanel.addEventListener('click', (e) => {
      const btn = e.target.closest ? e.target.closest('.copy-answer-btn') : null;
      if (!btn) return;
      const text = btn.dataset.copy || '';
      const done = () => {
        btn.textContent = 'Copied ✓';
        btn.classList.add('copied');
        announce('Answer copied');
        trackEvent(CALC_NAME, 'copy_answer');
        setTimeout(() => { btn.textContent = 'Copy answer'; btn.classList.remove('copied'); }, 1800);
      };
      const fallback = () => {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.opacity = '0'; ta.style.top = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (err) {}
        document.body.removeChild(ta);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else { fallback(); }
    });

    function buildExact(ca, cb, cc, ex) {
      const { A, B, C, L, g } = ex;
      const a0 = ca.frac, b0 = cb.frac, c0 = cc.frac;
      const D = B * B - 4 * A * C;
      const stepLines = [];
      const eqEntered = eqText(ca, cb, cc) + ' = 0';
      stepLines.push(`Write the equation: <strong>${escapeHtml(eqEntered)}</strong>.`);
      if (L !== 1 || g !== 1) {
        const scaledEq = eqText({ frac: F(A) }, { frac: F(B) }, { frac: F(C) }) + ' = 0';
        stepLines.push(`Clear fractions and decimals (and common factors) to get whole-number coefficients: <strong>${escapeHtml(scaledEq)}</strong>. The roots do not change.`);
      }
      stepLines.push(`\\( \\text{Identify a} = \\mathbf{${signed(A)}} ,\\; b = \\mathbf{${signed(B)}} ,\\; c = \\mathbf{${signed(C)}} \\).`);
      const fourAC = 4 * A * C;
      stepLines.push(`Discriminant: \\( D = b^{2} - 4 a c = \\left(${signed(B)}\\right)^{2} - 4 \\left(${signed(A)}\\right) \\left(${signed(C)}\\right) = ${B * B} ${fourAC >= 0 ? '−' : '+'} ${Math.abs(fourAC)} = \\mathbf{${signed(D)}} \\).`);

      let rootsHTML, discClass, discText, kind, answerTitle, answerText;
      let r1 = null, r2 = null, decimals = {};
      const realRootXs = [];

      if (D > 0) {
        const s = Math.round(Math.sqrt(D));
        const st = stableRoots(A, B, C, D);
        decimals = { x1: st.plus, x2: st.minus };
        realRootXs.push(st.plus, st.minus);
        discClass = 'disc-positive';
        discText = `D = ${signed(D)} > 0 → two distinct real roots`;
        answerTitle = 'Solutions';
        stepLines.push(`D > 0, so there are two distinct real roots.`);
        stepLines.push(`Substitute into the formula: \\( x = \\dfrac{- \\left(${signed(B)}\\right) \\pm \\sqrt{${D}}}{2 \\cdot ${signed(A)}} = \\dfrac{${signed(-B)} \\pm \\sqrt{${D}}}{${signed(2 * A)}} \\).`);
        if (s * s === D) {
          kind = 'real-rational';
          r1 = reduceFrac(-B + s, 2 * A); r2 = reduceFrac(-B - s, 2 * A);
          stepLines.push(`√${D} = ${s}, a whole number, so the roots are rational.`);
          stepLines.push(`\\( x_{1} = \\dfrac{${signed(-B)} + ${s}}{${signed(2 * A)}} = \\mathbf{${fracText(r1)}} ,\\; x_{2} = \\dfrac{${signed(-B)} - ${s}}{${signed(2 * A)}} = \\mathbf{${fracText(r2)}} \\).`);
          rootsHTML = rootCards(fracStacked(r1), fmtNum(decimals.x1), fracStacked(r2), fmtNum(decimals.x2));
          answerText = `x₁ = ${fracText(r1)}, x₂ = ${fracText(r2)}`;
        } else {
          kind = 'real-radical';
          const { outside: kk, inside: m } = simplifyRadical(D);
          stepLines.push(kk > 1 ? `√${D} = ${kk}√${m} (taking out the perfect square ${kk * kk}).` : `√${D} cannot be simplified, so the roots are irrational.`);
          const e1 = radicalRoot(B, kk, m, A, +1), e2 = radicalRoot(B, kk, m, A, -1);
          stepLines.push(`Simplify: \\( x = ${plainRadicalRoot(B, kk, m, A)} \\).`);
          stepLines.push(`Decimals: \\( x_{1} \\approx \\mathbf{${fmtNum(decimals.x1)}} ,\\; x_{2} \\approx \\mathbf{${fmtNum(decimals.x2)}} \\).`);
          rootsHTML = rootCards(e1, fmtNum(decimals.x1), e2, fmtNum(decimals.x2));
          answerText = `x₁ = ${radicalRootText(B, kk, m, A, +1)} ≈ ${fmtNum(decimals.x1)}, x₂ = ${radicalRootText(B, kk, m, A, -1)} ≈ ${fmtNum(decimals.x2)}`;
        }
      } else if (D === 0) {
        kind = 'double';
        const r = reduceFrac(-B, 2 * A);
        r1 = r2 = r;
        decimals = { x1: r.n / r.d, x2: r.n / r.d };
        realRootXs.push(r.n / r.d);
        discClass = 'disc-zero';
        discText = 'D = 0 → one repeated real root';
        answerTitle = 'Solution';
        stepLines.push(`D = 0, so there is one repeated real root: x = −b / (2a) = ${signed(-B)} / ${signed(2 * A)} = <strong>${fracText(r)}</strong>.`);
        rootsHTML = `<div class="root-display" style="grid-template-columns:1fr;"><div class="root-card"><div class="root-card-label">Repeated root (x₁ = x₂)</div><div class="root-card-value">${fracStacked(r, true)}<br><span class="root-dec">= ${fmtNum(r.n / r.d)}</span></div></div></div>`;
        answerText = `x = ${fracText(r)}`;
      } else {
        const nd = -D;
        const s = Math.round(Math.sqrt(nd));
        discClass = 'disc-negative';
        discText = `D = ${signed(D)} < 0 → two complex conjugate roots (no real roots)`;
        answerTitle = 'Solutions (complex)';
        const reDec = -B / (2 * A), imDec = Math.sqrt(nd) / (2 * Math.abs(A));
        decimals = { re: reDec, im: imDec };
        stepLines.push(`D < 0, so there are no real roots. The roots are complex conjugates.`);
        stepLines.push(`Substitute into the formula: \\( x = \\dfrac{${signed(-B)} \\pm \\sqrt{${signed(D)}}}{${signed(2 * A)}} \\text{, and}\\; \\sqrt{${signed(D)}} = i \\sqrt{${nd}} \\).`);
        if (s * s === nd) {
          kind = 'complex-rational';
          const re = reduceFrac(-B, 2 * A), im = reduceFrac(s, 2 * Math.abs(A));
          stepLines.push(`√${nd} = ${s}, so x = ${re.n === 0 ? '' : fracText(re) + ' '}± ${im.n === 1 && im.d === 1 ? '' : fracText(im)}i.`);
          const reH = re.n === 0 ? '' : fracStacked(re);
          const imH = (im.n === 1 && im.d === 1 ? '' : fracStacked(im)) + ' i';
          const mk = sg => `${reH}${reH ? ' ' + sg + ' ' : (sg === '−' ? '−' : '')}${imH}`;
          rootsHTML = rootCards(mk('+'), `${fmtNum(reDec)} + ${fmtNum(imDec)} i`, mk('−'), `${fmtNum(reDec)} − ${fmtNum(imDec)} i`);
          const reT = re.n === 0 ? '' : fracText(re);
          const imT = (im.n === 1 && im.d === 1 ? '' : (im.d === 1 ? fracText(im) : '(' + fracText(im) + ')')) + 'i';
          const mkT = sg => reT ? `${reT} ${sg} ${imT}` : (sg === '−' ? '−' : '') + imT;
          answerText = `x₁ = ${mkT('+')}, x₂ = ${mkT('−')}`;
        } else {
          kind = 'complex-radical';
          const { outside: kk, inside: m } = simplifyRadical(nd);
          stepLines.push(kk > 1 ? `√${nd} = ${kk}√${m}.` : `√${nd} cannot be simplified.`);
          const e1 = complexRadicalRoot(B, kk, m, A, +1), e2 = complexRadicalRoot(B, kk, m, A, -1);
          stepLines.push(`Decimals: \\( x_{1} \\approx \\mathbf{${fmtNum(reDec)} + ${fmtNum(imDec)} i} ,\\; x_{2} \\approx \\mathbf{${fmtNum(reDec)} - ${fmtNum(imDec)} i} \\).`);
          rootsHTML = rootCards(e1, `${fmtNum(reDec)} + ${fmtNum(imDec)} i`, e2, `${fmtNum(reDec)} − ${fmtNum(imDec)} i`);
          answerText = `x₁ = ${complexRootText(B, kk, m, A, +1)}, x₂ = ${complexRootText(B, kk, m, A, -1)}`;
        }
      }

      const a = ca.num, b = cb.num, c = cc.num;
      let vieta;
      if (D >= 0) {
        const sum = decimals.x1 + decimals.x2, prod = decimals.x1 * decimals.x2;
        vieta = `<p>🔹 Vieta check: x₁ + x₂ = ${fmtNum(sum)} (expected −b/a = ${fmtNum(-b / a)})${tick(sum, -b / a)}</p>
                 <p>🔹 Vieta check: x₁ × x₂ = ${fmtNum(prod)} (expected c/a = ${fmtNum(c / a)})${tick(prod, c / a)}</p>`;
      } else {
        const sum = 2 * decimals.re, prod = decimals.re * decimals.re + decimals.im * decimals.im;
        vieta = `<p>🔹 Vieta check: x₁ + x₂ = 2 × real part = ${fmtNum(sum)} (expected −b/a = ${fmtNum(-b / a)})${tick(sum, -b / a)}</p>
                 <p>🔹 Vieta check: x₁ × x₂ = real² + imaginary² = ${fmtNum(prod)} (expected c/a = ${fmtNum(c / a)})${tick(prod, c / a)}</p>`;
      }

      let facts = '';
      try {
        const h = fdiv(fneg(b0), fmul(F(2), a0));
        const k = fsub(c0, fdiv(fmul(b0, b0), fmul(F(4), a0)));
        if (fsafe(h) && fsafe(k)) {
          const opens = a0.n > 0 ? 'opens upward (the vertex is a minimum)' : 'opens downward (the vertex is a maximum)';
          const ap = aPrefix(a0);
          const xp = h.n === 0 ? 'x' : `(x ${h.n > 0 ? '−' : '+'} ${fracText(fabs(h))})`;
          let vf = ap + (h.n === 0 ? 'x²' : xp + '²');
          if (k.n !== 0) vf += ` ${k.n > 0 ? '+' : '−'} ${fracText(fabs(k))}`;
          let ff;
          if (kind === 'real-rational') ff = ap + factorTerm(r1) + factorTerm(r2);
          else if (kind === 'double') ff = ap + (r1.n === 0 ? 'x²' : factorTerm(r1) + '²');
          else if (kind === 'real-radical') ff = `does not factor over the rationals (roots ≈ ${fmtNum(decimals.x1, 4)} and ${fmtNum(decimals.x2, 4)})`;
          else ff = 'no real factors (the roots are complex)';
          facts = `
          <p>🔹 The parabola ${opens}.</p>
          <p>🔹 Vertex: <strong>(${fracText(h)}, ${fracText(k)})</strong>. Axis of symmetry: <strong>x = ${fracText(h)}</strong>.</p>
          <p>🔹 y-intercept: <strong>(0, ${fracText(c0)})</strong>.${D >= 0 ? ' x-intercepts: ' + (D === 0 ? `(${fracText(r1)}, 0)` : kind === 'real-rational' ? `(${fracText(r1)}, 0) and (${fracText(r2)}, 0)` : `(${fmtNum(decimals.x1, 4)}, 0) and (${fmtNum(decimals.x2, 4)}, 0)`) + '.' : ' No x-intercepts.'}</p>
          <p>🔹 Vertex form: <strong>y = ${escapeHtml(vf)}</strong>.</p>
          <p>🔹 Factored form: <strong>${escapeHtml(ff)}</strong>.</p>`;
        }
      } catch (e) {}

      const graphHTML = buildGraph(a, b, c, realRootXs);
      return assemble(rootsHTML, discClass, discText, a, b, c, D, stepLines, vieta, facts, eqEntered, answerTitle, answerText, graphHTML);
    }

    function aPrefix(a0) {
      if (a0.n === 1 && a0.d === 1) return '';
      if (a0.n === -1 && a0.d === 1) return '−';
      return a0.d === 1 ? signed(a0.n) : '(' + fracText(a0) + ')';
    }
    function factorTerm(r) { if (r.n === 0) return 'x'; return r.n > 0 ? `(x − ${fracText(r)})` : `(x + ${fracText(fabs(r))})`; }
    function rootCards(h1, d1, h2, d2) {
      const dec = d => d ? `<br><span class="root-dec">= ${d}</span>` : '';
      return `<div class="root-display">
        <div class="root-card"><div class="root-card-label">Root 1 (x₁)</div><div class="root-card-value">${h1}${dec(d1)}</div></div>
        <div class="root-card"><div class="root-card-label">Root 2 (x₂)</div><div class="root-card-value">${h2}${dec(d2)}</div></div>
      </div>`;
    }
    function radicalRoot(B, kk, m, A, sgn) {
      const g = gcdInt(gcdInt(B, kk), 2 * A);
      let bc = -B / g, rc = sgn * kk / g, den = 2 * A / g;
      if (den < 0) { bc = -bc; rc = -rc; den = -den; }
      const rcAbs = Math.abs(rc);
      const radStr = (rcAbs === 1 ? '' : rcAbs) + radicalHTML(String(m));
      const num = bc === 0 ? (rc < 0 ? '−' : '') + radStr : `${signed(bc)} ${rc < 0 ? '−' : '+'} ${radStr}`;
      return den === 1 ? num : fracHTML(num, String(den));
    }
    function radicalRootText(B, kk, m, A, sgn) {
      const g = gcdInt(gcdInt(B, kk), 2 * A);
      let bc = -B / g, rc = sgn * kk / g, den = 2 * A / g;
      if (den < 0) { bc = -bc; rc = -rc; den = -den; }
      const rcAbs = Math.abs(rc);
      const radStr = (rcAbs === 1 ? '' : rcAbs) + '√' + m;
      const num = bc === 0 ? (rc < 0 ? '−' : '') + radStr : `${signed(bc)} ${rc < 0 ? '−' : '+'} ${radStr}`;
      return den === 1 ? num : `(${num}) / ${den}`;
    }
    function plainRadicalRoot(B, kk, m, A) {
      const g = gcdInt(gcdInt(B, kk), 2 * A);
      let bc = -B / g, kc = kk / g, den = 2 * A / g;
      if (den < 0) { bc = -bc; den = -den; }
      const r = (kc === 1 ? '' : kc) + '√' + m;
      const num = bc === 0 ? '±' + r : `${signed(bc)} ± ${r}`;
      return den === 1 ? num : `(${num}) / ${den}`;
    }
    function complexRadicalRoot(B, kk, m, A, sgn) {
      const g = gcdInt(gcdInt(B, kk), 2 * A);
      let bc = -B / g, ic = kk / g, den = 2 * A / g, s = sgn;
      if (den < 0) { bc = -bc; den = -den; s = -s; }
      const imStr = (ic === 1 ? '' : ic) + radicalHTML(String(m)) + ' i';
      const num = bc === 0 ? (s < 0 ? '−' : '') + imStr : `${signed(bc)} ${s < 0 ? '−' : '+'} ${imStr}`;
      return den === 1 ? num : fracHTML(num, String(den));
    }
    function complexRootText(B, kk, m, A, sgn) {
      const g = gcdInt(gcdInt(B, kk), 2 * A);
      let bc = -B / g, ic = kk / g, den = 2 * A / g, s = sgn;
      if (den < 0) { bc = -bc; den = -den; s = -s; }
      const imStr = (ic === 1 ? '' : ic) + '√' + m + 'i';
      const num = bc === 0 ? (s < 0 ? '−' : '') + imStr : `${signed(bc)} ${s < 0 ? '−' : '+'} ${imStr}`;
      return den === 1 ? num : `(${num}) / ${den}`;
    }

    function buildNumeric(a, b, c) {
      const D = b * b - 4 * a * c;
      const eps = 1e-12 * Math.max(b * b, Math.abs(4 * a * c));
      const steps = [`Identify a = <strong>${fmtNum(a)}</strong>, b = <strong>${fmtNum(b)}</strong>, c = <strong>${fmtNum(c)}</strong>.`,
        `Discriminant: D = b² − 4ac = <strong>${fmtNum(D)}</strong>.`];
      let rootsHTML, discClass, discText, vieta, answerTitle, answerText;
      const realRootXs = [];
      if (Math.abs(D) <= eps) {
        const x = -b / (2 * a);
        realRootXs.push(x);
        discClass = 'disc-zero'; discText = 'D = 0 → one repeated real root';
        answerTitle = 'Solution';
        steps.push(`D ≈ 0, so x = −b / (2a) = <strong>${fmtNum(x)}</strong>.`);
        rootsHTML = `<div class="root-display" style="grid-template-columns:1fr;"><div class="root-card"><div class="root-card-label">Repeated root</div><div class="root-card-value">${fmtNum(x)}</div></div></div>`;
        answerText = `x = ${fmtNum(x)}`;
        vieta = `<p>🔹 Vieta check: x₁ + x₂ = ${fmtNum(2 * x)} (expected ${fmtNum(-b / a)})${tick(2 * x, -b / a)}</p>`;
      } else if (D > 0) {
        const st = stableRoots(a, b, c, D);
        realRootXs.push(st.plus, st.minus);
        discClass = 'disc-positive'; discText = `D = ${fmtNum(D)} > 0 → two distinct real roots`;
        answerTitle = 'Solutions';
        steps.push(`D > 0, so x = (−b ± √D) / (2a). Using a numerically stable form: \\( x_{1} = \\mathbf{${fmtNum(st.plus)}} ,\\; x_{2} = \\mathbf{${fmtNum(st.minus)}} \\).`);
        rootsHTML = rootCards(fmtNum(st.plus), '', fmtNum(st.minus), '');
        answerText = `x₁ = ${fmtNum(st.plus)}, x₂ = ${fmtNum(st.minus)}`;
        vieta = `<p>🔹 Vieta check: x₁ + x₂ = ${fmtNum(st.plus + st.minus)} (expected ${fmtNum(-b / a)})${tick(st.plus + st.minus, -b / a)}</p>
                 <p>🔹 Vieta check: x₁ × x₂ = ${fmtNum(st.plus * st.minus)} (expected ${fmtNum(c / a)})${tick(st.plus * st.minus, c / a)}</p>`;
      } else {
        const re = -b / (2 * a), im = Math.sqrt(-D) / (2 * Math.abs(a));
        discClass = 'disc-negative'; discText = `D = ${fmtNum(D)} < 0 → two complex conjugate roots (no real roots)`;
        answerTitle = 'Solutions (complex)';
        steps.push(`D < 0, so the roots are complex: ${fmtNum(re)} ± ${fmtNum(im)}i.`);
        rootsHTML = rootCards(`${fmtNum(re)} + ${fmtNum(im)} i`, '', `${fmtNum(re)} − ${fmtNum(im)} i`, '');
        answerText = `x₁ = ${fmtNum(re)} + ${fmtNum(im)}i, x₂ = ${fmtNum(re)} − ${fmtNum(im)}i`;
        vieta = `<p>🔹 Vieta check: x₁ + x₂ = ${fmtNum(2 * re)} (expected ${fmtNum(-b / a)})${tick(2 * re, -b / a)}</p>`;
      }
      const graphHTML = buildGraph(a, b, c, realRootXs);
      return assemble(rootsHTML, discClass, discText, a, b, c, D, steps, vieta, '', '', answerTitle, answerText, graphHTML);
    }

    function assemble(rootsHTML, discClass, discText, a, b, c, D, stepLines, vieta, facts, eqEntered, answerTitle, answerText, graphHTML) {
      const copyTxt = escapeAttr(String(answerText).replace(/−/g, '-'));
      return `
        <div class="tu-answer" id="answer-box">
          <div class="tu-answer-head">
            <h2 class="tu-answer-title">${answerTitle}</h2>
            <button type="button" class="copy-answer-btn tu-btn tu-btn--ghost tu-btn--small" data-copy="${copyTxt}" title="Copy only the final answer">Copy answer</button>
          </div>
          ${rootsHTML}
          <div class="disc-banner ${discClass}"><span style="font-size:1.15rem;" aria-hidden="true">●</span><span>${discText}</span></div>
        </div>
        ${graphHTML || ''}
        <details class="tu-steps" open>
          <summary>Step-by-step solution</summary>
          <dl class="tu-stats">
            <div class="tu-stat"><dt>a</dt><dd>${fmtNum(a)}</dd></div>
            <div class="tu-stat"><dt>b</dt><dd>${fmtNum(b)}</dd></div>
            <div class="tu-stat"><dt>c</dt><dd>${fmtNum(c)}</dd></div>
            <div class="tu-stat"><dt>Discriminant</dt><dd>${fmtNum(D)}</dd></div>
          </dl>
          <ol>${stepLines.map(s => `<li>${s}</li>`).join('')}</ol>
        </details>
        <div class="tu-note">
          <p><strong>More about this equation</strong></p>
          ${vieta}
          ${facts}
        </div>
      `;
    }

    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      aEl.value = ''; bEl.value = ''; cEl.value = '';
      renderEqPreview();
      clearAllErrors(section);
      hideResult(resultPanel);
      answerLive.textContent = '';
      trackEvent(CALC_NAME, 'reset');
    });

    window.QuadraticSolver = { buildNumeric, buildExact, parseRational, stableRoots };

    PasteQuestion.bind((question) => {
      const res = PasteQuestion.quadratic(question);
      if (res.error) return res;
      PasteQuestion.fill(aEl, res.a); PasteQuestion.fill(bEl, res.b); PasteQuestion.fill(cEl, res.c);
      return { message: 'Read as a = ' + res.a + ', b = ' + res.b + ', c = ' + res.c + '. Check that this matches your question.' };
    }, calculate);
  })();
