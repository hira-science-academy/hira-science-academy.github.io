/* percentage-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, formatNumber, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'percentage-calculator';

    const modeEl    = document.getElementById('mode');
    const modeHint  = document.getElementById('mode-hint');
    const labelA    = document.getElementById('label-a');
    const labelB    = document.getElementById('label-b');
    const inputA    = document.getElementById('input-a');
    const inputB    = document.getElementById('input-b');
    const calcBtn   = document.getElementById('calc-btn');
    const resetBtn  = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section   = document.querySelector('section[aria-label="Percentage calculator inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    // Re-typeset MathJax inside the result panel whenever it becomes visible,
    // and once more after MathJax finishes loading (handles the load race).
    const _mjObserver = new MutationObserver(() => {
      if (!resultPanel.classList.contains('is-visible')) return;
      if (window.MathJax && MathJax.typesetPromise) {
        MathJax.typesetPromise([resultPanel]).catch(() => {});
      }
    });
    _mjObserver.observe(resultPanel, { childList: true, attributes: true, attributeFilter: ['class'] });

    if (window.MathJax && MathJax.startup && MathJax.startup.promise) {
      MathJax.startup.promise.then(() => {
        if (resultPanel.classList.contains('is-visible')) {
          MathJax.typesetPromise([resultPanel]).catch(() => {});
        }
      }).catch(() => {});
    }

    /* Per-mode configuration: labels, hints, placeholders */
    const MODES = {
      'of': {
        labelA: 'Percentage (%)', labelB: 'Number',
        phA: 'e.g. 15', phB: 'e.g. 250',
        hint: 'Find a portion of a total. Example: what is <strong>15%</strong> of <strong>250</strong>?'
      },
      'is-what': {
        labelA: 'First number (X)', labelB: 'Second number (Y)',
        phA: 'e.g. 42', phB: 'e.g. 50',
        hint: 'Express one number as a percentage of another. Example: <strong>42</strong> out of <strong>50</strong> is what percent?'
      },
      'add': {
        labelA: 'Percentage to add (%)', labelB: 'Starting number',
        phA: 'e.g. 8.25', phB: 'e.g. 45',
        hint: 'Increase a number by a percent, such as adding sales tax, a tip or a markup. Example: add <strong>8.25%</strong> tax to <strong>$45</strong>.'
      },
      'subtract': {
        labelA: 'Percentage to subtract (%)', labelB: 'Starting number',
        phA: 'e.g. 30', phB: 'e.g. 80',
        hint: 'Take a percent off a number, such as a discount or coupon. Example: <strong>30%</strong> off <strong>$80</strong>.'
      },
      'increase': {
        labelA: 'Original value (X)', labelB: 'New value (Y)',
        phA: 'e.g. 55000', phB: 'e.g. 57750',
        hint: 'Compute the relative increase from X to Y. Y should be greater than X for an increase.'
      },
      'decrease': {
        labelA: 'Original value (X)', labelB: 'New value (Y)',
        phA: 'e.g. 100', phB: 'e.g. 75',
        hint: 'Compute the relative decrease from X to Y. Y should be less than X for a decrease.'
      },
      'change': {
        labelA: 'Original value (X)', labelB: 'New value (Y)',
        phA: 'e.g. 80', phB: 'e.g. 100',
        hint: 'General percentage change. The sign is reported automatically: positive for an increase, negative for a decrease.'
      },
      'difference': {
        labelA: 'First value (X)', labelB: 'Second value (Y)',
        phA: 'e.g. 40', phB: 'e.g. 60',
        hint: 'Symmetric comparison with no reference value. Reversing X and Y gives the same answer.'
      }
    };

    function applyMode() {
      const cfg = MODES[modeEl.value];
      labelA.textContent = cfg.labelA;
      labelB.textContent = cfg.labelB;
      inputA.placeholder = cfg.phA;
      inputB.placeholder = cfg.phB;
      modeHint.innerHTML = cfg.hint;
      clearAllErrors(section);
      hideResult(resultPanel);
    }

    modeEl.addEventListener('change', applyMode);

    function readInputs() {
      const a = parseNum(inputA.value);
      const b = parseNum(inputB.value);
      let ok = true;
      if (!Number.isFinite(a)) { showError(inputA, 'Enter a valid number.'); ok = false; }
      if (!Number.isFinite(b)) { showError(inputB, 'Enter a valid number.'); ok = false; }
      return { ok, a, b };
    }

    function calculate() {
      clearAllErrors(section);
      const { ok, a, b } = readInputs();
      if (!ok) { trackEvent(CALC_NAME, 'invalid_input'); return; }

      const mode = modeEl.value;
      let html = '';

      if (mode === 'of') {
        html = buildOf(a, b, (a / 100) * b);
      } else if (mode === 'is-what') {
        if (b === 0) { showError(inputB, 'Second number cannot be zero. Division by zero.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        html = buildIsWhat(a, b, (a / b) * 100);
      } else if (mode === 'add' || mode === 'subtract') {
        html = buildAddSub(a, b, mode);
      } else if (mode === 'increase' || mode === 'decrease' || mode === 'change') {
        if (a === 0) { showError(inputA, 'Original value cannot be zero. Percentage change from zero is undefined.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        const pct = ((b - a) / a) * 100;
        if (mode === 'increase' && pct < 0) {
          html = buildChange(a, b, pct, 'increase-flag-mismatch');
        } else if (mode === 'decrease' && pct > 0) {
          html = buildChange(a, b, pct, 'decrease-flag-mismatch');
        } else {
          html = buildChange(a, b, pct, mode);
        }
      } else if (mode === 'difference') {
        const denom = (a + b) / 2;
        if (denom === 0) { showError(inputA, 'The average of the two values is zero. Cannot compute percentage difference.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
        html = buildDifference(a, b, (Math.abs(a - b) / denom) * 100);
      }

      resultPanel.innerHTML = html;
      showResult(resultPanel, html);
      trackEvent(CALC_NAME, 'calculate');
    }

    /* ---------- Result builders ---------- */
    function fmt(n) { return formatNumber(n, 6); }
    function usd(n) {
      return Number.isFinite(n) ? n.toLocaleString('en-US', { style: 'currency', currency: 'USD' }) : '';
    }

    function buildOf(p, n, result) {
      return `
        <div class="result-label">Result</div>
        <div class="result-value">${fmt(result)}</div>
        <div class="percent-summary">
          <div class="summary-unit"><div class="summary-value">${fmt(p)}%</div><div class="summary-label">Rate</div></div>
          <div class="summary-unit"><div class="summary-value">${fmt(n)}</div><div class="summary-label">Of number</div></div>
          <div class="summary-unit"><div class="summary-value">${fmt(result)}</div><div class="summary-label">Answer</div></div>
        </div>
        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: \( \\text{Result} = \\frac{p}{100} \\times n \)</li>
            <li>Substitute: \( \\frac{${fmt(p)}}{100} \\times ${fmt(n)} \)</li>
            <li>Simplify: \( ${fmt(p / 100)} \\times ${fmt(n)} \)</li>
            <li><strong>Result: ${fmt(result)}</strong></li>
          </ol>
        </div>
        <div class="result-context">
          <p>🔹 <strong>${fmt(p)}%</strong> of <strong>${fmt(n)}</strong> is <strong>${fmt(result)}</strong>.</p>
          <p>🔹 The remaining <strong>${fmt(100 - p)}%</strong> of ${fmt(n)} is <strong>${fmt(n - result)}</strong>.</p>
          <p>🔹 If these are dollars: <strong>${usd(result)}</strong>.</p>
        </div>
      `;
    }

    function buildIsWhat(x, y, pct) {
      return `
        <div class="result-label">Result</div>
        <div class="result-value">${fmt(pct)}<span class="result-unit">%</span></div>
        <div class="percent-summary">
          <div class="summary-unit"><div class="summary-value">${fmt(x)}</div><div class="summary-label">First number</div></div>
          <div class="summary-unit"><div class="summary-value">${fmt(y)}</div><div class="summary-label">Second number</div></div>
          <div class="summary-unit"><div class="summary-value">${fmt(pct)}%</div><div class="summary-label">Answer</div></div>
        </div>
        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: \( \\text{Percentage} = \\frac{X}{Y} \\times 100 \)</li>
            <li>Substitute: \( \\frac{${fmt(x)}}{${fmt(y)}} \\times 100 \)</li>
            <li>Divide: \( ${fmt(x / y)} \\times 100 \)</li>
            <li><strong>Result: ${fmt(pct)}%</strong></li>
          </ol>
        </div>
        <div class="result-context">
          <p>🔹 <strong>${fmt(x)}</strong> is <strong>${fmt(pct)}%</strong> of <strong>${fmt(y)}</strong>.</p>
        </div>
      `;
    }

    function buildAddSub(p, n, mode) {
      const isAdd = mode === 'add';
      const amount = (p / 100) * n;
      const result = isAdd ? n + amount : n - amount;
      const factor = isAdd ? 1 + p / 100 : 1 - p / 100;
      const sign = isAdd ? '+' : '-';
      const verb = isAdd ? 'added' : 'subtracted';
      const amountLabel = isAdd ? 'Amount added' : 'Amount off';
      const note = (!isAdd && p > 100)
        ? `<p>⚠️ A percentage above 100% takes off more than the starting number, so the result is negative.</p>` : '';
      return `
        <div class="result-label">Result</div>
        <div class="result-value">${fmt(result)}</div>
        <div class="percent-summary">
          <div class="summary-unit"><div class="summary-value">${fmt(n)}</div><div class="summary-label">Starting number</div></div>
          <div class="summary-unit"><div class="summary-value">${fmt(amount)}</div><div class="summary-label">${amountLabel} (${fmt(p)}%)</div></div>
          <div class="summary-unit"><div class="summary-value">${fmt(result)}</div><div class="summary-label">Final number</div></div>
        </div>
        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Find the amount: \( \\frac{${fmt(p)}}{100} \\times ${fmt(n)} = ${fmt(amount)} \)</li>
            <li>${isAdd ? 'Add it to' : 'Subtract it from'} the starting number: \( ${fmt(n)} ${sign} ${fmt(amount)} = ${fmt(result)} \)</li>
            <li>Shortcut: multiply by \( ${fmt(factor)} \), since \( ${fmt(n)} \\times ${fmt(factor)} = ${fmt(n * factor)} \)</li>
            <li><strong>Result: ${fmt(result)}</strong></li>
          </ol>
        </div>
        <div class="result-context">
          <p>🔹 ${fmt(p)}% of ${fmt(n)} is ${fmt(amount)}, ${verb} ${isAdd ? 'to' : 'from'} ${fmt(n)} gives <strong>${fmt(result)}</strong>.</p>
          <p>🔹 If these are dollars: ${isAdd ? 'total' : 'sale price'} <strong>${usd(result)}</strong> (${isAdd ? 'added' : 'saved'} <strong>${usd(amount)}</strong>).</p>
          ${note}
        </div>
      `;
    }

    function buildChange(x, y, pct, variant) {
      const isNeg = pct < 0;
      const absPct = Math.abs(pct);
      let headline, noteLine = '';
      if (variant === 'increase-flag-mismatch') {
        headline = `Percentage <em>increase</em> mode, but the values show a decrease.`;
        noteLine = `<p>⚠️ You selected <strong>increase</strong>, but Y (${fmt(y)}) is smaller than X (${fmt(x)}). The correct answer is a <strong>${fmt(absPct)}% decrease</strong>. Consider switching to the decrease or change mode.</p>`;
      } else if (variant === 'decrease-flag-mismatch') {
        headline = `Percentage <em>decrease</em> mode, but the values show an increase.`;
        noteLine = `<p>⚠️ You selected <strong>decrease</strong>, but Y (${fmt(y)}) is larger than X (${fmt(x)}). The correct answer is a <strong>${fmt(absPct)}% increase</strong>. Consider switching to the increase or change mode.</p>`;
      } else if (isNeg) {
        headline = `${fmt(absPct)}% decrease`;
      } else if (pct > 0) {
        headline = `${fmt(absPct)}% increase`;
      } else {
        headline = `No change (0%)`;
      }

      const stepSign = isNeg ? '−' : '+';
      const stepAbs = fmt(absPct);

      return `
        <div class="result-label">Result</div>
        <div class="result-value">${isNeg ? '−' : ''}${fmt(absPct)}<span class="result-unit">%</span></div>
        <div class="percent-summary">
          <div class="summary-unit"><div class="summary-value">${fmt(x)}</div><div class="summary-label">Original (X)</div></div>
          <div class="summary-unit"><div class="summary-value">${fmt(y)}</div><div class="summary-label">New (Y)</div></div>
          <div class="summary-unit"><div class="summary-value">${isNeg ? '−' : ''}${fmt(absPct)}%</div><div class="summary-label">Change</div></div>
        </div>
        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: \( \\text{Change\\%} = \\frac{Y - X}{X} \\times 100 \)</li>
            <li>Substitute: \( \\frac{${fmt(y)} - ${fmt(x)}}{${fmt(x)}} \\times 100 \)</li>
            <li>Difference: \( \\frac{${fmt(y - x)}}{${fmt(x)}} \\times 100 \)</li>
            <li>Divide: \( ${fmt((y - x) / x)} \\times 100 \)</li>
            <li><strong>Result: ${isNeg ? '−' : ''}${fmt(absPct)}%</strong>: ${headline}</li>
          </ol>
        </div>
        <div class="result-context">
          <p>🔹 From <strong>${fmt(x)}</strong> to <strong>${fmt(y)}</strong>: ${stepSign}${stepAbs}% change.</p>
          <p>🔹 Absolute difference: <strong>${fmt(Math.abs(y - x))}</strong>.</p>
          ${noteLine}
        </div>
      `;
    }

    function buildDifference(x, y, pct) {
      const avg = (x + y) / 2;
      return `
        <div class="result-label">Result</div>
        <div class="result-value">${fmt(pct)}<span class="result-unit">%</span></div>
        <div class="percent-summary">
          <div class="summary-unit"><div class="summary-value">${fmt(x)}</div><div class="summary-label">Value X</div></div>
          <div class="summary-unit"><div class="summary-value">${fmt(y)}</div><div class="summary-label">Value Y</div></div>
          <div class="summary-unit"><div class="summary-value">${fmt(avg)}</div><div class="summary-label">Average</div></div>
          <div class="summary-unit"><div class="summary-value">${fmt(Math.abs(x - y))}</div><div class="summary-label">|X − Y|</div></div>
          <div class="summary-unit"><div class="summary-value">${fmt(pct)}%</div><div class="summary-label">Difference</div></div>
        </div>
        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Formula: \( \\text{Difference\\%} = \\frac{|X - Y|}{\\frac{X + Y}{2}} \\times 100 \)</li>
            <li>Numerator: \( |${fmt(x)} - ${fmt(y)}| = ${fmt(Math.abs(x - y))} \)</li>
            <li>Denominator: \( \\frac{${fmt(x)} + ${fmt(y)}}{2} = ${fmt(avg)} \)</li>
            <li>Combine: \( \\frac{${fmt(Math.abs(x - y))}}{${fmt(avg)}} \\times 100 \)</li>
            <li><strong>Result: ${fmt(pct)}%</strong></li>
          </ol>
        </div>
        <div class="result-context">
          <p>🔹 The two values differ by <strong>${fmt(pct)}%</strong> relative to their average of <strong>${fmt(avg)}</strong>.</p>
          <p>🔹 Absolute difference: <strong>${fmt(Math.abs(x - y))}</strong>.</p>
          <p>🔹 Reversing the inputs gives the same percentage (this measure is symmetric).</p>
        </div>
      `;
    }

    /* ---------- Wiring ---------- */
    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      inputA.value = '';
      inputB.value = '';
      modeEl.value = 'of';
      applyMode();
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

    // Init
    applyMode();

  })();
