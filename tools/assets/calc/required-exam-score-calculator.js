/* required-exam-score-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'required-exam-score-calculator';

    const currentEl  = document.getElementById('current-grade');
    const weightEl   = document.getElementById('weight');
    const targetEl   = document.getElementById('target-grade');
    const nameEl     = document.getElementById('assessment-name');
    const previewEl  = document.getElementById('live-preview');
    const calcBtn    = document.getElementById('calc-btn');
    const resetBtn   = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.querySelector('section[aria-label="Required exam score calculator inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    /* ============ Helpers ============ */
    function fmtNum(x, maxDecimals) {
      if (maxDecimals === undefined) maxDecimals = 4;
      if (!Number.isFinite(x)) return '—';
      if (Number.isInteger(x)) return String(x);
      let s = x.toFixed(maxDecimals);
      s = s.replace(/0+$/, '');
      if (s.endsWith('.')) s = s.slice(0, -1);
      return s;
    }

    function assessmentLabel() {
      const raw = nameEl.value.trim();
      return raw === '' ? 'remaining assessment' : raw;
    }

    function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }

    /* ============ Preview ============ */
    function renderPreview() {
      const filled = [currentEl, weightEl, targetEl].filter(el => el.value.trim() !== '').length;
      if (filled === 0) { previewEl.innerHTML = 'Preview: fill in your current grade'; return; }
      if (filled < 3)   { previewEl.innerHTML = `Preview: ${filled}/3 fields filled`; return; }
      const current = parseNum(currentEl.value);
      const weight  = parseNum(weightEl.value);
      const target  = parseNum(targetEl.value);
      if (![current, weight, target].every(Number.isFinite)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
      if (weight <= 0) { previewEl.innerHTML = 'Preview: weight must be greater than 0'; return; }
      if (weight > 100) { previewEl.innerHTML = 'Preview: weight cannot exceed 100%'; return; }

      const w = weight / 100;
      const required = (target - current * (1 - w)) / w;
      const ceiling = current * (1 - w) + 100 * w;
      const floor = current * (1 - w);

      if (required > 100) {
        previewEl.innerHTML = `Preview: target impossible — ceiling is <span style="color:#b91c1c;">${fmtNum(Math.round(ceiling * 100) / 100, 2)}%</span>`;
      } else if (floor >= target) {
        previewEl.innerHTML = `Preview: <span style="color:#166534;">target already secured</span> (floor ${fmtNum(Math.round(floor * 100) / 100, 2)}%)`;
      } else {
        previewEl.innerHTML = `Preview: need ≈ <span style="color:#0b1220;">${fmtNum(Math.round(required * 100) / 100, 2)}%</span> on the ${assessmentLabel()}`;
      }
    }

    [currentEl, weightEl, targetEl, nameEl].forEach(el => el.addEventListener('input', renderPreview));
    [currentEl, weightEl, targetEl].forEach(el => el.addEventListener('input', renderPreview));

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);

      const readings = [
        { el: currentEl, name: 'your current grade' },
        { el: weightEl,  name: 'the weight of the remaining assessment' },
        { el: targetEl,  name: 'your target grade' }
      ];
      let ok = true;
      readings.forEach(r => {
        if (r.el.value.trim() === '') { showError(r.el, `Enter ${r.name}.`); ok = false; }
      });
      if (!ok) { trackEvent(CALC_NAME, 'invalid_input'); return; }

      const current = parseNum(currentEl.value);
      const weight  = parseNum(weightEl.value);
      const target  = parseNum(targetEl.value);

      if (![current, weight, target].every(Number.isFinite)) {
        readings.forEach(r => {
          if (!Number.isFinite(parseNum(r.el.value))) showError(r.el, 'Enter a valid number.');
        });
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      if (current < 0 || current > 100) { showError(currentEl, 'Current grade must be between 0 and 100.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (target  < 0 || target  > 100) { showError(targetEl,  'Target grade must be between 0 and 100.');  trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (weight  <= 0) { showError(weightEl, 'Weight must be greater than 0.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (weight  > 100) { showError(weightEl, 'Weight cannot exceed 100%.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const w = weight / 100;
      const nonRemainingContribution = current * (1 - w);
      const pointsNeeded = target - nonRemainingContribution;
      const required = pointsNeeded / w;
      const ceiling = nonRemainingContribution + 100 * w;
      const floor = nonRemainingContribution;

      const requiredR = Math.round(required * 100) / 100;
      const ceilingR = Math.round(ceiling * 100) / 100;
      const floorR = Math.round(floor * 100) / 100;

      // Verdict
      let verdict, statusClass, statusText, statusArrow, bigValueHtml, contextHtml;

      if (required > 100) {
        verdict = 'impossible';
        statusClass = 'status-alert';
        statusText = 'Target impossible';
        statusArrow = '✕';
        bigValueHtml = `<div class="cgpa-big-value" style="color:#b91c1c;">${fmtNum(requiredR, 2)}<span class="cgpa-big-scale">%</span></div>`;
        contextHtml = `
          <p>🔴 <strong>Target impossible.</strong> You would need ${fmtNum(requiredR, 2)}% on the ${assessmentLabel()}, which exceeds the 100% maximum.</p>
          <p>🔹 Ceiling (best possible overall grade): <strong>${fmtNum(ceilingR, 2)}%</strong> — this is ${fmtNum(target - ceilingR, 2)} points below your target.</p>
          <p>🔹 Even a perfect 100% on the ${assessmentLabel()} finishes at ${fmtNum(ceilingR, 2)}%.</p>
          <p>🔹 To still reach ${fmtNum(target, 2)}%, you would need a higher current grade, a lower weight on the ${assessmentLabel()}, or a lower target.</p>
        `;
      } else if (floor >= target) {
        verdict = 'secured';
        statusClass = 'status-secure';
        statusText = 'Target already secured';
        statusArrow = '✓';
        bigValueHtml = `<div class="cgpa-big-value" style="color:#166534;">any score<span class="cgpa-big-scale">0 or above</span></div>`;
        contextHtml = `
          <p>🟢 <strong>Target already secured.</strong> Your floor is already at or above your target.</p>
          <p>🔹 Floor (worst possible overall grade): <strong>${fmtNum(floorR, 2)}%</strong> — even a score of 0 on the ${assessmentLabel()} leaves you at this grade, above your target of ${fmtNum(target, 2)}%.</p>
          <p>🔹 Required score for the target: <strong>${fmtNum(requiredR, 2)}%</strong> — negative, which means the target holds no matter what.</p>
          <p>🔹 Ceiling (best possible overall grade): <strong>${fmtNum(ceilingR, 2)}%</strong>.</p>
        `;
      } else if (required < 0) {
        verdict = 'reachable';
        statusClass = 'status-ok';
        statusText = 'Comfortably reachable';
        statusArrow = '✓';
        bigValueHtml = `<div class="cgpa-big-value">${fmtNum(requiredR, 2)}<span class="cgpa-big-scale">%</span></div>`;
        contextHtml = `
          <p>🟢 <strong>Target is reachable with margin.</strong> The required score is below 0%, meaning any positive score on the ${assessmentLabel()} keeps you above the target.</p>
          <p>🔹 Required score: <strong>${fmtNum(requiredR, 2)}%</strong> (technically negative — you cannot score below 0, so any score works).</p>
          <p>🔹 Floor: <strong>${fmtNum(floorR, 2)}%</strong>. Ceiling: <strong>${fmtNum(ceilingR, 2)}%</strong>.</p>
        `;
      } else {
        verdict = 'reachable';
        if (requiredR >= 90) {
          statusClass = 'status-warn';
          statusText = 'Very high requirement';
          statusArrow = '⚠';
        } else if (requiredR >= 75) {
          statusClass = 'status-warn';
          statusText = 'Achievable with strong effort';
          statusArrow = '◆';
        } else {
          statusClass = 'status-ok';
          statusText = 'Comfortably achievable';
          statusArrow = '✓';
        }
        bigValueHtml = `<div class="cgpa-big-value">${fmtNum(requiredR, 2)}<span class="cgpa-big-scale">%</span></div>`;
        contextHtml = `
          <p>🔹 Required score on the ${assessmentLabel()}: <strong>${fmtNum(requiredR, 2)}%</strong>.</p>
          <p>🔹 Non-remaining contribution (already banked): <strong>${fmtNum(nonRemainingContribution, 2)}%</strong>.</p>
          <p>🔹 Points needed from the ${assessmentLabel()}: <strong>${fmtNum(pointsNeeded, 2)}</strong>.</p>
          <p>🔹 Floor (worst case, 0 on the ${assessmentLabel()}): <strong>${fmtNum(floorR, 2)}%</strong>. Ceiling (best case, 100%): <strong>${fmtNum(ceilingR, 2)}%</strong>.</p>
          ${requiredR >= 90 ? '<p>⚠️ This is a very high requirement. Aim to cover every weak topic before the assessment.</p>' : ''}
          ${requiredR >= 75 && requiredR < 90 ? '<p>◆ Achievable with strong preparation — focus on the highest-mark topics first.</p>' : ''}
          ${requiredR < 75 ? '<p>✓ Comfortably achievable. Steady revision should get you there.</p>' : ''}
        `;
      }

      // Range bar: markers for target, ceiling, floor, and required (clamped)
      // We plot on a 0-100 axis (the axis is the overall grade scale).
      const axisMin = Math.min(0, Math.floor(Math.min(floor, target, current) / 10) * 10);
      const axisMax = Math.max(100, Math.ceil(Math.max(ceiling, target, current) / 10) * 10);
      const axisSpan = axisMax - axisMin;

      function pctPos(v) {
        return clamp(((v - axisMin) / axisSpan) * 100, 0, 100);
      }

      const markers = [];
      markers.push({ v: target, label: `Target ${fmtNum(target, 2)}%`, color: '#0b1220' });
      if (verdict !== 'impossible') {
        markers.push({ v: floor, label: `Floor ${fmtNum(floorR, 2)}%`, color: '#b45309' });
      }
      if (verdict !== 'secured') {
        markers.push({ v: ceiling, label: `Ceiling ${fmtNum(ceilingR, 2)}%`, color: '#1d4ed8' });
      }

      let markersHtml = markers.map(m => `
        <div class="range-bar-marker" style="left:${pctPos(m.v)}%;background:${m.color};" data-label="${m.label}"></div>
      `).join('');

      const rangeBarHtml = `
        <div class="range-bar-wrap">
          <div class="range-bar-title">Overall grade range — floor to ceiling</div>
          <div class="range-bar" style="margin-top:1.6rem;">
            ${markersHtml}
          </div>
          <div class="range-bar-scale">
            <span>${fmtNum(axisMin, 2)}%</span>
            <span>${fmtNum(axisMax, 2)}%</span>
          </div>
          <div class="range-bar-legend">
            <div class="range-bar-legend-item">
              <strong>${fmtNum(current, 2)}%</strong>
              <span>Current</span>
            </div>
            <div class="range-bar-legend-item">
              <strong>${fmtNum(floorR, 2)}%</strong>
              <span>Floor</span>
            </div>
            <div class="range-bar-legend-item">
              <strong>${fmtNum(ceilingR, 2)}%</strong>
              <span>Ceiling</span>
            </div>
            <div class="range-bar-legend-item">
              <strong>${verdict === 'secured' ? 'any' : (verdict === 'impossible' ? '> 100' : fmtNum(requiredR, 2) + '%')}</strong>
              <span>Required</span>
            </div>
          </div>
        </div>
      `;

      const html = `
        <div class="result-label">Required score on the ${assessmentLabel()}</div>
        ${bigValueHtml}
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${fmtNum(required, 6)}%</p>
        <div style="text-align:center;">
          <span class="status-badge ${statusClass}">${statusArrow} ${statusText}</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(current, 2)}</div>
            <div class="cgpa-summary-label">Current</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(floorR, 2)}</div>
            <div class="cgpa-summary-label">Floor</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(ceilingR, 2)}</div>
            <div class="cgpa-summary-label">Ceiling</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${verdict === 'secured' ? 'any' : (verdict === 'impossible' ? '> 100' : fmtNum(requiredR, 2))}</div>
            <div class="cgpa-summary-label">Required %</div>
          </div>
        </div>

        ${rangeBarHtml}

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Inputs: current = ${fmtNum(current, 2)}%, weight = ${fmtNum(weight, 2)}%, target = ${fmtNum(target, 2)}%.</li>
            <li>Weight as decimal: w = ${fmtNum(weight, 2)} / 100 = <strong>${fmtNum(w, 4)}</strong>.</li>
            <li>Non-remaining weight: 1 − w = ${fmtNum(1 - w, 4)}.</li>
            <li>Non-remaining contribution (banked): ${fmtNum(current, 2)} × ${fmtNum(1 - w, 4)} = <strong>${fmtNum(nonRemainingContribution, 4)}</strong>.</li>
            <li>Points needed from the ${assessmentLabel()}: ${fmtNum(target, 2)} − ${fmtNum(nonRemainingContribution, 4)} = <strong>${fmtNum(pointsNeeded, 4)}</strong>.</li>
            <li>Required score: ${fmtNum(pointsNeeded, 4)} / ${fmtNum(w, 4)} = <strong>${fmtNum(requiredR, 4)}</strong>.</li>
            <li>Floor = non-remaining contribution = <strong>${fmtNum(floorR, 4)}</strong>. Ceiling = floor + 100 × w = <strong>${fmtNum(ceilingR, 4)}</strong>.</li>
            <li>Verdict: ${verdict === 'impossible'
                ? `required score exceeds 100%, and ceiling (${fmtNum(ceilingR, 2)}%) is below target (${fmtNum(target, 2)}%) — target is impossible.`
                : verdict === 'secured'
                  ? `floor (${fmtNum(floorR, 2)}%) is at or above target (${fmtNum(target, 2)}%) — target already secured.`
                  : `required score lies between 0% and 100%, and target lies between floor and ceiling — target is reachable.`}</li>
          </ol>
        </div>

        <div class="cgpa-context">
          ${contextHtml}
        </div>
      `;

      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Wiring ============ */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      currentEl.value = '';
      weightEl.value = '';
      targetEl.value = '';
      nameEl.value = '';
      previewEl.innerHTML = 'Preview: fill in your current grade';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

  })();
