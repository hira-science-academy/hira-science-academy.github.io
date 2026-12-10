'use strict';

/* gpa-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/gpa-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'gpa-calculator';

    const typeEl = document.getElementById('gpa-type');
    const aplusEl = document.getElementById('aplus');
    const bonusRow = document.getElementById('bonus-row');
    const honorsEl = document.getElementById('honors-bonus');
    const apEl = document.getElementById('ap-bonus');
    const priorGpaEl = document.getElementById('prior-gpa');
    const priorCreditsEl = document.getElementById('prior-credits');
    const rowsWrap = document.getElementById('rows-wrap');
    const rowsContainer = document.getElementById('rows-container');
    const addRowBtn = document.getElementById('add-row-btn');
    const previewEl = document.getElementById('live-preview');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.getElementById('calc-section');
    const answerLive = document.getElementById('answer-live');

    let lastResult = null;

    attachCopyButton(resultPanel, CALC_NAME);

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

    const LETTERS = ['A+','A','A-','B+','B','B-','C+','C','C-','D+','D','D-','F'];
    const POINTS = { 'A':4.0,'A-':3.7,'B+':3.3,'B':3.0,'B-':2.7,'C+':2.3,'C':2.0,'C-':1.7,'D+':1.3,'D':1.0,'D-':0.7,'F':0 };
    const NEAREST = [
      [3.85,'A'],[3.5,'A-'],[3.15,'B+'],[2.85,'B'],[2.5,'B-'],[2.15,'C+'],
      [1.85,'C'],[1.5,'C-'],[1.15,'D+'],[0.85,'D'],[0.35,'D-'],[-1,'F']
    ];

    function gpOf(letter) {
      if (letter === 'A+') return parseFloat(aplusEl.value);
      return POINTS[letter];
    }
    function nearestLetter(g) {
      for (const [min, l] of NEAREST) { if (g >= min) return l; }
      return 'F';
    }
    function isWeighted() { return typeEl.value === 'weighted'; }

    function escapeHtml(s) {
      return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    }
    function fmtNum(x, maxDecimals) {
      if (maxDecimals === undefined) maxDecimals = 4;
      if (!Number.isFinite(x)) return '—';
      if (Number.isInteger(x)) return String(x);
      let s = x.toFixed(maxDecimals).replace(/0+$/, '');
      if (s.endsWith('.')) s = s.slice(0, -1);
      return s;
    }
    function fmt2(x) { return (Math.round(x * 100) / 100).toFixed(2); }

    /* ============ Rows ============ */
    let rowCounter = 0;
    function addRow() {
      rowCounter++;
      const idx = rowCounter;
      const opts = LETTERS.map(l => `<option value="${l}">${l}</option>`).join('');
      const row = document.createElement('div');
      row.className = 'course-row';
      row.innerHTML = `
        <div class="row-num">${rowsContainer.children.length + 1}</div>
        <div class="mobile-full">
          <label for="course-name-${idx}" class="sr-only">Course name ${idx}</label>
          <input type="text" id="course-name-${idx}" class="row-input course-name" placeholder="e.g. Calculus I" autocomplete="off" />
        </div>
        <div class="mobile-full">
          <label for="course-grade-${idx}" class="sr-only">Letter grade for course ${idx}</label>
          <select id="course-grade-${idx}" class="row-input course-grade"><option value="">Grade</option>${opts}</select>
        </div>
        <div class="mobile-full">
          <label for="course-credits-${idx}" class="sr-only">Credits for course ${idx}</label>
          <input type="text" inputmode="decimal" id="course-credits-${idx}" class="row-input course-credits" placeholder="e.g. 3" autocomplete="off" />
        </div>
        <div class="mobile-full lvl">
          <label for="course-level-${idx}" class="sr-only">Course level ${idx}</label>
          <select id="course-level-${idx}" class="row-input course-level">
            <option value="reg">Regular</option>
            <option value="honors">Honors</option>
            <option value="ap">AP / IB / Dual</option>
          </select>
        </div>
        <button type="button" class="row-remove" aria-label="Remove course ${idx}" title="Remove row">×</button>
      `;
      row.querySelectorAll('input,select').forEach(el => el.addEventListener('input', renderPreview));
      row.querySelectorAll('select').forEach(el => el.addEventListener('change', renderPreview));
      row.querySelector('.row-remove').addEventListener('click', () => { row.remove(); renumber(); renderPreview(); });
      rowsContainer.appendChild(row);
    }
    function renumber() {
      Array.from(rowsContainer.children).forEach((row, i) => { row.querySelector('.row-num').textContent = String(i + 1); });
    }
    function readRows() {
      return Array.from(rowsContainer.children).map(row => ({
        name: row.querySelector('.course-name').value.trim(),
        grade: row.querySelector('.course-grade').value,
        creditsRaw: row.querySelector('.course-credits').value.trim(),
        level: row.querySelector('.course-level').value,
        gradeEl: row.querySelector('.course-grade'),
        creditsEl: row.querySelector('.course-credits')
      }));
    }

    /* ============ Collect + validate ============ */
    function collect(mark) {
      const weighted = isWeighted();
      const bonus = { reg: 0, honors: parseNum(honorsEl.value), ap: parseNum(apEl.value) };
      let ok = true;
      if (weighted) {
        [['honors', honorsEl], ['ap', apEl]].forEach(([k, el]) => {
          const v = bonus[k];
          if (!Number.isFinite(v) || v < 0 || v > 2) { ok = false; if (mark) showError(el, 'Enter a bonus from 0 to 2.'); }
        });
      }
      const parsed = [];
      readRows().forEach(r => {
        if (r.grade === '' && r.creditsRaw === '') return;
        let rowOk = true;
        if (r.grade === '') { rowOk = false; if (mark) showError(r.gradeEl, 'Choose a grade.'); }
        const c = parseNum(r.creditsRaw);
        if (r.creditsRaw === '') { rowOk = false; if (mark) showError(r.creditsEl, 'Enter credits.'); }
        else if (!Number.isFinite(c)) { rowOk = false; if (mark) showError(r.creditsEl, 'Enter a valid number.'); }
        else if (c <= 0) { rowOk = false; if (mark) showError(r.creditsEl, 'Credits must be positive.'); }
        if (!rowOk) { ok = false; return; }
        const gp = gpOf(r.grade);
        const b = weighted && gp > 0 ? (bonus[r.level] || 0) : 0;
        parsed.push({ name: r.name, grade: r.grade, level: r.level, c, gp, b, used: gp + b, q: (gp + b) * c, qu: gp * c });
      });
      return { ok, parsed, weighted, bonus };
    }

    function renderPreview() {
      const res = collect(false);
      if (res.parsed.length === 0 && res.ok) {
        previewEl.textContent = 'Preview: choose a grade and enter credits for at least one course';
        return;
      }
      if (!res.ok) { previewEl.textContent = 'Preview: some entries are incomplete or invalid'; return; }
      let tc = 0, tq = 0;
      res.parsed.forEach(p => { tc += p.c; tq += res.weighted ? p.q : p.qu; });
      previewEl.innerHTML = `Preview: ${res.parsed.length} course${res.parsed.length === 1 ? '' : 's'}, ${fmtNum(tc)} credits → ${res.weighted ? 'weighted ' : ''}GPA ≈ <span style="color:#0b1220;">${fmtNum(tq / tc, 3)}</span>`;
    }

    /* ============ Settings events ============ */
    typeEl.addEventListener('change', () => {
      const w = isWeighted();
      rowsWrap.classList.toggle('weighted', w);
      bonusRow.style.display = w ? '' : 'none';
      hideResult(resultPanel);
      clearAllErrors(section);
      renderPreview();
    });
    aplusEl.addEventListener('change', () => { hideResult(resultPanel); renderPreview(); });
    [honorsEl, apEl].forEach(el => el.addEventListener('input', renderPreview));

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      const res = collect(true);
      const weighted = res.weighted;
      let ok = res.ok;

      if (ok && res.parsed.length === 0) {
        const first = rowsContainer.querySelector('.course-grade');
        showError(first || typeEl, 'Add at least one course with a grade and credits.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      let prior = null;
      const pgRaw = priorGpaEl.value.trim();
      const pcRaw = priorCreditsEl.value.trim();
      if (pgRaw !== '' || pcRaw !== '') {
        const aplus = parseFloat(aplusEl.value);
        const extra = weighted ? Math.max(res.bonus.honors || 0, res.bonus.ap || 0) : 0;
        const max = aplus + extra;
        const pg = parseNum(pgRaw);
        const pc = parseNum(pcRaw);
        let pOk = true;
        if (pgRaw === '') { showError(priorGpaEl, 'Enter your current GPA.'); pOk = false; }
        else if (!Number.isFinite(pg) || pg < 0 || pg > max) { showError(priorGpaEl, 'Enter a GPA from 0 to ' + fmtNum(max, 1) + '.'); pOk = false; }
        if (pcRaw === '') { showError(priorCreditsEl, 'Enter credits completed.'); pOk = false; }
        else if (!Number.isFinite(pc) || pc <= 0) { showError(priorCreditsEl, 'Enter credits greater than 0.'); pOk = false; }
        if (pOk) prior = { gpa: pg, credits: pc }; else ok = false;
      }

      if (!ok) { trackEvent(CALC_NAME, 'invalid_input'); return; }

      let totalCredits = 0, totalQ = 0, totalQU = 0;
      res.parsed.forEach(p => { totalCredits += p.c; totalQ += p.q; totalQU += p.qu; });
      const gpaUnw = totalQU / totalCredits;
      const gpaW = totalQ / totalCredits;
      const headline = weighted ? gpaW : gpaUnw;
      const headQ = weighted ? totalQ : totalQU;

      let cumulative = null;
      if (prior) {
        cumulative = (prior.gpa * prior.credits + headQ) / (prior.credits + totalCredits);
      }

      renderResult(res, { totalCredits, totalQ, totalQU, gpaUnw, gpaW, headline, headQ, prior, cumulative });
      trackEvent(CALC_NAME, 'calculate');
      announce(`Result: ${weighted ? 'Weighted' : 'Unweighted'} GPA is ${fmt2(headline)}`);
    }

    function renderResult(res, s) {
      const weighted = res.weighted;
      const aplus = parseFloat(aplusEl.value);
      const maxLabel = weighted ? 'weighted' : fmtNum(aplus, 1);
      const levelName = { reg: 'Regular', honors: 'Honors', ap: 'AP / IB / Dual' };
      const approx = nearestLetter(s.gpaUnw);

      const th = 'padding:.5rem;font-size:.75rem;color:#0369a1;border-bottom:1.5px solid #bae6fd;';
      const td = "padding:.4rem .5rem;font-family:'JetBrains Mono',monospace;font-size:.8125rem;border-bottom:1px solid #e2e8f0;";

      const rows = res.parsed.map((p, i) => `
        <tr>
          <td style="${td}text-align:left;">${escapeHtml(p.name || ('Course ' + (i + 1)))}</td>
          <td style="${td}text-align:center;">${p.grade}</td>
          ${weighted ? `<td style="${td}text-align:center;">${levelName[p.level]}</td>` : ''}
          <td style="${td}text-align:center;">${fmtNum(p.c)}</td>
          <td style="${td}text-align:center;">${fmtNum(weighted ? p.used : p.gp, 2)}</td>
          <td style="${td}text-align:center;font-weight:700;color:#0b1220;">${fmtNum(weighted ? p.q : p.qu, 3)}</td>
        </tr>`).join('');

      const sample = res.parsed.slice(0, 3).map(p => `${fmtNum(weighted ? p.used : p.gp, 2)} × ${fmtNum(p.c)} = ${fmtNum(weighted ? p.q : p.qu, 3)}`).join('; ') + (res.parsed.length > 3 ? '; …' : '');

      const html = `
        <div class="answer-box">
          <div class="answer-head">
            <span class="answer-heading">${weighted ? 'Weighted GPA' : 'Unweighted GPA'}</span>
            <button type="button" class="copy-btn" data-copy="${fmt2(s.headline)}" aria-label="Copy answer">Copy answer</button>
          </div>
          <div class="answer-value">${fmt2(s.headline)}<span class="gpa-big-scale" style="font-size:1rem;margin-left:0.5rem;">${weighted ? 'weighted' : '/ ' + maxLabel}</span></div>
          <p style="text-align:center;font-size:.875rem;color:#475569;margin-top:.5rem;font-family:'JetBrains Mono',monospace;">Full precision: ${fmtNum(s.headline, 6)}</p>
        </div>

        <div class="gpa-summary">
          <div class="gpa-summary-unit"><div class="gpa-summary-value">${res.parsed.length}</div><div class="gpa-summary-label">Courses</div></div>
          <div class="gpa-summary-unit"><div class="gpa-summary-value">${fmtNum(s.totalCredits)}</div><div class="gpa-summary-label">Total credits</div></div>
          <div class="gpa-summary-unit"><div class="gpa-summary-value">${fmtNum(s.headQ, 3)}</div><div class="gpa-summary-label">Quality points</div></div>
          ${weighted ? `<div class="gpa-summary-unit"><div class="gpa-summary-value">${fmt2(s.gpaUnw)}</div><div class="gpa-summary-label">Unweighted GPA</div></div>` : ''}
          ${s.cumulative !== null ? `<div class="gpa-summary-unit" style="border-color:#0ea5e9;"><div class="gpa-summary-value">${fmt2(s.cumulative)}</div><div class="gpa-summary-label">New cumulative GPA</div></div>` : ''}
        </div>

        <div style="margin-top:1.25rem;overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;background:#fff;border:1px solid #e2e8f0;">
            <thead><tr style="background:#f0f9ff;">
              <th style="${th}text-align:left;">Course</th>
              <th style="${th}text-align:center;">Grade</th>
              ${weighted ? `<th style="${th}text-align:center;">Level</th>` : ''}
              <th style="${th}text-align:center;">Credits</th>
              <th style="${th}text-align:center;">${weighted ? 'Points (with bonus)' : 'Grade points'}</th>
              <th style="${th}text-align:center;">Points × credits</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>

        <div class="steps-block" style="margin-top:1.5rem;">
          <details open>
            <summary>Show / Hide step-by-step working</summary>
            <div class="formula-label" style="margin-bottom:.5rem;margin-top:0.75rem;">Calculation Breakdown</div>
            <ol>
              <li>Convert each letter grade to grade points${weighted ? ' and add the Honors/AP bonus to passing grades' : ''}.</li>
              <li>Multiply by credits: ${sample}.</li>
              <li>Add the results: \\( \\text{quality points} = \\mathbf{${fmtNum(s.headQ, 3)}} \\).</li>
              <li>Add the credits: <strong>${fmtNum(s.totalCredits)}</strong>.</li>
              <li>Divide: \\( \\dfrac{${fmtNum(s.headQ, 3)}}{${fmtNum(s.totalCredits)}} = \\mathbf{${fmt2(s.headline)}} \\).</li>
              ${s.cumulative !== null ? `<li>Cumulative: \\( \\dfrac{${fmtNum(s.prior.gpa, 3)} \\times ${fmtNum(s.prior.credits)} + ${fmtNum(s.headQ, 3)}}{${fmtNum(s.prior.credits)} + ${fmtNum(s.totalCredits)}} = \\mathbf{${fmt2(s.cumulative)}} \\).</li>` : ''}
            </ol>
          </details>
        </div>

        <div class="gpa-context">
          <p>🔹 Your unweighted GPA of <strong>${fmt2(s.gpaUnw)}</strong> is roughly a <strong>${approx}</strong> average.</p>
          ${weighted ? '<p>🔹 Weighted GPA can go above 4.0. Many colleges also look at your unweighted GPA.</p>' : ''}
          <p>🔹 Courses with more credits move your GPA the most. Check the table to see which ones count most.</p>
          <p>🔹 This is an estimate. Schools differ on plus/minus grades, A+, weighting and repeated courses, so confirm with your transcript.</p>
        </div>
      `;
      showResult(resultPanel, html);
    }

    /* ============ Wiring ============ */
    addRowBtn.addEventListener('click', () => { addRow(); renderPreview(); });
    calcBtn.addEventListener('click', calculate);

    // Explicit fallback for Enter key across all inputs (since this page has many grid inputs)
    section.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return;
      const t = e.target;
      if (t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'SUMMARY') return;
      e.preventDefault();
      calcBtn.click();
    });

    resetBtn.addEventListener('click', () => {
      rowsContainer.innerHTML = '';
      rowCounter = 0;
      for (let i = 0; i < 5; i++) addRow();
      typeEl.value = 'unweighted';
      aplusEl.value = '4.0';
      honorsEl.value = '0.5';
      apEl.value = '1.0';
      priorGpaEl.value = '';
      priorCreditsEl.value = '';
      rowsWrap.classList.remove('weighted');
      bonusRow.style.display = 'none';
      previewEl.textContent = 'Preview: choose a grade and enter credits for at least one course';
      clearAllErrors(section);
      hideResult(resultPanel);
      if (answerLive) answerLive.textContent = '';
      trackEvent(CALC_NAME, 'reset');
    });


    // Init with 5 empty rows
    for (let i = 0; i < 5; i++) addRow();
  })();
  
