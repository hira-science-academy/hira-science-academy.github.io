/* truth-table-calculator: calculator script moved out of the page (tools redesign, Dec 2026) */
window.addEventListener('DOMContentLoaded', function () {
    'use strict';
    const { trackEvent, parseNum, showError, clearAllErrors, showResult, hideResult } = ToolsCommon;
    const CALC_NAME = 'truth-table-calculator';

    const exprInput    = document.getElementById('expr-input');
    const opPills      = document.querySelectorAll('.op-pill');
    const presetBtns   = document.querySelectorAll('.preset-btn');
    const calcBtn      = document.getElementById('calc-btn');
    const resetBtn     = document.getElementById('reset-btn');
    const resultPanel  = document.getElementById('result-panel');
    const section      = document.getElementById('calc-section');
    const siteNav      = document.querySelector('.site-header');
    const answerLive   = document.getElementById('answer-live');

    const MAX_VARS = 5;

    const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function renderMath(el) {
      if (window.renderMathInElement) {
        try { renderMathInElement(el, window.TT_MATH_OPTS); } catch (e) {}
      }
    }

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

    /* ---------- TOKENIZER ---------- */
    function tokenize(str) {
      let s = str;
      s = s.replace(/\s[vV]\s/g, ' ∨ ');   // p v q, the textbook way to type OR
      s = s.replace(/\bIFF\b/gi, '↔');
      s = s.replace(/\bIMPLIES\b/gi, '→');
      s = s.replace(/\bXOR\b/gi, '⊕');
      s = s.replace(/\bAND\b/gi, '∧');
      s = s.replace(/\bOR\b/gi, '∨');
      s = s.replace(/\bNOT\b/gi, '¬');
      s = s.replace(/<=>/g, '↔').replace(/<->/g, '↔');
      s = s.replace(/=>/g, '→').replace(/->/g, '→');
      s = s.replace(/&&/g, '∧').replace(/&/g, '∧');
      s = s.replace(/\|\|/g, '∨').replace(/\|/g, '∨');
      s = s.replace(/\^/g, '⊕');
      s = s.replace(/~/g, '¬').replace(/!/g, '¬');

      const tokens = [];
      const names = {};   // p and P are the same variable, shown the way it was first typed
      let i = 0;
      while (i < s.length) {
        const c = s[i];
        if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i++; continue; }
        if (/[A-Za-z]/.test(c) && /[A-Za-z]/.test(s[i + 1] || '')) {
          const word = s.slice(i).match(/^[A-Za-z]+/)[0];
          throw new Error('Use one letter for each variable, and an operator between letters. Check "' + word + '".');
        }
        if (c === 'T' || c === 'F') { tokens.push({ type: 'const', value: c }); i++; continue; }
        if (/[A-Za-z]/.test(c)) {
          const key = c.toUpperCase();
          if (!names[key]) names[key] = c;
          tokens.push({ type: 'var', value: names[key] });
          i++; continue;
        }
        if ('¬∧∨⊕→↔'.indexOf(c) !== -1) {
          tokens.push({ type: 'op', value: c });
          i++; continue;
        }
        if (c === '(') { tokens.push({ type: 'lparen' }); i++; continue; }
        if (c === ')') { tokens.push({ type: 'rparen' }); i++; continue; }
        throw new Error('Unrecognised character: "' + c + '"');
      }
      return tokens;
    }

    /* ---------- PARSER ---------- */
    function parse(tokens) {
      let pos = 0;
      function peek() { return tokens[pos]; }
      function consume() { return tokens[pos++]; }

      function parseIff() {
        let left = parseImplies();
        while (peek() && peek().type === 'op' && peek().value === '↔') {
          consume();
          const right = parseImplies();
          left = { type: 'binary', op: '↔', left, right };
        }
        return left;
      }
      function parseImplies() {
        const left = parseOr();
        if (peek() && peek().type === 'op' && peek().value === '→') {
          consume();
          const right = parseImplies();
          return { type: 'binary', op: '→', left, right };
        }
        return left;
      }
      function parseOr() {
        let left = parseAnd();
        while (peek() && peek().type === 'op' && (peek().value === '∨' || peek().value === '⊕')) {
          const op = consume().value;
          const right = parseAnd();
          left = { type: 'binary', op, left, right };
        }
        return left;
      }
      function parseAnd() {
        let left = parseUnary();
        while (peek() && peek().type === 'op' && peek().value === '∧') {
          consume();
          const right = parseUnary();
          left = { type: 'binary', op: '∧', left, right };
        }
        return left;
      }
      function parseUnary() {
        if (peek() && peek().type === 'op' && peek().value === '¬') {
          consume();
          return { type: 'unary', op: '¬', arg: parseUnary() };
        }
        return parsePrimary();
      }
      function parsePrimary() {
        const t = peek();
        if (!t) throw new Error('Unexpected end of expression');
        if (t.type === 'var') { consume(); return { type: 'var', name: t.value }; }
        if (t.type === 'const') { consume(); return { type: 'const', name: t.value }; }
        if (t.type === 'lparen') {
          consume();
          const inner = parseIff();
          if (!peek() || peek().type !== 'rparen') throw new Error('Missing closing parenthesis');
          consume();
          return inner;
        }
        throw new Error('Unexpected token: ' + (t.value || t.type));
      }

      if (tokens.length === 0) throw new Error('Expression is empty');
      const tree = parseIff();
      if (pos !== tokens.length) throw new Error('Extra tokens after expression');
      return tree;
    }

    /* ---------- EVALUATION ---------- */
    function evalTree(node, env) {
      if (node.type === 'var') return env[node.name] ? 1 : 0;
      if (node.type === 'const') return node.name === 'T' ? 1 : 0;
      if (node.type === 'unary') return evalTree(node.arg, env) ? 0 : 1;
      const L = evalTree(node.left, env);
      const R = evalTree(node.right, env);
      switch (node.op) {
        case '∧': return (L && R) ? 1 : 0;
        case '∨': return (L || R) ? 1 : 0;
        case '⊕': return (L !== R) ? 1 : 0;
        case '→': return (!L || R) ? 1 : 0;
        case '↔': return (L === R) ? 1 : 0;
      }
      throw new Error('Unknown operator: ' + node.op);
    }

    /* ---------- SUBEXPRESSIONS ---------- */
    function nodeToString(node) {
      if (node.type === 'var' || node.type === 'const') return node.name;
      if (node.type === 'unary') return '¬' + wrapIfBinary(node.arg);
      return wrapIfBinary(node.left) + ' ' + node.op + ' ' + wrapIfBinary(node.right);
    }
    function wrapIfBinary(node) {
      if (node.type === 'var' || node.type === 'const') return node.name;
      if (node.type === 'unary') return nodeToString(node);
      return '(' + nodeToString(node) + ')';
    }
    function collectSubexpressions(tree) {
      const list = [];
      const seen = new Set();
      function walk(node) {
        if (node.type === 'var' || node.type === 'const') return;
        if (node.type === 'unary') walk(node.arg);
        else { walk(node.left); walk(node.right); }
        const str = nodeToString(node);
        if (!seen.has(str)) { seen.add(str); list.push({ expr: str, node }); }
      }
      walk(tree);
      return list;
    }
    function collectVars(tree) {
      const set = new Set();
      function walk(node) {
        if (node.type === 'var') set.add(node.name);
        else if (node.type === 'unary') walk(node.arg);
        else if (node.type === 'binary') { walk(node.left); walk(node.right); }
      }
      walk(tree);
      return Array.from(set).sort();
    }

    function escapeHtml(s) {
      return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
    }

    /* ---------- RENDER ---------- */
    function calculate() {
      clearAllErrors(section);
      hideResult(resultPanel);

      const raw = exprInput.value.trim();
      if (raw === '') {
        showError(exprInput, 'Enter a logical expression.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      let tokens, tree;
      try {
        tokens = tokenize(raw);
        tree = parse(tokens);
      } catch (e) {
        showError(exprInput, e.message || 'Could not parse the expression.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const vars = collectVars(tree);
      if (vars.length === 0) {
        showError(exprInput, 'Expression must contain at least one variable, such as p or A.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }
      if (vars.length > MAX_VARS) {
        showError(exprInput, 'Too many variables. The calculator supports up to ' + MAX_VARS + '.');
        trackEvent(CALC_NAME, 'invalid_input');
        return;
      }

      const subs = collectSubexpressions(tree);
      const rowCount = Math.pow(2, vars.length);

      const rows = [];
      for (let r = 0; r < rowCount; r++) {
        const env = {};
        for (let v = 0; v < vars.length; v++) {
          // first row = all true (standard textbook order)
          const bit = 1 - ((r >> (vars.length - 1 - v)) & 1);
          env[vars[v]] = bit;
        }
        const varVals = vars.map(v => env[v]);
        const subVals = subs.map(s => evalTree(s.node, env));
        const resultVal = evalTree(tree, env);
        rows.push({ varVals, subVals, resultVal });
      }

      const trueRows = rows.filter(r => r.resultVal === 1).length;
      const falseRows = rowCount - trueRows;

      let verdict, verdictClass, verdictArrow, verdictText;
      if (trueRows === rowCount) {
        verdict = 'tautology'; verdictClass = 'status-ok'; verdictArrow = '✓';
        verdictText = 'Tautology — true in every row';
      } else if (falseRows === rowCount) {
        verdict = 'contradiction'; verdictClass = 'status-alert'; verdictArrow = '✕';
        verdictText = 'Contradiction — false in every row';
      } else {
        verdict = 'contingent'; verdictClass = 'status-warn'; verdictArrow = '◆';
        verdictText = 'Contingent — true in some rows, false in others';
      }

      const tile = (val, label) => `<div class="cgpa-summary-unit"><div class="cgpa-summary-value">${val}</div><div class="cgpa-summary-label">${label}</div></div>`;

      let headHtml = '';
      vars.forEach(v => { headHtml += `<th>${v}</th>`; });
      subs.forEach(s => { headHtml += `<th>${escapeHtml(s.expr)}</th>`; });
      headHtml += `<th class="final-col">Result</th>`;

      let bodyHtml = '';
      rows.forEach(row => {
        let tr = '<tr>';
        row.varVals.forEach(v => { tr += `<td class="${v ? 'val-T' : 'val-F'}">${v ? 'T' : 'F'}</td>`; });
        row.subVals.forEach(v => { tr += `<td class="${v ? 'val-T' : 'val-F'}">${v ? 'T' : 'F'}</td>`; });
        tr += `<td class="final-col ${row.resultVal ? 'val-T' : 'val-F'}">${row.resultVal ? 'T' : 'F'}</td></tr>`;
        bodyHtml += tr;
      });

      const tableHtml = `
        <div class="truth-table-wrap" style="margin-top:1rem;">
          <div class="formula-label" style="margin-bottom:0.5rem;">Truth table — ${rowCount} row${rowCount === 1 ? '' : 's'}</div>
          <table class="truth-table" aria-label="Truth table for ${escapeHtml(raw)}">
            <thead><tr>${headHtml}</tr></thead>
            <tbody>${bodyHtml}</tbody>
          </table>
        </div>`;

      const ctx = [];
      ctx.push(`🔹 Expression: <code>${escapeHtml(raw)}</code>.`);
      ctx.push(`🔹 Parsed as: <code>${escapeHtml(nodeToString(tree))}</code>.`);
      ctx.push(`🔹 Variables: <strong>${vars.join(', ')}</strong> (${vars.length} variable${vars.length === 1 ? '' : 's'}).`);
      ctx.push(`🔹 Table size: <strong>${rowCount}</strong> rows (\\(2^{${vars.length}}\\)).`);
      ctx.push(`🔹 True in <strong>${trueRows}</strong> row${trueRows === 1 ? '' : 's'}, false in <strong>${falseRows}</strong>.`);
      ctx.push(`🔹 Verdict: <strong>${verdictText}</strong>.`);

      if (verdict === 'tautology') {
        ctx.push(`🔹 A tautology is true regardless of the truth values of its variables. Examples: \\( A \\lor \\neg A \\) (law of excluded middle), \\( (A \\to B) \\leftrightarrow (\\neg A \\lor B) \\) (material implication), \\( (A \\land B) \\to A \\) (simplification).`);
      } else if (verdict === 'contradiction') {
        ctx.push(`🔹 A contradiction is false regardless of its variables' values. Examples: \\( A \\land \\neg A \\) (law of non-contradiction), \\( \\neg(A \\lor \\neg A) \\). Contradictions are the negation of tautologies.`);
      } else {
        ctx.push(`🔹 A contingent expression depends on the truth values of its variables. Examples: \\( A \\land B \\), \\( A \\to B \\), \\( (A \\lor B) \\land \\neg C \\). Most real logic expressions are contingent.`);
      }

      if (subs.length > 0) {
        ctx.push(`🔹 Intermediate columns (${subs.length}): ${subs.map(s => `<code>${escapeHtml(s.expr)}</code>`).join(', ')}.`);
      }

      const answerPlain = `${verdictText}. ${trueRows} of ${rowCount} rows true.`;

      const html = `
        <div class="answer-box">
          <div class="answer-head">
            <span class="answer-heading">Truth table result</span>
            <button type="button" class="copy-btn" data-copy="${escapeHtml(answerPlain)}" aria-label="Copy answer">Copy answer</button>
          </div>
          <div class="cgpa-big-value" style="${verdict === 'contradiction' ? 'color:#b91c1c;' : verdict === 'tautology' ? 'color:#166534;' : ''}">${verdict.charAt(0).toUpperCase() + verdict.slice(1)}<span class="cgpa-big-scale">${trueRows}/${rowCount} true</span></div>
          <div style="text-align:center;">
            <span class="status-badge ${verdictClass}">${verdictArrow} ${escapeHtml(verdictText)}</span>
          </div>
        </div>

        <div class="cgpa-summary">
          ${tile(vars.length, 'Variables')}${tile(rowCount, 'Rows')}${tile(trueRows, 'True rows')}${tile(falseRows, 'False rows')}
        </div>

        ${tableHtml}

        <div class="steps-block" style="margin-top:1.5rem;">
          <details open>
            <summary>How this table was built</summary>
            <div class="formula-label" style="margin-bottom:0.5rem;margin-top:0.75rem;">Calculation Steps</div>
            <ol>
              <li>Tokenised the input: <code>${escapeHtml(raw)}</code>.</li>
              <li>Parsed into a binary tree using standard precedence: \\(\\neg\\) then \\(\\land\\) then \\(\\lor,\\oplus\\) then \\(\\to\\) then \\(\\leftrightarrow\\).</li>
              <li>Collected <strong>${vars.length}</strong> variable${vars.length === 1 ? '' : 's'} → \\(2^{${vars.length}}\\) = ${rowCount} rows.</li>
              <li>Enumerated every variable assignment in canonical order (rightmost variable alternates every row, the next every 2 rows, and so on).</li>
              <li>Evaluated each row against the tree to produce the Result column.</li>
              <li>Classified as ${verdict}: ${trueRows} of ${rowCount} rows true.</li>
            </ol>
          </details>
        </div>

        <div class="cgpa-context">
          ${ctx.map(l => `<p>${l}</p>`).join('')}
        </div>
      `;

      resultPanel.innerHTML = html;
      showResult(resultPanel, html);
      renderMath(resultPanel);
      trackEvent(CALC_NAME, 'calculate');
      announce(`Result: ${verdictText}. ${trueRows} of ${rowCount} rows true.`);
      revealResult();
    }

    /* ---------- WIRING ---------- */
    calcBtn.addEventListener('click', calculate);

    section.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return;
      const t = e.target;
      if (t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'SUMMARY') return;
      e.preventDefault();
      calcBtn.click();
    });

    opPills.forEach(pill => {
      pill.addEventListener('click', () => {
        const op = pill.dataset.op;
        const start = exprInput.selectionStart ?? exprInput.value.length;
        const end = exprInput.selectionEnd ?? exprInput.value.length;
        const before = exprInput.value.slice(0, start);
        const after = exprInput.value.slice(end);
        exprInput.value = before + op + after;
        exprInput.focus();
        const newPos = start + op.length;
        exprInput.setSelectionRange(newPos, newPos);
      });
    });

    presetBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        exprInput.value = btn.dataset.preset;
        clearAllErrors(section);
        hideResult(resultPanel);
        exprInput.focus();
      });
    });

    resetBtn.addEventListener('click', () => {
      exprInput.value = '';
      clearAllErrors(section);
      hideResult(resultPanel);
      if (answerLive) answerLive.textContent = '';
      trackEvent(CALC_NAME, 'reset');
    });

    const mBtn = (document.getElementById('mobile-menu-button') || document.createElement('div'));
    const menu = (document.getElementById('mobile-menu') || document.createElement('div'));
    const io = (document.getElementById('menu-icon-open') || document.createElement('div'));
    const ic = (document.getElementById('menu-icon-close') || document.createElement('div'));
    if (mBtn) mBtn.addEventListener('click', () => {
      const open = menu.classList.toggle('hidden') === false;
      mBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (io) io.classList.toggle('hidden');
      if (ic) ic.classList.toggle('hidden');
    });
    const btt = (document.getElementById('backToTop') || document.createElement('div'));
    window.addEventListener('scroll', () => {
      if (window.pageYOffset > 400) btt.classList.add('show');
      else btt.classList.remove('show');
    }, { passive: true });
    btt.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  });
