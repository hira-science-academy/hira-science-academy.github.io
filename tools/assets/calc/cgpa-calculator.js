'use strict';

/* cgpa-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/cgpa-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'cgpa-calculator';

    const scaleEl = document.getElementById('scale');
    const prevCgpaEl = document.getElementById('prev-cgpa');
    const prevCreditsEl = document.getElementById('prev-credits');
    const newGpaEl = document.getElementById('new-gpa');
    const newCreditsEl = document.getElementById('new-credits');
    const rPrevCgpaEl = document.getElementById('r-prev-cgpa');
    const rPrevCreditsEl = document.getElementById('r-prev-credits');
    const rNewCreditsEl = document.getElementById('r-new-credits');
    const rTargetEl = document.getElementById('r-target');

    const previewEl = document.getElementById('live-preview');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const exampleBtn = document.getElementById('example-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.querySelector('section[aria-label="CGPA calculator inputs"]');
    const modeBtns = document.querySelectorAll('.mode-toggle button');
    const panelForward = document.getElementById('panel-forward');
    const panelReverse = document.getElementById('panel-reverse');
    const ALL_INPUTS = [prevCgpaEl, prevCreditsEl, newGpaEl, newCreditsEl, rPrevCgpaEl, rPrevCreditsEl, rNewCreditsEl, rTargetEl];

    let mode = 'forward';
    const EPS = 1e-9;

    attachCopyButton(resultPanel, CALC_NAME);

    /* ============ Helpers ============ */
    function fmtNum(x, maxDecimals) {
      if (maxDecimals === undefined) maxDecimals = 4;
      if (!Number.isFinite(x)) return '—';
      if (Number.isInteger(x)) return String(x);
      let s = x.toFixed(maxDecimals);
      if (s.indexOf('.') !== -1) s = s.replace(/0+$/, '').replace(/\.$/, '');
      return s === '-0' || s === '' ? '0' : s;
    }
    function r2(x) { return Math.round(x * 100) / 100; }
    function val(el) {
      const raw = el.value.trim().replace(/[−–]/g, '-');
      return raw === '' ? NaN : parseNum(raw);
    }
    function setPreview(text, html) { if (html) previewEl.innerHTML = html; else previewEl.textContent = text; }

    /* ============ Mode switching ============ */
    function setMode(m) {
      mode = m;
      modeBtns.forEach(b => {
        const active = b.dataset.mode === m;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      panelForward.classList.toggle('hidden', m !== 'forward');
      panelReverse.classList.toggle('hidden', m !== 'reverse');
      clearAllErrors(section);
      hideResult(resultPanel);
      renderPreview();
    }
    modeBtns.forEach(btn => btn.addEventListener('click', () => setMode(btn.dataset.mode)));

    /* ============ Preview ============ */
    function renderPreview() {
      const scale = parseFloat(scaleEl.value);
      if (mode === 'forward') {
        const els = [prevCgpaEl, prevCreditsEl, newGpaEl, newCreditsEl];
        const filled = els.filter(el => el.value.trim() !== '').length;
        if (filled === 0) return setPreview('Preview: fill in your record so far');
        if (filled < 4) return setPreview(`Preview: ${filled}/4 fields filled`);
        const [pg, pc, ng, nc] = els.map(val);
        if (![pg, pc, ng, nc].every(Number.isFinite)) return setPreview('Preview: enter valid numbers');
        if (pg < 0 || ng < 0 || pg > scale || ng > scale) return setPreview(`Preview: GPA must be between 0 and ${scale}`);
        if (pc < 0 || nc <= 0) return setPreview('Preview: check the credits');
        const cg = (pg * pc + ng * nc) / (pc + nc);
        setPreview('', `Preview: new cumulative GPA ≈ <span style="color:#0b1220;">${fmtNum(cg, 3)}</span> / ${scale}`);
      } else {
        const els = [rPrevCgpaEl, rPrevCreditsEl, rNewCreditsEl, rTargetEl];
        const filled = els.filter(el => el.value.trim() !== '').length;
        if (filled === 0) return setPreview('Preview: fill in your record so far');
        if (filled < 4) return setPreview(`Preview: ${filled}/4 fields filled`);
        const [pg, pc, nc, tg] = els.map(val);
        if (![pg, pc, nc, tg].every(Number.isFinite)) return setPreview('Preview: enter valid numbers');
        if (pg < 0 || tg < 0 || pg > scale || tg > scale) return setPreview(`Preview: GPA must be between 0 and ${scale}`);
        if (pc < 0 || nc <= 0) return setPreview('Preview: check the credits');
        const need = (tg * (pc + nc) - pg * pc) / nc;
        if (need <= EPS) return setPreview('Preview: any semester GPA keeps you at or above your target');
        if (need > scale + EPS) return setPreview('', `Preview: needs ${fmtNum(need, 2)}, above the ${scale} maximum`);
        setPreview('', `Preview: needed semester GPA ≈ <span style="color:#0b1220;">${fmtNum(need, 3)}</span>`);
      }
    }
    ALL_INPUTS.forEach(el => el.addEventListener('input', () => { clearAllErrors(section); renderPreview(); }));
    scaleEl.addEventListener('change', () => { hideResult(resultPanel); clearAllErrors(section); renderPreview(); });

    /* ============ Example fill ============ */
    exampleBtn.addEventListener('click', () => {
      if (mode === 'forward') {
        prevCgpaEl.value = '3.20'; prevCreditsEl.value = '60'; newGpaEl.value = '3.75'; newCreditsEl.value = '15';
      } else {
        rPrevCgpaEl.value = '3.10'; rPrevCreditsEl.value = '60'; rNewCreditsEl.value = '15'; rTargetEl.value = '3.20';
      }
      scaleEl.value = '4.0';
      clearAllErrors(section);
      renderPreview();
      calculate();
    });

    /* ============ Main ============ */
    function calculate() {
      clearAllErrors(section);
      const scale = parseFloat(scaleEl.value);
      if (mode === 'forward') calcForward(scale); else calcReverse(scale);
    }

    function checkFilled(items) {
      let ok = true;
      items.forEach(r => { if (r.el.value.trim() === '') { showError(r.el, `Enter ${r.name}.`); ok = false; } });
      if (!ok) return false;
      items.forEach(r => { if (!Number.isFinite(val(r.el))) { showError(r.el, 'Enter a valid number.'); ok = false; } });
      return ok;
    }
    function fail(el, msg) { showError(el, msg); trackEvent(CALC_NAME, 'invalid_input'); }

    /* ============ Forward mode ============ */
    function calcForward(scale) {
      const items = [
        { el: prevCgpaEl, name: 'your current cumulative GPA' },
        { el: prevCreditsEl, name: 'the credits counted so far' },
        { el: newGpaEl, name: 'the new semester GPA' },
        { el: newCreditsEl, name: 'the new semester credits' }
      ];
      if (!checkFilled(items)) { trackEvent(CALC_NAME, 'invalid_input'); return; }
      const prevCgpa = val(prevCgpaEl), prevCredits = val(prevCreditsEl), newGpa = val(newGpaEl), newCredits = val(newCreditsEl);

      if (prevCgpa < 0) return fail(prevCgpaEl, 'GPA cannot be negative.');
      if (newGpa < 0) return fail(newGpaEl, 'GPA cannot be negative.');
      if (prevCgpa > scale) return fail(prevCgpaEl, `Current GPA cannot exceed ${scale}.`);
      if (newGpa > scale) return fail(newGpaEl, `New GPA cannot exceed ${scale}.`);
      if (prevCredits < 0) return fail(prevCreditsEl, 'Credits cannot be negative.');
      if (newCredits <= 0) return fail(newCreditsEl, 'New semester credits must be positive.');
      if (prevCredits === 0 && prevCgpa !== 0) return fail(prevCreditsEl, 'With no credits so far, enter 0 for the current GPA.');

      const totalCredits = prevCredits + newCredits;
      const prevWeighted = prevCgpa * prevCredits;
      const newWeighted = newGpa * newCredits;
      const totalWeighted = prevWeighted + newWeighted;
      const newCgpa = totalWeighted / totalCredits;
      const rounded = r2(newCgpa);
      const delta = newCgpa - prevCgpa;

      let trendClass, trendText, trendArrow;
      if (Math.abs(delta) < EPS) { trendClass = 'trend-same'; trendText = 'No change'; trendArrow = '→'; }
      else if (delta > 0) { trendClass = 'trend-up'; trendText = `Up ${fmtNum(delta, 3)}`; trendArrow = '↑'; }
      else { trendClass = 'trend-down'; trendText = `Down ${fmtNum(Math.abs(delta), 3)}`; trendArrow = '↓'; }

      const html = `
        <div class="result-label">New cumulative GPA</div>
        <div class="cgpa-big-value">${fmtNum(rounded, 2)}<span class="cgpa-big-scale">/ ${scale}</span></div>
        <p style="text-align:center;font-size:.875rem;color:#475569;margin-top:.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${fmtNum(newCgpa, 6)}</p>
        <div style="text-align:center;"><span class="trend-badge ${trendClass}">${trendArrow} ${trendText}</span></div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(prevCgpa, 3)}</div><div class="cgpa-summary-label">Old GPA</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(newGpa, 3)}</div><div class="cgpa-summary-label">New term GPA</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(totalCredits)}</div><div class="cgpa-summary-label">Total credits</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(rounded, 2)}</div><div class="cgpa-summary-label">New GPA</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:.5rem;">Step-by-step</div>
          <ol>
            <li>Old record: GPA ${fmtNum(prevCgpa, 3)} over ${fmtNum(prevCredits)} credits.</li>
            <li>Old quality points: \\( ${fmtNum(prevCgpa, 3)} \\times ${fmtNum(prevCredits)} = \\mathbf{${fmtNum(prevWeighted, 4)}} \\).</li>
            <li>New quality points: \\( ${fmtNum(newGpa, 3)} \\times ${fmtNum(newCredits)} = \\mathbf{${fmtNum(newWeighted, 4)}} \\).</li>
            <li>Total quality points: \\( ${fmtNum(prevWeighted, 4)} + ${fmtNum(newWeighted, 4)} = \\mathbf{${fmtNum(totalWeighted, 4)}} \\).</li>
            <li>Total credits: \\( ${fmtNum(prevCredits)} + ${fmtNum(newCredits)} = \\mathbf{${fmtNum(totalCredits)}} \\).</li>
            <li>\\( \\text{New GPA} = ${fmtNum(totalWeighted, 4)} \\div ${fmtNum(totalCredits)} = \\mathbf{${fmtNum(rounded, 2)}} \\).</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Updated cumulative GPA: <strong>${fmtNum(rounded, 2)}</strong> on a ${scale} scale.</p>
          <p>🔹 Change from before: <strong>${delta >= 0 ? '+' : '−'}${fmtNum(Math.abs(delta), 3)}</strong>.</p>
          <p>🔹 The new semester carries ${fmtNum((newCredits / totalCredits) * 100, 2)}% of the total weight.</p>
          ${Math.abs(delta) < EPS ? '<p>🔹 The new GPA equals your old GPA, so the average stays the same.</p>' : ''}
          ${delta > EPS ? '<p>🔹 The new semester was above your old GPA, so the cumulative GPA rose.</p>' : ''}
          ${delta < -EPS ? '<p>🔹 The new semester was below your old GPA, so the cumulative GPA fell.</p>' : ''}
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Reverse mode ============ */
    function calcReverse(scale) {
      const items = [
        { el: rPrevCgpaEl, name: 'your current cumulative GPA' },
        { el: rPrevCreditsEl, name: 'the credits counted so far' },
        { el: rNewCreditsEl, name: 'the credits you will take next' },
        { el: rTargetEl, name: 'your target GPA' }
      ];
      if (!checkFilled(items)) { trackEvent(CALC_NAME, 'invalid_input'); return; }
      const prevCgpa = val(rPrevCgpaEl), prevCredits = val(rPrevCreditsEl), newCredits = val(rNewCreditsEl), target = val(rTargetEl);

      if (prevCgpa < 0 || prevCgpa > scale) return fail(rPrevCgpaEl, `Current GPA must be between 0 and ${scale}.`);
      if (target < 0 || target > scale) return fail(rTargetEl, `Target GPA must be between 0 and ${scale}.`);
      if (prevCredits < 0) return fail(rPrevCreditsEl, 'Credits cannot be negative.');
      if (newCredits <= 0) return fail(rNewCreditsEl, 'Credits for the next term must be positive.');
      if (prevCredits === 0 && prevCgpa !== 0) return fail(rPrevCreditsEl, 'With no credits so far, enter 0 for the current GPA.');

      const totalCredits = prevCredits + newCredits;
      const targetWeighted = target * totalCredits;
      const currentWeighted = prevCgpa * prevCredits;
      const neededWeighted = targetWeighted - currentWeighted;
      const requiredGpa = neededWeighted / newCredits;
      const bestCase = (currentWeighted + scale * newCredits) / totalCredits;

      let state; // 'any' | 'ok' | 'impossible'
      if (requiredGpa <= EPS) state = 'any';
      else if (requiredGpa <= scale + EPS) state = 'ok';
      else state = 'impossible';

      let headline, headlineColor = '#0b1220', scaleLabel = '';
      if (state === 'any') headline = 'Any GPA';
      else if (state === 'ok') { headline = fmtNum(r2(requiredGpa), 2); scaleLabel = '/ ' + scale; }
      else { headline = 'Not reachable'; headlineColor = '#dc2626'; }

      // How many more credits at the maximum GPA would reach the target
      let creditsNeeded = null;
      if (state === 'impossible' && target < scale) {
        creditsNeeded = (target * prevCredits - currentWeighted) / (scale - target);
      }

      const lastStep = state === 'any'
        ? `Because ${fmtNum(requiredGpa, 3)} ≤ 0, even a 0.0 semester leaves you at or above ${fmtNum(target, 2)}.`
        : state === 'ok'
          ? `Because ${fmtNum(requiredGpa, 3)} ≤ ${scale}, this is achievable on your scale.`
          : `Because ${fmtNum(requiredGpa, 3)} > ${scale}, this target cannot be reached in one term on the ${scale} scale.`;

      let contextExtra = '';
      if (state === 'ok') contextExtra = `<p>🔹 If you earn exactly this GPA next term, your cumulative GPA will be ${fmtNum(target, 2)}.</p>`;
      if (state === 'any') contextExtra = `<p>🔹 Your current GPA is already at or above the target, with room to spare.</p>`;
      if (state === 'impossible') {
        contextExtra = `<p>🔹 With a perfect ${scale} term, the best cumulative GPA you could reach is <strong>${fmtNum(r2(bestCase), 2)}</strong>.</p>`;
        if (creditsNeeded !== null && Number.isFinite(creditsNeeded) && creditsNeeded > 0) {
          contextExtra += `<p>🔹 Reaching ${fmtNum(target, 2)} would take about <strong>${fmtNum(Math.ceil(creditsNeeded))} more credits</strong> at a perfect ${scale}, which is roughly ${fmtNum(Math.ceil(creditsNeeded / 15))} semesters of 15 credits.</p>`;
        } else {
          contextExtra += `<p>🔹 A target equal to the scale maximum cannot be reached exactly unless your record is already perfect.</p>`;
        }
      }

      const html = `
        <div class="result-label">Semester GPA needed</div>
        <div class="cgpa-big-value" style="color:${headlineColor};">${headline}<span class="cgpa-big-scale">${scaleLabel}</span></div>
        <p style="text-align:center;font-size:.875rem;color:#475569;margin-top:.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${fmtNum(requiredGpa, 6)}</p>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(prevCgpa, 3)}</div><div class="cgpa-summary-label">Current GPA</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(target, 3)}</div><div class="cgpa-summary-label">Target GPA</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(totalCredits)}</div><div class="cgpa-summary-label">Credits after term</div></div>
          <div class="cgpa-summary-unit"><div class="cgpa-summary-value">${fmtNum(r2(bestCase), 2)}</div><div class="cgpa-summary-label">Best case GPA</div></div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:.5rem;">Step-by-step</div>
          <ol>
            <li>Current quality points: \\( ${fmtNum(prevCgpa, 3)} \\times ${fmtNum(prevCredits)} = \\mathbf{${fmtNum(currentWeighted, 4)}} \\).</li>
            <li>Quality points needed in total: \\( ${fmtNum(target, 3)} \\times \\left(${fmtNum(prevCredits)} + ${fmtNum(newCredits)}\\right) = ${fmtNum(target, 3)} \\times ${fmtNum(totalCredits)} = \\mathbf{${fmtNum(targetWeighted, 4)}} \\).</li>
            <li>Quality points needed next term: \\( ${fmtNum(targetWeighted, 4)} - ${fmtNum(currentWeighted, 4)} = \\mathbf{${fmtNum(neededWeighted, 4)}} \\).</li>
            <li>\\( \\text{Needed semester GPA} = ${fmtNum(neededWeighted, 4)} \\div ${fmtNum(newCredits)} = \\mathbf{${fmtNum(requiredGpa, 4)}} \\).</li>
            <li>${lastStep}</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Next term is ${fmtNum((newCredits / totalCredits) * 100, 2)}% of your new total credits.</p>
          ${contextExtra}
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Wiring ============ */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      ALL_INPUTS.forEach(el => { el.value = ''; });
      scaleEl.value = '4.0';
      setMode('forward');
      trackEvent(CALC_NAME, 'reset');
    });

    renderPreview();

  })();
  
