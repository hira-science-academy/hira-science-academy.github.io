/* semester-gpa-planner: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'semester-gpa-planner';

    const rowsEl    = document.getElementById('course-rows');
    const addBtn    = document.getElementById('course-add');
    const previewEl = document.getElementById('live-preview');
    const calcBtn   = document.getElementById('calc-btn');
    const resetBtn  = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section   = document.querySelector('section[aria-label="Semester GPA planner inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    let rowCounter = 0;

    /* ============ Grade point table ============ */
    const GRADE_POINTS = {
      'A+': 4.0, 'A': 4.0, 'A-': 3.7,
      'B+': 3.3, 'B': 3.0, 'B-': 2.7,
      'C+': 2.3, 'C': 2.0, 'C-': 1.7,
      'D+': 1.3, 'D': 1.0, 'F': 0.0
    };
    const GRADE_ORDER = ['A+','A','A-','B+','B','B-','C+','C','C-','D+','D','F'];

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
    function round2(x) { return Math.round(x * 100) / 100; }
    function escapeHtml(s) {
      return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    /* ============ Row management ============ */
    function buildGradeOptions(selected) {
      let html = '<option value="">— Grade —</option>';
      GRADE_ORDER.forEach(g => {
        const sel = (g === selected) ? ' selected' : '';
        html += `<option value="${g}"${sel}>${g}</option>`;
      });
      return html;
    }

    function createRow(name, grade, credits) {
      rowCounter++;
      const row = document.createElement('div');
      row.className = 'course-row';

      const num = document.createElement('span');
      num.className = 'cr-num';
      num.textContent = String(rowsEl.children.length + 1);

      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.autocomplete = 'off';
      nameInput.placeholder = 'e.g. Mathematics';
      nameInput.setAttribute('aria-label', 'Course name');
      nameInput.className = 'cr-name';
      nameInput.maxLength = 40;
      if (name !== undefined) nameInput.value = name;

      const gradeSel = document.createElement('select');
      gradeSel.setAttribute('aria-label', 'Expected grade');
      gradeSel.className = 'cr-grade';
      gradeSel.innerHTML = buildGradeOptions(grade);

      const creditsInput = document.createElement('input');
      creditsInput.type = 'text';
      creditsInput.inputMode = 'decimal';
      creditsInput.autocomplete = 'off';
      creditsInput.placeholder = '3';
      creditsInput.setAttribute('aria-label', 'Credit hours');
      creditsInput.className = 'cr-credits';
      creditsInput.value = credits !== undefined ? credits : '3';

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'course-remove';
      removeBtn.setAttribute('aria-label', 'Remove this course');
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => {
        row.remove();
        renumber();
        renderPreview();
      });

      row.appendChild(num);
      row.appendChild(nameInput);
      row.appendChild(gradeSel);
      row.appendChild(creditsInput);
      row.appendChild(removeBtn);
      rowsEl.appendChild(row);

      nameInput.addEventListener('input', renderPreview);
      gradeSel.addEventListener('change', renderPreview);
      creditsInput.addEventListener('input', renderPreview);

      renumber();
      return row;
    }

    function renumber() {
      Array.from(rowsEl.children).forEach((row, i) => {
        const num = row.querySelector('.cr-num');
        if (num) num.textContent = String(i + 1);
        const removeBtn = row.querySelector('.course-remove');
        if (removeBtn) removeBtn.disabled = rowsEl.children.length <= 1;
      });
    }

    function clearAllRows() {
      rowsEl.innerHTML = '';
      rowCounter = 0;
    }

    function seedRows() {
      createRow('Mathematics', 'A', '4');
      createRow('Physics', 'B+', '3');
      createRow('Chemistry', 'B', '3');
      createRow('English', 'A-', '2');
      createRow('Islamiat', 'A', '2');
      renderPreview();
    }

    /* ============ Data extraction ============ */
    function collectRows() {
      const rows = Array.from(rowsEl.children);
      const data = [];
      let missingName = null;
      let missingGrade = null;
      let missingCredits = null;
      let invalidCredits = null;
      let nonPositiveCredits = null;

      rows.forEach((row, i) => {
        const nameRaw = row.querySelector('.cr-name').value.trim();
        const gradeRaw = row.querySelector('.cr-grade').value;
        const cRaw = row.querySelector('.cr-credits').value.trim();

        if (nameRaw === '' && gradeRaw === '' && cRaw === '') return;

        const c = parseNum(cRaw);

        if (nameRaw === '') { missingName = row; return; }
        if (gradeRaw === '') { missingGrade = row; return; }
        if (cRaw === '') { missingCredits = row; return; }
        if (!Number.isFinite(c)) { invalidCredits = row; return; }
        if (c <= 0) { nonPositiveCredits = row; return; }

        data.push({
          row, index: i + 1,
          name: nameRaw,
          grade: gradeRaw,
          gradePoint: GRADE_POINTS[gradeRaw],
          credits: c
        });
      });

      return { data, missingName, missingGrade, missingCredits, invalidCredits, nonPositiveCredits };
    }

    /* ============ Preview ============ */
    function renderPreview() {
      const collected = collectRows();
      const courses = collected.data;
      if (courses.length === 0) {
        previewEl.innerHTML = 'Preview: add a course with a grade and credits';
        return;
      }
      if (collected.missingName || collected.missingGrade || collected.missingCredits ||
          collected.invalidCredits || collected.nonPositiveCredits) {
        previewEl.innerHTML = 'Preview: complete all rows';
        return;
      }
      const totalCredits = courses.reduce((s, c) => s + c.credits, 0);
      const totalWeighted = courses.reduce((s, c) => s + c.gradePoint * c.credits, 0);
      if (totalCredits <= 0) {
        previewEl.innerHTML = 'Preview: total credits must be greater than 0';
        return;
      }
      const gpa = totalWeighted / totalCredits;
      previewEl.innerHTML = `Preview: projected GPA ≈ <span style="color:#0b1220;">${fmtNum(round2(gpa), 2)}</span> from ${courses.length} course${courses.length === 1 ? '' : 's'} (${fmtNum(totalCredits)} credits)`;
    }

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      const collected = collectRows();

      if (collected.data.length === 0) {
        const firstRow = rowsEl.children[0];
        if (firstRow) {
          showError(firstRow.querySelector('.cr-name'), 'Enter a course name.');
          showError(firstRow.querySelector('.cr-grade'), 'Select a grade.');
          showError(firstRow.querySelector('.cr-credits'), 'Enter credit hours.');
        }
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      if (collected.missingName) { showError(collected.missingName.querySelector('.cr-name'), 'Enter the course name.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (collected.missingGrade) { showError(collected.missingGrade.querySelector('.cr-grade'), 'Select a grade.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (collected.missingCredits) { showError(collected.missingCredits.querySelector('.cr-credits'), 'Enter credit hours.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (collected.invalidCredits) { showError(collected.invalidCredits.querySelector('.cr-credits'), 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (collected.nonPositiveCredits) { showError(collected.nonPositiveCredits.querySelector('.cr-credits'), 'Credits must be greater than 0.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const courses = collected.data;
      const n = courses.length;
      const totalCredits = courses.reduce((s, c) => s + c.credits, 0);
      const totalWeighted = courses.reduce((s, c) => s + c.gradePoint * c.credits, 0);
      const gpa = totalWeighted / totalCredits;
      const gpaR = round2(gpa);

      // Grade distribution
      const gradeCounts = {};
      courses.forEach(c => { gradeCounts[c.grade] = (gradeCounts[c.grade] || 0) + 1; });

      // Status classification
      let statusClass, statusText, statusArrow;
      if (gpaR >= 3.85)      { statusClass = 'status-ok';    statusText = 'Dean\'s list range (3.85+)'; statusArrow = '✓'; }
      else if (gpaR >= 3.5)  { statusClass = 'status-ok';    statusText = 'Very strong semester'; statusArrow = '✓'; }
      else if (gpaR >= 3.0)  { statusClass = 'status-ok';    statusText = 'Solid semester'; statusArrow = '✓'; }
      else if (gpaR >= 2.5)  { statusClass = 'status-warn';  statusText = 'Average semester'; statusArrow = '◆'; }
      else if (gpaR >= 2.0)  { statusClass = 'status-warn';  statusText = 'Below average — room to grow'; statusArrow = '◆'; }
      else if (gpaR >= 1.0)  { statusClass = 'status-alert'; statusText = 'Low GPA — serious concern'; statusArrow = '⚠'; }
      else                   { statusClass = 'status-alert'; statusText = 'Critical — probation risk'; statusArrow = '⚠'; }

      // Sort by weighted contribution for the table
      const sortedByContribution = courses.slice().sort((a, b) => (b.gradePoint * b.credits) - (a.gradePoint * a.credits));
      const maxContribution = sortedByContribution[0].gradePoint * sortedByContribution[0].credits;

      // Build breakdown table
      let rowsHtml = '';
      sortedByContribution.forEach(c => {
        const contribution = c.gradePoint * c.credits;
        const barPct = maxContribution > 0 ? (contribution / maxContribution) * 100 : 0;
        rowsHtml += `
          <tr>
            <td>${escapeHtml(c.name)}</td>
            <td style="text-align:center;color:#0369a1;font-weight:700;">${c.grade}</td>
            <td style="text-align:right;color:#64748b;">${fmtNum(c.gradePoint, 2)}</td>
            <td style="text-align:right;color:#64748b;">${fmtNum(c.credits, 2)}</td>
            <td class="num">${fmtNum(contribution, 2)}</td>
            <td class="bar" style="width:22%;">
              <div class="gpa-bar-wrap">
                <div class="gpa-bar" style="width:${barPct}%;"></div>
              </div>
            </td>
          </tr>
        `;
      });

      // What-if panel: for each course, simulate +1 letter grade improvement
      const whatIfRows = [];
      courses.forEach(c => {
        const currentIdx = GRADE_ORDER.indexOf(c.grade);
        // Previous letter in the order = a better grade (grade order is best-to-worst)
        const betterIdx = currentIdx - 1;
        if (betterIdx < 0) {
          whatIfRows.push({
            name: c.name,
            currentGrade: c.grade,
            newGrade: c.grade,
            delta: 0,
            newGpa: gpaR,
            note: 'Already at the top (A+)'
          });
          return;
        }
        const betterGrade = GRADE_ORDER[betterIdx];
        const betterPoint = GRADE_POINTS[betterGrade];
        const newWeighted = totalWeighted - c.gradePoint * c.credits + betterPoint * c.credits;
        const newGpa = newWeighted / totalCredits;
        const delta = newGpa - gpa;
        whatIfRows.push({
          name: c.name,
          currentGrade: c.grade,
          newGrade: betterGrade,
          delta,
          newGpa
        });
      });
      whatIfRows.sort((a, b) => b.delta - a.delta);

      let whatIfHtml = '<div class="whatif-panel"><h3>What if you improved one course by one letter grade?</h3>';
      const top3 = whatIfRows.slice(0, 3);
      top3.forEach(wi => {
        const sign = wi.delta > 0 ? '+' : '';
        const cls = wi.delta > 0 ? 'up' : (wi.delta < 0 ? 'down' : '');
        whatIfHtml += `
          <div class="whatif-row">
            <span class="wi-label">${escapeHtml(wi.name)}: ${wi.currentGrade} → ${wi.newGrade}</span>
            <span class="wi-value ${cls}">${sign}${fmtNum(wi.delta, 2)} → ${fmtNum(wi.newGpa, 2)}</span>
          </div>
        `;
      });
      whatIfHtml += '</div>';

      // Context lines
      let ctx = [];
      ctx.push(`🔹 Projected GPA: <strong>${fmtNum(gpaR, 2)}</strong> from <strong>${n}</strong> course${n === 1 ? '' : 's'} totalling <strong>${fmtNum(totalCredits, 2)} credit hours</strong>.`);
      ctx.push(`🔹 Total weighted grade points: <strong>${fmtNum(totalWeighted, 2)}</strong>.`);

      // Highest and lowest contribution
      const best = sortedByContribution[0];
      const worst = sortedByContribution[sortedByContribution.length - 1];
      if (best.gradePoint > 0) {
        ctx.push(`🔹 Largest contribution: <strong>${escapeHtml(best.name)}</strong> (${best.grade} × ${fmtNum(best.credits, 2)} credits = ${fmtNum(best.gradePoint * best.credits, 2)} points).`);
      }
      if (worst.gradePoint < best.gradePoint || worst.credits < best.credits) {
        ctx.push(`🔹 Smallest contribution: <strong>${escapeHtml(worst.name)}</strong> (${worst.grade} × ${fmtNum(worst.credits, 2)} credits = ${fmtNum(worst.gradePoint * worst.credits, 2)} points).`);
      }

      // Grade distribution note
      const distStr = Object.entries(gradeCounts)
        .sort((a, b) => GRADE_ORDER.indexOf(a[0]) - GRADE_ORDER.indexOf(b[0]))
        .map(([g, cnt]) => `${cnt}× ${g}`)
        .join(', ');
      ctx.push(`🔹 Grade distribution: <strong>${distStr}</strong>.`);

      if (gpaR >= 3.5) {
        ctx.push(`✓ Strong projected GPA. If this holds, you are on track for honours and scholarship consideration.`);
      } else if (gpaR >= 3.0) {
        ctx.push(`✓ Solid projected GPA. Aim to lift one or two mid-grade courses by a letter — the what-if panel shows the impact.`);
      } else if (gpaR >= 2.5) {
        ctx.push(`◆ Average projected GPA. Focus on the highest-credit courses — they move the GPA the most.`);
      } else if (gpaR >= 2.0) {
        ctx.push(`⚠️ Below-average projected GPA. Prioritise your 3- and 4-credit courses; a letter-grade improvement there is worth more than in a 1-credit lab.`);
      } else {
        ctx.push(`⚠️ Low projected GPA. Speak to your academic advisor about workload, tutoring, and whether any course should be dropped or retaken.`);
      }

      // Total credits context
      if (totalCredits < 9) {
        ctx.push(`🔹 Note: only ${fmtNum(totalCredits, 2)} credit hours. Full-time semesters are usually 12–18 credits, so this projection covers a light load.`);
      } else if (totalCredits > 21) {
        ctx.push(`🔹 Note: ${fmtNum(totalCredits, 2)} credit hours is a heavy load. Confirm the semester workload is sustainable before committing.`);
      }

      const html = `
        <div class="result-label">Projected semester GPA</div>
        <div class="cgpa-big-value">${fmtNum(gpaR, 2)}<span class="cgpa-big-scale">/ 4.0</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${fmtNum(gpa, 6)}</p>
        <div style="text-align:center;">
          <span class="status-badge ${statusClass}">${statusArrow} ${statusText}</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${n}</div>
            <div class="cgpa-summary-label">Courses</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(totalCredits, 2)}</div>
            <div class="cgpa-summary-label">Total credits</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(totalWeighted, 2)}</div>
            <div class="cgpa-summary-label">Weighted points</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(gpaR, 2)}</div>
            <div class="cgpa-summary-label">Projected GPA</div>
          </div>
        </div>

        <div class="gpa-table-wrap" style="margin-top:1rem;">
          <div class="formula-label" style="margin-bottom:0.5rem;">Per-course contribution</div>
          <table class="gpa-table">
            <thead>
              <tr>
                <th>Course</th>
                <th style="text-align:center;">Grade</th>
                <th style="text-align:right;">Point</th>
                <th style="text-align:right;">Credits</th>
                <th style="text-align:right;">Points</th>
                <th>Relative</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </div>

        ${whatIfHtml}

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Total credit hours: ${courses.map(c => fmtNum(c.credits, 2)).join(' + ')} = <strong>${fmtNum(totalCredits, 2)}</strong>.</li>
            <li>Weighted points: ${courses.map(c => `${fmtNum(c.gradePoint, 2)}×${fmtNum(c.credits, 2)}`).join(' + ')} = <strong>${fmtNum(totalWeighted, 2)}</strong>.</li>
            <li>Projected GPA = ${fmtNum(totalWeighted, 2)} / ${fmtNum(totalCredits, 2)} = <strong>${fmtNum(gpaR, 2)}</strong>.</li>
            <li>Every course's grade point is on the standard 4.0 scale (A+ and A = 4.0, B = 3.0, C = 2.0, F = 0.0).</li>
          </ol>
        </div>

        <div class="cgpa-context">
          ${ctx.map(l => `<p>${l}</p>`).join('')}
        </div>
      `;

      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Wiring ============ */
    addBtn.addEventListener('click', () => {
      createRow('', '', '3');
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
