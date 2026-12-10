'use strict';

/* exam-percentage-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/exam-percentage-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'exam-percentage-calculator';

    const obtainedEl  = document.getElementById('obtained');
    const totalEl     = document.getElementById('total');
    const combineEl   = document.getElementById('combine-toggle');
    const tpPanel     = document.getElementById('theory-practical-panel');
    const theoryObtEl = document.getElementById('theory-obtained');
    const theoryTotEl = document.getElementById('theory-total');
    const pracObtEl   = document.getElementById('practical-obtained');
    const pracTotEl   = document.getElementById('practical-total');
    const previewEl   = document.getElementById('live-preview');
    const calcBtn     = document.getElementById('calc-btn');
    const resetBtn    = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.querySelector('section[aria-label="Exam percentage calculator inputs"]');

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

    function gradeBand(pct) {
      if (pct >= 80) return { band: 'A+ grade', label: 'Excellent', cls: 'status-ok',   arrow: '✓' };
      if (pct >= 70) return { band: 'A grade',  label: 'Very good',  cls: 'status-ok',   arrow: '✓' };
      if (pct >= 60) return { band: 'B grade — first division',  label: 'Good',       cls: 'status-ok',   arrow: '✓' };
      if (pct >= 50) return { band: 'C grade — second division', label: 'Satisfactory', cls: 'status-warn', arrow: '◆' };
      if (pct >= 40) return { band: 'D grade — third division',  label: 'Pass',         cls: 'status-warn', arrow: '◆' };
      if (pct >= 33) return { band: 'E grade — pass',            label: 'Barely passed', cls: 'status-warn', arrow: '⚠' };
      return             { band: 'Fail',                          label: 'Below passing', cls: 'status-alert', arrow: '⚠' };
    }

    /* ============ Combine toggle ============ */
    combineEl.addEventListener('change', () => {
      if (combineEl.checked) {
        tpPanel.classList.remove('hidden');
      } else {
        tpPanel.classList.add('hidden');
        theoryObtEl.value = '';
        theoryTotEl.value = '';
        pracObtEl.value = '';
        pracTotEl.value = '';
      }
      clearAllErrors(section);
      hideResult(resultPanel);
      renderPreview();
    });

    /* ============ Preview ============ */
    function renderPreview() {
      if (combineEl.checked) {
        const tObt = parseNum(theoryObtEl.value);
        const tTot = parseNum(theoryTotEl.value);
        const pObt = parseNum(pracObtEl.value);
        const pTot = parseNum(pracTotEl.value);
        const filled = [theoryObtEl, theoryTotEl, pracObtEl, pracTotEl].filter(el => el.value.trim() !== '').length;
        if (filled === 0) { previewEl.innerHTML = 'Preview: enter theory and practical marks'; return; }
        if (filled < 4)   { previewEl.innerHTML = `Preview: ${filled}/4 theory + practical fields filled`; return; }
        if (![tObt, tTot, pObt, pTot].every(Number.isFinite)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (tTot <= 0 || pTot <= 0) { previewEl.innerHTML = 'Preview: totals must be greater than 0'; return; }
        const pct = ((tObt + pObt) / (tTot + pTot)) * 100;
        previewEl.innerHTML = `Preview: combined percentage ≈ <span style="color:#0b1220;">${fmtNum(Math.round(pct * 100) / 100, 2)}%</span>`;
      } else {
        const obt = parseNum(obtainedEl.value);
        const tot = parseNum(totalEl.value);
        const filled = [obtainedEl, totalEl].filter(el => el.value.trim() !== '').length;
        if (filled === 0) { previewEl.innerHTML = 'Preview: enter obtained and total marks'; return; }
        if (filled < 2)   { previewEl.innerHTML = `Preview: ${filled}/2 fields filled`; return; }
        if (![obt, tot].every(Number.isFinite)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (tot <= 0) { previewEl.innerHTML = 'Preview: total marks must be greater than 0'; return; }
        const pct = (obt / tot) * 100;
        previewEl.innerHTML = `Preview: percentage ≈ <span style="color:#0b1220;">${fmtNum(Math.round(pct * 100) / 100, 2)}%</span>`;
      }
    }

    [obtainedEl, totalEl, theoryObtEl, theoryTotEl, pracObtEl, pracTotEl].forEach(el => {
      el.addEventListener('input', renderPreview);
    });

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);

      if (combineEl.checked) {
        calcCombined();
      } else {
        calcSingle();
      }
    }

    function calcSingle() {
      const readings = [
        { el: obtainedEl, name: 'the obtained marks' },
        { el: totalEl,    name: 'the total marks' }
      ];
      let ok = true;
      readings.forEach(r => {
        if (r.el.value.trim() === '') { showError(r.el, `Enter ${r.name}.`); ok = false; }
      });
      if (!ok) { trackEvent(CALC_NAME, 'invalid_input'); return; }

      const obt = parseNum(obtainedEl.value);
      const tot = parseNum(totalEl.value);

      if (![obt, tot].every(Number.isFinite)) {
        readings.forEach(r => {
          if (!Number.isFinite(parseNum(r.el.value))) showError(r.el, 'Enter a valid number.');
        });
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      if (obt < 0) { showError(obtainedEl, 'Obtained marks cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (tot <= 0) { showError(totalEl, 'Total marks must be greater than 0.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (obt > tot) { showError(obtainedEl, 'Obtained marks cannot exceed total marks.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const fraction = obt / tot;
      const pct = fraction * 100;
      const pctRounded = Math.round(pct * 100) / 100;
      const band = gradeBand(pct);

      const html = `
        <div class="result-label">Percentage</div>
        <div class="cgpa-big-value">${fmtNum(pctRounded, 2)}<span class="cgpa-big-scale">%</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${fmtNum(pct, 6)}%</p>
        <div style="text-align:center;">
          <span class="status-badge ${band.cls}">${band.arrow} ${band.band}</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(obt, 2)}</div>
            <div class="cgpa-summary-label">Obtained</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(tot, 2)}</div>
            <div class="cgpa-summary-label">Total</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(fraction, 4)}</div>
            <div class="cgpa-summary-label">Fraction</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(pctRounded, 2)}</div>
            <div class="cgpa-summary-label">Percentage</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Obtained marks: <strong>${fmtNum(obt, 2)}</strong>; total marks: <strong>${fmtNum(tot, 2)}</strong>.</li>
            <li>Fraction = ${fmtNum(obt, 2)} / ${fmtNum(tot, 2)} = <strong>${fmtNum(fraction, 6)}</strong>.</li>
            <li>Percentage = ${fmtNum(fraction, 6)} × 100 = <strong>${fmtNum(pctRounded, 2)}%</strong>.</li>
            <li>Grade band: <strong>${band.band}</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Percentage: <strong>${fmtNum(pctRounded, 2)}%</strong>.</p>
          <p>🔹 Grade band (BISE Punjab): <strong>${band.band}</strong>.</p>
          <p>🔹 Marks lost: <strong>${fmtNum(tot - obt, 2)}</strong> (${fmtNum(100 - pctRounded, 2)}% of the total).</p>
          ${pct >= 80 ? '<p>✓ Excellent result — top grade range.</p>' : ''}
          ${pct >= 60 && pct < 80 ? '<p>◆ Strong result in the first division. Keep this up.</p>' : ''}
          ${pct >= 50 && pct < 60 ? '<p>◆ Second division. Target the highest-weight topics for the biggest jump next time.</p>' : ''}
          ${pct >= 33 && pct < 50 ? '<p>⚠️ Below first division but passing. Prioritise weak subjects for the next attempt.</p>' : ''}
          ${pct < 33 ? '<p>⚠️ Below the passing threshold of 33%. Focus on foundational topics and past papers.</p>' : ''}
        </div>
      `;

      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    function calcCombined() {
      const readings = [
        { el: theoryObtEl, name: 'the theory obtained marks' },
        { el: theoryTotEl, name: 'the theory total marks' },
        { el: pracObtEl,   name: 'the practical obtained marks' },
        { el: pracTotEl,   name: 'the practical total marks' }
      ];
      let ok = true;
      readings.forEach(r => {
        if (r.el.value.trim() === '') { showError(r.el, `Enter ${r.name}.`); ok = false; }
      });
      if (!ok) { trackEvent(CALC_NAME, 'invalid_input'); return; }

      const tObt = parseNum(theoryObtEl.value);
      const tTot = parseNum(theoryTotEl.value);
      const pObt = parseNum(pracObtEl.value);
      const pTot = parseNum(pracTotEl.value);

      if (![tObt, tTot, pObt, pTot].every(Number.isFinite)) {
        readings.forEach(r => {
          if (!Number.isFinite(parseNum(r.el.value))) showError(r.el, 'Enter a valid number.');
        });
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      if (tObt < 0) { showError(theoryObtEl, 'Marks cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (pObt < 0) { showError(pracObtEl,   'Marks cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (tTot <= 0) { showError(theoryTotEl, 'Theory total must be greater than 0.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (pTot <= 0) { showError(pracTotEl,   'Practical total must be greater than 0.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (tObt > tTot) { showError(theoryObtEl, 'Theory obtained cannot exceed theory total.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (pObt > pTot) { showError(pracObtEl,   'Practical obtained cannot exceed practical total.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const theoryPct = (tObt / tTot) * 100;
      const pracPct = (pObt / pTot) * 100;
      const combObt = tObt + pObt;
      const combTot = tTot + pTot;
      const pct = (combObt / combTot) * 100;
      const pctRounded = Math.round(pct * 100) / 100;
      const theoryPctR = Math.round(theoryPct * 100) / 100;
      const pracPctR = Math.round(pracPct * 100) / 100;
      const band = gradeBand(pct);

      const html = `
        <div class="result-label">Combined percentage (theory + practical)</div>
        <div class="cgpa-big-value">${fmtNum(pctRounded, 2)}<span class="cgpa-big-scale">%</span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${fmtNum(pct, 6)}%</p>
        <div style="text-align:center;">
          <span class="status-badge ${band.cls}">${band.arrow} ${band.band}</span>
        </div>

        <div class="cgpa-summary">
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(theoryPctR, 2)}</div>
            <div class="cgpa-summary-label">Theory %</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(pracPctR, 2)}</div>
            <div class="cgpa-summary-label">Practical %</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(combObt, 2)} / ${fmtNum(combTot, 2)}</div>
            <div class="cgpa-summary-label">Combined marks</div>
          </div>
          <div class="cgpa-summary-unit">
            <div class="cgpa-summary-value">${fmtNum(pctRounded, 2)}</div>
            <div class="cgpa-summary-label">Combined %</div>
          </div>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Theory component: \\( \\dfrac{${fmtNum(tObt, 2)}}{${fmtNum(tTot, 2)}} = \\mathbf{${fmtNum(theoryPctR, 2)}\\%} \\).</li>
            <li>Practical component: \\( \\dfrac{${fmtNum(pObt, 2)}}{${fmtNum(pTot, 2)}} = \\mathbf{${fmtNum(pracPctR, 2)}\\%} \\).</li>
            <li>Combined obtained: \\( ${fmtNum(tObt, 2)} + ${fmtNum(pObt, 2)} = \\mathbf{${fmtNum(combObt, 2)}} \\).</li>
            <li>Combined total: \\( ${fmtNum(tTot, 2)} + ${fmtNum(pTot, 2)} = \\mathbf{${fmtNum(combTot, 2)}} \\).</li>
            <li>Combined percentage: \\( \\dfrac{${fmtNum(combObt, 2)}}{${fmtNum(combTot, 2)}} \\times 100 = \\mathbf{${fmtNum(pctRounded, 2)}\\%} \\).</li>
            <li>Grade band: <strong>${band.band}</strong>.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          <p>🔹 Combined percentage: <strong>${fmtNum(pctRounded, 2)}%</strong>.</p>
          <p>🔹 The combined percentage sits between the two component percentages — weighted by their totals. Theory total is ${fmtNum(tTot, 2)} and practical total is ${fmtNum(pTot, 2)}.</p>
          <p>🔹 Theory contributed <strong>${fmtNum((tTot / combTot) * 100, 2)}%</strong> of the combined total; practical contributed <strong>${fmtNum((pTot / combTot) * 100, 2)}%</strong>.</p>
          ${pct >= 80 ? '<p>✓ Excellent combined result.</p>' : ''}
          ${pct >= 60 && pct < 80 ? '<p>◆ Solid combined result in the first division.</p>' : ''}
          ${pct < 60 && pct >= 33 ? '<p>⚠️ Below first division. Focus next time on the component with the larger total.</p>' : ''}
          ${pct < 33 ? '<p>⚠️ Below the passing threshold. Prioritise the component with the larger total — it moves the combined percentage more.</p>' : ''}
        </div>
      `;

      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Wiring ============ */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      obtainedEl.value = '';
      totalEl.value = '';
      theoryObtEl.value = '';
      theoryTotEl.value = '';
      pracObtEl.value = '';
      pracTotEl.value = '';
      combineEl.checked = false;
      tpPanel.classList.add('hidden');
      previewEl.innerHTML = 'Preview: enter obtained and total marks';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

  })();
  
