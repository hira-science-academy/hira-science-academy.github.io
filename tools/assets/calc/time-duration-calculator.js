/* time-duration-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'time-duration-calculator';

    const startDateEl = document.getElementById('start-date');
    const startTimeEl = document.getElementById('start-time');
    const endDateEl   = document.getElementById('end-date');
    const endTimeEl   = document.getElementById('end-time');
    const presetBtns  = document.querySelectorAll('.quick-presets button');
    const previewEl   = document.getElementById('live-preview');
    const calcBtn     = document.getElementById('calc-btn');
    const resetBtn    = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section     = document.querySelector('section[aria-label="Time duration calculator inputs"]');

    const modeBtns    = document.querySelectorAll('.mode-toggle button');
    const panelDates  = document.getElementById('panel-dates');
    const panelTimes  = document.getElementById('panel-times');
    const tStartEl    = document.getElementById('t-start');
    const tEndEl      = document.getElementById('t-end');

    let mode = 'dates';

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
    function escapeHtml(s) {
      return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
    }

    /* ============ Date helpers ============ */
    function pad2(n) { return String(n).padStart(2, '0'); }

    function toLocalDateString(d) {
      return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    }
    function toLocalTimeString(d) {
      return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }

    function isLeapYear(y) {
      return (y % 4 === 0 && y % 100 !== 0) || (y % 400 === 0);
    }

    function daysInMonth(year, month /* 0-indexed */) {
      const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      return days[month];
    }

    /* Read one of the input pairs and construct a Date */
    function readStart() {
      const dateStr = startDateEl.value;
      const timeStr = startTimeEl.value || '00:00';
      if (!dateStr) return null;
      const [y, m, d] = dateStr.split('-').map(Number);
      const [hh, mm] = timeStr.split(':').map(Number);
      const dt = new Date(y, m - 1, d, hh, mm, 0, 0);
      if (isNaN(dt.getTime())) return null;
      // Verify components match (guards against invalid dates like 2024-02-30)
      if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
      return dt;
    }

    function readEnd() {
      const dateStr = endDateEl.value;
      const timeStr = endTimeEl.value || '00:00';
      if (!dateStr) return null;
      const [y, m, d] = dateStr.split('-').map(Number);
      const [hh, mm] = timeStr.split(':').map(Number);
      const dt = new Date(y, m - 1, d, hh, mm, 0, 0);
      if (isNaN(dt.getTime())) return null;
      if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
      return dt;
    }

    /* ============ Calendar-accurate duration ============ */
    // Returns { years, months, days, hours, minutes, seconds }
    function computeCalendarDuration(start, end) {
      if (end.getTime() < start.getTime()) return null;

      let years = 0, months = 0, days = 0;

      // Advance years from start until next year would exceed end
      let cursor = new Date(start.getTime());
      while (true) {
        const next = new Date(cursor.getTime());
        next.setFullYear(next.getFullYear() + 1);
        if (next.getTime() > end.getTime()) break;
        cursor = next;
        years++;
      }

      // Advance months
      while (true) {
        const next = new Date(cursor.getTime());
        next.setMonth(next.getMonth() + 1);
        // Roll-back if the day overflows (e.g. Jan 31 + 1 month = Mar 3 on some engines)
        if (next.getDate() !== cursor.getDate()) {
          next.setDate(0); // last day of previous month
        }
        if (next.getTime() > end.getTime()) break;
        cursor = next;
        months++;
      }

      // Advance days
      while (true) {
        const next = new Date(cursor.getTime());
        next.setDate(next.getDate() + 1);
        if (next.getTime() > end.getTime()) break;
        cursor = next;
        days++;
      }

      // Remainder in hours, minutes, seconds
      let remMs = end.getTime() - cursor.getTime();
      const hours   = Math.floor(remMs / 3600000); remMs -= hours * 3600000;
      const minutes = Math.floor(remMs / 60000);   remMs -= minutes * 60000;
      const seconds = Math.floor(remMs / 1000);

      return { years, months, days, hours, minutes, seconds };
    }

    /* ============ Preview ============ */
    function renderPreview() {
      if (mode === 'times') { renderTimesPreview(); return; }
      const s = readStart();
      const e = readEnd();
      if (!startDateEl.value || !endDateEl.value) {
        previewEl.innerHTML = 'Preview: enter start and end date-time';
        return;
      }
      if (!s) { previewEl.innerHTML = 'Preview: start date is invalid'; return; }
      if (!e) { previewEl.innerHTML = 'Preview: end date is invalid'; return; }
      if (e.getTime() < s.getTime()) {
        previewEl.innerHTML = 'Preview: end is before start — check the dates';
        return;
      }
      const diffMs = e.getTime() - s.getTime();
      const diffDays = diffMs / 86400000;
      if (diffDays < 1) {
        previewEl.innerHTML = `Preview: <span style="color:#0b1220;">${hoursMinutes(Math.round(diffMs / 60000))}</span>`;
        return;
      }
      previewEl.innerHTML = `Preview: duration ≈ <span style="color:#0b1220;">${fmtNum(Math.round(diffDays * 1000) / 1000, 3)} days</span> (${Math.round(diffMs / 1000).toLocaleString()} seconds)`;
    }

    [startDateEl, startTimeEl, endDateEl, endTimeEl, tStartEl, tEndEl].forEach(el => {
      el.addEventListener('input', renderPreview);
      el.addEventListener('change', renderPreview);
    });

    /* ============ Times only ============ */
    function toMinutes(value) {
      const p = /^(\d{2}):(\d{2})/.exec(value);
      return p ? Number(p[1]) * 60 + Number(p[2]) : NaN;
    }
    function elapsedMinutes(from, to) { return (to - from + 1440) % 1440; }
    function clock12(min) {
      const h = Math.floor(min / 60);
      return `${h % 12 || 12}:${pad2(min % 60)} ${h < 12 ? 'AM' : 'PM'}`;
    }
    function hoursMinutes(min) {
      const h = Math.floor(min / 60), m = min % 60;
      if (!h) return `${m} min`;
      return m ? `${h} h ${m} min` : `${h} h`;
    }

    function renderTimesPreview() {
      const from = toMinutes(tStartEl.value), to = toMinutes(tEndEl.value);
      if (Number.isNaN(from) || Number.isNaN(to)) { previewEl.innerHTML = 'Preview: enter a start time and an end time'; return; }
      previewEl.innerHTML = `Preview: <span style="color:#0b1220;">${hoursMinutes(elapsedMinutes(from, to))}</span>${to < from ? ' (ends next day)' : ''}`;
    }

    function calculateTimes() {
      const from = toMinutes(tStartEl.value), to = toMinutes(tEndEl.value);
      if (Number.isNaN(from)) { showError(tStartEl, 'Enter a start time.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (Number.isNaN(to)) { showError(tEndEl, 'Enter an end time.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const nextDay = to < from;
      const total = elapsedMinutes(from, to);
      const hours = Math.floor(total / 60), minutes = total % 60;
      const decimal = fmtNum(total / 60, 4);
      const tile = (value, label) => `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${value}</div><div class="cgpa-summary-label">${label}</div></div>`;

      const html = `
        <div class="result-label">Time elapsed</div>
        <div class="cgpa-big-value">${hoursMinutes(total)}</div>
        <p style="text-align:center;font-size:0.875rem;color:#475569;margin-top:0.5rem;">${clock12(from)} to ${clock12(to)}${nextDay ? ' the next day' : ''}</p>

        <div class="cgpa-summary">
          ${tile(decimal, 'Decimal hours')}${tile(total.toLocaleString('en-US'), 'Total minutes')}${tile((total * 60).toLocaleString('en-US'), 'Total seconds')}
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Start: ${clock12(from)} is ${from} minutes after midnight.</li>
            <li>End: ${clock12(to)} is ${to} minutes after midnight${nextDay ? `. It is the next day, so add 1,440: ${to} + 1440 = ${to + 1440}` : ''}.</li>
            <li>Subtract: ${nextDay ? to + 1440 : to} − ${from} = <strong>${total} minutes</strong>.</li>
            <li>Divide by 60: ${total} ÷ 60 = ${hours} hours, remainder ${minutes} minutes.</li>
            <li>In decimal hours: ${total} ÷ 60 ${total % 3 === 0 ? '=' : '≈'} <strong>${decimal}</strong>.</li>
          </ol>
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    function setMode(next) {
      mode = next;
      modeBtns.forEach(b => {
        const on = b.dataset.mode === mode;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      panelDates.classList.toggle('hidden', mode !== 'dates');
      panelTimes.classList.toggle('hidden', mode !== 'times');
      clearAllErrors(section);
      hideResult(resultPanel);
      renderPreview();
    }
    modeBtns.forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));

    /* ============ Quick presets ============ */
    presetBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const now = new Date();
        let start = new Date(now.getTime());
        let end = new Date(now.getTime());
        const preset = btn.dataset.preset;
        if (preset === 'today') {
          start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0);
        } else if (preset === 'week') {
          start = new Date(now.getTime() - 7 * 86400000);
          end = new Date(now.getTime());
        } else if (preset === 'month') {
          start = new Date(now.getTime() - 30 * 86400000);
          end = new Date(now.getTime());
        } else if (preset === 'year') {
          start = new Date(now.getTime() - 365 * 86400000);
          end = new Date(now.getTime());
        }
        startDateEl.value = toLocalDateString(start);
        startTimeEl.value = toLocalTimeString(start);
        endDateEl.value   = toLocalDateString(end);
        endTimeEl.value   = toLocalTimeString(end);
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      if (mode === 'times') { calculateTimes(); return; }

      if (!startDateEl.value) { showError(startDateEl, 'Enter a start date.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!endDateEl.value)   { showError(endDateEl,   'Enter an end date.');   trackEvent(CALC_NAME, 'invalid_input'); return; }

      const s = readStart();
      const e = readEnd();

      if (!s) { showError(startDateEl, 'Enter a valid start date.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!e) { showError(endDateEl,   'Enter a valid end date.');   trackEvent(CALC_NAME, 'invalid_input'); return; }

      if (e.getTime() < s.getTime()) {
        showError(endDateEl, 'End date must be after the start date.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const diffMs = e.getTime() - s.getTime();
      const dur = computeCalendarDuration(s, e);
      if (!dur) {
        showError(endDateEl, 'Could not compute duration. Check the dates.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const totalSeconds = diffMs / 1000;
      const totalMinutes = totalSeconds / 60;
      const totalHours   = totalMinutes / 60;
      const totalDays    = totalHours / 24;
      const totalWeeks   = totalDays / 7;
      const totalYears   = totalDays / 365.25;

      const sY = s.getFullYear(), sM = s.getMonth() + 1, sD = s.getDate();
      const sH = s.getHours(), sMin = s.getMinutes();
      const eY = e.getFullYear(), eM = e.getMonth() + 1, eD = e.getDate();
      const eH = e.getHours(), eMin = e.getMinutes();

      const startStr = `${sY}-${pad2(sM)}-${pad2(sD)} ${pad2(sH)}:${pad2(sMin)}`;
      const endStr   = `${eY}-${pad2(eM)}-${pad2(eD)} ${pad2(eH)}:${pad2(eMin)}`;

      // Human-readable big value
      const bigValueParts = [];
      if (dur.years)   bigValueParts.push(dur.years + ' y');
      if (dur.months)  bigValueParts.push(dur.months + ' m');
      if (dur.days)    bigValueParts.push(dur.days + ' d');
      if (dur.hours && !dur.years && !dur.months) bigValueParts.push(dur.hours + ' h');
      if (dur.minutes && !dur.years && !dur.months && !dur.days) bigValueParts.push(dur.minutes + ' min');
      if (bigValueParts.length === 0) bigValueParts.push('0 min');

      const bigValue = bigValueParts.join(' ');

      // Context classification
      let ctxClass = 'status-ok';
      let ctxLabel = 'Duration computed';
      if (totalDays === 0) { ctxClass = 'status-ok'; ctxLabel = 'Same-day duration'; }
      else if (totalDays < 1) { ctxClass = 'status-ok'; ctxLabel = 'Sub-day duration'; }
      else if (totalDays < 31) { ctxClass = 'status-ok'; ctxLabel = 'Multi-day duration'; }
      else if (totalDays < 366) { ctxClass = 'status-warn'; ctxLabel = 'Months-scale duration'; }
      else { ctxClass = 'status-warn'; ctxLabel = 'Years-scale duration'; }

      // Cross-month note
      const crossedMonthBoundary = (s.getFullYear() !== e.getFullYear()) || (s.getMonth() !== e.getMonth());

      // Leap-year involvement
      const spanIncludes29Feb = (() => {
        for (let y = s.getFullYear(); y <= e.getFullYear(); y++) {
          if (!isLeapYear(y)) continue;
          const feb29 = new Date(y, 1, 29, 0, 0, 0, 0);
          if (feb29.getTime() >= s.getTime() && feb29.getTime() <= e.getTime()) return true;
        }
        return false;
      })();

      // Build breakdown rows
      const breakdownRows = [
        { label: 'Years',   value: dur.years },
        { label: 'Months',  value: dur.months },
        { label: 'Days',    value: dur.days },
        { label: 'Hours',   value: dur.hours },
        { label: 'Minutes', value: dur.minutes },
        { label: 'Seconds', value: dur.seconds }
      ];
      let breakdownHtml = '';
      breakdownRows.forEach(r => {
        breakdownHtml += `<tr><td>${r.label}</td><td class="num">${r.value}</td></tr>`;
      });

      // Totals table
      const totalRows = [
        { label: 'Total years (365.25 days avg)', value: totalYears },
        { label: 'Total weeks',   value: totalWeeks },
        { label: 'Total days',    value: totalDays },
        { label: 'Total hours',   value: totalHours },
        { label: 'Total minutes', value: totalMinutes },
        { label: 'Total seconds', value: totalSeconds },
        { label: 'Total milliseconds', value: diffMs }
      ];
      let totalHtml = '';
      totalRows.forEach(r => {
        totalHtml += `<tr><td>${r.label}</td><td class="num">${Number.isInteger(r.value) ? r.value.toLocaleString() : fmtNum(Math.round(r.value * 1e6) / 1e6, 6)}</td></tr>`;
      });

      // Summary tiles
      const tile1 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${dur.years}y ${dur.months}m</div><div class="cgpa-summary-label">Calendar</div></div>`;
      const tile2 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${Math.round(totalDays * 1000) / 1000}</div><div class="cgpa-summary-label">Total days</div></div>`;
      const tile3 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${Math.round(totalHours * 100) / 100}</div><div class="cgpa-summary-label">Total hours</div></div>`;
      const tile4 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${Math.round(totalSeconds).toLocaleString()}</div><div class="cgpa-summary-label">Total seconds</div></div>`;

      let ctx = [];
      ctx.push(`🔹 Start: <strong>${escapeHtml(startStr)}</strong> → End: <strong>${escapeHtml(endStr)}</strong>.`);
      ctx.push(`🔹 Duration: <strong>${dur.years} y · ${dur.months} m · ${dur.days} d · ${dur.hours} h · ${dur.minutes} min · ${dur.seconds} s</strong>.`);
      ctx.push(`🔹 Total in days: <strong>${fmtNum(Math.round(totalDays * 1e6) / 1e6, 6)}</strong>; in hours: <strong>${fmtNum(Math.round(totalHours * 1e6) / 1e6, 6)}</strong>; in seconds: <strong>${Math.round(totalSeconds).toLocaleString()}</strong>.`);
      if (crossedMonthBoundary) {
        ctx.push(`🔹 This span crosses a month boundary, so the day count uses calendar borrow arithmetic (month lengths vary from 28 to 31 days).`);
      }
      if (spanIncludes29Feb) {
        ctx.push(`🔹 The span includes 29 February (a leap-year day), correctly accounted for. Without leap-year logic, the day count would be off by one.`);
      }
      if (dur.years === 0 && dur.months === 0 && dur.days === 0) {
        ctx.push(`🔹 Same-day duration. Total elapsed is under 24 hours.`);
      }
      ctx.push(`🔹 Duration is a forward-elapsed time — the count does not include the end instant itself.`);

      const html = `
        <div class="result-label">Duration</div>
        <div class="cgpa-big-value">${escapeHtml(bigValue)}</div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">${dur.years} y ${dur.months} m ${dur.days} d ${dur.hours} h ${dur.minutes} min ${dur.seconds} s</p>
        <div style="text-align:center;">
          <span class="status-badge ${ctxClass}">✓ ${escapeHtml(ctxLabel)}</span>
        </div>

        <div class="cgpa-summary">
          ${tile1}${tile2}${tile3}${tile4}
        </div>

        <div class="bd-table-wrap" style="margin-top:1rem;">
          <div class="formula-label" style="margin-bottom:0.5rem;">Calendar breakdown</div>
          <table class="bd-table">
            <thead>
              <tr><th>Unit</th><th style="text-align:right;">Value</th></tr>
            </thead>
            <tbody>
              ${breakdownHtml}
            </tbody>
          </table>
        </div>

        <div class="bd-table-wrap" style="margin-top:1rem;">
          <div class="formula-label" style="margin-bottom:0.5rem;">Total in each unit</div>
          <table class="bd-table">
            <thead>
              <tr><th>Unit</th><th style="text-align:right;">Total</th></tr>
            </thead>
            <tbody>
              ${totalHtml}
            </tbody>
          </table>
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Parse start as <strong>${escapeHtml(startStr)}</strong> and end as <strong>${escapeHtml(endStr)}</strong> (local time).</li>
            <li>Compute the raw elapsed time: <strong>${Math.round(totalSeconds).toLocaleString()} seconds</strong>.</li>
            <li>Break into calendar units by advancing year-by-year, then month-by-month, then day-by-day from the start date until the next step would exceed the end.</li>
            <li>Remainder in hours, minutes, seconds.</li>
            <li>Report both the calendar breakdown and the totals in every common unit.</li>
          </ol>
        </div>

        <div class="cgpa-context">
          ${ctx.map(l => `<p>${l}</p>`).join('')}
        </div>
      `;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    /* ============ Reset ============ */
    resetBtn.addEventListener('click', () => {
      startDateEl.value = '';
      startTimeEl.value = '00:00';
      endDateEl.value = '';
      endTimeEl.value = '00:00';
      tStartEl.value = '';
      tEndEl.value = '';
      renderPreview();
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

    /* ============ Init ============ */
    // Seed with a sensible default: start = today at 09:00, end = today at 17:00
    (function seed() {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      startDateEl.value = toLocalDateString(today);
      startTimeEl.value = '09:00';
      endDateEl.value   = toLocalDateString(today);
      endTimeEl.value   = '17:00';
      renderPreview();
    })();

  })();
