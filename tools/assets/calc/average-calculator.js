'use strict';

/* average-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/average-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, bindEnterKey, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'average-calculator';

    const numbersEl = document.getElementById('numbers');
    const calcBtn   = document.getElementById('calc-btn');
    const resetBtn  = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section   = document.querySelector('section[aria-label="Average calculator inputs"]');
    const preview   = document.getElementById('live-preview');

    /* ---------- Parse the input string ---------- */
    function parseList(str) {
      // Split on commas, whitespace, or newlines. Ignore empty tokens.
      const tokens = String(str).split(/[\s,]+/).filter(t => t !== '');
      const nums = [];
      const bad = [];
      tokens.forEach(tok => {
        const n = parseNum(tok);
        if (Number.isFinite(n)) nums.push(n);
        else bad.push(tok);
      });
      return { nums, bad };
    }

    /* ---------- Live preview as user types ---------- */
    function updatePreview() {
      const { nums, bad } = parseList(numbersEl.value);
      if (nums.length === 0 && bad.length === 0) {
        preview.style.display = 'none';
        preview.innerHTML = '';
        return;
      }
      preview.style.display = 'block';
      const chips = nums.map(n => `<span class="chip">${fmtShort(n)}</span>`).join('');
      const badLine = bad.length > 0
        ? `<div style="margin-top:0.5rem;color:#dc2626;font-weight:600;">Ignored ${bad.length} invalid token${bad.length === 1 ? '' : 's'}: ${bad.map(escapeHtml).join(', ')}</div>`
        : '';
      preview.innerHTML = `
        <div style="font-weight:600;color:#64748b;font-size:0.75rem;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:0.35rem;">Detected ${nums.length} value${nums.length === 1 ? '' : 's'}</div>
        <div>${chips}</div>
        ${badLine}
      `;
    }

    numbersEl.addEventListener('input', updatePreview);

    function fmtShort(n) {
      if (Number.isInteger(n)) return String(n);
      if (Math.abs(n) < 1e-4) return n.toExponential(3);
      return n.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
    }

    function escapeHtml(s) {
      return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    }
    function escapeAttr(s) {
      return escapeHtml(s).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }


    /* ---------- Main calculation ---------- */
    function calculate() {
      clearAllErrors(section);
      const { nums, bad } = parseList(numbersEl.value);

      if (nums.length === 0) {
        showError(numbersEl, 'Enter at least one number.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const n = nums.length;
      const sum = nums.reduce((a, b) => a + b, 0);
      const mean = sum / n;
      // loops instead of Math.min/max.apply: apply() crashes on very long lists
      let min = nums[0], max = nums[0];
      for (let i = 1; i < nums.length; i++) { if (nums[i] < min) min = nums[i]; if (nums[i] > max) max = nums[i]; }
      const range = max - min;

      const meanStr = fmtLong(mean);
      const sumStr  = fmtLong(sum);

      // Build the sum display (limit to first 20 terms for readability)
      const maxShown = 20;
      let sumDisplay;
      if (n <= maxShown) {
        sumDisplay = nums.map(fmtShort).join(' + ');
      } else {
        sumDisplay = nums.slice(0, maxShown).map(fmtShort).join(' + ')
                   + ' + … (' + (n - maxShown) + ' more)';
      }

      const badNote = bad.length > 0
        ? `<p style="color:#dc2626;">⚠️ Ignored ${bad.length} invalid token${bad.length === 1 ? '' : 's'}: ${bad.map(escapeHtml).join(', ')}.</p>`
        : '';

      // Plain-text answer used for the copy button
      const copyText = 'Average (mean) = ' + meanStr + ' (sum = ' + sumStr + ', n = ' + n + ')';

      const html = `
        <div class="result-head">
          <div>
            <div class="result-label">Average (Mean)</div>
            <div class="avg-result-value">${meanStr}</div>
          </div>
          <button type="button" class="copy-answer-btn" data-copy="${escapeAttr(copyText)}" title="Copy the average and sum to the clipboard">Copy answer</button>
        </div>
        <div class="avg-summary">
          <div class="avg-summary-unit">
            <div class="avg-summary-value">${sumStr}</div>
            <div class="avg-summary-label">Sum</div>
          </div>
          <div class="avg-summary-unit">
            <div class="avg-summary-value">${n.toLocaleString('en-US')}</div>
            <div class="avg-summary-label">Count (n)</div>
          </div>
          <div class="avg-summary-unit">
            <div class="avg-summary-value">${fmtShort(min)}</div>
            <div class="avg-summary-label">Minimum</div>
          </div>
          <div class="avg-summary-unit">
            <div class="avg-summary-value">${fmtShort(max)}</div>
            <div class="avg-summary-label">Maximum</div>
          </div>
        </div>
        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>List: ${sumDisplay}.</li>
            <li>Sum: <strong>${sumStr}</strong>.</li>
            <li>Count: \\( n = \\mathbf{${n}} \\).</li>
            <li>\\( \\text{Mean} = \\text{Sum} \\div n = ${sumStr} \\div ${n} = \\mathbf{${meanStr}} \\).</li>
          </ol>
        </div>
        <div class="avg-context">
          <p>🔹 Range (max − min): <strong>${fmtShort(range)}</strong>.</p>
          <p>🔹 The mean lies between the smallest and largest values: ${fmtShort(min)} ≤ ${meanStr} ≤ ${fmtShort(max)}.</p>
          <p>🔹 To compute the median instead, use our <a href="mean-median-mode-calculator.html" class="text-blue-700 font-semibold underline">Mean-Median-Mode Calculator</a>.</p>
          ${badNote}
        </div>
      `;

      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');

    }

    function fmtLong(n) {
      if (!Number.isFinite(n)) return '—';
      if (Number.isInteger(n)) return n.toLocaleString('en-US');
      if (Math.abs(n) < 1e-8) return n.toExponential(4);   // tiny values were shown as 0
      // Round to 8 decimals for display, trim trailing zeros
      let s = n.toFixed(8).replace(/0+$/, '');
      if (s.endsWith('.')) s = s.slice(0, -1);
      return s;
    }

    /* ---------- Copy button: delegated listener on resultPanel ----------
       Survives innerHTML replacement after each calculation and works
       with both the async Clipboard API and a legacy execCommand fallback. */
    resultPanel.addEventListener('click', function (e) {
      const btn = e.target.closest ? e.target.closest('.copy-answer-btn') : null;
      if (!btn) return;
      const text = btn.getAttribute('data-copy') || '';
      const done = function () {
        btn.textContent = 'Copied ✓';
        btn.classList.add('copied');
        trackEvent(CALC_NAME, 'copy_answer');
        setTimeout(function () {
          btn.textContent = 'Copy answer';
          btn.classList.remove('copied');
        }, 1800);
      };
      const fallback = function () {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '0';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (err) { /* ignore */ }
        document.body.removeChild(ta);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else {
        fallback();
      }
    });

    /* ---------- Wiring ---------- */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      numbersEl.value = '';
      preview.style.display = 'none';
      preview.innerHTML = '';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });


    
  })();
  
