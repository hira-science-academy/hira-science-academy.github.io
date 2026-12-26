'use strict';

/* lcm-gcf-calculator: calculation and result building only.
   Design: assets/tools-ui.css (+ assets/tools-parts.css, assets/calc/lcm-gcf-calculator.css). Helpers: assets/tools-common.js. */
(function () {
        const { trackEvent, parseNum, gcd,
            showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'lcm-gcf-calculator';

    const numbersEl = document.getElementById('numbers');
    const calcBtn   = document.getElementById('calc-btn');
    const resetBtn  = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const section   = document.querySelector('section[aria-label="GCF and LCM calculator inputs"]');
    const answerLive = document.getElementById('answer-live');

    /* ---------- KaTeX rendering helper ---------- */
    function renderMathIn(el) {
      if (!window.renderMathInElement) return;
      renderMathInElement(el, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '\\(', right: '\\)', display: false },
          { left: '\\[', right: '\\]', display: true }
        ],
        throwOnError: false
      });
    }

    /* ---------- Parse and validate ---------- */
    /* Words of a pasted question, such as "Find the GCF and LCM of 20 and 190." */
    const QUESTION_WORDS = /^(what|whats|is|are|find|calculate|the|of|for|and|or|numbers?|gcf|gcd|hcf|lcm|greatest|highest|least|lowest|common|factors?|divisors?|multiples?)$/i;
    function parseIntegers(str) {
      const tokens = String(str).split(/[\s,;&()=:?]+/)
        .map(t => t.replace(/\.$/, ''))
        .filter(t => t !== '' && !QUESTION_WORDS.test(t));
      const nums = [];
      const bad = [];
      tokens.forEach(tok => {
        const cleaned = tok.replace(/^[+\-]/, '');
        if (/^\d+$/.test(cleaned)) {
          const n = parseInt(cleaned, 10);
          if (n > 0) nums.push(n);
          else bad.push(tok);
        } else {
          bad.push(tok);
        }
      });
      const unique = [];
      const seen = new Set();
      let hadDuplicates = false;
      nums.forEach(n => {
        if (!seen.has(n)) { seen.add(n); unique.push(n); }
        else { hadDuplicates = true; }
      });
      return { nums: unique, bad, totalTokens: tokens.length, hadDuplicates };
    }

    /* ---------- LCM and GCF iteratively ---------- */
    function gcfAll(arr) {
      return arr.reduce((a, b) => gcd(a, b));
    }

    function lcmPair(a, b) {
      if (a === 0 || b === 0) return 0;
      return Math.abs(a * b) / gcd(a, b);
    }

    function lcmAll(arr) {
      return arr.reduce((a, b) => lcmPair(a, b));
    }

    /* ---------- Prime factorisation ---------- */
    function primeFactorise(n) {
      const factors = {};
      let x = n;
      let d = 2;
      while (d * d <= x) {
        while (x % d === 0) {
          factors[d] = (factors[d] || 0) + 1;
          x /= d;
        }
        d += (d === 2) ? 1 : 2;
      }
      if (x > 1) factors[x] = (factors[x] || 0) + 1;
      return factors;
    }

    function factorisationString(n) {
      if (n === 1) return '1';
      const f = primeFactorise(n);
      const primes = Object.keys(f).map(Number).sort((a, b) => a - b);
      return primes.map(p => {
        const e = f[p];
        return e === 1 ? String(p) : `${p}^{${e}}`;
      }).join(' \\times ');
    }

    /* ---------- Euclid trace ---------- */
    function euclidTrace(a, b) {
      const steps = [];
      let x = Math.max(a, b);
      let y = Math.min(a, b);
      while (y !== 0) {
        const q = Math.floor(x / y);
        const r = x % y;
        steps.push({ a: x, b: y, q, r });
        x = y;
        y = r;
        if (steps.length > 100) break;
      }
      return { steps, gcf: x };
    }

    /* ---------- Reveal result (mobile-safe scroll, only on success) ---------- */
    const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;


    function announceResult(gcf, lcm) {
      if (!answerLive) return;
      answerLive.textContent = '';
      setTimeout(() => {
        answerLive.textContent = `Result: GCF = ${gcf}, LCM = ${lcm}.`;
      }, 60);
    }

    function legacyCopy(text) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;';
      document.body.appendChild(ta);
      try { ta.focus({ preventScroll: true }); } catch (e) { ta.focus(); }
      ta.select();
      try { ta.setSelectionRange(0, text.length); } catch (e) {}
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      return ok;
    }

    function copyAnswerText(gcf, lcm) {
      const text = `GCF = ${gcf}, LCM = ${lcm}`;
      const fallback = () => showCopied(legacyCopy(text));
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => showCopied(true), fallback);
      } else {
        fallback();
      }
    }

    let copiedTimer;
    function showCopied(ok) {
      const btn = resultPanel.querySelector('.copy-btn');
      if (!btn) return;
      btn.textContent = ok ? 'Copied ✓' : 'Copy failed';
      btn.classList.toggle('copied', !!ok);
      if (answerLive) {
        answerLive.textContent = '';
        setTimeout(() => {
          answerLive.textContent = ok ? 'Answer copied to clipboard.' : 'Could not copy automatically. Please select the result and copy it.';
        }, 60);
      }
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => {
        btn.textContent = 'Copy answer';
        btn.classList.remove('copied');
      }, 1800);
    }

    /* ---------- Main calculate ---------- */
    function calculate() {
      clearAllErrors(section);
      const { nums, bad, hadDuplicates } = parseIntegers(numbersEl.value);

      if (bad.length && nums.length < 2) {
        showError(numbersEl, '“' + bad.slice(0, 3).join(', ') + '” ' + (bad.length === 1 ? 'is not a positive whole number' : 'are not positive whole numbers') + '. Use whole numbers above 0, such as 12, 18.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      if (nums.length === 0) {
        showError(numbersEl, 'Enter at least two positive whole numbers.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      if (nums.length < 2) {
        showError(numbersEl, 'Enter at least two numbers.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      if (nums.length > 10) {
        showError(numbersEl, 'Enter at most 10 numbers.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const G = gcfAll(nums);
      const L = lcmAll(nums);

      if (!Number.isFinite(L) || L > Number.MAX_SAFE_INTEGER) {
        showError(numbersEl, 'The LCM is too large to compute safely. Use smaller numbers.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const badNote = bad.length > 0
        ? `<p style="color:#dc2626;">⚠️ Ignored ${bad.length} invalid token${bad.length === 1 ? '' : 's'}: ${bad.map(esc).join(', ')}.</p>`
        : '';

      const duplicateNote = hadDuplicates
        ? `<p style="color:#0369a1;">ℹ️ Duplicate numbers were combined.</p>`
        : '';

      const euclidBlock = buildEuclidBlock(nums, G);
      const primeTable = buildPrimeTable(nums, G, L);

      let identityNote = '';
      if (nums.length === 2) {
        const [a, b] = nums;
        identityNote = `<p>🔹 Identity check: <span data-katex="\\gcd(${a},${b}) \\times \\operatorname{lcm}(${a},${b}) = ${G} \\times ${L} = ${G * L}"></span>, and <span data-katex="${a} \\times ${b} = ${a * b}"></span>. ${G * L === a * b ? '✓ They match.' : '✗ They do not match — please report this.'}</p>`;
      } else {
        identityNote = `<p>🔹 The identity <span data-katex="\\gcd(a,b) \\times \\operatorname{lcm}(a,b) = a \\times b"></span> holds only for two numbers. With ${nums.length} numbers it does not apply.</p>`;
      }

      const listDisplay = nums.map(n => `<span style="font-family:'JetBrains Mono',monospace;background:#e0f2fe;color:#0369a1;padding:0.1rem 0.45rem;border-radius:0.375rem;font-weight:600;">${n}</span>`).join(' ');

      const html = `
        <div class="answer-box">
          <div class="answer-heading">
            <span>Result</span>
            <button type="button" class="copy-btn" aria-label="Copy answer">Copy answer</button>
          </div>
          <div class="answer-value">GCF = ${G.toLocaleString('en-US')} &nbsp;·&nbsp; LCM = ${L.toLocaleString('en-US')}</div>
          <div class="answer-sub">for the numbers ${nums.join(', ')}</div>
        </div>

        <details class="steps-details" open>
          <summary>Show / Hide step-by-step</summary>
          ${euclidBlock}
          ${primeTable}
        </details>

        <div class="lcm-dual-result">
          <div class="lcm-big-card">
            <div class="lcm-big-label">Greatest Common Factor</div>
            <div class="lcm-big-value">${G.toLocaleString('en-US')}</div>
          </div>
          <div class="lcm-big-card">
            <div class="lcm-big-label">Least Common Multiple</div>
            <div class="lcm-big-value">${L.toLocaleString('en-US')}</div>
          </div>
        </div>

        <div class="lcm-summary">
          <div class="lcm-summary-unit">
            <div class="lcm-summary-value">${nums.length}</div>
            <div class="lcm-summary-label">Numbers entered</div>
          </div>
          <div class="lcm-summary-unit">
            <div class="lcm-summary-value">${G.toLocaleString('en-US')}</div>
            <div class="lcm-summary-label">GCF</div>
          </div>
          <div class="lcm-summary-unit">
            <div class="lcm-summary-value">${L.toLocaleString('en-US')}</div>
            <div class="lcm-summary-label">LCM</div>
          </div>
        </div>

        <div class="lcm-context">
          <p>🔹 Numbers entered: ${listDisplay}</p>
          <p>🔹 GCF (a.k.a. HCF, GCD) = <strong>${G.toLocaleString('en-US')}</strong>. Every number in the list is divisible by ${G}.</p>
          <p>🔹 LCM = <strong>${L.toLocaleString('en-US')}</strong>. ${L} is divisible by every number in the list.</p>
          ${identityNote}
          ${badNote}
          ${duplicateNote}
        </div>
      `;

      showResult(resultPanel, html);
      renderMathIn(resultPanel);
      const copyBtn = resultPanel.querySelector('.copy-btn');
      if (copyBtn) {
        copyBtn.addEventListener('click', () => copyAnswerText(G, L));
      }
      announceResult(G, L);
      trackEvent(CALC_NAME, 'calculate');
    }

    function esc(s) {
      return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    }

    /* ---------- Euclid block ---------- */
    function buildEuclidBlock(nums, G) {
      const [a, b] = nums;
      const { steps } = euclidTrace(a, b);

      if (steps.length === 0) {
        return `<div style="font-size:0.9375rem;color:#475569;">Euclid's algorithm: both numbers equal, <span data-katex="\\gcd(${a},${b}) = ${G}"></span>.</div>`;
      }

      let lines = `\\gcd(${a}, ${b}) \\text{ via Euclid:}\\\\`;
      steps.forEach(s => {
        lines += `${s.a} = ${s.b} \\times ${s.q} + ${s.r}\\\\`;
      });
      lines += `\\gcd(${a}, ${b}) = ${G}`;

      if (nums.length > 2) {
        lines += `\\\\[4pt]\\text{Then apply iteratively: } \\gcd(${G}, ${nums.slice(2).join(', ')}) \\\\`;
        lines += `\\text{Overall GCF} = ${G}`;
      }

      return `
        <div class="formula-label" style="margin-bottom:0.4rem;">GCF — Euclid's algorithm</div>
        <div class="euclid-table"><span data-katex-display="${lines}"></span></div>
      `;
    }

    /* ---------- Prime factorisation table ---------- */
    function buildPrimeTable(nums, G, L) {
      const rows = nums.map(n => {
        return `<li style="font-size:0.9375rem;">
          <span data-katex="${n} = ${factorisationString(n)}"></span>
        </li>`;
      }).join('');

      return `
        <div class="formula-label" style="margin-top:1rem;margin-bottom:0.4rem;">LCM — prime factorisation</div>
        <ol style="padding-left:1.5rem;margin:0.25rem 0;">
          ${rows}
        </ol>
        <p style="font-size:0.875rem;color:#475569;margin-top:0.5rem;">
          <span data-katex="\\gcd = ${G}"></span> (product of the lowest power of each common prime).<br>
          <span data-katex="\\operatorname{lcm} = ${L}"></span> (product of the highest power of each prime that appears).
        </p>
      `;
    }

    /* ---------- Wiring ---------- */
    calcBtn.addEventListener('click', calculate);

    // Enter-key fallback (covers all input fields; ToolsCommon.bindEnterKey kept optional)
    section.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return;
      const t = e.target;
      if (t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'SUMMARY') return;
      e.preventDefault();
      calcBtn.click();
    });

    resetBtn.addEventListener('click', () => {
      numbersEl.value = '';
      clearAllErrors(section);
      hideResult(resultPanel);
      if (answerLive) answerLive.textContent = '';
      trackEvent(CALC_NAME, 'reset');
    });

    document.querySelectorAll('.chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        numbersEl.value = btn.dataset.example;
        calculate();
        if (coarsePointer) numbersEl.blur();
      });
    });

  })();
  
