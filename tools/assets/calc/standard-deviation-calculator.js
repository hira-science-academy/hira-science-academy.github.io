/* standard-deviation-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, bindEnterKey, attachCopyButton, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'standard-deviation-calculator';

    const inputEl     = document.getElementById('numbers-input');
    const modeBtns    = document.querySelectorAll('.mode-toggle button');
    const presetBtns  = document.querySelectorAll('.preset-row button');
    const previewEl   = document.getElementById('live-preview');
    const calcBtn     = document.getElementById('calc-btn');
    const resetBtn    = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section     = document.querySelector('section[aria-label="Standard deviation calculator inputs"]');

    attachCopyButton(resultPanel, CALC_NAME);

    let mode = 'population';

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
    function parseList(raw) {
      if (!raw || raw.trim() === '') return { values: [], invalidTokens: [] };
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

    /* ============ Compute stats ============ */
    function computeStats(values, mode) {
      const n = values.length;
      const sum = values.reduce((s, v) => s + v, 0);
      const mean = sum / n;

      // Deviations and squared deviations
      const deviations = values.map(v => v - mean);
      const squared = deviations.map(d => d * d);
      const ssd = squared.reduce((s, v) => s + v, 0); // sum of squared deviations

      const denom = (mode === 'population') ? n : (n - 1);
      const variance = denom > 0 ? ssd / denom : NaN;
      const sd = Math.sqrt(variance);

      // Sorted values (for the table we keep original order — deviation table makes more sense)
      return {
        n, sum, mean,
        deviations, squared, ssd,
        denom, variance, sd,
        min: Math.min.apply(null, values),
        max: Math.max.apply(null, values)
      };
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
      if (values.length < 2) {
        previewEl.innerHTML = 'Preview: need at least 2 values for standard deviation';
        return;
      }
      const stats = computeStats(values, mode);
      const sdSymbol = mode === 'population' ? 'σ' : 's';
      previewEl.innerHTML = `Preview: n = ${stats.n} · mean = <span style="color:#0b1220;">${smartFmt(stats.mean)}</span> · ${sdSymbol} ≈ <span style="color:#0b1220;">${smartFmt(stats.sd)}</span>`;
    }
    inputEl.addEventListener('input', renderPreview);

    /* ============ Mode toggle ============ */
    modeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        modeBtns.forEach(b => {
          const on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    /* ============ Quick presets ============ */
    const PRESETS = {
      marks:    '65, 72, 58, 80, 72, 45, 68, 72, 90, 55',
      tight:    '70, 71, 72, 73, 74',
      wide:     '50, 65, 75, 85, 95',
      constant: '5, 5, 5, 5, 5'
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
      if (values.length < 2) {
        showError(inputEl, 'Standard deviation requires at least 2 values.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      if (mode === 'sample' && values.length < 2) {
        showError(inputEl, 'Sample standard deviation requires at least 2 values.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const stats = computeStats(values, mode);
      const { n, sum, mean, deviations, squared, ssd, denom, variance, sd, min, max } = stats;

      const sdSymbol = mode === 'population' ? 'σ' : 's';
      const varianceSymbol = mode === 'population' ? 'σ²' : 's²';
      const denomLabel = mode === 'population' ? 'n' : 'n − 1';
      const sdWord = mode === 'population' ? 'Population' : 'Sample';

      const bigValue = smartFmt(sd);

      // Badge classification
      let badgeCls = 'status-ok';
      let badgeLabel = `${sdWord} standard deviation computed`;
      if (sd === 0) { badgeCls = 'status-secure'; badgeLabel = 'Zero spread — all values identical'; }
      else if (sd > Math.abs(mean)) { badgeCls = 'status-warn'; badgeLabel = 'High spread (SD > |mean|)'; }

      // Summary tiles
      const tile1 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(mean)}</div><div class="cgpa-summary-label">Mean</div></div>`;
      const tile2 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(variance)}</div><div class="cgpa-summary-label">Variance</div></div>`;
      const tile3 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${smartFmt(sd)}</div><div class="cgpa-summary-label">${sdSymbol} (SD)</div></div>`;
      const tile4 = `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${n}</div><div class="cgpa-summary-label">Count</div></div>`;

      // Variance table rows (cap to first 50 for readability)
      const tableLimit = 50;
      const tableTruncated = values.length > tableLimit;
      let varRows = '';
      for (let i = 0; i < Math.min(values.length, tableLimit); i++) {
        const x = values[i];
        const d = deviations[i];
        const d2 = squared[i];
        const extreme = Math.abs(d) > 2 * sd && sd > 0;
        const cls = extreme ? ' class="is-extreme"' : '';
        varRows += `<tr${cls}><td>${smartFmt(x)}</td><td class="num">${smartFmt(d)}</td><td class="num">${smartFmt(d2)}</td></tr>`;
      }
      // Summary row
      varRows += `<tr class="summary-row"><td>Σ</td><td class="num">≈ 0</td><td class="num">${smartFmt(ssd)}</td></tr>`;

      // Empirical rule intervals
      const mu = mean;
      const lo1 = mu - sd, hi1 = mu + sd;
      const lo2 = mu - 2*sd, hi2 = mu + 2*sd;
      const lo3 = mu - 3*sd, hi3 = mu + 3*sd;

      // Count how many values actually fall in each interval (for a reality check)
      let c1 = 0, c2 = 0, c3 = 0;
      values.forEach(v => {
        if (v >= lo1 && v <= hi1) c1++;
        if (v >= lo2 && v <= hi2) c2++;
        if (v >= lo3 && v <= hi3) c3++;
      });
      const p1 = (c1 / n) * 100;
      const p2 = (c2 / n) * 100;
      const p3 = (c3 / n) * 100;

      const intervalCards = `
        <div class="interval-grid">
          <div class="interval-card ic-1">
            <div class="ic-pct">≈68%</div>
            <div class="ic-label">Within 1σ</div>
            <div class="ic-range">${smartFmt(lo1)} – ${smartFmt(hi1)}</div>
            <div class="ic-label" style="margin-top:0.35rem;">your data: ${c1} / ${n} (${fmtNum(Math.round(p1*10)/10, 1)}%)</div>
          </div>
          <div class="interval-card ic-2">
            <div class="ic-pct">≈95%</div>
            <div class="ic-label">Within 2σ</div>
            <div class="ic-range">${smartFmt(lo2)} – ${smartFmt(hi2)}</div>
            <div class="ic-label" style="margin-top:0.35rem;">your data: ${c2} / ${n} (${fmtNum(Math.round(p2*10)/10, 1)}%)</div>
          </div>
          <div class="interval-card ic-3">
            <div class="ic-pct">≈99.7%</div>
            <div class="ic-label">Within 3σ</div>
            <div class="ic-range">${smartFmt(lo3)} – ${smartFmt(hi3)}</div>
            <div class="ic-label" style="margin-top:0.35rem;">your data: ${c3} / ${n} (${fmtNum(Math.round(p3*10)/10, 1)}%)</div>
          </div>
        </div>
      `;

      // Empirical rule diagram
      const empiricalDiagram = `
        <div class="empirical-wrap">
          <div class="dist-bar-title">68-95-99.7 rule (empirical rule) — bell curve reference</div>
          <svg class="empirical-svg" viewBox="0 0 340 110" width="340" height="110" xmlns="http://www.w3.org/2000/svg">
            <!-- baseline -->
            <line x1="20" y1="90" x2="320" y2="90" stroke="#94a3b8" stroke-width="1" />
            <!-- bell curve approximated with a path -->
            <path d="M 20 90 Q 90 90 110 60 Q 150 20 170 20 Q 190 20 230 60 Q 250 90 320 90"
                  fill="none" stroke="#0ea5e9" stroke-width="2" />
            <!-- shaded middle region ±1σ -->
            <path d="M 130 90 Q 145 60 170 30 Q 195 60 210 90 Z" fill="rgba(34,197,94,0.15)" />
            <!-- markers at -3,-2,-1,0,+1,+2,+3 sigma -->
            <line x1="90"  y1="90" x2="90"  y2="97" stroke="#94a3b8" />
            <line x1="130" y1="90" x2="130" y2="97" stroke="#94a3b8" />
            <line x1="150" y1="90" x2="150" y2="97" stroke="#94a3b8" />
            <line x1="170" y1="90" x2="170" y2="97" stroke="#94a3b8" />
            <line x1="190" y1="90" x2="190" y2="97" stroke="#94a3b8" />
            <line x1="210" y1="90" x2="210" y2="97" stroke="#94a3b8" />
            <line x1="250" y1="90" x2="250" y2="97" stroke="#94a3b8" />
            <!-- labels -->
            <text x="90"  y="108" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8" fill="#64748b">−3σ</text>
            <text x="130" y="108" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8" fill="#64748b">−2σ</text>
            <text x="150" y="108" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8" fill="#64748b">−1σ</text>
            <text x="170" y="108" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8" fill="#475569" font-weight="700">x̄</text>
            <text x="190" y="108" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8" fill="#64748b">+1σ</text>
            <text x="210" y="108" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8" fill="#64748b">+2σ</text>
            <text x="250" y="108" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8" fill="#64748b">+3σ</text>
            <!-- percentages -->
            <text x="170" y="82" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="10" fill="#166534" font-weight="700">68%</text>
            <text x="115" y="82" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="9" fill="#92400e" font-weight="700">13.5%</text>
            <text x="225" y="82" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="9" fill="#92400e" font-weight="700">13.5%</text>
            <text x="60"  y="82" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8" fill="#991b1b" font-weight="700">2.35%</text>
            <text x="285" y="82" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8" fill="#991b1b" font-weight="700">2.35%</text>
          </svg>
          <div class="empirical-caption">for a normal distribution, percentages within each standard-deviation band</div>
        </div>
      `;

      // Context
      let ctx = [];
      ctx.push(`🔹 Data type: <strong>${sdWord}</strong>. Formula uses <strong>${denomLabel}</strong> in the denominator.`);
      ctx.push(`🔹 Mean x̄ = <strong>${smartFmt(mean)}</strong>; sum of squared deviations Σ(x − x̄)² = <strong>${smartFmt(ssd)}</strong>.`);
      ctx.push(`🔹 ${varianceSymbol} = ${smartFmt(ssd)} / ${denom} = <strong>${smartFmt(variance)}</strong> (variance, in squared units).`);
      ctx.push(`🔹 ${sdSymbol} = √(${smartFmt(variance)}) = <strong>${smartFmt(sd)}</strong> (in the original units).`);
      if (sd === 0) {
        ctx.push(`🔹 Every value is identical, so there is no spread. Standard deviation is exactly 0.`);
      } else {
        ctx.push(`🔹 Values within 1 standard deviation of the mean: <strong>${smartFmt(mean - sd)} to ${smartFmt(mean + sd)}</strong>.`);
        ctx.push(`🔹 Your data: <strong>${c1} of ${n}</strong> values (${fmtNum(Math.round(p1*10)/10, 1)}%) fall in this range.`);
        if (p1 >= 60 && p1 <= 76) ctx.push(`🔹 This is close to the 68% expected for a normal distribution — the data is roughly bell-shaped.`);
        else if (p1 > 76) ctx.push(`🔹 More than 68% of your data lies within 1σ — the distribution is tighter than normal (platykurtic).`);
        else ctx.push(`🔹 Fewer than 68% of your data lies within 1σ — the distribution is more spread out than normal (leptokurtic), often due to outliers.`);
      }
      if (mode === 'sample') {
        ctx.push(`🔹 Sample SD uses n−1 in the denominator (Bessel's correction) to correct for the bias of estimating population spread from a subset.`);
      } else {
        ctx.push(`🔹 Population SD divides by n because the list is treated as the entire group of interest.`);
      }
      ctx.push(`🔹 Any value more than 2σ from the mean is often considered unusual. In this list: mean ± 2σ = ${smartFmt(lo2)} to ${smartFmt(hi2)}.`);
      if (tableTruncated) {
        ctx.push(`🔹 The variance table shows the first ${tableLimit} values; the sum row uses all ${n}.`);
      }
      ctx.push(`🔹 Range: min = ${smartFmt(min)}, max = ${smartFmt(max)}, range = ${smartFmt(max - min)}.`);

      const html = `
        <div class="result-label">${sdWord} standard deviation (${sdSymbol})</div>
        <div class="cgpa-big-value">${bigValue}<span class="cgpa-big-scale"></span></div>
        <p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:'JetBrains Mono',monospace;">mean ${smartFmt(mean)} · variance ${smartFmt(variance)} · n = ${n}</p>
        <div style="text-align:center;">
          <span class="status-badge ${badgeCls}">✓ ${escapeHtml(badgeLabel)}</span>
        </div>

        <div class="cgpa-summary">
          ${tile1}${tile2}${tile3}${tile4}
        </div>

        <div class="var-table-wrap" style="margin-top:1rem;">
          <div class="formula-label" style="margin-bottom:0.5rem;">Variance table (x, deviation, squared deviation)</div>
          <table class="var-table">
            <thead>
              <tr>
                <th>x</th>
                <th style="text-align:right;">x − x̄</th>
                <th style="text-align:right;">(x − x̄)²</th>
              </tr>
            </thead>
            <tbody>
              ${varRows}
            </tbody>
          </table>
        </div>

        ${empiricalDiagram}

        <div style="margin-top:1rem;">
          <div class="formula-label" style="margin-bottom:0.25rem;">Your data in the standard-deviation intervals</div>
          ${intervalCards}
        </div>

        <div class="steps-block">
          <div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>
          <ol>
            <li>Count values: <strong>n = ${n}</strong>. Sum = <strong>${smartFmt(sum)}</strong>.</li>
            <li>Mean: ${smartFmt(sum)} / ${n} = <strong>${smartFmt(mean)}</strong>.</li>
            <li>For each value, compute the deviation (x − x̄) and its square (x − x̄)².</li>
            <li>Sum the squared deviations: Σ(x − x̄)² = <strong>${smartFmt(ssd)}</strong>.</li>
            <li>Divide by <strong>${denomLabel}</strong>${mode === 'sample' ? ' (Bessel\'s correction for sample)' : ''}: variance = ${smartFmt(ssd)} / ${denom} = <strong>${smartFmt(variance)}</strong>.</li>
            <li>Take the square root: ${sdSymbol} = √(${smartFmt(variance)}) = <strong>${smartFmt(sd)}</strong>.</li>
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
      mode = 'population';
      modeBtns.forEach(b => {
        const on = b.dataset.mode === 'population';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      previewEl.innerHTML = 'Preview: enter a list of numbers';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

    /* ============ Init ============ */
    // Seed with a small BISE-style marks list
    inputEl.value = '65, 72, 58, 80, 72, 45, 68, 72, 90, 55';
    renderPreview();

  })();
