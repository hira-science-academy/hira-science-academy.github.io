/* mean-median-mode-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'mean-median-mode-calculator';

    const inputEl     = document.getElementById('numbers-input');
    const presetBtns  = document.querySelectorAll('.preset-row button');
    const previewEl   = document.getElementById('live-preview');
    const calcBtn     = document.getElementById('calc-btn');
    const resetBtn    = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section     = document.querySelector('section[aria-label="Mean median mode calculator inputs"]');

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
    function round6(x) { return Math.round(x * 1e6) / 1e6; }
    function escapeHtml(s) {
      return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
    }
    function smartFmt(x) {
      if (!Number.isFinite(x)) return '—';
      const abs = Math.abs(x);
      if (abs === 0) return '0';
      if (abs >= 0.001 && abs < 1e9) return fmtNum(round6(x), 6);
      return x.toExponential(4);
    }

    /* ============ Parse a list of numbers ============ */
    // Accepts commas, semicolons, spaces, tabs, new lines as separators
    function parseList(raw) {
      if (!raw || raw.trim() === '') return { values: [], invalidTokens: [] };
      // Replace separators with spaces, then split
      const cleaned = raw.replace(/[,;\t\r\n]+/g, ' ');
      const tokens = cleaned.split(/\s+/).filter(t => t !== '');
      const values = [];
      const invalidTokens = [];
      tokens.forEach(tok => {
        const v = parseNum(tok);
        if (Number.isFinite(v)) values.push(v);
        else invalidTokens.push(tok);
      });
      return { values, invalidTokens };
    }

    /* ============ Compute statistics ============ */
    function computeStats(values) {
      const n = values.length;
      const sorted = values.slice().sort((a, b) => a - b);

      const sum = values.reduce((s, v) => s + v, 0);
      const mean = sum / n;

      // Median
      let median;
      if (n % 2 === 1) {
        median = sorted[(n - 1) / 2];
      } else {
        median = (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
      }

      // Mode(s) — via frequency map. Values are floats; use a stable key.
      const freq = new Map();
      values.forEach(v => {
        const key = String(v);
        freq.set(key, (freq.get(key) || 0) + 1);
      });
      let maxFreq = 0;
      freq.forEach(c => { if (c > maxFreq) maxFreq = c; });

      let modes = [];
      let modeStatus = '';
      if (maxFreq === 1) {
        modeStatus = 'no-unique';
        modes = [];
      } else {
        freq.forEach((count, key) => {
          if (count === maxFreq) modes.push(parseFloat(key));
        });
        modes.sort((a, b) => a - b);
        if (modes.length === 1) modeStatus = 'single';
        else if (modes.length === 2) modeStatus = 'bimodal';
        else if (modes.length === 3) modeStatus = 'trimodal';
        else modeStatus = 'multimodal';
      }

      const min = sorted[0];
      const max = sorted[n - 1];
      const range = max - min;

      // Frequency table (sorted by value)
      const freqList = [];
      freq.forEach((count, key) => {
        freqList.push({ value: parseFloat(key), count });
      });
      freqList.sort((a, b) => a.value - b.value);

      return { n, sorted, sum, mean, median, modes, modeStatus, maxFreq, min, max, range, freqList };
    }

    /* ============ Preview ============ */
    function renderPreview() {
      const { values, invalidTokens } = parseList(inputEl.value);
      if (values.length === 0) {
        previewEl.innerHTML = 'Preview: enter a list of numbers';
        return;
      }
      if (invalidTokens.length > 0) {
        previewEl.innerHTML = `Preview: ${values.length} valid numbers, ${invalidTokens.length} unrecognised token${invalidTokens.length === 1 ? '' : 's'}`;
        return;
      }
      const stats = computeStats(values);
      previewEl.innerHTML = `Preview: n = ${stats.n} · mean = <span style="color:#0b1220;">${smartFmt(stats.mean)}</span> · median = <span style="color:#0b1220;">${smartFmt(stats.median)}</span>`;
    }
    inputEl.addEventListener('input', renderPreview);

    /* ============ Quick presets ============ */
    const PRESETS = {
      small:    '4, 6, 8, 10, 12',
      skewed:   '10, 12, 14, 16, 18, 1000',
      bimodal:  '2, 2, 2, 5, 7, 7, 7, 9',
      nomode:   '3, 5, 7, 11, 13'
    };
    presetBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        inputEl.value = PRESETS[btn.dataset.preset] || '';
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Calculate ============ */
    function calculate() {
      clearAllErrors(section);
      const raw = inputEl.value;
      const { values, invalidTokens } = parseList(raw);

      if (values.length === 0) {
        showError(inputEl, 'Enter at least one number.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      if (invalidTokens.length > 0) {
        showError(inputEl, `Unrecognised token${invalidTokens.length === 1 ? '' : 's'}: "${invalidTokens.slice(0, 3).join('", "')}"${invalidTokens.length > 3 ? '…' : ''}`);
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const stats = computeStats(values);
      const { n, sorted, sum, mean, median, modes, modeStatus, maxFreq, min, max, range, freqList } = stats;

      // Big value: the mean (most familiar "average")
      const bigValue = smartFmt(mean);

      // Badge based on relation between the three
      let badgeCls = 'status-ok';
      let badgeLabel = 'Three averages computed';
      if (modes.length >= 2) { badgeCls = 'status-warn'; badgeLabel = `Bimodal — ${modes.length} modes`; }
      else if (modeStatus === 'no-unique') { badgeCls = 'status-warn'; badgeLabel = 'No unique mode'; }
      else if (Math.abs(mean - median) > Math.max(1, 0.1 * Math.abs(median))) {
        badgeCls = 'status-warn';
        badgeLabel = 'Mean and median differ — data is skewed';
      }

      // Summary tiles
      const tile1 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(mean)}</div><div class="cgpa-summary-label">Mean</div></div>`;
      const tile2 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(median)}</div><div class="cgpa-summary-label">Median</div></div>`;
      const tile3 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${modes.length === 0 ? 'none' : modes.map(m => smartFmt(m)).join(', ')}</div><div class="cgpa-summary-label">Mode${modes.length > 1 ? 's' : ''}</div></div>`;
      const tile4 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${n}</div><div class="cgpa-summary-label">Count</div></div>`;

      // Sorted list preview (limit to first 30 for display)
      const sortedDisplayLimit = 30;
      const sortedTruncated = sorted.length > sortedDisplayLimit;
      const sortedStr = sorted.slice(0, sortedDisplayLimit).map(v => smartFmt(v)).join(', ') + (sortedTruncated ? `, … (+${sorted.length - sortedDisplayLimit} more)` : '');

      // Frequency table
      let freqRows = '';
      freqList.forEach(row => {
        const isMode = modes.indexOf(row.value) !== -1;
        const cls = isMode ? ' class="is-mode"' : '';
        freqRows += `<tr${cls}><td>${smartFmt(row.value)}</td><td class="num">${row.count}</td></tr>`;
      });

      // Distribution bars
      const maxCount = Math.max.apply(null, freqList.map(r => r.count));
      let distHtml = '';
      // Cap to top 20 values by value order (they are already sorted)
      const distLimit = 20;
      const distList = freqList.slice(0, distLimit);
      distList.forEach(r => {
        const widthPct = (r.count / maxCount) * 100;
        const isMode = modes.indexOf(r.value) !== -1;
        distHtml += `
          <div class="dist-bar-row">
            <div class="dist-bar-label">${smartFmt(r.value)}</div>
            <div class="dist-bar-track">
              <div class="dist-bar-fill" style="width:${widthPct}%;${isMode ? 'background:linear-gradient(90deg,#22c55e,#166534);' : ''}"></div>
            </div>
            <div class="dist-bar-count">${r.count}</div>
          </div>
        `;
      });
      if (freqList.length > distLimit) {
        distHtml += `<div style="text-align:center;font-size:0.7rem;color:#64748b;font-family:'JetBrains Mono',monospace;margin-top:0.3rem;">…and ${freqList.length - distLimit} more unique values</div>`;
      }

      // Order/relationship note
      let relationshipNote = '';
      if (modeStatus === 'single') {
        const m = modes[0];
        if (mean > median && median > m) relationshipNote = 'Mean > Median > Mode → right-skewed (tail of high values).';
        else if (mean < median && median < m) relationshipNote = 'Mean < Median < Mode → left-skewed (tail of low values).';
        else if (Math.abs(mean - median) < 1e-9 && Math.abs(median - m) < 1e-9) relationshipNote = 'Mean = Median = Mode → perfectly symmetric.';
        else relationshipNote = 'The three averages are close but not identical.';
      }

      // Skew indicator
      const skewIndicator = Math.abs(mean - median) > Math.max(1, 0.1 * Math.abs(median));

      // Context lines
      let ctx = [];
      ctx.push(`🔹 List has <strong>${n}</strong> value${n === 1 ? '' : 's'}. Sum = <strong>${smartFmt(sum)}</strong>; range = <strong>${smartFmt(range)}</strong> (min ${smartFmt(min)}, max ${smartFmt(max)}).`);
      ctx.push(`🔹 Mean = <strong>${smartFmt(mean)}</strong> (sum ÷ count = ${smartFmt(sum)} ÷ ${n}).`);
      if (n % 2 === 1) {
        const midIdx = (n - 1) / 2;
        ctx.push(`🔹 Median = <strong>${smartFmt(median)}</strong> (odd count, position ${midIdx + 1} of ${n} in sorted order).`);
      } else {
        ctx.push(`🔹 Median = <strong>${smartFmt(median)}</strong> (even count, average of positions ${n/2} and ${n/2 + 1} in sorted order).`);
      }
      if (modeStatus === 'no-unique') {
        ctx.push(`🔹 Mode: <strong>no unique mode</strong> — every value appears exactly once.`);
      } else if (modeStatus === 'single') {
        ctx.push(`🔹 Mode = <strong>${smartFmt(modes[0])}</strong> (appears ${maxFreq} time${maxFreq === 1 ? '' : 's'}).`);
      } else if (modeStatus === 'bimodal') {
        ctx.push(`🔹 Modes = <strong>${modes.map(m => smartFmt(m)).join(' and ')}</strong> — bimodal, both appear ${maxFreq} times.`);
      } else {
        ctx.push(`🔹 Modes = <strong>${modes.map(m => smartFmt(m)).join(', ')}</strong> — ${modeStatus}, each appears ${maxFreq} times.`);
      }
      if (relationshipNote) ctx.push(`🔹 ${escapeHtml(relationshipNote)}`);
      if (skewIndicator) {
        ctx.push(`🔹 The mean and median differ by more than 10% of the median. The data is skewed — the median is usually the more representative single value in this case.`);
      }
      if (n < 3) {
        ctx.push(`🔹 Note: with fewer than 3 values, statistics like mode and skew are not very meaningful.`);
      }
      ctx.push(`🔹 Sorted list: ${escapeHtml(sortedStr)}`);

      const html = `
        <div class="result-label">Mean (arithmetic average)</div>
        <div class="cgpa-big-value">${bigValue}<span class="cgpa-big-scale"></span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">median ${smartFmt(median)} · ${modes.length === 0 ? 'no mode' : 'mode ' + modes.map(m => smartFmt(m)).join(', ')}</p>
        <div style="text-align:center;">
          <span class="status-badge ${badgeCls}">✓ ${escapeHtml(badgeLabel)}</span>
        </div>

        <div class="cgpa-summary">
          ${tile1}${tile2}${tile3}${tile4}
        </div>

        <div class="freq-table-wrap" style="margin-top:1rem;">
          <div class="formula-label" style="margin-bottom:0.5rem;">Frequency distribution</div>
          <table class="freq-table">
            <thead>
              <tr><th>Value</th><th style="text-align:right;">Frequency</th></tr>
            </thead>
            <tbody>
              ${freqRows}
            </tbody>
          </table>
        </div>

        <div class="dist-bar-wrap">
          <div class="dist-bar-title">Frequency chart${freqList.length > 20 ? ' (top 20 by value)' : ''}</div>
          ${distHtml}
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Count values: <strong>n = ${n}</strong>.</li>
            <li>Sum: Σx<sub>i</sub> = <strong>${smartFmt(sum)}</strong>.</li>
            <li>Mean: ${smartFmt(sum)} / ${n} = <strong>${smartFmt(mean)}</strong>.</li>
            <li>Sort the list and find the median${n % 2 === 0 ? ' (average the two central values)' : ' (middle value)'}: <strong>${smartFmt(median)}</strong>.</li>
            <li>Count frequencies of each value; the value with the highest count is the mode: ${modes.length === 0 ? '<strong>none</strong> (all counts equal)' : '<strong>' + modes.map(m => smartFmt(m)).join(', ') + '</strong>' + (modes.length > 1 ? ' (multiple modes)' : '')}.</li>
            <li>Range = max − min = ${smartFmt(max)} − ${smartFmt(min)} = <strong>${smartFmt(range)}</strong>.</li>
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
      inputEl.value = '';
      previewEl.innerHTML = 'Preview: enter a list of numbers';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

    /* ============ Init ============ */
    // Seed with a small illustrative list
    inputEl.value = '12, 7, 3, 15, 22, 8, 7, 14, 9, 7';
    renderPreview();

  })();
