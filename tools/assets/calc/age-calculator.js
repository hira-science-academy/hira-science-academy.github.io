'use strict';

/* age-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/age-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, parseNum, showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'chronological-age-calculator';
    const dobEl = document.getElementById('dob');
    const asofEl = document.getElementById('asof');
    const calcBtn = document.getElementById('calc-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section = document.getElementById('calc-section');
    const answerLive = document.getElementById('answer-live');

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

    function todayStr() {
      const t = new Date();
      return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    }
    asofEl.value = todayStr();

    function parseDate(str) {
      const [y, m, d] = str.split('-').map(Number);
      const dt = new Date(Date.UTC(2000, m - 1, d));
      dt.setUTCFullYear(y);                       // Date.UTC treats years 0-99 as 1900-1999
      return dt;
    }
    function daysInMonth(year, month) {
      return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    }
    function fmtDate(d, withWeekday) {
      const opts = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' };
      if (withWeekday) opts.weekday = 'long';
      return d.toLocaleDateString('en-US', opts);
    }
    function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

    function diffYMD(from, to) {
      const y1 = from.getUTCFullYear(), m1 = from.getUTCMonth(), d1 = from.getUTCDate();
      const y2 = to.getUTCFullYear(), m2 = to.getUTCMonth(), d2 = to.getUTCDate();
      // Whole months first (the day of the month is clamped, so 31 Jan + 1 month = 28/29 Feb), then the leftover days.
      const addMonths = (n) => {
        const t = y1 * 12 + m1 + n, yy = Math.floor(t / 12), mm = t % 12;
        const d = new Date(Date.UTC(2000, mm, Math.min(d1, daysInMonth(yy, mm))));
        d.setUTCFullYear(yy);
        return d;
      };
      let total = (y2 - y1) * 12 + (m2 - m1);
      if (addMonths(total) > to) total--;
      const anniv = addMonths(total);
      return { years: Math.floor(total / 12), months: total % 12, days: Math.round((to - anniv) / 86400000) };
    }

    function calculate() {
      clearAllErrors(section);
      const dobStr = dobEl.value;
      const asofStr = asofEl.value;

      if (!dobStr) { showError(dobEl, 'Please enter the date of birth.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!asofStr) { showError(asofEl, 'Please enter the testing date.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const dob = parseDate(dobStr);
      const asof = parseDate(asofStr);

      if (dob > asof) {
        showError(dobEl, 'Date of birth must be on or before the testing date.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const ymd = diffYMD(dob, asof);
      const msPerDay = 86400000;
      const totalDays = Math.round((asof - dob) / msPerDay);
      const totalWeeks = Math.floor(totalDays / 7);
      const totalMonths = ymd.years * 12 + ymd.months;
      const totalHours = totalDays * 24;

      const nextBday = new Date(Date.UTC(asof.getUTCFullYear(), dob.getUTCMonth(), dob.getUTCDate()));
      if (nextBday < asof) nextBday.setUTCFullYear(asof.getUTCFullYear() + 1);
      const daysToNext = Math.round((nextBday - asof) / msPerDay);
      const nextLine = daysToNext === 0
        ? `<strong>Next birthday:</strong> today. Happy birthday!`
        : `<strong>Next birthday:</strong> ${fmtDate(nextBday, true)} <strong>(${plural(daysToNext, 'day')} from the testing date)</strong>`;

      const answerPlain = `${ymd.years};${ymd.months};${ymd.days}`;
      const answerLong = `${ymd.years} years, ${ymd.months} months, ${ymd.days} days`;

      resultPanel.innerHTML = `
        <div class="answer-box">
          <div class="answer-head">
            <span class="answer-heading">Chronological Age (Y;M;D)</span>
            <button type="button" class="copy-btn" data-copy="${answerPlain}" aria-label="Copy age in Y;M;D format">Copy Y;M;D</button>
          </div>
          <div class="answer-value">
            <span style="font-family:'Montserrat',sans-serif;letter-spacing:-0.02em;">
              ${ymd.years}<span style="color:#0284c7;">;</span>${String(ymd.months).padStart(2,'0')}<span style="color:#0284c7;">;</span>${String(ymd.days).padStart(2,'0')}
            </span>
          </div>
          <p class="text-center text-sm text-slate-600 mt-2" style="margin-top:.5rem;">
            ${answerLong}
          </p>
        </div>

        <div class="age-display">
          <div class="age-unit"><div class="age-unit-value">${totalMonths.toLocaleString('en-US')}</div><div class="age-unit-label">Total months</div></div>
          <div class="age-unit"><div class="age-unit-value">${totalWeeks.toLocaleString('en-US')}</div><div class="age-unit-label">Total weeks</div></div>
          <div class="age-unit"><div class="age-unit-value">${totalDays.toLocaleString('en-US')}</div><div class="age-unit-label">Total days</div></div>
          <div class="age-unit"><div class="age-unit-value">${totalHours.toLocaleString('en-US')}</div><div class="age-unit-label">Total hours</div></div>
        </div>

        <div class="steps-block mt-6">
          <details open>
            <summary>Show / Hide step-by-step working</summary>
            <div class="formula-label" style="margin:0.5rem 0;">Calculation Breakdown</div>
            <ol class="mt-2 space-y-2 text-[0.95rem]">
              <li>Date of birth: <strong>${fmtDate(dob, true)}</strong>.</li>
              <li>Testing / assessment date: <strong>${fmtDate(asof, true)}</strong>.</li>
              <li>Years: from ${dob.getUTCFullYear()} to ${asof.getUTCFullYear()} gives ${ymd.years} full years.</li>
              <li>Months: ${ymd.months} month(s) after the last full year.</li>
              <li>Days: ${ymd.days} day(s) after the last full month.</li>
              <li>Total days: ${totalDays.toLocaleString('en-US')} days.</li>
            </ol>
          </details>
        </div>

        <div class="age-summary">
          <p>📅 ${nextLine}</p>
          <p>🎂 <strong>Date of birth:</strong> ${fmtDate(dob, true)}</p>
          <p>📆 <strong>Testing date:</strong> ${fmtDate(asof, true)}</p>
        </div>
      `;
      showResult(resultPanel, resultPanel.innerHTML);
      trackEvent(CALC_NAME, 'calculate');
      announce(`Chronological age: ${answerLong}`);
    }

    calcBtn.addEventListener('click', calculate);

    section.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return;
      const t = e.target;
      if (t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'SUMMARY') return;
      e.preventDefault();
      calcBtn.click();
    });

    resetBtn.addEventListener('click', () => {
      dobEl.value = '';
      asofEl.value = todayStr();
      clearAllErrors(section);
      hideResult(resultPanel);
      if (answerLive) answerLive.textContent = '';
      trackEvent(CALC_NAME, 'reset');
    });

  })();
  
