'use strict';

/* attendance-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/attendance-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'attendance-calculator';

    /* Current mode refs */
    const attendedEl   = document.getElementById('attended');
    const totalEl      = document.getElementById('total');
    const targetChkEl  = document.getElementById('target-check');
    const remainingEl  = document.getElementById('remaining');

    /* Plan mode refs */
    const pAttendedEl  = document.getElementById('p-attended');
    const pTotalEl     = document.getElementById('p-total');
    const pTargetEl    = document.getElementById('p-target');
    const pRemainingEl = document.getElementById('p-remaining');

    const previewEl    = document.getElementById('live-preview');
    const calcBtn      = document.getElementById('calc-btn');
    const resetBtn     = document.getElementById('reset-btn');
    const resultPanel  = document.getElementById('result-panel');
    const section      = document.querySelector('section[aria-label="Attendance calculator inputs"]');
    const modeBtns     = document.querySelectorAll('.mode-toggle button');
    const panelCurrent = document.getElementById('panel-current');
    const panelPlan    = document.getElementById('panel-plan');

    attachCopyButton(resultPanel, CALC_NAME);

    let mode = 'current';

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

    function attendanceClass(pct, target) {
      // Returns {cls, arrow, label} for a status badge
      const t = (target && Number.isFinite(target)) ? target : 75;
      if (pct >= t + 10) return { cls: 'status-ok', arrow: '✓', label: 'Comfortably above target' };
      if (pct >= t + 3)  return { cls: 'status-ok', arrow: '✓', label: 'Above target' };
      if (pct >= t)      return { cls: 'status-warn', arrow: '◆', label: 'Just above target' };
      if (pct >= t - 5)  return { cls: 'status-warn', arrow: '◆', label: 'Below target — recoverable' };
      if (pct >= 40)     return { cls: 'status-alert', arrow: '⚠', label: 'Below target — serious' };
      return { cls: 'status-alert', arrow: '⚠', label: 'Critical — at risk of exam ineligibility' };
    }

    function ringColor(pct, target) {
      const t = (target && Number.isFinite(target)) ? target : 75;
      if (pct >= t + 5) return '#22c55e';
      if (pct >= t)     return '#0ea5e9';
      if (pct >= t - 10) return '#f59e0b';
      return '#ef4444';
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
        panelCurrent.classList.toggle('hidden', mode !== 'current');
        panelPlan.classList.toggle('hidden', mode !== 'plan');
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Preview ============ */
    function renderPreview() {
      if (mode === 'current') {
        const aRaw = attendedEl.value.trim();
        const tRaw = totalEl.value.trim();
        if (aRaw === '' && tRaw === '') { previewEl.innerHTML = 'Preview: enter your attendance record'; return; }
        const a = parseNum(aRaw);
        const t = parseNum(tRaw);
        if (!Number.isFinite(a) || !Number.isFinite(t)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (t <= 0) { previewEl.innerHTML = 'Preview: total classes must be greater than 0'; return; }
        if (a < 0) { previewEl.innerHTML = 'Preview: attended classes cannot be negative'; return; }
        if (a > t) { previewEl.innerHTML = 'Preview: attended cannot exceed total'; return; }
        const pct = (a / t) * 100;
        const targetRaw = targetChkEl.value.trim();
        let tgt = null;
        if (targetRaw !== '') {
          const tv = parseNum(targetRaw);
          if (Number.isFinite(tv) && tv > 0 && tv < 100) tgt = tv;
        }
        const cmp = tgt === null ? '' : (pct >= tgt ? ' ✓' : ' ✗');
        previewEl.innerHTML = `Preview: attendance ≈ <span style="color:#0b1220;">${fmtNum(round2(pct), 2)}%</span>${cmp}`;
      } else {
        const aRaw = pAttendedEl.value.trim();
        const tRaw = pTotalEl.value.trim();
        const tgRaw = pTargetEl.value.trim();
        const rmRaw = pRemainingEl.value.trim();
        const filled = [aRaw, tRaw, tgRaw, rmRaw].filter(s => s !== '').length;
        if (filled === 0) { previewEl.innerHTML = 'Preview: enter your current record and target'; return; }
        if (filled < 4) { previewEl.innerHTML = `Preview: ${filled}/4 fields filled`; return; }
        const a = parseNum(aRaw);
        const t = parseNum(tRaw);
        const tg = parseNum(tgRaw);
        const rm = parseNum(rmRaw);
        if (![a, t, tg, rm].every(Number.isFinite)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (t <= 0) { previewEl.innerHTML = 'Preview: total classes must be greater than 0'; return; }
        if (a < 0 || a > t) { previewEl.innerHTML = 'Preview: check attended vs total'; return; }
        if (tg <= 0 || tg >= 100) { previewEl.innerHTML = 'Preview: target must be between 0 and 100'; return; }
        if (rm < 0) { previewEl.innerHTML = 'Preview: remaining classes cannot be negative'; return; }
        const current = (a / t) * 100;
        if (current >= tg) {
          const skips = Math.max(0, Math.floor((a / (tg / 100)) - t + 1e-9));
          previewEl.innerHTML = `Preview: at target (${fmtNum(round2(current), 2)}%) — can skip up to <span style="color:#0b1220;">${skips}</span> more`;
        } else {
          const needed = Math.ceil(((tg / 100) * t - a) / (1 - tg / 100) - 1e-9);
          if (needed > rm) {
            const ceiling = ((a + rm) / (t + rm)) * 100;
            previewEl.innerHTML = `Preview: target not reachable — ceiling <span style="color:#b91c1c;">${fmtNum(round2(ceiling), 2)}%</span>`;
          } else {
            previewEl.innerHTML = `Preview: attend <span style="color:#0b1220;">${needed}</span> of the next ${rm} classes without missing`;
          }
        }
      }
    }

    [attendedEl, totalEl, targetChkEl, remainingEl,
     pAttendedEl, pTotalEl, pTargetEl, pRemainingEl].forEach(el => {
      el.addEventListener('input', renderPreview);
    });

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      if (mode === 'current') calcCurrent();
      else calcPlan();
    }

    /* ============ Current mode ============ */
    function calcCurrent() {
      const aRaw = attendedEl.value.trim();
      const tRaw = totalEl.value.trim();

      if (aRaw === '') { showError(attendedEl, 'Enter the classes you attended.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (tRaw === '') { showError(totalEl, 'Enter the total classes held.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const a = parseNum(aRaw);
      const t = parseNum(tRaw);

      if (!Number.isFinite(a)) { showError(attendedEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(t)) { showError(totalEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (a < 0) { showError(attendedEl, 'Attended classes cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (t <= 0) { showError(totalEl, 'Total classes must be greater than 0.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (a > t) { showError(attendedEl, 'Attended classes cannot exceed total classes.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      // Optional target
      let target = null;
      const tgRaw = targetChkEl.value.trim();
      if (tgRaw !== '') {
        const tv = parseNum(tgRaw);
        if (!Number.isFinite(tv)) { showError(targetChkEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (tv <= 0 || tv >= 100) { showError(targetChkEl, 'Target must be between 0 and 100.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        target = tv;
      }

      // Optional remaining
      let remaining = null;
      const rmRaw = remainingEl.value.trim();
      if (rmRaw !== '') {
        const rv = parseNum(rmRaw);
        if (!Number.isFinite(rv)) { showError(remainingEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        if (rv < 0) { showError(remainingEl, 'Remaining classes cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        remaining = rv;
      }

      const pct = (a / t) * 100;
      const pctR = round2(pct);
      const missed = t - a;

      // If target given, compute skips and needed
      let skipsAllowed = null;
      let neededToReach = 0;
      let reachable = true;
      let ceiling = pct;

      if (target !== null) {
        const tg = target / 100;
        if (pct >= target) {
          skipsAllowed = Math.floor(a / tg - t + 1e-9);
          if (skipsAllowed < 0) skipsAllowed = 0;
        } else {
          neededToReach = Math.ceil((tg * t - a) / (1 - tg) - 1e-9);
          if (remaining !== null && neededToReach > remaining) {
            reachable = false;
            ceiling = ((a + remaining) / (t + remaining)) * 100;
          }
        }
      }

      const badge = attendanceClass(pct, target || 75);
      const color = ringColor(pct, target || 75);

      // SVG ring: circumference = 2*pi*r. r=44, so C ≈ 276.46
      const R = 44, C = 2 * Math.PI * R;
      const dashOffset = C * (1 - Math.min(pct, 100) / 100);

      // Summary tiles
      let tile1 = `<div class="att-tile"><div class="tile-num">${fmtNum(a, 2)}</div><div class="tile-label">Attended</div></div>`;
      let tile2 = `<div class="att-tile"><div class="tile-num">${fmtNum(t, 2)}</div><div class="tile-label">Total held</div></div>`;
      let tile3 = `<div class="att-tile"><div class="tile-num">${fmtNum(missed, 2)}</div><div class="tile-label">Missed</div></div>`;
      let tile4;
      if (target !== null) {
        if (pct >= target) {
          tile4 = `<div class="att-tile tile-green"><div class="tile-num">${skipsAllowed}</div><div class="tile-label">Can still skip</div></div>`;
        } else if (reachable) {
          tile4 = `<div class="att-tile tile-amber"><div class="tile-num">${neededToReach}</div><div class="tile-label">Classes needed</div></div>`;
        } else {
          tile4 = `<div class="att-tile tile-red"><div class="tile-num">${fmtNum(round2(ceiling), 1)}%</div><div class="tile-label">Best possible</div></div>`;
        }
      } else {
        tile4 = `<div class="att-tile"><div class="tile-num">${fmtNum(pctR, 2)}%</div><div class="tile-label">Attendance</div></div>`;
      }

      // Context lines
      let ctx = [];
      ctx.push(`🔹 Attendance: <strong>${fmtNum(pctR, 2)}%</strong> (${fmtNum(a, 2)} attended / ${fmtNum(t, 2)} total).`);
      ctx.push(`🔹 Missed classes so far: <strong>${fmtNum(missed, 2)}</strong>.`);

      if (target !== null) {
        if (pct >= target) {
          ctx.push(`🟢 Above your target of <strong>${fmtNum(target, 2)}%</strong>.`);
          if (skipsAllowed > 0) {
            ctx.push(`🔹 You can miss up to <strong>${skipsAllowed}</strong> more class${skipsAllowed === 1 ? '' : 'es'} and still stay at or above ${fmtNum(target, 2)}%.`);
          } else {
            ctx.push(`🔹 You cannot miss any more classes without dropping below the target.`);
          }
          if (remaining !== null) {
            const finalIfPerfect = ((a + remaining) / (t + remaining)) * 100;
            ctx.push(`🔹 If you attend all ${fmtNum(remaining, 2)} remaining classes, you finish at <strong>${fmtNum(round2(finalIfPerfect), 2)}%</strong>.`);
          }
        } else if (reachable) {
          ctx.push(`🟡 Below your target of <strong>${fmtNum(target, 2)}%</strong>, but recoverable.`);
          ctx.push(`🔹 Attend <strong>${neededToReach}</strong> consecutive class${neededToReach === 1 ? '' : 'es'} without missing any to reach exactly ${fmtNum(target, 2)}%.`);
          if (remaining !== null) {
            ctx.push(`🔹 Only <strong>${fmtNum(remaining, 2)}</strong> classes remain — since ${neededToReach} ≤ ${fmtNum(remaining, 2)}, the target is reachable.`);
            const slack = remaining - neededToReach;
            if (slack > 0) ctx.push(`🔹 That leaves you a buffer of <strong>${slack}</strong> class${slack === 1 ? '' : 'es'} you could still miss, if needed.`);
          }
        } else {
          ctx.push(`🔴 Below your target of <strong>${fmtNum(target, 2)}%</strong>, and <strong>not reachable this term</strong>.`);
          ctx.push(`🔹 You would need <strong>${neededToReach}</strong> consecutive attended classes, but only <strong>${fmtNum(remaining, 2)}</strong> remain.`);
          ctx.push(`🔹 Best possible finish: <strong>${fmtNum(round2(ceiling), 2)}%</strong> (attend every remaining class).`);
        }
      } else {
        const t75 = 75;
        if (pct >= t75) {
          const skips75 = Math.floor(a / 0.75 - t + 1e-9);
          ctx.push(`🔹 At the common 75% threshold, you can still miss <strong>${skips75 < 0 ? 0 : skips75}</strong> class${skips75 === 1 ? '' : 'es'} and remain eligible.`);
        } else {
          const need75 = Math.ceil((0.75 * t - a) / 0.25 - 1e-9);
          ctx.push(`🔹 To reach the common 75% threshold, attend <strong>${need75}</strong> consecutive classes without missing any.`);
        }
        ctx.push(`🔹 Tip: enter a target percentage to see how many classes you must attend or can still skip.`);
      }

      const html = `
        <div class="result-label">Current attendance</div>
        <div class="att-ring-wrap">
          <div class="att-ring">
            <svg width="144" height="144" viewBox="0 0 100 100" aria-hidden="true">
              <circle class="ring-bg" cx="50" cy="50" r="${R}"></circle>
              <circle class="ring-fg" cx="50" cy="50" r="${R}" stroke="${color}"
                      stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}"></circle>
            </svg>
            <div class="ring-label">
              <strong>${fmtNum(pctR, 2)}%</strong>
              <span>Attendance</span>
            </div>
          </div>
        </div>
        <div style="text-align:center;">
          <span class="status-badge ${badge.cls}">${badge.arrow} ${badge.label}</span>
        </div>

        <div class="att-tile-grid">
          ${tile1}${tile2}${tile3}${tile4}
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Attended: <strong>${fmtNum(a, 2)}</strong>. Total held: <strong>${fmtNum(t, 2)}</strong>.</li>
            <li>\\( \\text{Attendance \\%} = \\dfrac{${fmtNum(a, 2)}}{${fmtNum(t, 2)}} \\times 100 = \\mathbf{${fmtNum(pctR, 2)}\\%} \\).</li>
            <li>\\( \\text{Missed} = ${fmtNum(t, 2)} - ${fmtNum(a, 2)} = \\mathbf{${fmtNum(missed, 2)}} \\).</li>
            ${target !== null ? `
              <li>\\( \\text{Target} = ${fmtNum(target, 2)}\\% \\) (${fmtNum(target / 100, 4)} as decimal).</li>
              ${pct >= target
                ? `<li>\\( \\text{Skips allowed} = \\dfrac{\\text{attended}}{\\text{target}} - \\text{total} = \\dfrac{${fmtNum(a, 2)}}{${fmtNum(target / 100, 4)}} - ${fmtNum(t, 2)} = \\mathbf{${skipsAllowed}} \\).</li>`
                : `<li>\\( \\text{Classes needed} = \\dfrac{\\text{target} \\times \\text{total} - \\text{attended}}{1 - \\text{target}} = \\dfrac{${fmtNum(target / 100, 4)} \\times ${fmtNum(t, 2)} - ${fmtNum(a, 2)}}{${fmtNum(1 - target / 100, 4)}} = \\mathbf{${neededToReach}} \\).</li>`}
              ${remaining !== null && pct < target ? `<li>Remaining classes: ${fmtNum(remaining, 2)}. Required: ${neededToReach}. ${reachable ? 'Reachable ✓' : 'Not reachable this term ✗'}.</li>` : ''}
            ` : ''}
          </ol>
        </div>

        <div class="cgpa-context">
          ${ctx.map(l => `<p>${l}</p>`).join('')}
        </div>
      `;

      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ============ Plan mode ============ */
    function calcPlan() {
      const aRaw = pAttendedEl.value.trim();
      const tRaw = pTotalEl.value.trim();
      const tgRaw = pTargetEl.value.trim();
      const rmRaw = pRemainingEl.value.trim();

      if (aRaw === '') { showError(pAttendedEl, 'Enter classes attended so far.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (tRaw === '') { showError(pTotalEl, 'Enter total classes held so far.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (tgRaw === '') { showError(pTargetEl, 'Enter your target attendance percentage.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (rmRaw === '') { showError(pRemainingEl, 'Enter classes remaining in the term.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const a = parseNum(aRaw);
      const t = parseNum(tRaw);
      const tg = parseNum(tgRaw);
      const rm = parseNum(rmRaw);

      if (!Number.isFinite(a)) { showError(pAttendedEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(t)) { showError(pTotalEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(tg)) { showError(pTargetEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(rm)) { showError(pRemainingEl, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (a < 0) { showError(pAttendedEl, 'Attended classes cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (t <= 0) { showError(pTotalEl, 'Total classes must be greater than 0.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (a > t) { showError(pAttendedEl, 'Attended cannot exceed total.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (tg <= 0 || tg >= 100) { showError(pTargetEl, 'Target must be between 0 and 100 (exclusive).'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (rm < 0) { showError(pRemainingEl, 'Remaining classes cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const current = (a / t) * 100;
      const currentR = round2(current);
      const target = tg / 100;

      const futureTotal = t + rm;
      const bestCase = ((a + rm) / futureTotal) * 100;
      const bestCaseR = round2(bestCase);

      let neededToReach = 0;
      let reachable = true;
      let skipsAllowed = 0;
      let maxSkipsInRemaining = 0;

      if (current >= tg) {
        neededToReach = 0;
        // Classes that can be missed out of the remaining ones and still finish at or above the target:
        // (a + rm − s) / (t + rm) ≥ target  →  s ≤ a + rm − target × (t + rm)
        skipsAllowed = Math.floor(a + rm - target * (t + rm) + 1e-9);
        if (skipsAllowed < 0) skipsAllowed = 0;
        if (skipsAllowed > rm) skipsAllowed = rm;
        maxSkipsInRemaining = skipsAllowed;
      } else {
        neededToReach = Math.ceil((target * t - a) / (1 - target) - 1e-9);
        if (neededToReach > rm) {
          reachable = false;
        }
      }

      const badge = attendanceClass(current, tg);
      const color = ringColor(current, tg);

      const R = 44, C = 2 * Math.PI * R;
      const dashOffset = C * (1 - Math.min(current, 100) / 100);

      // Tiles
      let tile1 = `<div class="att-tile"><div class="tile-num">${fmtNum(currentR, 2)}%</div><div class="tile-label">Current</div></div>`;
      let tile2 = `<div class="att-tile"><div class="tile-num">${fmtNum(tg, 2)}%</div><div class="tile-label">Target</div></div>`;
      let tile3 = `<div class="att-tile"><div class="tile-num">${fmtNum(rm, 2)}</div><div class="tile-label">Remaining</div></div>`;
      let tile4;
      if (current >= tg) {
        tile4 = `<div class="att-tile tile-green"><div class="tile-num">${maxSkipsInRemaining}</div><div class="tile-label">Can still skip</div></div>`;
      } else if (reachable) {
        tile4 = `<div class="att-tile tile-amber"><div class="tile-num">${neededToReach}</div><div class="tile-label">Must attend</div></div>`;
      } else {
        tile4 = `<div class="att-tile tile-red"><div class="tile-num">${fmtNum(bestCaseR, 1)}%</div><div class="tile-label">Best possible</div></div>`;
      }

      // Context
      let ctx = [];
      ctx.push(`🔹 Current attendance: <strong>${fmtNum(currentR, 2)}%</strong> (${fmtNum(a, 2)} / ${fmtNum(t, 2)}).`);
      ctx.push(`🔹 Target: <strong>${fmtNum(tg, 2)}%</strong>. Classes remaining: <strong>${fmtNum(rm, 2)}</strong>.`);

      if (current >= tg) {
        ctx.push(`🟢 You are already at or above the target.`);
        if (maxSkipsInRemaining > 0) {
          ctx.push(`🔹 You can miss up to <strong>${maxSkipsInRemaining}</strong> of the ${fmtNum(rm, 2)} remaining classes and still finish at or above ${fmtNum(tg, 2)}%.`);
        } else {
          ctx.push(`🔹 You cannot miss any of the remaining classes without dropping below ${fmtNum(tg, 2)}%.`);
        }
        const finalIfPerfect = ((a + rm) / futureTotal) * 100;
        ctx.push(`🔹 If you attend every remaining class, you finish at <strong>${fmtNum(round2(finalIfPerfect), 2)}%</strong>.`);
        ctx.push(`🔹 If you skip the maximum (${maxSkipsInRemaining}), you finish at approximately <strong>${fmtNum(round2(((a + rm - maxSkipsInRemaining) / futureTotal) * 100), 2)}%</strong>.`);
      } else if (reachable) {
        ctx.push(`🟡 You are below the target but can still reach it this term.`);
        ctx.push(`🔹 Attend at least <strong>${neededToReach}</strong> of the next ${fmtNum(rm, 2)} classes without missing.`);
        const slack = rm - neededToReach;
        if (slack > 0) {
          ctx.push(`🔹 That leaves a buffer of <strong>${slack}</strong> class${slack === 1 ? '' : 'es'} you could still miss, if needed.`);
        } else {
          ctx.push(`🔹 There is no buffer — you must attend every single remaining class to hit the target.`);
        }
        const finalIfPerfect = ((a + rm) / futureTotal) * 100;
        ctx.push(`🔹 If you attend every remaining class, you finish at <strong>${fmtNum(round2(finalIfPerfect), 2)}%</strong>.`);
      } else {
        ctx.push(`🔴 Target <strong>not reachable</strong> this term.`);
        ctx.push(`🔹 Required classes: <strong>${neededToReach}</strong>. Only <strong>${fmtNum(rm, 2)}</strong> remain.`);
        ctx.push(`🔹 Best possible finish (attend every remaining class): <strong>${fmtNum(bestCaseR, 2)}%</strong>.`);
        ctx.push(`🔹 You would need at least <strong>${neededToReach - rm}</strong> more classes than remain to reach ${fmtNum(tg, 2)}%.`);
        ctx.push(`🔹 Consider discussing with your school: medical exemptions, extra classes, or a documented reason for the shortfall.`);
      }

      const html = `
        <div class="result-label">Plan to reach ${fmtNum(tg, 2)}% attendance</div>
        <div class="att-ring-wrap">
          <div class="att-ring">
            <svg width="144" height="144" viewBox="0 0 100 100" aria-hidden="true">
              <circle class="ring-bg" cx="50" cy="50" r="${R}"></circle>
              <circle class="ring-fg" cx="50" cy="50" r="${R}" stroke="${color}"
                      stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}"></circle>
            </svg>
            <div class="ring-label">
              <strong>${fmtNum(currentR, 2)}%</strong>
              <span>Current</span>
            </div>
          </div>
        </div>
        <div style="text-align:center;">
          <span class="status-badge ${badge.cls}">${badge.arrow} ${badge.label}</span>
        </div>

        <div class="att-tile-grid">
          ${tile1}${tile2}${tile3}${tile4}
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Current attendance: \\( \\dfrac{${fmtNum(a, 2)}}{${fmtNum(t, 2)}} \\times 100 = \\mathbf{${fmtNum(currentR, 2)}\\%} \\).</li>
            <li>Target as decimal: \\( ${fmtNum(tg, 2)}\\% = \\mathbf{${fmtNum(target, 4)}} \\).</li>
            ${current >= tg
              ? `<li>Since current (${fmtNum(currentR, 2)}%) ≥ target (${fmtNum(tg, 2)}%), compute safe skips.</li>
                 <li>\\( \\text{Classes you can miss} = \\text{attended} + \\text{remaining} - \\text{target} \\times \\left(\\text{total} + \\text{remaining}\\right) = ${fmtNum(a, 2)} + ${fmtNum(rm, 2)} - ${fmtNum(target, 4)} \\times \\left(${fmtNum(t, 2)} + ${fmtNum(rm, 2)}\\right) = \\mathbf{${skipsAllowed}} \\).</li>
                 <li>It cannot be more than the remaining classes (${fmtNum(rm, 2)}), so you can miss up to <strong>${maxSkipsInRemaining}</strong>.</li>`
              : `<li>Since current (${fmtNum(currentR, 2)}%) < target (${fmtNum(tg, 2)}%), compute classes needed.</li>
                 <li>\\( \\text{Classes needed} = \\dfrac{\\text{target} \\times \\text{total} - \\text{attended}}{1 - \\text{target}} = \\dfrac{${fmtNum(target, 4)} \\times ${fmtNum(t, 2)} - ${fmtNum(a, 2)}}{${fmtNum(1 - target, 4)}} = \\mathbf{${neededToReach}} \\).</li>
                 <li>Compare to remaining: \\( ${neededToReach} ${reachable ? '≤' : '>'} ${fmtNum(rm, 2)} \\to ${reachable ? 'reachable ✓' : 'not reachable ✗'} \\).</li>`}
            <li>Best-case finish (attend every remaining class): \\( \\dfrac{${fmtNum(a, 2)} + ${fmtNum(rm, 2)}}{${fmtNum(t, 2)} + ${fmtNum(rm, 2)}} \\times 100 = \\mathbf{${fmtNum(bestCaseR, 2)}\\%} \\).</li>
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
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      [attendedEl, totalEl, targetChkEl, remainingEl,
       pAttendedEl, pTotalEl, pTargetEl, pRemainingEl].forEach(el => { el.value = ''; });
      mode = 'current';
      modeBtns.forEach(b => {
        const active = b.dataset.mode === 'current';
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      panelCurrent.classList.remove('hidden');
      panelPlan.classList.add('hidden');
      previewEl.innerHTML = 'Preview: enter your attendance record';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

  })();
  
