/* weighted-grade-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'weighted-grade-calculator';

    const rowsEl    = document.getElementById('wg-rows');
    const addBtn    = document.getElementById('wg-add');
    const previewEl = document.getElementById('live-preview');
    const calcBtn   = document.getElementById('calc-btn');
    const resetBtn  = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.querySelector('section[aria-label="Weighted grade calculator inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    let rowCounter = 0;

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

    /* ============ Row management ============ */
    function createRow(grade, weight) {
      rowCounter++;
      const row = document.createElement('div');
      row.className = 'wg-row';
      row.dataset.rowId = String(rowCounter);

      const num = document.createElement('span');
      num.className = 'wg-row-num';
      num.textContent = String(rowsEl.children.length + 1);

      const gradeInput = document.createElement('input');
      gradeInput.type = 'text';
      gradeInput.inputMode = 'decimal';
      gradeInput.autocomplete = 'off';
      gradeInput.placeholder = 'e.g. 85';
      gradeInput.setAttribute('aria-label', 'Grade percent');
      gradeInput.className = 'wg-grade';
      if (grade !== undefined) gradeInput.value = grade;

      const weightInput = document.createElement('input');
      weightInput.type = 'text';
      weightInput.inputMode = 'decimal';
      weightInput.autocomplete = 'off';
      weightInput.placeholder = 'e.g. 20';
      weightInput.setAttribute('aria-label', 'Weight');
      weightInput.className = 'wg-weight';
      if (weight !== undefined) weightInput.value = weight;

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'wg-remove';
      removeBtn.setAttribute('aria-label', 'Remove this assessment');
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => {
        row.remove();
        renumber();
        renderPreview();
      });

      row.appendChild(num);
      row.appendChild(gradeInput);
      row.appendChild(weightInput);
      row.appendChild(removeBtn);
      rowsEl.appendChild(row);

      gradeInput.addEventListener('input', renderPreview);
      weightInput.addEventListener('input', renderPreview);

      renumber();
      return row;
    }

    function renumber() {
      Array.from(rowsEl.children).forEach((row, i) => {
        const num = row.querySelector('.wg-row-num');
        if (num) num.textContent = String(i + 1);
        const removeBtn = row.querySelector('.wg-remove');
        if (removeBtn) {
          // Disable remove if only one row remains
          removeBtn.disabled = rowsEl.children.length <= 1;
        }
      });
    }

    function clearAllRows() {
      rowsEl.innerHTML = '';
      rowCounter = 0;
    }

    function seedRows() {
      // Start with 3 empty rows
      createRow();
      createRow();
      createRow();
      renderPreview();
    }

    /* ============ Data extraction ============ */
    function collectRows() {
      const rows = Array.from(rowsEl.children);
      const data = [];
      let missingGrade = null;
      let missingWeight = null;
      let invalidGrade = null;
      let invalidWeight = null;
      let negativeGrade = null;
      let negativeWeight = null;
      let outOfRangeGrade = null;

      rows.forEach((row, i) => {
        const gRaw = row.querySelector('.wg-grade').value.trim();
        const wRaw = row.querySelector('.wg-weight').value.trim();

        // Skip fully empty rows
        if (gRaw === '' && wRaw === '') return;

        const g = parseNum(gRaw);
        const w = parseNum(wRaw);

        if (gRaw === '') { missingGrade = row; return; }
        if (wRaw === '') { missingWeight = row; return; }
        if (!Number.isFinite(g)) { invalidGrade = row; return; }
        if (!Number.isFinite(w)) { invalidWeight = row; return; }
        if (g < 0) { negativeGrade = row; return; }
        if (w < 0) { negativeWeight = row; return; }
        if (g > 100) { outOfRangeGrade = row; return; }

        data.push({ row, index: i + 1, grade: g, weight: w });
      });

      return { data, missingGrade, missingWeight, invalidGrade, invalidWeight, negativeGrade, negativeWeight, outOfRangeGrade };
    }

    /* ============ Preview ============ */
    function renderPreview() {
      const collected = collectRows();
      const rows = collected.data;
      if (rows.length === 0) {
        previewEl.innerHTML = 'Preview: add a grade and weight';
        return;
      }
      if (collected.missingGrade || collected.missingWeight || collected.invalidGrade || collected.invalidWeight) {
        previewEl.innerHTML = 'Preview: complete all rows';
        return;
      }
      const totalWeight = rows.reduce((s, r) => s + r.weight, 0);
      if (totalWeight <= 0) {
        previewEl.innerHTML = 'Preview: total weight must be greater than 0';
        return;
      }
      const totalWeighted = rows.reduce((s, r) => s + r.grade * r.weight, 0);
      const result = totalWeighted / totalWeight;
      previewEl.innerHTML = `Preview: weighted grade ≈ <span style="color:#0b1220;">${fmtNum(Math.round(result * 100) / 100, 3)}%</span> from ${rows.length} assessment${rows.length === 1 ? '' : 's'}`;
    }

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      const collected = collectRows();

      if (collected.data.length === 0) {
        // Find the first row and highlight both inputs
        const firstRow = rowsEl.children[0];
        if (firstRow) {
          const g = firstRow.querySelector('.wg-grade');
          const w = firstRow.querySelector('.wg-weight');
          if (g) showError(g, 'Enter a grade.');
          if (w) showError(w, 'Enter a weight.');
        }
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      if (collected.missingGrade) { showError(collected.missingGrade.querySelector('.wg-grade'), 'Enter the grade for this row.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (collected.missingWeight) { showError(collected.missingWeight.querySelector('.wg-weight'), 'Enter the weight for this row.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (collected.invalidGrade) { showError(collected.invalidGrade.querySelector('.wg-grade'), 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (collected.invalidWeight) { showError(collected.invalidWeight.querySelector('.wg-weight'), 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (collected.negativeGrade) { showError(collected.negativeGrade.querySelector('.wg-grade'), 'Grade cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (collected.negativeWeight) { showError(collected.negativeWeight.querySelector('.wg-weight'), 'Weight cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (collected.outOfRangeGrade) { showError(collected.outOfRangeGrade.querySelector('.wg-grade'), 'Grade must be between 0 and 100.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const rows = collected.data;
      const n = rows.length;
      const totalWeight = rows.reduce((s, r) => s + r.weight, 0);
      if (totalWeight <= 0) {
        const firstWeight = rowsEl.children[0].querySelector('.wg-weight');
        showError(firstWeight, 'Total weight must be greater than 0.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const totalWeighted = rows.reduce((s, r) => s + r.grade * r.weight, 0);
      const weightedGrade = totalWeighted / totalWeight;
      const weightedRounded = Math.round(weightedGrade * 100) / 100;

      // Min and max grade — bounds check
      const grades = rows.map(r => r.grade);
      const minGrade = Math.min.apply(null, grades);
      const maxGrade = Math.max.apply(null, grades);

      // Status
      let statusClass, statusText, statusArrow;
      if (weightedGrade >= 80) { statusClass = 'status-ok';    statusText = 'Strong result (A grade range)'; statusArrow = '✓'; }
      else if (weightedGrade >= 70) { statusClass = 'status-ok';    statusText = 'Good result (B grade range)'; statusArrow = '✓'; }
      else if (weightedGrade >= 60) { statusClass = 'status-warn';  statusText = 'Satisfactory (C grade range)'; statusArrow = '◆'; }
      else if (weightedGrade >= 50) { statusClass = 'status-warn';  statusText = 'Pass (D grade range)'; statusArrow = '◆'; }
      else { statusClass = 'status-alert'; statusText = 'Below passing threshold'; statusArrow = '⚠'; }

      // Per-row breakdown
      let breakdownHtml = '<div class="wg-breakdown"><div style="font-weight:700;color:#0369a1;margin-bottom:0.4rem;text-transform:uppercase;font-size:0.7rem;letter-spacing:0.05em;">Per-assessment contribution</div>';
      rows.forEach((r, i) => {
        const contribution = (r.grade * r.weight) / totalWeight;
        breakdownHtml += `<div class="wg-bd-row"><span class="wg-bd-name">#${i + 1} — ${fmtNum(r.grade, 2)}% × weight ${fmtNum(r.weight, 2)}</span><span class="wg-bd-value">${fmtNum(contribution, 3)} pts</span></div>`;
      });
      breakdownHtml += '</div>';

      // Weight-sum note
      const weightsSumTo100 = Math.abs(totalWeight - 100) < 1e-9;

      const html = `
        <div class="result-label">Weighted average grade</div>
        <div class="cgpa-big-value">${fmtNum(weightedRounded, 2)}<span class="cgpa-big-scale">/ 100</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${fmtNum(weightedGrade, 6)}</p>
        <div style="text-align:center;">
          <span class="status-badge ${statusClass}">${statusArrow} ${statusText}</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${n}</div>
            <div class="cgpa-summary-label">Assessments</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(totalWeight, 2)}</div>
            <div class="cgpa-summary-label">Total weight</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(totalWeighted, 2)}</div>
            <div class="cgpa-summary-label">Σ grade × weight</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(weightedRounded, 2)}</div>
            <div class="cgpa-summary-label">Weighted grade</div>
          </div>
        </div>

        ${breakdownHtml}

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Number of assessments: <strong>${n}</strong>.</li>
            <li>Σ (grade × weight) = ${rows.map(r => `${fmtNum(r.grade, 2)}×${fmtNum(r.weight, 2)}`).join(' + ')} = <strong>${fmtNum(totalWeighted, 4)}</strong>.</li>
            <li>Σ weight = ${rows.map(r => fmtNum(r.weight, 2)).join(' + ')} = <strong>${fmtNum(totalWeight, 4)}</strong>.</li>
            <li>Weighted grade = ${fmtNum(totalWeighted, 4)} / ${fmtNum(totalWeight, 4)} = <strong>${fmtNum(weightedRounded, 4)}%</strong>.</li>
            <li>Bounds check: the lowest grade is ${fmtNum(minGrade, 2)}% and the highest is ${fmtNum(maxGrade, 2)}%. The weighted grade ${fmtNum(weightedRounded, 2)}% lies between them, as it must.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Weighted grade: <strong>${fmtNum(weightedRounded, 2)}%</strong>.</p>
          <p>🔹 Total weight used: <strong>${fmtNum(totalWeight, 2)}</strong>${weightsSumTo100 ? ' (sums to 100 — a standard percentage-weight scheme).' : ' (does not sum to 100, so the denominator is ' + fmtNum(totalWeight, 2) + ', not 100).'}.</p>
          <p>🔹 The largest single contribution came from assessment #${rows.reduce((bestIdx, r, i) => (r.grade * r.weight > rows[bestIdx].grade * rows[bestIdx].weight ? i : bestIdx), 0) + 1}, worth <strong>${fmtNum((rows.reduce((bestIdx, r, i) => (r.grade * r.weight > rows[bestIdx].grade * rows[bestIdx].weight ? i : bestIdx), 0) && rows[rows.reduce((bestIdx, r, i) => (r.grade * r.weight > rows[bestIdx].grade * rows[bestIdx].weight ? i : bestIdx), 0)].grade * rows[rows.reduce((bestIdx, r, i) => (r.grade * r.weight > rows[bestIdx].grade * rows[bestIdx].weight ? i : bestIdx), 0)].weight / totalWeight * 100), 2)}% of the total.</strong></p>
          ${weightedGrade >= 80 ? '<p>✓ This is a strong result. Keep the momentum into your next term.</p>' : ''}
          ${weightedGrade >= 60 && weightedGrade < 80 ? '<p>◆ This is a solid working grade. Target the highest-weight assessments for the biggest improvement.</p>' : ''}
          ${weightedGrade < 60 ? '<p>⚠️ This is below the usual passing threshold. Focus on the highest-weight assessments first — they move the average the most.</p>' : ''}
        </div>
      `;

      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Wiring ============ */
    addBtn.addEventListener('click', () => {
      createRow();
      renderPreview();
    });

    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      clearAllRows();
      seedRows();
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });


    // Initial seed
    seedRows();
  })();
