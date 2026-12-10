'use strict';

/* grade-point-converter: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/grade-point-converter.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'grade-point-converter';

    const modeBtns       = document.querySelectorAll('.mode-toggle button');
    const panelLetter    = document.getElementById('panel-letter');
    const panelPercent   = document.getElementById('panel-percent');
    const panelGpa       = document.getElementById('panel-gpa');
    const letterEl       = document.getElementById('letter-input');
    const percentEl      = document.getElementById('percent-input');
    const gpaEl          = document.getElementById('gpa-input');
    const previewEl      = document.getElementById('live-preview');
    const calcBtn        = document.getElementById('calc-btn');
    const resetBtn       = document.getElementById('reset-btn');
    const resultPanel    = document.getElementById('result-panel');
    const section        = document.querySelector('section[aria-label="Grade point converter inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    let mode = 'letter';

    /* ============ Conversion table ============ */
    // Each row: letter, pctLo, pctHi, gpaLo, gpaHi, description
    const TABLE = [
      { letter: 'A+', pctLo: 90, pctHi: 100, gpaLo: 4.00, gpaHi: 4.00, desc: 'Excellent' },
      { letter: 'A',  pctLo: 80, pctHi: 89,  gpaLo: 3.70, gpaHi: 3.99, desc: 'Very good' },
      { letter: 'A-', pctLo: 75, pctHi: 79,  gpaLo: 3.50, gpaHi: 3.69, desc: 'Good' },
      { letter: 'B+', pctLo: 70, pctHi: 74,  gpaLo: 3.30, gpaHi: 3.49, desc: 'Above average' },
      { letter: 'B',  pctLo: 65, pctHi: 69,  gpaLo: 3.00, gpaHi: 3.29, desc: 'Average' },
      { letter: 'B-', pctLo: 60, pctHi: 64,  gpaLo: 2.70, gpaHi: 2.99, desc: 'Below average' },
      { letter: 'C+', pctLo: 55, pctHi: 59,  gpaLo: 2.30, gpaHi: 2.69, desc: 'Satisfactory' },
      { letter: 'C',  pctLo: 50, pctHi: 54,  gpaLo: 2.00, gpaHi: 2.29, desc: 'Pass' },
      { letter: 'C-', pctLo: 47, pctHi: 49,  gpaLo: 1.70, gpaHi: 1.99, desc: 'Low pass' },
      { letter: 'D+', pctLo: 43, pctHi: 46,  gpaLo: 1.30, gpaHi: 1.69, desc: 'Barely passing' },
      { letter: 'D',  pctLo: 40, pctHi: 42,  gpaLo: 1.00, gpaHi: 1.29, desc: 'Minimum pass' },
      { letter: 'F',  pctLo: 0,  pctHi: 39,  gpaLo: 0.00, gpaHi: 0.00, desc: 'Fail' }
    ];

    function findRowByLetter(letter) {
      return TABLE.find(r => r.letter === letter) || null;
    }
    function findRowByPercent(pct) {
      // Boundaries go to the higher band (e.g. exactly 70 → B+)
      for (let i = 0; i < TABLE.length; i++) {
        const r = TABLE[i];
        if (pct >= r.pctLo && pct <= r.pctHi) return r;
      }
      return null;
    }
    function findRowByGpa(g) {
      if (g < 0) return null;
      if (g > 4.0) return null;
      for (let i = 0; i < TABLE.length; i++) {
        const r = TABLE[i];
        if (r.gpaLo === r.gpaHi) {
          if (Math.abs(g - r.gpaLo) < 1e-9) return r;
        } else if (g >= r.gpaLo && g <= r.gpaHi) {
          return r;
        }
      }
      return null;
    }

    function interpolateGpa(row, pct) {
      if (row.gpaLo === row.gpaHi) return row.gpaLo;
      const span = row.pctHi - row.pctLo;
      if (span <= 0) return row.gpaLo;
      const t = (pct - row.pctLo) / span;
      return row.gpaLo + t * (row.gpaHi - row.gpaLo);
    }
    function interpolatePct(row, gpa) {
      if (row.gpaLo === row.gpaHi) return (row.pctLo + row.pctHi) / 2;
      const span = row.gpaHi - row.gpaLo;
      if (span <= 0) return row.pctLo;
      const t = (gpa - row.gpaLo) / span;
      return row.pctLo + t * (row.pctHi - row.pctLo);
    }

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

    function bandLabel(row) {
      const gpaStr = row.gpaLo === row.gpaHi
        ? fmtNum(row.gpaLo, 2)
        : fmtNum(row.gpaLo, 2) + ' – ' + fmtNum(row.gpaHi, 2);
      return `${row.letter}  ·  ${row.pctLo}–${row.pctHi}%  ·  ${gpaStr}`;
    }

    /* ============ Mode switching ============ */
    modeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        modeBtns.forEach(b => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        panelLetter.classList.toggle('hidden', mode !== 'letter');
        panelPercent.classList.toggle('hidden', mode !== 'percent');
        panelGpa.classList.toggle('hidden', mode !== 'gpa');
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Preview ============ */
    function renderPreview() {
      if (mode === 'letter') {
        const letter = letterEl.value;
        if (!letter) { previewEl.innerHTML = 'Preview: select a letter grade'; return; }
        const row = findRowByLetter(letter);
        if (!row) { previewEl.innerHTML = 'Preview: unknown letter grade'; return; }
        const pctMid = (row.pctLo + row.pctHi) / 2;
        const gpaMid = (row.gpaLo + row.gpaHi) / 2;
        previewEl.innerHTML = `Preview: <span style="color:#0b1220;">${row.letter}</span> ≈ ${fmtNum(pctMid, 1)}% ≈ ${fmtNum(gpaMid, 2)} GPA`;
      } else if (mode === 'percent') {
        const raw = percentEl.value.trim();
        if (raw === '') { previewEl.innerHTML = 'Preview: enter a percentage'; return; }
        const pct = parseNum(raw);
        if (!Number.isFinite(pct)) { previewEl.innerHTML = 'Preview: enter a valid number'; return; }
        if (pct < 0 || pct > 100) { previewEl.innerHTML = 'Preview: percentage must be between 0 and 100'; return; }
        const row = findRowByPercent(pct);
        const gpa = interpolateGpa(row, pct);
        previewEl.innerHTML = `Preview: ${fmtNum(pct, 2)}% → <span style="color:#0b1220;">${row.letter}</span> (GPA ${fmtNum(gpa, 2)})`;
      } else {
        const raw = gpaEl.value.trim();
        if (raw === '') { previewEl.innerHTML = 'Preview: enter a GPA'; return; }
        const g = parseNum(raw);
        if (!Number.isFinite(g)) { previewEl.innerHTML = 'Preview: enter a valid number'; return; }
        if (g < 0 || g > 4.0) { previewEl.innerHTML = 'Preview: GPA must be between 0.0 and 4.0'; return; }
        const row = findRowByGpa(g);
        if (!row) { previewEl.innerHTML = 'Preview: no matching band for this GPA'; return; }
        const pct = interpolatePct(row, g);
        previewEl.innerHTML = `Preview: GPA ${fmtNum(g, 2)} → <span style="color:#0b1220;">${row.letter}</span> ≈ ${fmtNum(pct, 1)}%`;
      }
    }

    letterEl.addEventListener('change', renderPreview);
    percentEl.addEventListener('input', renderPreview);
    gpaEl.addEventListener('input', renderPreview);

    /* ============ Highlight active table row ============ */
    function highlightRow(letter) {
      const tbody = document.getElementById('conv-tbody');
      if (!tbody) return;
      Array.from(tbody.children).forEach(tr => {
        tr.classList.toggle('is-active', tr.getAttribute('data-letter') === letter);
      });
    }
    function clearHighlight() {
      const tbody = document.getElementById('conv-tbody');
      if (!tbody) return;
      Array.from(tbody.children).forEach(tr => tr.classList.remove('is-active'));
    }

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      clearHighlight();

      if (mode === 'letter') {
        if (!letterEl.value) { showError(letterEl, 'Select a letter grade.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        const row = findRowByLetter(letterEl.value);
        if (!row) { showError(letterEl, 'Unknown letter grade.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        const pctMid = (row.pctLo + row.pctHi) / 2;
        const gpaMid = (row.gpaLo + row.gpaHi) / 2;
        renderResult({
          inputLabel: 'Letter grade',
          inputValue: row.letter,
          letter: row.letter,
          pctLo: row.pctLo, pctHi: row.pctHi, pctMid,
          gpaLo: row.gpaLo, gpaHi: row.gpaHi, gpaMid,
          row,
          method: 'midpoint'
        });
      } else if (mode === 'percent') {
        const raw = percentEl.value.trim();
        if (raw === '') { showError(percentEl, 'Enter a percentage.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        const pct = parseNum(raw);
        if (!Number.isFinite(pct)) { showError(percentEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (pct < 0 || pct > 100) { showError(percentEl, 'Percentage must be between 0 and 100.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        const row = findRowByPercent(pct);
        const gpa = interpolateGpa(row, pct);
        renderResult({
          inputLabel: 'Percentage',
          inputValue: fmtNum(pct, 2) + '%',
          letter: row.letter,
          pctLo: row.pctLo, pctHi: row.pctHi, pctMid: pct,
          gpaLo: row.gpaLo, gpaHi: row.gpaHi, gpaMid: gpa,
          row,
          method: 'linear'
        });
      } else {
        const raw = gpaEl.value.trim();
        if (raw === '') { showError(gpaEl, 'Enter a GPA.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        const g = parseNum(raw);
        if (!Number.isFinite(g)) { showError(gpaEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (g < 0 || g > 4.0) { showError(gpaEl, 'GPA must be between 0.0 and 4.0.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        const row = findRowByGpa(g);
        if (!row) { showError(gpaEl, 'No matching band for this GPA.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        const pct = interpolatePct(row, g);
        renderResult({
          inputLabel: 'GPA (4.0 scale)',
          inputValue: fmtNum(g, 2),
          letter: row.letter,
          pctLo: row.pctLo, pctHi: row.pctHi, pctMid: pct,
          gpaLo: row.gpaLo, gpaHi: row.gpaHi, gpaMid: g,
          row,
          method: 'linear'
        });
      }
    }

    function renderResult(data) {
      const { inputLabel, inputValue, letter, pctLo, pctHi, pctMid, gpaLo, gpaHi, gpaMid, row, method } = data;

      const pctRangeStr = pctLo === pctHi ? `${pctLo}%` : `${pctLo}% – ${pctHi}%`;
      const gpaRangeStr = gpaLo === gpaHi ? `${fmtNum(gpaLo, 2)}` : `${fmtNum(gpaLo, 2)} – ${fmtNum(gpaHi, 2)}`;

      const statusClass = (letter === 'F') ? 'status-alert'
                        : (letter[0] === 'A') ? 'status-ok'
                        : (letter[0] === 'B') ? 'status-ok'
                        : (letter[0] === 'C') ? 'status-warn'
                        : 'status-warn';
      const arrow = (letter === 'F') ? '⚠' : '✓';

      let methodNote = '';
      if (method === 'midpoint') {
        methodNote = `You entered a letter grade. The calculator shows the midpoint of the percentage band (${fmtNum(pctMid, 2)}%) and the midpoint of the GPA band (${fmtNum(gpaMid, 2)}) as representative values.`;
      } else if (inputLabel === 'Percentage') {
        methodNote = `You entered a percentage. The calculator places it in the ${letter} band (${pctRangeStr}) and interpolates the GPA linearly within the band.`;
      } else {
        methodNote = `You entered a GPA. The calculator places it in the ${letter} band (GPA ${gpaRangeStr}) and interpolates the percentage linearly within the band.`;
      }

      const html = `
        <div class="result-label">Converted grade — ${inputLabel}: ${inputValue}</div>
        <div class="cgpa-big-value">${letter}<span class="cgpa-big-scale">${fmtNum(pctMid, 2)}% · ${fmtNum(gpaMid, 2)} GPA</span></div>
        <div style="text-align:center;">
          <span class="status-badge ${statusClass}">${arrow} ${row.desc}</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${letter}</div>
            <div class="cgpa-summary-label">Letter</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(pctMid, 2)}</div>
            <div class="cgpa-summary-label">Percentage</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(gpaMid, 2)}</div>
            <div class="cgpa-summary-label">GPA (4.0)</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${row.desc}</div>
            <div class="cgpa-summary-label">Band</div>
          </div>
        </div>

        <div class="result-table-wrap">
          <div class="formula-label" style="margin-bottom:0.5rem;">Your band in the conversion table</div>
          <table class="conv-table">
            <thead>
              <tr>
                <th>Letter</th><th>Percentage range</th><th>GPA range</th><th>Description</th>
              </tr>
            </thead>
            <tbody>
              <tr class="is-active">
                <td>${letter}</td>
                <td>${pctRangeStr}</td>
                <td>${gpaRangeStr}</td>
                <td>${row.desc}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Input: \\( ${inputLabel} = \\mathbf{${inputValue}} \\).</li>
            <li>Band matched: <strong>${letter}</strong> (${pctRangeStr}, GPA ${gpaRangeStr}).</li>
            ${method === 'midpoint'
              ? `<li>Representative percentage (midpoint of band): <strong>${fmtNum(pctMid, 2)}%</strong>.</li>
                 <li>Representative GPA (midpoint of band): <strong>${fmtNum(gpaMid, 2)}</strong>.</li>`
              : inputLabel === 'Percentage'
                ? `<li>Within the band, ${fmtNum(pctMid, 2)}% is at position <strong>${fmtNum((pctMid - pctLo) / (pctHi - pctLo), 4)}</strong> of the way from ${pctLo} to ${pctHi}.</li>
                   <li>\\( \\text{GPA} = ${fmtNum(gpaLo, 2)} + ${fmtNum((pctMid - pctLo) / (pctHi - pctLo), 4)} \\times \\left(${fmtNum(gpaHi, 2)} - ${fmtNum(gpaLo, 2)}\\right) = \\mathbf{${fmtNum(gpaMid, 2)}} \\).</li>`
                : `<li>Within the band, GPA ${fmtNum(gpaMid, 2)} is at position <strong>${fmtNum((gpaMid - gpaLo) / (gpaHi - gpaLo), 4)}</strong> of the way from ${fmtNum(gpaLo, 2)} to ${fmtNum(gpaHi, 2)}.</li>
                   <li>\\( \\text{Percentage} = ${pctLo} + ${fmtNum((gpaMid - gpaLo) / (gpaHi - gpaLo), 4)} \\times \\left(${pctHi} - ${pctLo}\\right) = \\mathbf{${fmtNum(pctMid, 2)}\\%} \\).</li>`
            }
            <li>Equivalent representation: <strong>${letter}</strong> · <strong>${fmtNum(pctMid, 2)}%</strong> · <strong>${fmtNum(gpaMid, 2)} GPA</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 ${methodNote}</p>
          <p>🔹 Conversion table used: <strong>common Pakistani 4.0-scale table</strong> (12 bands from A+ to F).</p>
          <p>🔹 Your band's full range: <strong>${pctRangeStr}</strong> → GPA <strong>${gpaRangeStr}</strong>.</p>
          <p>🔹 <strong>Disclaimer:</strong> different institutions use slightly different cutoffs. Always verify against your official grade sheet.</p>
        </div>
      `;

      showResult(resultPanel, html);
      highlightRow(letter);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Wiring ============ */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      letterEl.value = '';
      percentEl.value = '';
      gpaEl.value = '';
      mode = 'letter';
      modeBtns.forEach(b => {
        const active = b.dataset.mode === 'letter';
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      panelLetter.classList.remove('hidden');
      panelPercent.classList.add('hidden');
      panelGpa.classList.add('hidden');
      previewEl.innerHTML = 'Preview: select a letter grade';
      clearAllErrors(section);
      clearHighlight();
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

  })();
  
