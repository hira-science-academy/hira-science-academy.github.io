/* study-time-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'study-time-calculator';

    const daysEl     = document.getElementById('days');
    const dailyEl    = document.getElementById('daily-hours');
    const rowsEl     = document.getElementById('subj-rows');
    const addBtn     = document.getElementById('subj-add');
    const previewEl  = document.getElementById('live-preview');
    const calcBtn    = document.getElementById('calc-btn');
    const resetBtn   = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section    = document.querySelector('section[aria-label="Study time calculator inputs"]');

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

    function fmtHours(h) {
      // Show as decimal hours with one decimal if not integer
      if (Math.abs(h - Math.round(h)) < 1e-9) return String(Math.round(h));
      return (Math.round(h * 10) / 10).toString();
    }

    function hoursToTimeStr(h) {
      if (!Number.isFinite(h) || h < 0) return '—';
      const totalMinutes = Math.round(h * 60);
      const hrs = Math.floor(totalMinutes / 60);
      const mins = totalMinutes % 60;
      if (hrs === 0) return `${mins} min`;
      if (mins === 0) return `${hrs} h`;
      return `${hrs} h ${mins} min`;
    }

    /* ============ Row management ============ */
    function createRow(name, weight) {
      rowCounter++;
      const row = document.createElement('div');
      row.className = 'subj-row';

      const num = document.createElement('span');
      num.className = 'subj-row-num';
      num.textContent = String(rowsEl.children.length + 1);

      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.autocomplete = 'off';
      nameInput.placeholder = 'e.g. Mathematics';
      nameInput.setAttribute('aria-label', 'Subject name');
      nameInput.className = 'subj-name';
      nameInput.maxLength = 40;
      if (name !== undefined) nameInput.value = name;

      const weightInput = document.createElement('input');
      weightInput.type = 'text';
      weightInput.inputMode = 'decimal';
      weightInput.autocomplete = 'off';
      weightInput.placeholder = '1';
      weightInput.setAttribute('aria-label', 'Priority weight');
      weightInput.className = 'subj-weight';
      weightInput.value = weight !== undefined ? weight : '1';

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'subj-remove';
      removeBtn.setAttribute('aria-label', 'Remove this subject');
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => {
        row.remove();
        renumber();
        renderPreview();
      });

      row.appendChild(num);
      row.appendChild(nameInput);
      row.appendChild(weightInput);
      row.appendChild(removeBtn);
      rowsEl.appendChild(row);

      nameInput.addEventListener('input', renderPreview);
      weightInput.addEventListener('input', renderPreview);

      renumber();
      return row;
    }

    function renumber() {
      Array.from(rowsEl.children).forEach((row, i) => {
        const num = row.querySelector('.subj-row-num');
        if (num) num.textContent = String(i + 1);
        const removeBtn = row.querySelector('.subj-remove');
        if (removeBtn) removeBtn.disabled = rowsEl.children.length <= 1;
      });
    }

    function clearAllRows() {
      rowsEl.innerHTML = '';
      rowCounter = 0;
    }

    function seedRows() {
      createRow('Mathematics', '3');
      createRow('Physics', '2');
      createRow('Chemistry', '2');
      createRow('Urdu', '1');
      createRow('Islamiat', '1');
      renderPreview();
    }

    /* ============ Data extraction ============ */
    function collectRows() {
      const rows = Array.from(rowsEl.children);
      const data = [];
      let missingName = null;
      let missingWeight = null;
      let invalidWeight = null;
      let nonPositiveWeight = null;

      rows.forEach((row, i) => {
        const nameRaw = row.querySelector('.subj-name').value.trim();
        const wRaw = row.querySelector('.subj-weight').value.trim();

        if (nameRaw === '' && wRaw === '') return;

        const w = parseNum(wRaw);

        if (nameRaw === '') { missingName = row; return; }
        if (wRaw === '') { missingWeight = row; return; }
        if (!Number.isFinite(w)) { invalidWeight = row; return; }
        if (w <= 0) { nonPositiveWeight = row; return; }

        data.push({ row, index: i + 1, name: nameRaw, weight: w });
      });

      return { data, missingName, missingWeight, invalidWeight, nonPositiveWeight };
    }

    /* ============ Preview ============ */
    function renderPreview() {
      const days = parseNum(daysEl.value);
      const daily = parseNum(dailyEl.value);
      const collected = collectRows();
      const subjects = collected.data;

      if (daysEl.value.trim() === '' && dailyEl.value.trim() === '') {
        previewEl.innerHTML = 'Preview: enter your days and daily hours';
        return;
      }
      if (!Number.isFinite(days) || !Number.isFinite(daily)) {
        previewEl.innerHTML = 'Preview: enter valid numbers for days and hours';
        return;
      }
      if (days <= 0) { previewEl.innerHTML = 'Preview: days must be greater than 0'; return; }
      if (daily <= 0) { previewEl.innerHTML = 'Preview: daily hours must be greater than 0'; return; }
      if (subjects.length === 0) { previewEl.innerHTML = 'Preview: add at least one subject with a name and weight'; return; }

      const totalHours = days * daily;
      const totalWeight = subjects.reduce((s, r) => s + r.weight, 0);
      const perSubjectAvg = totalHours / subjects.length;

      previewEl.innerHTML = `Preview: ${fmtNum(totalHours, 1)} total hours → ${fmtNum(perSubjectAvg, 2)} h/subject (average) across ${subjects.length} subject${subjects.length === 1 ? '' : 's'}`;
    }

    [daysEl, dailyEl].forEach(el => el.addEventListener('input', renderPreview));

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);

      const daysRaw = daysEl.value.trim();
      const dailyRaw = dailyEl.value.trim();

      if (daysRaw === '') { showError(daysEl, 'Enter the number of days until the exam.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (dailyRaw === '') { showError(dailyEl, 'Enter your study hours per day.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const days = parseNum(daysRaw);
      const daily = parseNum(dailyRaw);

      if (!Number.isFinite(days)) { showError(daysEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(daily)) { showError(dailyEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (days <= 0) { showError(daysEl, 'Days must be greater than 0.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (daily <= 0) { showError(dailyEl, 'Daily hours must be greater than 0.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (days > 3650) { showError(daysEl, 'Days cannot exceed 3650 (10 years).'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (daily > 24) { showError(dailyEl, 'Daily hours cannot exceed 24.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const collected = collectRows();

      if (collected.data.length === 0) {
        const firstRow = rowsEl.children[0];
        if (firstRow) {
          showError(firstRow.querySelector('.subj-name'), 'Enter a subject name.');
          showError(firstRow.querySelector('.subj-weight'), 'Enter a weight.');
        }
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      if (collected.missingName) { showError(collected.missingName.querySelector('.subj-name'), 'Enter the subject name.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (collected.missingWeight) { showError(collected.missingWeight.querySelector('.subj-weight'), 'Enter the weight.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (collected.invalidWeight) { showError(collected.invalidWeight.querySelector('.subj-weight'), 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (collected.nonPositiveWeight) { showError(collected.nonPositiveWeight.querySelector('.subj-weight'), 'Weight must be greater than 0.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const subjects = collected.data;
      const n = subjects.length;
      const totalHours = days * daily;
      const totalWeight = subjects.reduce((s, r) => s + r.weight, 0);

      // Compute per-subject hours
      const alloc = subjects.map(s => {
        const hours = (totalHours * s.weight) / totalWeight;
        const share = (s.weight / totalWeight) * 100;
        const perDay = hours / days;
        return { name: s.name, weight: s.weight, hours, share, perDay };
      });

      // Sort descending by hours for the table
      const sorted = alloc.slice().sort((a, b) => b.hours - a.hours);
      const maxHours = sorted[0].hours;

      const avgHours = totalHours / n;
      const minHours = sorted[sorted.length - 1].hours;

      // Verdict on plan density
      let statusClass, statusText, statusArrow;
      let verdict = 'ok';
      if (avgHours < 2) {
        verdict = 'under';
        statusClass = 'status-alert'; statusText = 'Plan is under-allocated'; statusArrow = '⚠';
      } else if (avgHours < 5) {
        verdict = 'tight';
        statusClass = 'status-warn';  statusText = 'Plan is tight — cover essentials first'; statusArrow = '◆';
      } else if (avgHours < 30) {
        verdict = 'ok';
        statusClass = 'status-ok';    statusText = 'Realistic plan'; statusArrow = '✓';
      } else {
        verdict = 'generous';
        statusClass = 'status-secure'; statusText = 'Very generous plan — plenty of time'; statusArrow = '✓';
      }

      // Allocation table rows
      let rowsHtml = '';
      sorted.forEach((r, i) => {
        const barPct = maxHours > 0 ? (r.hours / maxHours) * 100 : 0;
        rowsHtml += `
          <tr>
            <td>${escapeHtml(r.name)}</td>
            <td style="text-align:right;color:#64748b;">${fmtNum(r.weight, 2)}</td>
            <td class="num">${fmtNum(r.hours, 2)}</td>
            <td style="text-align:right;color:#64748b;">${fmtNum(r.share, 1)}%</td>
            <td style="text-align:right;color:#64748b;">${hoursToTimeStr(r.perDay)}/day</td>
            <td class="bar" style="width:25%;">
              <div class="alloc-bar-wrap">
                <div class="alloc-bar" style="width:${barPct}%;"></div>
              </div>
            </td>
          </tr>
        `;
      });

      // Context messages
      let contextLines = [];
      contextLines.push(`🔹 Total available hours: <strong>${fmtNum(totalHours, 2)} hours</strong> (${fmtNum(days, 2)} days × ${fmtNum(daily, 2)} h/day).`);
      contextLines.push(`🔹 Average per subject: <strong>${fmtNum(avgHours, 2)} hours</strong>.`);
      contextLines.push(`🔹 Highest allocation: <strong>${escapeHtml(sorted[0].name)}</strong> with ${fmtNum(sorted[0].hours, 2)} hours (${fmtNum(sorted[0].share, 1)}%).`);
      contextLines.push(`🔹 Lowest allocation: <strong>${escapeHtml(sorted[sorted.length - 1].name)}</strong> with ${fmtNum(minHours, 2)} hours (${fmtNum(sorted[sorted.length - 1].share, 1)}%).`);
      if (verdict === 'under') {
        contextLines.push(`⚠️ <strong>Under-allocated.</strong> Average allocation is under 2 hours per subject. Increase daily hours, start earlier, or prioritise fewer subjects in this round.`);
      } else if (verdict === 'tight') {
        contextLines.push(`◆ <strong>Tight plan.</strong> Average allocation is 2–5 hours per subject. Cover high-weight topics first, and reserve the last 20–25% of your days for revision.`);
      } else if (verdict === 'ok') {
        contextLines.push(`✓ <strong>Realistic plan.</strong> With steady daily study, you can cover every subject thoroughly and still leave room for revision.`);
      } else {
        contextLines.push(`✓ <strong>Generous plan.</strong> You have well over 30 hours per subject. Use the extra time for past papers and deep practice, not for spreading the plan thinner.`);
      }

      // Suggest revision split
      const revHours = totalHours * 0.225;
      contextLines.push(`🔹 Suggested revision reservation (last ~22.5% of total time): <strong>${fmtNum(revHours, 1)} hours</strong> across all subjects.`);

      const html = `
        <div class="result-label">Total study hours available</div>
        <div class="cgpa-big-value">${fmtNum(totalHours, 1)}<span class="cgpa-big-scale">hours</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">${fmtNum(days, 1)} days × ${fmtNum(daily, 2)} h/day</p>
        <div style="text-align:center;">
          <span class="status-badge ${statusClass}">${statusArrow} ${statusText}</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(days, 1)}</div>
            <div class="cgpa-summary-label">Days</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(daily, 2)}</div>
            <div class="cgpa-summary-label">Hours/day</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${n}</div>
            <div class="cgpa-summary-label">Subjects</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(avgHours, 2)}</div>
            <div class="cgpa-summary-label">Avg h/subject</div>
          </div>
        </div>

        <div class="result-table-wrap" style="margin-top:1rem;">
          <div class="formula-label" style="margin-bottom:0.5rem;">Per-subject allocation</div>
          <div class="alloc-table-wrap">
            <table class="alloc-table">
              <thead>
                <tr>
                  <th>Subject</th>
                  <th style="text-align:right;">Weight</th>
                  <th style="text-align:right;">Hours</th>
                  <th style="text-align:right;">Share</th>
                  <th style="text-align:right;">Per day</th>
                  <th>Relative</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Total available hours: ${fmtNum(days, 2)} days × ${fmtNum(daily, 2)} h/day = <strong>${fmtNum(totalHours, 2)} hours</strong>.</li>
            <li>Number of subjects: <strong>${n}</strong>. Sum of weights: <strong>${fmtNum(totalWeight, 2)}</strong>.</li>
            <li>Equal-weight case (if all weights were 1): ${fmtNum(totalHours, 2)} / ${n} = <strong>${fmtNum(totalHours / n, 2)} hours per subject</strong>.</li>
            <li>Weighted case: each subject's hours = total × (subject weight) / (sum of weights).</li>
            ${sorted.slice(0, 3).map((r) => `<li>${escapeHtml(r.name)}: ${fmtNum(totalHours, 2)} × ${fmtNum(r.weight, 2)} / ${fmtNum(totalWeight, 2)} = <strong>${fmtNum(r.hours, 2)} hours</strong>.</li>`).join('')}
            ${sorted.length > 3 ? `<li>…and ${sorted.length - 3} more subject${sorted.length - 3 === 1 ? '' : 's'} following the same pattern.</li>` : ''}
            <li>Check: sum of all allocations = ${sorted.reduce((s, r) => s + r.hours, 0).toFixed(2)} hours = total available ✓</li>
          </ol>
        </div>

        <div class="cgpa-context">
          ${contextLines.map(l => `<p>${l}</p>`).join('')}
        </div>
      `;

      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    function escapeHtml(s) {
      return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    /* ============ Wiring ============ */
    addBtn.addEventListener('click', () => {
      createRow('', '1');
      renderPreview();
    });

    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      daysEl.value = '';
      dailyEl.value = '';
      clearAllRows();
      seedRows();
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });


    // Initial seed
    seedRows();
  })();
