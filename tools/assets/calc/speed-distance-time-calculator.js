/* speed-distance-time-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';

    /* ============ KaTeX safe helpers ============ */
    function esc(str) {
      return String(str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    }
    function tex(latex, fallbackText) {
      try {
        if (window.katex && typeof window.katex.renderToString === 'function') {
          return window.katex.renderToString(latex, { throwOnError: false, displayMode: false });
        }
      } catch (e) {}
      return '<span class="katex-fallback">' + esc(fallbackText || latex) + '</span>';
    }
    function texBlock(latex, fallbackText) {
      try {
        if (window.katex && typeof window.katex.renderToString === 'function') {
          return window.katex.renderToString(latex, { throwOnError: false, displayMode: true });
        }
      } catch (e) {}
      return '<div class="katex-fallback">' + esc(fallbackText || latex) + '</div>';
    }

    /* Render static article math with KaTeX.
       Uses data-latex attributes on .math-block and .math-inline elements,
       so no raw $...$ delimiters remain as text. */
    function renderStaticMath() {
      if (!window.katex) return;
      try {
        const article = document.querySelector('article');
        if (!article) return;

        // Render block formulas
        article.querySelectorAll('.math-block[data-latex]').forEach(function (el) {
          if (el.querySelector('.katex')) return;
          try {
            el.innerHTML = window.katex.renderToString(el.getAttribute('data-latex'), {
              throwOnError: false,
              displayMode: true
            });
          } catch (e) { /* keep fallback */ }
        });

        // Render inline math
        article.querySelectorAll('.math-inline[data-latex]').forEach(function (el) {
          if (el.querySelector('.katex')) return;
          try {
            el.innerHTML = window.katex.renderToString(el.getAttribute('data-latex'), {
              throwOnError: false,
              displayMode: false
            });
          } catch (e) { /* keep fallback */ }
        });

        // Also auto-render any remaining $...$ in prose (safety net)
        if (window.renderMathInElement) {
          window.renderMathInElement(article, {
            delimiters: [
              { left: '$$', right: '$$', display: true },
              { left: '$', right: '$', display: false }
            ],
            throwOnError: false,
            ignoredTags: ['script','noscript','style','textarea','pre','code']
          });
        }
      } catch (e) { /* silent */ }
    }

    function bootStaticMath() {
      if (window.katex) {
        renderStaticMath();
      } else {
        let tries = 0;
        const timer = setInterval(function () {
          tries++;
          if (window.katex) {
            clearInterval(timer);
            renderStaticMath();
          } else if (tries > 40) {
            clearInterval(timer);
          }
        }, 100);
      }
    }
    if (document.readyState === 'complete') {
      bootStaticMath();
    } else {
      window.addEventListener('load', bootStaticMath);
    }

    const { trackEvent, bindEnterKey, parseNum,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'speed-distance-time-calculator';

    /* ---- Self-contained copy helper (does NOT rely on ToolsCommon observer) ---- */
    async function copyText(text, btn) {
      try {
        await navigator.clipboard.writeText(text);
      } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (_) {}
        document.body.removeChild(ta);
      }
      const original = btn.textContent;
      btn.classList.add('is-copied');
      btn.textContent = '✓ Copied';
      setTimeout(() => {
        btn.classList.remove('is-copied');
        btn.textContent = original;
      }, 1800);
    }

    function attachResultCopy() {
      const old = resultPanel.querySelector('.btn-copy');
      if (old) old.remove();

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-copy mt-3';
      btn.textContent = 'Copy Result';
      btn.setAttribute('aria-label', 'Copy the calculated result');

      btn.addEventListener('click', function () {
        const big = resultPanel.querySelector('.cgpa-big-value');
        const label = resultPanel.querySelector('.result-label');
        if (!big) return;

        const labelText = label ? label.textContent.trim() : 'Result';
        const valueText = big.textContent.replace(/\s+/g, ' ').trim();
        const copyString = labelText + ': ' + valueText;

        copyText(copyString, btn);
        trackEvent(CALC_NAME, 'copy_result');
      });

      resultPanel.appendChild(btn);
    }

    const modeBtns       = document.querySelectorAll('.mode-toggle button');
    const panelSpeed     = document.getElementById('panel-speed');
    const panelDistance  = document.getElementById('panel-distance');
    const panelTime      = document.getElementById('panel-time');

    const sdDistance     = document.getElementById('sd-distance');
    const sdDistanceUnit = document.getElementById('sd-distance-unit');
    const sdTime         = document.getElementById('sd-time');
    const sdTimeUnit     = document.getElementById('sd-time-unit');
    const sdOutUnit      = document.getElementById('sd-out-unit');

    const dsSpeed        = document.getElementById('ds-speed');
    const dsSpeedUnit    = document.getElementById('ds-speed-unit');
    const dsTime         = document.getElementById('ds-time');
    const dsTimeUnit     = document.getElementById('ds-time-unit');
    const dsOutUnit      = document.getElementById('ds-out-unit');

    const tdDistance     = document.getElementById('td-distance');
    const tdDistanceUnit = document.getElementById('td-distance-unit');
    const tdSpeed        = document.getElementById('td-speed');
    const tdSpeedUnit    = document.getElementById('td-speed-unit');
    const tdOutUnit      = document.getElementById('td-out-unit');

    const previewEl      = document.getElementById('live-preview');
    const calcBtn        = document.getElementById('calc-btn');
    const resetBtn       = document.getElementById('reset-btn');
    const resultPanel    = document.getElementById('result-panel');
    const section        = document.querySelector('section[aria-label="Speed distance time calculator inputs"]');
    const siteNav        = document.querySelector('.site-header');

    let mode = 'speed';

    /* ============ Unit conversion constants ============ */
    const DIST_TO_M = { m: 1, km: 1000, mi: 1609.344, ft: 0.3048 };
    const TIME_TO_S = { s: 1, min: 60, h: 3600 };
    const SPEED_TO_MS = { ms: 1, kmh: 1000 / 3600, mph: 0.44704, fts: 0.3048 };
    const SPEED_LABEL = { ms: 'm/s', kmh: 'km/h', mph: 'mph', fts: 'ft/s' };
    const OTHER_SPEED = { kmh: 'ms', ms: 'kmh', mph: 'kmh', fts: 'ms' };
    const OTHER_DIST = { km: 'm', m: 'km', mi: 'km', ft: 'm' };

    function toMetres(v, u) { return v * DIST_TO_M[u]; }
    function toSeconds(v, u) { return v * TIME_TO_S[u]; }
    function toMps(v, u) { return v * SPEED_TO_MS[u]; }
    function fromMps(v, u) { return v / SPEED_TO_MS[u]; }
    function fromMetres(v, u) { return v / DIST_TO_M[u]; }
    function fromSeconds(v, u) { return v / TIME_TO_S[u]; }

    function fmtNum(x, maxDecimals) {
      if (maxDecimals === undefined) maxDecimals = 4;
      if (!Number.isFinite(x)) return '—';
      if (Number.isInteger(x)) return String(x);
      let s = x.toFixed(maxDecimals);
      s = s.replace(/0+$/, '');
      if (s.endsWith('.')) s = s.slice(0, -1);
      return s;
    }
    function round3(x) { return Math.round(x * 1000) / 1000; }

    function prettyTimeFromHours(h) {
      if (!Number.isFinite(h) || h < 0) return '—';
      const totalMin = h * 60;
      const hrs = Math.floor(totalMin / 60);
      const mins = Math.floor(totalMin - hrs * 60);
      const secs = Math.round(((totalMin - hrs * 60) - mins) * 60);
      if (hrs === 0 && mins === 0) return secs + ' s';
      if (hrs === 0) return mins + ' min' + (secs > 0 ? ' ' + secs + ' s' : '');
      return hrs + ' h' + (mins > 0 ? ' ' + mins + ' min' : '');
    }

    function speedScale(mps) {
      const a = Math.abs(mps);
      if (a < 0.5) return 'very slow (slower than a slow walk)';
      if (a < 2) return 'walking pace';
      if (a < 5) return 'jogging pace';
      if (a < 12) return 'sprinting / cycling pace';
      if (a < 20) return 'city-driving speed';
      if (a < 35) return 'motorway speed';
      if (a < 100) return 'high-speed rail range';
      if (a < 340) return 'subsonic aircraft range';
      return 'supersonic / ballistic range';
    }

    const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function revealResult() {
      const box = resultPanel.querySelector('.answer-box');
      if (!box) return;
      const ae = document.activeElement;
      if (coarsePointer && ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) ae.blur();
      const run = (behavior) => {
        const vv = window.visualViewport;
        const vh = vv ? vv.height : window.innerHeight;
        const stickyH = (siteNav && getComputedStyle(siteNav).position === 'sticky') ? siteNav.offsetHeight : 0;
        const topLimit = stickyH + 8;
        const bottomLimit = vh - 80;
        const r = box.getBoundingClientRect();
        if (r.top >= topLimit && r.bottom <= bottomLimit) return;
        const delta = r.top - (stickyH + 12);
        window.scrollBy({ top: delta, left: 0, behavior: reduceMotion ? 'auto' : behavior });
      };
      requestAnimationFrame(() => {
        run('smooth');
        if (coarsePointer) setTimeout(() => run('auto'), 350);
      });
    }

    function announce(text) {
      const live = document.getElementById('answer-live');
      if (!live) return;
      live.textContent = '';
      setTimeout(() => { live.textContent = text; }, 60);
    }

    modeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        modeBtns.forEach(b => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        panelSpeed.classList.toggle('hidden', mode !== 'speed');
        panelDistance.classList.toggle('hidden', mode !== 'distance');
        panelTime.classList.toggle('hidden', mode !== 'time');
        clearAllErrors(section);
        hideResult(resultPanel);
        renderPreview();
      });
    });

    function renderPreview() {
      if (mode === 'speed') {
        const dRaw = sdDistance.value.trim();
        const tRaw = sdTime.value.trim();
        if (dRaw === '' && tRaw === '') { previewEl.innerHTML = 'Preview: enter distance and time'; return; }
        const d = parseNum(dRaw);
        const t = parseNum(tRaw);
        if (!Number.isFinite(d) || !Number.isFinite(t)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (d < 0) { previewEl.innerHTML = 'Preview: distance cannot be negative'; return; }
        if (t <= 0) { previewEl.innerHTML = 'Preview: time must be greater than 0'; return; }
        const dM = toMetres(d, sdDistanceUnit.value);
        const tS = toSeconds(t, sdTimeUnit.value);
        const mps = dM / tS;
        const shown = fromMps(mps, sdOutUnit.value);
        const unitStr = SPEED_LABEL[sdOutUnit.value];
        previewEl.innerHTML = 'Preview: s = <span style="color:#0b1220;">' + esc(fmtNum(round3(shown), 4)) + ' ' + esc(unitStr) + '</span>';
      } else if (mode === 'distance') {
        const sRaw = dsSpeed.value.trim();
        const tRaw = dsTime.value.trim();
        if (sRaw === '' && tRaw === '') { previewEl.innerHTML = 'Preview: enter speed and time'; return; }
        const s = parseNum(sRaw);
        const t = parseNum(tRaw);
        if (!Number.isFinite(s) || !Number.isFinite(t)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (s < 0) { previewEl.innerHTML = 'Preview: speed cannot be negative'; return; }
        if (t < 0) { previewEl.innerHTML = 'Preview: time cannot be negative'; return; }
        const mps = toMps(s, dsSpeedUnit.value);
        const tS = toSeconds(t, dsTimeUnit.value);
        const dM = mps * tS;
        const shown = fromMetres(dM, dsOutUnit.value);
        previewEl.innerHTML = 'Preview: d = <span style="color:#0b1220;">' + esc(fmtNum(round3(shown), 4)) + ' ' + esc(dsOutUnit.value) + '</span>';
      } else {
        const dRaw = tdDistance.value.trim();
        const sRaw = tdSpeed.value.trim();
        if (dRaw === '' && sRaw === '') { previewEl.innerHTML = 'Preview: enter distance and speed'; return; }
        const d = parseNum(dRaw);
        const s = parseNum(sRaw);
        if (!Number.isFinite(d) || !Number.isFinite(s)) { previewEl.innerHTML = 'Preview: enter valid numbers'; return; }
        if (d < 0) { previewEl.innerHTML = 'Preview: distance cannot be negative'; return; }
        if (s <= 0) { previewEl.innerHTML = 'Preview: speed must be greater than 0 (division by zero)'; return; }
        const dM = toMetres(d, tdDistanceUnit.value);
        const mps = toMps(s, tdSpeedUnit.value);
        const tS = dM / mps;
        const shown = fromSeconds(tS, tdOutUnit.value);
        const unitStr = tdOutUnit.value === 'h' ? 'hours' : tdOutUnit.value === 'min' ? 'minutes' : 'seconds';
        previewEl.innerHTML = 'Preview: t = <span style="color:#0b1220;">' + esc(fmtNum(round3(shown), 4)) + ' ' + esc(unitStr) + '</span>';
      }
    }

    [sdDistance, sdTime, dsSpeed, dsTime, tdDistance, tdSpeed].forEach(el => el.addEventListener('input', renderPreview));
    [sdDistanceUnit, sdTimeUnit, sdOutUnit, dsSpeedUnit, dsTimeUnit, dsOutUnit,
     tdDistanceUnit, tdSpeedUnit, tdOutUnit].forEach(el => el.addEventListener('change', () => { hideResult(resultPanel); clearAllErrors(section); renderPreview(); }));

    function calculate() {
      clearAllErrors(section);
      if (mode === 'speed') calcSpeed();
      else if (mode === 'distance') calcDistance();
      else calcTime();
    }

    /* ============ Find speed ============ */
    function calcSpeed() {
      const dRaw = sdDistance.value.trim();
      const tRaw = sdTime.value.trim();
      if (dRaw === '') { showError(sdDistance, 'Enter the distance.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (tRaw === '') { showError(sdTime, 'Enter the time.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const d = parseNum(dRaw);
      const t = parseNum(tRaw);
      if (!Number.isFinite(d)) { showError(sdDistance, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(t)) { showError(sdTime, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (d < 0) { showError(sdDistance, 'Distance cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (t <= 0) { showError(sdTime, 'Time must be greater than 0.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const dUnit = sdDistanceUnit.value;
      const tUnit = sdTimeUnit.value;
      const outUnit = sdOutUnit.value;
      const dM = toMetres(d, dUnit);
      const tS = toSeconds(t, tUnit);
      const mps = dM / tS;
      const kmh = mps * 3.6;
      const shownValue = outUnit === 'kmh' ? kmh : fromMps(mps, outUnit);
      const shownUnit = SPEED_LABEL[outUnit];
      const otherValue = OTHER_SPEED[outUnit] === 'kmh' ? kmh : mps;
      const otherUnit = SPEED_LABEL[OTHER_SPEED[outUnit]];
      const imperial = outUnit === 'mph' || outUnit === 'fts';
      const factorText = outUnit === 'mph' ? '2.23694' : '3.28084';
      const scale = speedScale(mps);

      const step2Math = tex(
        'd = ' + fmtNum(d,4) + '\\text{ ' + dUnit + '} = ' + fmtNum(dM,4) + '\\text{ m}\\quad t = ' + fmtNum(t,4) + '\\text{ ' + tUnit + '} = ' + fmtNum(tS,4) + '\\text{ s}',
        'd = ' + fmtNum(d,4) + ' ' + dUnit + ' = ' + fmtNum(dM,4) + ' m, t = ' + fmtNum(t,4) + ' ' + tUnit + ' = ' + fmtNum(tS,4) + ' s'
      );
      const step3Math = tex(
        '\\dfrac{' + fmtNum(dM,4) + '}{' + fmtNum(tS,4) + '} = \\mathbf{' + fmtNum(round3(mps),4) + '}\\text{ m/s}',
        fmtNum(dM,4) + ' / ' + fmtNum(tS,4) + ' = ' + fmtNum(round3(mps),4) + ' m/s'
      );
      const step4Math = tex(
        fmtNum(round3(mps),4) + ' \\times 3.6 = \\mathbf{' + fmtNum(round3(kmh),4) + '}\\text{ km/h}',
        fmtNum(round3(mps),4) + ' × 3.6 = ' + fmtNum(round3(kmh),4) + ' km/h'
      );
      const formulaMath = texBlock('s = \\dfrac{d}{t}', 's = d / t');

      const html = '' +
        '<div class="answer-box" id="answer-box">' +
          '<div class="result-label">Speed (s = d / t)</div>' +
          '<div class="cgpa-big-value">' + esc(fmtNum(round3(shownValue),4)) + '<span class="cgpa-big-scale">' + esc(shownUnit) + '</span></div>' +
          '<p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:\'JetBrains Mono\',monospace;">Equivalent: ' + esc(fmtNum(round3(otherValue),4)) + ' ' + esc(otherUnit) + '</p>' +
          '<div style="text-align:center;"><span class="status-badge status-ok">✓ Speed computed</span></div>' +
          '<div class="cgpa-summary">' +
            '<div class="cgpa-summary-unit"><div class="cgpa-summary-value">' + esc(fmtNum(d,4)) + '</div><div class="cgpa-summary-label">Distance (' + esc(dUnit) + ')</div></div>' +
            '<div class="cgpa-summary-unit"><div class="cgpa-summary-value">' + esc(fmtNum(t,4)) + '</div><div class="cgpa-summary-label">Time (' + esc(tUnit) + ')</div></div>' +
            '<div class="cgpa-summary-unit"><div class="cgpa-summary-value">' + esc(fmtNum(round3(shownValue),4)) + '</div><div class="cgpa-summary-label">Speed (' + esc(shownUnit) + ')</div></div>' +
            '<div class="cgpa-summary-unit"><div class="cgpa-summary-value">' + esc(fmtNum(round3(otherValue),4)) + '</div><div class="cgpa-summary-label">Speed (' + esc(otherUnit) + ')</div></div>' +
          '</div>' +
          '<div class="steps-block">' +
            '<div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>' +
            '<ol>' +
              '<li>Formula: <span class="step-math">' + formulaMath + '</span></li>' +
              '<li>Convert to matching SI units: <span class="step-math">' + step2Math + '</span></li>' +
              '<li>Speed in m/s: <span class="step-math">' + step3Math + '</span></li>' +
              '<li>Convert to km/h: <span class="step-math">' + step4Math + '</span></li>' +
              (imperial ? '<li>Convert m/s to ' + esc(shownUnit) + ': ' + esc(fmtNum(round3(mps),4)) + ' × ' + factorText + ' = <strong>' + esc(fmtNum(round3(shownValue),4)) + ' ' + esc(shownUnit) + '</strong></li>' : '') +
              '<li>Result (in your chosen unit): <strong>' + esc(fmtNum(round3(shownValue),4)) + ' ' + esc(shownUnit) + '</strong>.</li>' +
            '</ol>' +
          '</div>' +
          '<div class="cgpa-context">' +
            '<p>🔹 Speed: <strong>' + esc(fmtNum(round3(shownValue),4)) + ' ' + esc(shownUnit) + '</strong> (= ' + esc(fmtNum(round3(otherValue),4)) + ' ' + esc(otherUnit) + ').</p>' +
            '<p>🔹 Scale: this is <strong>' + esc(scale) + '</strong>.</p>' +
            '<p>🔹 Conversion factor used: 1 m/s = 3.6 km/h (equivalently, 1 km/h = 5/18 m/s).' + (imperial ? ' 1 mph = 1.609344 km/h = 0.44704 m/s.' : '') + '</p>' +
            '<p>🔹 This is an average speed. Real journeys usually involve varying instantaneous speeds.</p>' +
          '</div>' +
        '</div>';

      showResult(resultPanel, html);
      attachResultCopy();
      trackEvent(CALC_NAME, 'calculate');
      announce('Speed: ' + fmtNum(round3(shownValue),4) + ' ' + shownUnit);
      revealResult();
    }

    /* ============ Find distance ============ */
    function calcDistance() {
      const sRaw = dsSpeed.value.trim();
      const tRaw = dsTime.value.trim();
      if (sRaw === '') { showError(dsSpeed, 'Enter the speed.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (tRaw === '') { showError(dsTime, 'Enter the time.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const s = parseNum(sRaw);
      const t = parseNum(tRaw);
      if (!Number.isFinite(s)) { showError(dsSpeed, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(t)) { showError(dsTime, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (s < 0) { showError(dsSpeed, 'Speed cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (t < 0) { showError(dsTime, 'Time cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const sUnit = dsSpeedUnit.value;
      const tUnit = dsTimeUnit.value;
      const outUnit = dsOutUnit.value;
      const mps = toMps(s, sUnit);
      const tS = toSeconds(t, tUnit);
      const dM = mps * tS;
      const dKm = dM / 1000;
      const shownValue = fromMetres(dM, outUnit);
      const shownUnit = outUnit;
      const otherUnit = OTHER_DIST[outUnit];
      const otherValue = fromMetres(dM, otherUnit);
      const imperial = outUnit === 'mi' || outUnit === 'ft';

      const step2Math = tex(
        's = ' + fmtNum(s,4) + '\\text{ ' + (SPEED_LABEL[sUnit]) + '} = ' + fmtNum(round3(mps),4) + '\\text{ m/s}\\quad t = ' + fmtNum(t,4) + '\\text{ ' + tUnit + '} = ' + fmtNum(tS,4) + '\\text{ s}',
        's = ' + fmtNum(s,4) + ' ' + (SPEED_LABEL[sUnit]) + ' = ' + fmtNum(round3(mps),4) + ' m/s, t = ' + fmtNum(t,4) + ' ' + tUnit + ' = ' + fmtNum(tS,4) + ' s'
      );
      const step3Math = tex(
        fmtNum(round3(mps),4) + ' \\times ' + fmtNum(tS,4) + ' = \\mathbf{' + fmtNum(round3(dM),4) + '}\\text{ m}',
        fmtNum(round3(mps),4) + ' × ' + fmtNum(tS,4) + ' = ' + fmtNum(round3(dM),4) + ' m'
      );
      const step4Math = tex(
        '\\dfrac{' + fmtNum(round3(dM),4) + '}{1000} = \\mathbf{' + fmtNum(round3(dKm),4) + '}\\text{ km}',
        fmtNum(round3(dM),4) + ' / 1000 = ' + fmtNum(round3(dKm),4) + ' km'
      );
      const formulaMath = texBlock('d = s \\times t', 'd = s × t');

      const html = '' +
        '<div class="answer-box" id="answer-box">' +
          '<div class="result-label">Distance (d = s × t)</div>' +
          '<div class="cgpa-big-value">' + esc(fmtNum(round3(shownValue),4)) + '<span class="cgpa-big-scale">' + esc(shownUnit) + '</span></div>' +
          '<p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:\'JetBrains Mono\',monospace;">Equivalent: ' + esc(fmtNum(round3(otherValue),4)) + ' ' + esc(otherUnit) + '</p>' +
          '<div style="text-align:center;"><span class="status-badge status-ok">✓ Distance computed</span></div>' +
          '<div class="cgpa-summary">' +
            '<div class="cgpa-summary-unit"><div class="cgpa-summary-value">' + esc(fmtNum(s,4)) + '</div><div class="cgpa-summary-label">Speed (' + esc(SPEED_LABEL[sUnit]) + ')</div></div>' +
            '<div class="cgpa-summary-unit"><div class="cgpa-summary-value">' + esc(fmtNum(t,4)) + '</div><div class="cgpa-summary-label">Time (' + esc(tUnit) + ')</div></div>' +
            '<div class="cgpa-summary-unit"><div class="cgpa-summary-value">' + esc(fmtNum(round3(shownValue),4)) + '</div><div class="cgpa-summary-label">Distance (' + esc(shownUnit) + ')</div></div>' +
            '<div class="cgpa-summary-unit"><div class="cgpa-summary-value">' + esc(fmtNum(round3(otherValue),4)) + '</div><div class="cgpa-summary-label">Distance (' + esc(otherUnit) + ')</div></div>' +
          '</div>' +
          '<div class="steps-block">' +
            '<div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>' +
            '<ol>' +
              '<li>Formula: <span class="step-math">' + formulaMath + '</span></li>' +
              '<li>Convert to SI: <span class="step-math">' + step2Math + '</span></li>' +
              '<li>Distance in metres: <span class="step-math">' + step3Math + '</span></li>' +
              '<li>Distance in kilometres: <span class="step-math">' + step4Math + '</span></li>' +
              (imperial ? '<li>Distance in ' + (outUnit === 'mi' ? 'miles' : 'feet') + ': ' + esc(fmtNum(round3(dM),4)) + ' ÷ ' + DIST_TO_M[outUnit] + ' = <strong>' + esc(fmtNum(round3(shownValue),4)) + ' ' + outUnit + '</strong></li>' : '') +
              '<li>Result (in your chosen unit): <strong>' + esc(fmtNum(round3(shownValue),4)) + ' ' + esc(shownUnit) + '</strong>.</li>' +
            '</ol>' +
          '</div>' +
          '<div class="cgpa-context">' +
            '<p>🔹 Distance: <strong>' + esc(fmtNum(round3(shownValue),4)) + ' ' + esc(shownUnit) + '</strong> (= ' + esc(fmtNum(round3(otherValue),4)) + ' ' + esc(otherUnit) + ').</p>' +
            '<p>🔹 Assuming constant speed. Real journeys with stops and speed changes cover less than the ideal d = s × t.</p>' +
            '<p>🔹 Unit note: keeping speed in m/s and time in s gives distance in m directly. km/h × hours gives km directly, and mph × hours gives miles directly.</p>' +
          '</div>' +
        '</div>';

      showResult(resultPanel, html);
      attachResultCopy();
      trackEvent(CALC_NAME, 'calculate');
      announce('Distance: ' + fmtNum(round3(shownValue),4) + ' ' + shownUnit);
      revealResult();
    }

    /* ============ Find time ============ */
    function calcTime() {
      const dRaw = tdDistance.value.trim();
      const sRaw = tdSpeed.value.trim();
      if (dRaw === '') { showError(tdDistance, 'Enter the distance.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (sRaw === '') { showError(tdSpeed, 'Enter the speed.'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const d = parseNum(dRaw);
      const s = parseNum(sRaw);
      if (!Number.isFinite(d)) { showError(tdDistance, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (!Number.isFinite(s)) { showError(tdSpeed, 'Enter a valid number.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (d < 0) { showError(tdDistance, 'Distance cannot be negative.'); trackEvent(CALC_NAME, 'invalid_input'); return; }
      if (s <= 0) { showError(tdSpeed, 'Speed must be greater than 0 (division by zero).'); trackEvent(CALC_NAME, 'invalid_input'); return; }

      const dUnit = tdDistanceUnit.value;
      const sUnit = tdSpeedUnit.value;
      const outUnit = tdOutUnit.value;
      const dM = toMetres(d, dUnit);
      const mps = toMps(s, sUnit);
      const tS = dM / mps;
      const tMin = tS / 60;
      const tH = tS / 3600;
      const shownValue = outUnit === 'h' ? tH : outUnit === 'min' ? tMin : tS;
      const shownUnit = outUnit;
      const pretty = prettyTimeFromHours(tH);

      const step2Math = tex(
        'd = ' + fmtNum(d,4) + '\\text{ ' + dUnit + '} = ' + fmtNum(dM,4) + '\\text{ m}\\quad s = ' + fmtNum(s,4) + '\\text{ ' + (SPEED_LABEL[sUnit]) + '} = ' + fmtNum(round3(mps),4) + '\\text{ m/s}',
        'd = ' + fmtNum(d,4) + ' ' + dUnit + ' = ' + fmtNum(dM,4) + ' m, s = ' + fmtNum(s,4) + ' ' + (SPEED_LABEL[sUnit]) + ' = ' + fmtNum(round3(mps),4) + ' m/s'
      );
      const step3Math = tex(
        '\\dfrac{' + fmtNum(dM,4) + '}{' + fmtNum(round3(mps),4) + '} = \\mathbf{' + fmtNum(round3(tS),4) + '}\\text{ s}',
        fmtNum(dM,4) + ' / ' + fmtNum(round3(mps),4) + ' = ' + fmtNum(round3(tS),4) + ' s'
      );
      const step4Math = tex(
        '\\dfrac{' + fmtNum(round3(tS),4) + '}{60} = \\mathbf{' + fmtNum(round3(tMin),4) + '}\\text{ min}',
        fmtNum(round3(tS),4) + ' / 60 = ' + fmtNum(round3(tMin),4) + ' min'
      );
      const step5Math = tex(
        '\\dfrac{' + fmtNum(round3(tS),4) + '}{3600} = \\mathbf{' + fmtNum(round3(tH),4) + '}\\text{ h}',
        fmtNum(round3(tS),4) + ' / 3600 = ' + fmtNum(round3(tH),4) + ' h'
      );
      const formulaMath = texBlock('t = \\dfrac{d}{s}', 't = d / s');

      const html = '' +
        '<div class="answer-box" id="answer-box">' +
          '<div class="result-label">Time (t = d / s)</div>' +
          '<div class="cgpa-big-value">' + esc(fmtNum(round3(shownValue),4)) + '<span class="cgpa-big-scale">' + esc(shownUnit) + '</span></div>' +
          '<p style="text-align:center;font-size:0.875rem;color:#64748b;margin-top:0.5rem;font-family:\'JetBrains Mono\',monospace;">Equivalent: ' + esc(fmtNum(round3(tH),4)) + ' h · ' + esc(fmtNum(round3(tMin),4)) + ' min · ' + esc(fmtNum(round3(tS),4)) + ' s</p>' +
          '<div style="text-align:center;"><span class="status-badge status-ok">✓ Time computed · ' + esc(pretty) + '</span></div>' +
          '<div class="cgpa-summary">' +
            '<div class="cgpa-summary-unit"><div class="cgpa-summary-value">' + esc(fmtNum(d,4)) + '</div><div class="cgpa-summary-label">Distance (' + esc(dUnit) + ')</div></div>' +
            '<div class="cgpa-summary-unit"><div class="cgpa-summary-value">' + esc(fmtNum(s,4)) + '</div><div class="cgpa-summary-label">Speed (' + esc(SPEED_LABEL[sUnit]) + ')</div></div>' +
            '<div class="cgpa-summary-unit"><div class="cgpa-summary-value">' + esc(fmtNum(round3(tH),4)) + '</div><div class="cgpa-summary-label">Hours</div></div>' +
            '<div class="cgpa-summary-unit"><div class="cgpa-summary-value">' + esc(fmtNum(round3(tMin),4)) + '</div><div class="cgpa-summary-label">Minutes</div></div>' +
          '</div>' +
          '<div class="steps-block">' +
            '<div class="formula-label" style="margin-bottom:0.5rem;">Step-by-step</div>' +
            '<ol>' +
              '<li>Formula: <span class="step-math">' + formulaMath + '</span></li>' +
              '<li>Convert to SI: <span class="step-math">' + step2Math + '</span></li>' +
              '<li>Time in seconds: <span class="step-math">' + step3Math + '</span></li>' +
              '<li>Convert to minutes: <span class="step-math">' + step4Math + '</span></li>' +
              '<li>Convert to hours: <span class="step-math">' + step5Math + '</span></li>' +
              '<li>Result (in your chosen unit): <strong>' + esc(fmtNum(round3(shownValue),4)) + ' ' + esc(shownUnit) + '</strong> (≈ ' + esc(pretty) + ').</li>' +
            '</ol>' +
          '</div>' +
          '<div class="cgpa-context">' +
            '<p>🔹 Time: <strong>' + esc(fmtNum(round3(shownValue),4)) + ' ' + esc(shownUnit) + '</strong>, which is approximately <strong>' + esc(pretty) + '</strong>.</p>' +
            '<p>🔹 Assumes constant speed throughout. Traffic, stops and acceleration would increase the real travel time.</p>' +
            '<p>🔹 For mixed-unit answers (e.g. "2 h 30 min"), the tool reports the human-readable form above the summary tiles.</p>' +
          '</div>' +
        '</div>';

      showResult(resultPanel, html);
      attachResultCopy();
      trackEvent(CALC_NAME, 'calculate');
      announce('Time: ' + fmtNum(round3(shownValue),4) + ' ' + shownUnit);
      revealResult();
    }

    calcBtn.addEventListener('click', calculate);
    bindEnterKey(section, calcBtn);

    resetBtn.addEventListener('click', () => {
      [sdDistance, sdTime, dsSpeed, dsTime, tdDistance, tdSpeed].forEach(el => { el.value = ''; });
      [sdDistanceUnit, sdTimeUnit, sdOutUnit, dsSpeedUnit, dsTimeUnit, dsOutUnit,
       tdDistanceUnit, tdSpeedUnit, tdOutUnit].forEach(el => {
        if (el.id === 'sd-out-unit') el.value = 'kmh';
        else if (el.id === 'ds-out-unit') el.value = 'km';
        else if (el.id === 'td-out-unit') el.value = 'h';
        else if (el.id === 'sd-time-unit' || el.id === 'ds-time-unit') el.value = 'h';
        else if (el.id === 'sd-distance-unit' || el.id === 'td-distance-unit') el.value = 'km';
        else if (el.id === 'ds-speed-unit' || el.id === 'td-speed-unit') el.value = 'kmh';
      });
      mode = 'speed';
      modeBtns.forEach(b => {
        const active = b.dataset.mode === 'speed';
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      panelSpeed.classList.remove('hidden');
      panelDistance.classList.add('hidden');
      panelTime.classList.add('hidden');
      previewEl.innerHTML = 'Preview: enter distance and time';
      clearAllErrors(section);
      hideResult(resultPanel);
      trackEvent(CALC_NAME, 'reset');
    });

    const btn = (document.getElementById('mobile-menu-button') || document.createElement('div'));
    const menu = (document.getElementById('mobile-menu') || document.createElement('div'));
    const io = (document.getElementById('menu-icon-open') || document.createElement('div'));
    const ic = (document.getElementById('menu-icon-close') || document.createElement('div'));
    if (btn && menu) btn.addEventListener('click', () => {
      const hidden = menu.classList.toggle('hidden');
      btn.setAttribute('aria-expanded', hidden ? 'false' : 'true');
      if (io) io.classList.toggle('hidden', !hidden);
      if (ic) ic.classList.toggle('hidden', hidden);
    });
    const btt = (document.getElementById('backToTop') || document.createElement('div'));
    if (btt) {
      const updateBtt = () => {
        if (window.pageYOffset > 400) btt.classList.add('show');
        else btt.classList.remove('show');
      };
      window.addEventListener('scroll', updateBtt, { passive: true });
      btt.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }));
      btt.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); btt.click(); }
      });
    }
  })();
