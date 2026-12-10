/* scientific-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent, formatNumber, showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'scientific-calculator';

    const calcSection  = document.getElementById('calc-section');
    const displayEl    = document.getElementById('sci-display');
    const previewEl    = document.getElementById('sci-preview');
    const hintEl       = document.getElementById('angle-hint');
    const resultPanel  = document.getElementById('result-panel');
    const historyEl    = document.getElementById('sci-history');
    const memBadge     = document.getElementById('memory-badge');
    const resetBtn     = document.getElementById('reset-btn');
    const clearHistBtn = document.getElementById('clear-history');
    const modeButtons  = document.querySelectorAll('.mode-toggle button');
    const siteNav      = document.querySelector('.site-header');
    const answerLive   = document.getElementById('answer-live');

    let expression = '';
    let angleMode = 'DEG';
    let lastAns = 0;
    let memory = 0;
    let justEvaluated = false;
    const history = [];
    const MAX_HISTORY = 20;
    const MAX_LEN = 200;

    /* ---------- Reveal result (mobile-safe scroll, only on success) ---------- */
    const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function revealResult() {
      const box = resultPanel.querySelector('.answer-box');
      if (!box) return;
      const ae = document.activeElement;
      if (coarsePointer && ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) ae.blur(); // close keyboard
      const run = (behavior) => {
        const vv = window.visualViewport;
        const vh = vv ? vv.height : window.innerHeight;
        const stickyH = (siteNav && getComputedStyle(siteNav).position === 'sticky') ? siteNav.offsetHeight : 0;
        const topLimit = stickyH + 8;
        const bottomLimit = vh - 80;
        const r = box.getBoundingClientRect();
        if (r.top >= topLimit && r.bottom <= bottomLimit) return;
        window.scrollBy({ top: r.top - (stickyH + 12), left: 0, behavior: reduceMotion ? 'auto' : behavior });
      };
      requestAnimationFrame(() => {
        run('smooth');
        if (coarsePointer) setTimeout(() => run('auto'), 350);
      });
    }

    function announce(text) {
      if (!answerLive) return;
      answerLive.textContent = '';
      setTimeout(() => { answerLive.textContent = text; }, 60);
    }

    /* ---------- Copy answer ---------- */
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

    /* ---------- KaTeX helpers ---------- */
    function katexReady() {
      return typeof window.katex !== 'undefined' && typeof window.katex.render === 'function';
    }
    function renderKatexInto(el, latex, displayMode) {
      if (!el) return;
      if (!katexReady()) { el.textContent = latex; return; }
      try {
        window.katex.render(latex, el, { throwOnError: false, displayMode: !!displayMode });
      } catch (e) { el.textContent = latex; }
    }
    function autoRenderBodyMath(root) {
      if (!katexReady()) return;
      if (typeof window.renderMathInElement !== 'function') return;
      window.renderMathInElement(root, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '\\(', right: '\\)', display: false }
        ],
        ignoredTags: ['script','noscript','style','textarea','pre','code'],
        throwOnError: false
      });
    }

    /* =====================================================
       Expression evaluator (no eval)
       ===================================================== */
    class CalcError extends Error { constructor(code) { super(code); this.code = code; } }

    const NAMES = ['asin','acos','atan','sqrt','sin','cos','tan','log','exp','abs','ln','pi','e'];

    function tokenize(src) {
      const s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/√/g, 'sqrt').toLowerCase();
      const tokens = [];
      let i = 0;
      while (i < s.length) {
        const c = s[i];
        if (/\s/.test(c)) { i++; continue; }
        if (/[0-9.]/.test(c)) {
          let j = i, dots = 0;
          while (j < s.length && /[0-9.]/.test(s[j])) { if (s[j] === '.') dots++; j++; }
          const t = s.slice(i, j);
          if (dots > 1 || t === '.') throw new CalcError('syntax');
          tokens.push({ t: 'num', v: parseFloat(t) });
          i = j; continue;
        }
        if (/[a-z]/.test(c)) {
          let j = i;
          while (j < s.length && /[a-z]/.test(s[j])) j++;
          let rest = s.slice(i, j);
          while (rest) {
            const nm = NAMES.find(n => rest.startsWith(n));
            if (!nm) throw new CalcError('unknown');
            tokens.push({ t: 'id', v: nm });
            rest = rest.slice(nm.length);
          }
          i = j; continue;
        }
        if ('+-*/^()!'.includes(c)) { tokens.push({ t: c }); i++; continue; }
        throw new CalcError('syntax');
      }
      return tokens;
    }

    function power(b, e) {
      if (b === 0 && e === 0) throw new CalcError('zero0');
      if (b === 0 && e < 0) throw new CalcError('div0');
      if (b < 0 && !Number.isInteger(e)) {
        for (let q = 3; q <= 99; q += 2) {
          const pq = e * q;
          if (Math.abs(pq - Math.round(pq)) < 1e-9) {
            const mag = Math.pow(-b, e);
            return (Math.abs(Math.round(pq)) % 2 === 0) ? mag : -mag;
          }
        }
        throw new CalcError('real');
      }
      const r = Math.pow(b, e);
      if (!Number.isFinite(r)) throw new CalcError('overflow');
      return r;
    }

    function factorial(n) {
      if (!Number.isInteger(n) || n < 0 || n > 170) throw new CalcError('fact');
      let r = 1;
      for (let k = 2; k <= n; k++) r *= k;
      return r;
    }

    function evaluate(src, deg) {
      const tokens = tokenize(src);
      let p = 0;
      const peek = () => tokens[p];
      const next = () => tokens[p++];
      const toRad = x => deg ? x * Math.PI / 180 : x;
      const fromRad = x => deg ? x * 180 / Math.PI : x;
      const snap = x => Math.abs(x) < 1e-14 ? 0 : x;

      function applyFn(name, a) {
        switch (name) {
          case 'sin': return snap(Math.sin(toRad(a)));
          case 'cos': return snap(Math.cos(toRad(a)));
          case 'tan': {
            if (deg) {
              const m = ((a % 180) + 180) % 180;
              if (Math.abs(m - 90) < 1e-9) throw new CalcError('tan');
            } else if (Math.abs(Math.cos(a)) < 1e-15) throw new CalcError('tan');
            return snap(Math.tan(toRad(a)));
          }
          case 'asin': if (Math.abs(a) > 1) throw new CalcError('inv'); return fromRad(Math.asin(a));
          case 'acos': if (Math.abs(a) > 1) throw new CalcError('inv'); return fromRad(Math.acos(a));
          case 'atan': return fromRad(Math.atan(a));
          case 'log': if (a <= 0) throw new CalcError('log'); return Math.log10(a);
          case 'ln':  if (a <= 0) throw new CalcError('log'); return Math.log(a);
          case 'sqrt': if (a < 0) throw new CalcError('sqrt'); return Math.sqrt(a);
          case 'exp': { const r = Math.exp(a); if (!Number.isFinite(r)) throw new CalcError('overflow'); return r; }
          case 'abs': return Math.abs(a);
        }
        throw new CalcError('unknown');
      }

      const startsPrimary = tk => tk && (tk.t === 'num' || tk.t === 'id' || tk.t === '(');

      function parseExpr() {
        let v = parseTerm();
        while (peek() && (peek().t === '+' || peek().t === '-')) {
          const op = next().t;
          const r = parseTerm();
          v = op === '+' ? v + r : v - r;
        }
        return v;
      }
      function parseTerm() {
        let v = parseUnary();
        for (;;) {
          const tk = peek();
          if (!tk) break;
          if (tk.t === '*') { next(); v *= parseUnary(); }
          else if (tk.t === '/') { next(); const d = parseUnary(); if (d === 0) throw new CalcError('div0'); v /= d; }
          else if (startsPrimary(tk)) { v *= parseUnary(); }
          else break;
        }
        return v;
      }
      function parseUnary() {
        const tk = peek();
        if (tk && tk.t === '-') { next(); return -parseUnary(); }
        if (tk && tk.t === '+') { next(); return parseUnary(); }
        return parsePower();
      }
      function parsePower() {
        const base = parsePostfix();
        const tk = peek();
        if (tk && tk.t === '^') { next(); return power(base, parseExponent()); }
        return base;
      }
      function parseExponent() {
        const tk = peek();
        if (tk && tk.t === '-') { next(); return -parseExponent(); }
        if (tk && tk.t === '+') { return parseExponent(); }
        return parsePower();
      }
      function parsePostfix() {
        let v = parsePrimary();
        while (peek() && peek().t === '!') { next(); v = factorial(v); }
        return v;
      }
      function parsePrimary() {
        const tk = next();
        if (!tk) throw new CalcError('syntax');
        if (tk.t === 'num') return tk.v;
        if (tk.t === '(') {
          const v = parseExpr();
          if (!peek() || peek().t !== ')') throw new CalcError('paren');
          next();
          return v;
        }
        if (tk.t === 'id') {
          if (tk.v === 'pi') return Math.PI;
          if (tk.v === 'e') return Math.E;
          if (!peek() || peek().t !== '(') throw new CalcError('fn');
          next();
          const a = parseExpr();
          if (!peek() || peek().t !== ')') throw new CalcError('paren');
          next();
          return applyFn(tk.v, a);
        }
        throw new CalcError('syntax');
      }

      const value = parseExpr();
      if (p < tokens.length) throw new CalcError(tokens[p].t === ')' ? 'extra' : 'syntax');
      return value;
    }

    function compute(expr) {
      const v = evaluate(expr, angleMode === 'DEG');
      if (!Number.isFinite(v)) throw new CalcError('overflow');
      return Number(v.toPrecision(15));
    }

    function balanced(expr) {
      const open = (expr.match(/\(/g) || []).length;
      const close = (expr.match(/\)/g) || []).length;
      return { open, close, text: close < open ? expr + ')'.repeat(open - close) : expr };
    }

    const MESSAGES = {
      div0: 'Division by zero is not allowed.',
      sqrt: 'Square root of a negative number is not a real number.',
      log: 'Logarithm is defined only for positive numbers.',
      real: 'No real result: a negative base cannot have this fractional exponent.',
      tan: 'Tangent is undefined at this angle.',
      inv: 'Inverse sine and cosine accept values from -1 to 1.',
      fact: 'Factorial needs a whole number from 0 to 170.',
      zero0: '0^0 is undefined.',
      overflow: 'The result is too large to display.',
      paren: 'Missing a closing bracket.',
      extra: 'Too many closing brackets. Check your expression.',
      fn: 'Add brackets after a function, for example sin(30).',
      unknown: 'Unknown function or symbol.',
      syntax: 'Check your expression: a number or operator looks out of place.'
    };
    function friendly(err) { return MESSAGES[err && err.code] || MESSAGES.syntax; }

    /* ---------- Helpers ---------- */
    function toExpr(v) {
      let s = String(Number(Number(v).toPrecision(15)));
      if (/e/i.test(s)) {
        const parts = s.toLowerCase().split('e');
        return '(' + parts[0] + '*10^(' + Number(parts[1]) + '))';
      }
      return v < 0 ? '(' + s + ')' : s;
    }
    function pretty(s) {
      return s.replace(/\*/g, '×').replace(/\//g, '÷').replace(/sqrt\(/g, '√(').replace(/pi/g, 'π');
    }
    function escapeHtml(s) {
      return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    }
    
    function latexExpression(s) {
      let t = String(s)
        .replace(/×/g, '*').replace(/÷/g, '/').replace(/π/g, '\\pi ');
        
      let out = '';
      let i = 0;
      while (i < t.length) {
        if (t.startsWith('sqrt(', i)) {
          let depth = 1; let j = i + 5;
          while (j < t.length && depth > 0) {
            if (t[j] === '(') depth++;
            else if (t[j] === ')') depth--;
            j++;
          }
          const inner = t.slice(i + 5, j - 1);
          out += '\\sqrt{' + latexExpression(inner) + '}';
          i = j;
          continue;
        }
        if (t.startsWith('pi', i) && (i === 0 || /[^a-zA-Z]/.test(t[i-1]))) {
          out += '\\pi '; i += 2; continue;
        }
        if (/[a-zA-Z]/.test(t[i])) {
          const m = t.slice(i).match(/^(asin|acos|atan|sin|cos|tan|log|ln|exp|abs)/);
          if (m) {
            const name = m[1];
            const map = { sin:'\\sin', cos:'\\cos', tan:'\\tan', asin:'\\arcsin', acos:'\\arccos', atan:'\\arctan', log:'\\log', ln:'\\ln', exp:'\\exp', abs:'\\left|' };
            if (name === 'abs') {
              let j = i + 3;
              if (t[j] === '(') {
                let depth = 1; let k = j + 1;
                while (k < t.length && depth > 0) {
                  if (t[k] === '(') depth++;
                  else if (t[k] === ')') depth--;
                  k++;
                }
                const inner = t.slice(j + 1, k - 1);
                out += '\\left|' + latexExpression(inner) + '\\right|';
                i = k;
                continue;
              }
            }
            out += map[name] + ' ';
            i += name.length;
            continue;
          }
          out += t[i]; i++; continue;
        }
        if (t[i] === '*') { out += '\\cdot '; i++; continue; }
        if (t[i] === '^') { out += '^{'; i++;
          let j = i;
          if (t[j] === '(') {
            let depth = 1; j++;
            while (j < t.length && depth > 0) {
              if (t[j] === '(') depth++;
              else if (t[j] === ')') depth--;
              j++;
            }
            out += latexExpression(t.slice(i, j)) + '}';
            i = j;
          } else {
            let m = t.slice(j).match(/^[-+]?(\d*\.?\d+|pi|[a-zA-Z]+)/);
            if (m) { out += latexExpression(m[0]) + '}'; i += m[0].length; }
            else { out += '}'; }
          }
          continue;
        }
        if (t[i] === '!') { out += '!'; i++; continue; }
        out += t[i]; i++;
      }
      return out;
    }

    /* ---------- Display ---------- */
    function updatePreview() {
      previewEl.textContent = '';
      if (expression === '' || !/[^0-9.]/.test(expression)) return;
      try {
        const b = balanced(expression);
        if (b.close > b.open) return;
        previewEl.textContent = '= ' + formatNumber(compute(b.text), 10);
      } catch (e) {}
    }
    function renderDisplay() {
      displayEl.textContent = expression === '' ? '0' : pretty(expression);
      updatePreview();
    }
    function updateMemoryBadge() {
      memBadge.textContent = 'M = ' + formatNumber(memory, 6);
      memBadge.classList.toggle('is-empty', memory === 0);
    }

    /* ---------- Input ---------- */
    function insert(text) {
      clearAllErrors(document);
      if (text === 'Ans') text = toExpr(lastAns);
      if (justEvaluated) {
        expression = /^[+\-*/^!]/.test(text) ? toExpr(lastAns) : '';
        justEvaluated = false;
      }
      if (/^[+*/^]$/.test(text) && /[+*/^]$/.test(expression)) expression = expression.slice(0, -1);
      if (expression.length + text.length > MAX_LEN) return;
      expression += text;
      renderDisplay();
    }

    function backspace() {
      clearAllErrors(document);
      justEvaluated = false;
      const fnTail = /(?:asin|acos|atan|sqrt|sin|cos|tan|log|exp|abs|ln)\($/;
      if (fnTail.test(expression)) expression = expression.replace(fnTail, '');
      else if (/pi$/.test(expression)) expression = expression.slice(0, -2);
      else expression = expression.slice(0, -1);
      renderDisplay();
    }

    function clearAll() {
      expression = '';
      justEvaluated = false;
      renderDisplay();
      hideResult(resultPanel);
      clearAllErrors(document);
      if (answerLive) answerLive.textContent = '';
    }

    function toggleSign() {
      clearAllErrors(document);
      if (justEvaluated) { expression = toExpr(lastAns); justEvaluated = false; }
      let m;
      if ((m = expression.match(/\(-(\d*\.?\d+)\)$/))) {
        expression = expression.slice(0, expression.length - m[0].length) + m[1];
      } else if (/^-(\d*\.?\d+)$/.test(expression)) {
        expression = expression.slice(1);
      } else if ((m = expression.match(/(\d*\.?\d+)$/))) {
        expression = expression.slice(0, expression.length - m[0].length) + '(-' + m[1] + ')';
      }
      renderDisplay();
    }

    function reciprocal() {
      clearAllErrors(document);
      const base = justEvaluated ? toExpr(lastAns) : expression;
      justEvaluated = false;
      expression = base === '' ? '1/' : '1/(' + base + ')';
      renderDisplay();
    }

    /* ---------- Calculation ---------- */
    function calculate() {
      clearAllErrors(document);
      if (expression.trim() === '') {
        showError(displayEl, 'Enter an expression first.');
        trackEvent(CALC_NAME, 'invalid_input');
        return; // no scroll on error
      }
      const b = balanced(expression);
      if (b.close > b.open) {
        showError(displayEl, MESSAGES.extra);
        trackEvent(CALC_NAME, 'invalid_input');
        return; // no scroll on error
      }
      expression = b.text;

      let value;
      try {
        value = compute(expression);
      } catch (err) {
        showError(displayEl, friendly(err));
        trackEvent(CALC_NAME, 'invalid_input');
        return; // no scroll on error
      }

      lastAns = value;
      justEvaluated = true;
      renderDisplay();
      pushHistory(expression, value);

      const pretty10 = formatNumber(value, 10);
      const sci = (Math.abs(value) >= 1e6 || (value !== 0 && Math.abs(value) < 1e-4))
        ? Number(value.toPrecision(10)).toExponential() : '';
      const exprLatex = latexExpression(pretty(expression));
      const valueLatex = formatNumber(value, 10);

      // ---------- Primary answer box (rendered with KaTeX) ----------
      const answerHtml = `
        <div class="answer-box">
          <div class="answer-head">
            <span class="answer-heading">Result</span>
            <button type="button" class="copy-btn" data-copy="${escapeHtml(pretty10)}" aria-label="Copy answer">Copy answer</button>
          </div>
          <div class="answer-value" id="answer-value-slot"></div>
        </div>
      `;

      const workingHtml = `
        <div class="steps-block" style="margin-top:1.25rem;">
          <details open>
            <summary>Show / Hide step-by-step working</summary>
            <div class="formula-label" style="margin:0.5rem 0;">Expression</div>
            <div id="working-expr-slot" style="font-family:'JetBrains Mono',monospace;color:#0b1220;padding:0.5rem 0;"></div>
            <div class="formula-label" style="margin-top:0.75rem;margin-bottom:0.5rem;">Working</div>
            <ol>
              <li>Angle mode: <strong>${angleMode}</strong>${angleMode === 'DEG' ? ' (angles are in degrees)' : ' (angles are in radians)'}.</li>
              <li>Expression evaluated with brackets first, then exponents, then × ÷, then + −.</li>
              <li>Value: <strong>${pretty10}</strong></li>
              ${sci ? `<li>Scientific notation: <strong>${escapeHtml(sci)}</strong></li>` : ''}
              ${Number.isInteger(value) && Math.abs(value) < 1e15 ? `<li>With separators: <strong>${value.toLocaleString('en-US')}</strong></li>` : ''}
              ${value !== 0 ? `<li>Reciprocal 1/x: <strong>${escapeHtml(formatNumber(1 / value, 10))}</strong></li>` : ''}
            </ol>
          </details>
        </div>
      `;

      resultPanel.innerHTML = answerHtml + workingHtml;
      
      // Answer value slot with KaTeX (fallback to plain text if KaTeX isn't ready)
      const valueSlot = document.getElementById('answer-value-slot');
      renderKatexInto(valueSlot, valueLatex, false);
      // Working expression slot with KaTeX
      const exprSlot = document.getElementById('working-expr-slot');
      renderKatexInto(exprSlot, exprLatex, true);

      showResult(resultPanel, resultPanel.innerHTML);
      trackEvent(CALC_NAME, 'calculate');
      announce(`Result: ${pretty10}`);
      revealResult();
    }

    /* ---------- History ---------- */
    function pushHistory(expr, value) {
      history.unshift({ expr, value });
      if (history.length > MAX_HISTORY) history.pop();
      renderHistory();
    }
    function renderHistory() {
      if (history.length === 0) {
        historyEl.innerHTML = '<p class="text-sm text-slate-500 italic px-2 py-3">No calculations yet.</p>';
        return;
      }
      historyEl.innerHTML = history.map((h, i) => `
        <div class="sci-history-item" data-index="${i}" role="button" tabindex="0" aria-label="Reuse result ${escapeHtml(formatNumber(h.value, 10))}">
          <span style="color:#475569;">${escapeHtml(pretty(h.expr))}</span>
          <span style="float:right;font-weight:700;color:#0b1220;">${escapeHtml(formatNumber(h.value, 10))}</span>
        </div>
      `).join('');
    }
    historyEl.addEventListener('click', (e) => {
      const item = e.target.closest('.sci-history-item');
      if (!item) return;
      const h = history[Number(item.dataset.index)];
      if (h) { expression = toExpr(h.value); justEvaluated = false; clearAllErrors(document); renderDisplay(); }
    });
    historyEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        e.target.click();
      }
    });
    clearHistBtn.addEventListener('click', () => {
      history.length = 0;
      renderHistory();
      trackEvent(CALC_NAME, 'reset');
    });

    /* ---------- Memory ---------- */
    function memoryAction(action) {
      if (action === 'M+') {
        let v = lastAns;
        if (expression !== '') {
          try { v = compute(balanced(expression).text); } catch (e) {}
        }
        memory = Number((memory + v).toPrecision(15));
        updateMemoryBadge();
      } else if (action === 'MR') {
        insert(toExpr(memory));
      } else if (action === 'MC') {
        memory = 0;
        updateMemoryBadge();
      }
    }

    /* ---------- Copy-button delegation ---------- */
    resultPanel.addEventListener('click', (e) => {
      const btn = e.target.closest('.copy-btn');
      if (!btn) return;
      copyText(btn.getAttribute('data-copy') || '', btn);
    });

    /* ---------- Event wiring ---------- */
    calcSection.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn || !calcSection.contains(btn)) return;
      if (btn.dataset.insert !== undefined) { insert(btn.dataset.insert); return; }
      if (btn.dataset.memory) { memoryAction(btn.dataset.memory); return; }
      const action = btn.dataset.action;
      if (action === 'clear') clearAll();
      else if (action === 'back') backspace();
      else if (action === 'sign') toggleSign();
      else if (action === 'recip') reciprocal();
      else if (action === 'equals') calculate();
    });

    modeButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        angleMode = btn.dataset.mode;
        modeButtons.forEach(b => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        hintEl.textContent = angleMode;
        updatePreview();
      });
    });

    // Global keyboard support
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return;

      // If a button is focused and Enter/Space is pressed, prevent the button's default click
      // so it doesn't accidentally trigger twice with our global handler.
      if ((e.key === 'Enter' || e.key === ' ') && t.tagName === 'BUTTON') {
        e.preventDefault();
        if (e.key === 'Enter') calculate(); 
        // We intentionally don't handle space here so the button click still works
        return;
      }

      if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        calculate();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        clearAll();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (/^[0-9.+\-*/^()!a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        insert(e.key);
      }
    });

    resetBtn.addEventListener('click', () => {
      clearAll();
      lastAns = 0;
      memory = 0;
      updateMemoryBadge();
      history.length = 0;
      renderHistory();
      trackEvent(CALC_NAME, 'reset');
    });

    /* ---------- Init ---------- */
    renderDisplay();
    updateMemoryBadge();
    
    function tryAutoRender() {
      if (typeof window.renderMathInElement === 'function') {
        autoRenderBodyMath(document.body);
      } else {
        setTimeout(tryAutoRender, 60);
      }
    }
    tryAutoRender();

  })();
