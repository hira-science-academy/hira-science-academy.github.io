/* physics-formula-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, parseNum, showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'physics-formula-calculator';

    const formulaSelect = document.getElementById('formula-select');
    const formulaHero   = document.getElementById('formula-hero');
    const dynInputs     = document.getElementById('dyn-inputs');
    const previewEl     = document.getElementById('live-preview');
    const calcBtn       = document.getElementById('calc-btn');
    const resetBtn      = document.getElementById('reset-btn');
    const resultPanel   = document.getElementById('result-panel');
    const section       = document.getElementById('calc-section');
    const siteNav       = document.querySelector('.site-header');
    const answerLive    = document.getElementById('answer-live');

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

    /* =========================================================
       Formula declarations
       ========================================================= */
    const G = 9.8;

    const FORMULAS = {
      'v-u-at': {
        label: 'v = u + at',
        name: 'First equation of motion',
        description: 'Final velocity after time t, given initial velocity u and constant acceleration a.',
        resultSymbol: 'v', resultUnit: 'm/s', resultLabel: 'Final velocity',
        inputs: [
          { key: 'u', symbol: 'u', name: 'Initial velocity', unit: 'm/s', allowNegative: true },
          { key: 'a', symbol: 'a', name: 'Acceleration', unit: 'm/s²', allowNegative: true },
          { key: 't', symbol: 't', name: 'Time', unit: 's', allowNegative: false }
        ],
        compute: v => v.u + v.a * v.t,
        steps: (v, r) => [
          `Substitute: v = u + at = ${fmt(v.u)} + (${fmt(v.a)}) × ${fmt(v.t)}.`,
          `Multiply: a × t = ${fmt(v.a * v.t)} m/s.`,
          `Add: v = ${fmt(v.u)} + ${fmt(v.a * v.t)} = ${fmt(r)} m/s.`
        ]
      },
      's-ut-half-at2': {
        label: 's = ut + ½at²',
        name: 'Second equation of motion',
        description: 'Displacement after time t, given initial velocity u and constant acceleration a.',
        resultSymbol: 's', resultUnit: 'm', resultLabel: 'Displacement',
        inputs: [
          { key: 'u', symbol: 'u', name: 'Initial velocity', unit: 'm/s', allowNegative: true },
          { key: 'a', symbol: 'a', name: 'Acceleration', unit: 'm/s²', allowNegative: true },
          { key: 't', symbol: 't', name: 'Time', unit: 's', allowNegative: false }
        ],
        compute: v => v.u * v.t + 0.5 * v.a * v.t * v.t,
        steps: (v, r) => [
          `First term: ut = ${fmt(v.u)} × ${fmt(v.t)} = ${fmt(v.u * v.t)} m.`,
          `Second term: ½at² = 0.5 × (${fmt(v.a)}) × ${fmt(v.t)}² = ${fmt(0.5 * v.a * v.t * v.t)} m.`,
          `Add: s = ${fmt(v.u * v.t)} + ${fmt(0.5 * v.a * v.t * v.t)} = ${fmt(r)} m.`
        ]
      },
      'v2-u2-2as': {
        label: 'v² = u² + 2as',
        name: 'Third equation of motion',
        description: 'Relates final and initial velocity to acceleration and displacement — no time needed.',
        resultSymbol: 'v', resultUnit: 'm/s', resultLabel: 'Final velocity',
        inputs: [
          { key: 'u', symbol: 'u', name: 'Initial velocity', unit: 'm/s', allowNegative: true },
          { key: 'a', symbol: 'a', name: 'Acceleration', unit: 'm/s²', allowNegative: true },
          { key: 's', symbol: 's', name: 'Displacement', unit: 'm', allowNegative: true }
        ],
        compute: v => {
          const v2 = v.u * v.u + 2 * v.a * v.s;
          return v2 < 0 ? NaN : Math.sqrt(v2);
        },
        validate: v => {
          const v2 = v.u * v.u + 2 * v.a * v.s;
          if (v2 < 0) return { ok: false, error: 'u² + 2as is negative — no real final velocity exists (the body would stop before covering this displacement).' };
          return { ok: true };
        },
        steps: (v, r) => [
          `u² = ${fmt(v.u)}² = ${fmt(v.u * v.u)}.`,
          `2as = 2 × (${fmt(v.a)}) × ${fmt(v.s)} = ${fmt(2 * v.a * v.s)}.`,
          `v² = ${fmt(v.u * v.u)} + ${fmt(2 * v.a * v.s)} = ${fmt(v.u * v.u + 2 * v.a * v.s)}.`,
          `v = √(${fmt(v.u * v.u + 2 * v.a * v.s)}) = ${fmt(r)} m/s.`
        ]
      },
      'f-ma': {
        label: 'F = ma',
        name: "Newton's second law",
        description: 'Net force acting on a body of mass m with acceleration a.',
        resultSymbol: 'F', resultUnit: 'N', resultLabel: 'Force',
        inputs: [
          { key: 'm', symbol: 'm', name: 'Mass', unit: 'kg', allowNegative: false, mustBePositive: true },
          { key: 'a', symbol: 'a', name: 'Acceleration', unit: 'm/s²', allowNegative: true }
        ],
        compute: v => v.m * v.a,
        steps: (v, r) => [
          `Substitute: F = ma = ${fmt(v.m)} × ${fmt(v.a)}.`,
          `F = ${fmt(r)} N.`
        ]
      },
      'w-mg': {
        label: 'W = mg',
        name: 'Weight',
        description: 'Gravitational force on a body of mass m. Uses g = 9.8 m/s².',
        resultSymbol: 'W', resultUnit: 'N', resultLabel: 'Weight',
        inputs: [
          { key: 'm', symbol: 'm', name: 'Mass', unit: 'kg', allowNegative: false, mustBePositive: true }
        ],
        compute: v => v.m * G,
        steps: (v, r) => [
          `W = m × g = ${fmt(v.m)} × 9.8.`,
          `W = ${fmt(r)} N.`
        ]
      },
      'w-fd': {
        label: 'W = Fd',
        name: 'Work (force parallel to displacement)',
        description: 'Work done when a force moves an object along its direction.',
        resultSymbol: 'W', resultUnit: 'J', resultLabel: 'Work',
        inputs: [
          { key: 'F', symbol: 'F', name: 'Force', unit: 'N', allowNegative: true },
          { key: 'd', symbol: 'd', name: 'Displacement', unit: 'm', allowNegative: false }
        ],
        compute: v => v.F * v.d,
        steps: (v, r) => [
          `W = F × d = ${fmt(v.F)} × ${fmt(v.d)}.`,
          `W = ${fmt(r)} J.`
        ]
      },
      'w-fd-costheta': {
        label: 'W = Fd cos θ',
        name: 'Work at an angle',
        description: 'Work done when a force acts at angle θ to the displacement. θ in degrees.',
        resultSymbol: 'W', resultUnit: 'J', resultLabel: 'Work',
        inputs: [
          { key: 'F', symbol: 'F', name: 'Force', unit: 'N', allowNegative: false },
          { key: 'd', symbol: 'd', name: 'Displacement', unit: 'm', allowNegative: false },
          { key: 'theta', symbol: 'θ', name: 'Angle between force and displacement', unit: '°', allowNegative: false }
        ],
        compute: v => v.F * v.d * Math.cos(v.theta * Math.PI / 180),
        steps: (v, r) => {
          const cosT = Math.cos(v.theta * Math.PI / 180);
          return [
            `cos θ = cos(${fmt(v.theta)}°) = ${fmt(cosT, 6)}.`,
            `W = F × d × cos θ = ${fmt(v.F)} × ${fmt(v.d)} × ${fmt(cosT, 6)}.`,
            `W = ${fmt(r)} J.`
          ];
        }
      },
      'ke-half-mv2': {
        label: 'KE = ½mv²',
        name: 'Kinetic energy',
        description: 'Energy of a body in motion. Velocity is squared.',
        resultSymbol: 'KE', resultUnit: 'J', resultLabel: 'Kinetic energy',
        inputs: [
          { key: 'm', symbol: 'm', name: 'Mass', unit: 'kg', allowNegative: false, mustBePositive: true },
          { key: 'v', symbol: 'v', name: 'Speed', unit: 'm/s', allowNegative: false }
        ],
        compute: v => 0.5 * v.m * v.v * v.v,
        steps: (v, r) => [
          `v² = ${fmt(v.v)}² = ${fmt(v.v * v.v)}.`,
          `KE = 0.5 × ${fmt(v.m)} × ${fmt(v.v * v.v)}.`,
          `KE = ${fmt(r)} J.`
        ]
      },
      'pe-mgh': {
        label: 'PE = mgh',
        name: 'Gravitational potential energy',
        description: 'Energy stored in a body raised to height h. Uses g = 9.8 m/s².',
        resultSymbol: 'PE', resultUnit: 'J', resultLabel: 'Potential energy',
        inputs: [
          { key: 'm', symbol: 'm', name: 'Mass', unit: 'kg', allowNegative: false, mustBePositive: true },
          { key: 'h', symbol: 'h', name: 'Height', unit: 'm', allowNegative: false }
        ],
        compute: v => v.m * G * v.h,
        steps: (v, r) => [
          `PE = m × g × h = ${fmt(v.m)} × 9.8 × ${fmt(v.h)}.`,
          `PE = ${fmt(r)} J.`
        ]
      },
      'p-wt': {
        label: 'P = W / t',
        name: 'Power',
        description: 'Rate at which work is done.',
        resultSymbol: 'P', resultUnit: 'W', resultLabel: 'Power',
        inputs: [
          { key: 'W', symbol: 'W', name: 'Work done', unit: 'J', allowNegative: true },
          { key: 't', symbol: 't', name: 'Time', unit: 's', allowNegative: false, mustBePositive: true }
        ],
        compute: v => v.W / v.t,
        steps: (v, r) => [
          `P = W / t = ${fmt(v.W)} / ${fmt(v.t)}.`,
          `P = ${fmt(r)} W.`
        ]
      },
      'rho-mv': {
        label: 'ρ = m / V',
        name: 'Density',
        description: 'Mass per unit volume of a substance.',
        resultSymbol: 'ρ', resultUnit: 'kg/m³', resultLabel: 'Density',
        inputs: [
          { key: 'm', symbol: 'm', name: 'Mass', unit: 'kg', allowNegative: false, mustBePositive: true },
          { key: 'V', symbol: 'V', name: 'Volume', unit: 'm³', allowNegative: false, mustBePositive: true }
        ],
        compute: v => v.m / v.V,
        steps: (v, r) => [
          `ρ = m / V = ${fmt(v.m)} / ${fmt(v.V)}.`,
          `ρ = ${fmt(r)} kg/m³.`
        ]
      },
      'p-fa': {
        label: 'P = F / A',
        name: 'Pressure',
        description: 'Force applied per unit area.',
        resultSymbol: 'P', resultUnit: 'Pa', resultLabel: 'Pressure',
        inputs: [
          { key: 'F', symbol: 'F', name: 'Force', unit: 'N', allowNegative: false },
          { key: 'A', symbol: 'A', name: 'Area', unit: 'm²', allowNegative: false, mustBePositive: true }
        ],
        compute: v => v.F / v.A,
        steps: (v, r) => [
          `P = F / A = ${fmt(v.F)} / ${fmt(v.A)}.`,
          `P = ${fmt(r)} Pa.`
        ]
      },
      'v-ir': {
        label: 'V = IR',
        name: "Ohm's law",
        description: 'Potential difference across a resistor. R must be greater than 0.',
        resultSymbol: 'V', resultUnit: 'V', resultLabel: 'Voltage',
        inputs: [
          { key: 'I', symbol: 'I', name: 'Current', unit: 'A', allowNegative: true },
          { key: 'R', symbol: 'R', name: 'Resistance', unit: 'Ω', allowNegative: false, mustBePositive: true }
        ],
        compute: v => v.I * v.R,
        steps: (v, r) => [
          `V = I × R = ${fmt(v.I)} × ${fmt(v.R)}.`,
          `V = ${fmt(r)} V.`
        ]
      },
      's-dt': {
        label: 's = d / t',
        name: 'Speed',
        description: 'Distance covered per unit time.',
        resultSymbol: 's', resultUnit: 'm/s', resultLabel: 'Speed',
        inputs: [
          { key: 'd', symbol: 'd', name: 'Distance', unit: 'm', allowNegative: false },
          { key: 't', symbol: 't', name: 'Time', unit: 's', allowNegative: false, mustBePositive: true }
        ],
        compute: v => v.d / v.t,
        steps: (v, r) => [
          `s = d / t = ${fmt(v.d)} / ${fmt(v.t)}.`,
          `s = ${fmt(r)} m/s.`
        ]
      },
      'p-mv': {
        label: 'p = mv',
        name: 'Linear momentum',
        description: 'Product of mass and velocity.',
        resultSymbol: 'p', resultUnit: 'kg·m/s', resultLabel: 'Momentum',
        inputs: [
          { key: 'm', symbol: 'm', name: 'Mass', unit: 'kg', allowNegative: false, mustBePositive: true },
          { key: 'v', symbol: 'v', name: 'Velocity', unit: 'm/s', allowNegative: true }
        ],
        compute: v => v.m * v.v,
        steps: (v, r) => [
          `p = m × v = ${fmt(v.m)} × ${fmt(v.v)}.`,
          `p = ${fmt(r)} kg·m/s.`
        ]
      }
    };

    /* ============ Helpers ============ */
    function fmt(x, maxDecimals) {
      if (maxDecimals === undefined) maxDecimals = 4;
      if (!Number.isFinite(x)) return '—';
      if (Number.isInteger(x)) return String(x);
      let s = x.toFixed(maxDecimals);
      s = s.replace(/0+$/, '');
      if (s.endsWith('.')) s = s.slice(0, -1);
      return s;
    }

    function escapeHtml(s) {
      return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
    }

    /* ============ Build dynamic inputs ============ */
    function currentFormula() {
      const id = formulaSelect.value;
      if (!id || !FORMULAS[id]) return null;
      return { id, def: FORMULAS[id] };
    }

    function buildInputs() {
      const f = currentFormula();
      dynInputs.innerHTML = '';
      clearAllErrors(section);
      hideResult(resultPanel);

      if (!f) {
        formulaHero.style.display = 'none';
        previewEl.innerHTML = 'Preview: pick a formula to begin';
        return;
      }

      const def = f.def;
      formulaHero.style.display = '';
      formulaHero.innerHTML = `
        <div class="fh-name">${escapeHtml(def.name)}</div>
        <div class="fh-block">${escapeHtml(def.label)}</div>
        <div class="fh-desc">${escapeHtml(def.description)} <em>(Solving for ${escapeHtml(def.resultLabel)} ${escapeHtml(def.resultSymbol)} in ${escapeHtml(def.resultUnit)}.)</em></div>
      `;

      def.inputs.forEach(inp => {
        const block = document.createElement('div');
        block.className = 'dyn-input-block';
        const inputId = 'pf-' + f.id + '-' + inp.key;

        const label = document.createElement('label');
        label.setAttribute('for', inputId);
        label.innerHTML = `<span class="sym">${escapeHtml(inp.symbol)}</span> ${escapeHtml(inp.name)}<span class="unit">(${escapeHtml(inp.unit)})</span>`;

        const input = document.createElement('input');
        input.type = 'text';
        input.inputMode = 'decimal';
        input.autocomplete = 'off';
        input.id = inputId;
        input.className = 'pf-input';
        input.dataset.key = inp.key;
        input.placeholder = inp.unit;
        input.addEventListener('input', renderPreview);

        block.appendChild(label);
        block.appendChild(input);
        dynInputs.appendChild(block);
      });

      renderPreview();
    }

    /* ============ Preview ============ */
    function renderPreview() {
      const f = currentFormula();
      if (!f) { previewEl.innerHTML = 'Preview: pick a formula to begin'; return; }
      const def = f.def;
      const inputs = dynInputs.querySelectorAll('.pf-input');
      const vals = {};
      let filled = 0;
      inputs.forEach(el => {
        const raw = el.value.trim();
        if (raw === '') return;
        filled++;
        vals[el.dataset.key] = parseNum(raw);
      });

      if (filled === 0) { previewEl.innerHTML = `Preview: ${def.inputs.length} input${def.inputs.length === 1 ? '' : 's'} required`; return; }
      if (filled < def.inputs.length) { previewEl.innerHTML = `Preview: ${filled}/${def.inputs.length} inputs filled`; return; }
      if (Object.values(vals).some(x => !Number.isFinite(x))) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }

      if (def.validate) {
        const v = def.validate(vals);
        if (!v.ok) { previewEl.innerHTML = `Preview: ${v.error}`; return; }
      }
      const result = def.compute(vals);
      if (!Number.isFinite(result)) { previewEl.innerHTML = 'Preview: no real result for these values'; return; }
      previewEl.innerHTML = `Preview: ${escapeHtml(def.resultSymbol)} = <span style="color:#0b1220;">${fmt(result)} ${escapeHtml(def.resultUnit)}</span>`;
    }

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      const f = currentFormula();
      if (!f) {
        showError(formulaSelect, 'Pick a formula first.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      const def = f.def;
      const inputEls = dynInputs.querySelectorAll('.pf-input');
      const vals = {};
      let ok = true;

      inputEls.forEach(el => {
        const key = el.dataset.key;
        const meta = def.inputs.find(i => i.key === key);
        const raw = el.value.trim();
        if (raw === '') { showError(el, `Enter ${meta.name}.`); ok = false; return; }
        const v = parseNum(raw);
        if (!Number.isFinite(v)) { showError(el, 'Enter a valid number.'); ok = false; return; }
        if (!meta.allowNegative && v < 0) { showError(el, `${meta.name} cannot be negative.`); ok = false; return; }
        if (meta.mustBePositive && v === 0) { showError(el, `${meta.name} must be greater than 0.`); ok = false; return; }
        vals[key] = v;
      });

      if (!ok) { trackEvent(CALC_NAME, 'invalid_input'); return; }

      if (def.validate) {
        const check = def.validate(vals);
        if (!check.ok) {
          const firstEl = inputEls[0];
          if (firstEl) showError(firstEl, check.error);
          trackEvent(CALC_NAME, 'invalid_input');
          return;
        }
      }

      const result = def.compute(vals);
      if (!Number.isFinite(result)) {
        const firstEl = inputEls[0];
        if (firstEl) showError(firstEl, 'No real result for these values.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const resultR = Math.round(result * 1e6) / 1e6;
      const steps = def.steps(vals, resultR);

      let tilesHtml = '';
      def.inputs.forEach((inp, i) => {
        if (i >= 3) return;
        tilesHtml += `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmt(vals[inp.key])}</div><div class="cgpa-summary-label">${escapeHtml(inp.symbol)} (${escapeHtml(inp.unit)})</div></div>`;
      });
      tilesHtml += `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmt(resultR)}</div><div class="cgpa-summary-label">${escapeHtml(def.resultSymbol)} (${escapeHtml(def.resultUnit)})</div></div>`;

      const answerPlain = `${def.resultSymbol} = ${fmt(resultR)} ${def.resultUnit}`;

      const html = `
        <div class="answer-box">
          <div class="answer-head">
            <span class="answer-heading">${escapeHtml(def.name)}</span>
            <button type="button" class="copy-btn" data-copy="${escapeHtml(answerPlain)}" aria-label="Copy answer">Copy answer</button>
          </div>
          <div class="answer-value">${fmt(resultR)}<span class="cgpa-big-scale" style="font-size:1.25rem;margin-left:.5rem;">${escapeHtml(def.resultUnit)}</span></div>
          <p style="text-align:center;font-size:.875rem;color:#64748b;margin-top:.5rem;font-family:'JetBrains Mono',monospace;">${escapeHtml(def.label)}</p>
          <div style="text-align:center;"><span class="status-badge status-ok">✓ ${escapeHtml(def.resultLabel)} computed</span></div>
        </div>

        <div class="cgpa-summary">
          ${tilesHtml}
        </div>

        <div class="steps-block" style="margin-top:1.5rem;">
          <details open>
            <summary>Show / Hide step-by-step working</summary>
            <div class="formula-label" style="margin-bottom:.5rem;margin-top:.75rem;">Calculation breakdown</div>
            <ol>
              ${steps.map(s => `<li>${s}</li>`).join('')}
            </ol>
          </details>
        </div>

        <div class="cgpa-context">
          <p>🔹 Formula: <strong>${escapeHtml(def.label)}</strong> — ${escapeHtml(def.name)}.</p>
          <p>🔹 Solving for: <strong>${escapeHtml(def.resultLabel)} (${escapeHtml(def.resultSymbol)})</strong>.</p>
          <p>🔹 Answer: <strong>${fmt(resultR)} ${escapeHtml(def.resultUnit)}</strong>.</p>
          ${f.id === 'w-mg' || f.id === 'pe-mgh' ? '<p>🔹 This formula uses g = 9.8 m/s². Some textbooks use g = 10 for rough estimates — that would give a slightly different result.</p>' : ''}
          ${f.id === 'w-fd-costheta' && vals.theta === 90 ? '<p>🔹 At 90°, cos θ = 0, so no work is done regardless of F and d. This is why carrying a load horizontally does zero physics work against gravity.</p>' : ''}
          ${f.id === 'w-fd-costheta' && vals.theta === 0 ? '<p>🔹 At 0°, cos θ = 1, so W = Fd — the force is fully along the displacement.</p>' : ''}
          ${f.id === 'ke-half-mv2' ? '<p>🔹 Because velocity is squared, doubling v quadruples KE. Halving v reduces KE to a quarter.</p>' : ''}
          ${f.id === 'v-ir' ? '<p>🔹 Ohm\'s law applies to ohmic conductors at constant temperature. Real resistors heat up and their resistance drifts slightly.</p>' : ''}
        </div>
      `;

      resultPanel.innerHTML = html;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
      announce(`Result: ${answerPlain}`);
      revealResult();
    }

    /* ============ Wiring ============ */
    formulaSelect.addEventListener('change', () => { buildInputs(); });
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
      formulaSelect.value = '';
      buildInputs();
      clearAllErrors(section);
      hideResult(resultPanel);
      if (answerLive) answerLive.textContent = '';
      trackEvent(CALC_NAME, 'reset');
    });

  })();
