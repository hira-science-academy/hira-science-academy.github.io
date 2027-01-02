/* paste-question: reads a pasted homework question and fills the calculator with its numbers.
   Used by slope, distance, quadratic and decimal calculators. Load before the calculator's own script.
   Nothing that is typed here is stored or sent anywhere. */
const PasteQuestion = (function () {
  'use strict';

  const OPS = { '+': '+', '-': '-', '*': '×', 'x': '×', '×': '×', '/': '÷', '÷': '÷' };

  /* Turn copied text (LaTeX, screen-reader words, odd minus signs) into plain maths text. */
  function clean(raw) {
    return String(raw === null || raw === undefined ? '' : raw)
      .replace(/[\u200b-\u200d\u2060\ufeff]/g, '')
      .replace(/[\u2010-\u2015\u2212]/g, '-')
      .replace(/[\u00a0\u2009\u202f]/g, ' ')
      .replace(/\u2044/g, '/')
      .replace(/\\left|\\right|\\[,;! ]/g, '')
      .replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)')
      .replace(/\\times|\\cdot/g, '*').replace(/\\div/g, '÷')
      .replace(/\bleft parenthesis\b[ ,]*/gi, '(')
      .replace(/[ ,]*\bright parenthesis\b/gi, ')')
      .replace(/,?\s*\bcomma\b\s*,?/gi, ',')
      .replace(/\bminus\b[ ,]*/gi, '-')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* ---------- Exact fractions ---------- */
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { const t = a % b; a = b; b = t; } return a || 1; }
  function frac(n, d) {
    if (d === 0) throw new Error('zero');
    if (d < 0) { n = -n; d = -d; }
    const g = gcd(n, d);
    n = (n / g) || 0; d = d / g;
    if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d)) throw new Error('big');
    return { n: n, d: d };
  }
  function fromDecimal(s) {
    const dot = s.indexOf('.');
    const places = dot === -1 ? 0 : s.length - dot - 1;
    return frac(Number(s.replace('.', '') || 0), Math.pow(10, places));
  }
  function text(f) { return f.d === 1 ? String(f.n) : f.n + '/' + f.d; }

  /* One coordinate: -5, 2.5, 1/2, (1)/(2) */
  function number(raw) {
    const s = raw.replace(/[()\s]/g, '');
    const m = s.match(/^([+-]?)(\d+\.?\d*|\.\d+)(?:\/([+-]?)(\d+\.?\d*|\.\d+))?$/);
    if (!m) return null;
    try {
      const top = fromDecimal(m[2]), bot = m[4] ? fromDecimal(m[4]) : frac(1, 1);
      const f = frac(top.n * bot.d, top.d * bot.n);
      const negative = (m[1] === '-') !== (m[3] === '-');
      if (!m[4]) return (negative ? '-' : '') + m[2];
      return text(negative ? frac(-f.n, f.d) : f);
    } catch (e) { return null; }
  }

  /* Two points such as (0, -10) and (-4, -11) */
  function points(raw) {
    const s = clean(raw);
    const N = '\\s*[+-]?\\s*\\(?\\s*[+-]?\\s*[\\d.]+\\s*\\)?(?:\\s*/\\s*\\(?\\s*[+-]?\\s*[\\d.]+\\s*\\)?)?\\s*';
    const re = new RegExp('\\((' + N + ')[,;](' + N + ')\\)', 'g');
    const found = [];
    let m;
    while ((m = re.exec(s))) {
      const x = number(m[1]), y = number(m[2]);
      if (x === null || y === null) continue;
      if (!found.some(function (p) { return p.x === x && p.y === y; })) found.push({ x: x, y: y });
    }
    if (found.length < 2) return { error: 'I could not find two points. Write them like (0, -10) and (-4, -11).' };
    if (found.length > 2) return { error: 'I found more than two points. Paste only the two points you need.' };
    return { points: found };
  }

  /* One sum with two numbers, such as 20.24 ÷ 4 */
  function arithmetic(raw) {
    const s = clean(raw).replace(/(\d),(?=\d{3}(\D|$))/g, '$1').replace(/\$/g, '');
    const NUM = '(?:\\d+\\.?\\d*|\\.\\d+)';
    if (new RegExp(NUM + '\\s*%').test(s)) return { error: 'For percent questions, use the percentage calculator.' };
    const m = s.match(new RegExp('(^|[^\\d.)])\\s*([+-]?' + NUM + ')\\s*([+\\-*x×/÷])\\s*(-?\\s*' + NUM + ')(.*)$', 'i'));
    if (!m) return { error: 'I could not find a sum. Write it like 20.24 ÷ 4.' };
    if (/^\s*[+\-*x×/÷^]\s*[\d(]/i.test(m[5])) return { error: 'This calculator works with two numbers at a time. Use the scientific calculator for longer sums.' };
    return { a: m[2].replace(/^\+|\.$/g, ''), b: m[4].replace(/\s|\.$/g, ''), op: OPS[m[3].toLowerCase()] };
  }

  /* ---------- Quadratic equations in any order ---------- */
  function pAdd(p, q, sign) {
    const out = [];
    for (let i = 0; i < Math.max(p.length, q.length); i++) {
      const a = p[i] || frac(0, 1), b = q[i] || frac(0, 1);
      out.push(frac(a.n * b.d + sign * b.n * a.d, a.d * b.d));
    }
    return out;
  }
  function pMul(p, q) {
    if (p.length + q.length > 8) throw new Error('degree');
    const out = [];
    for (let i = 0; i < p.length + q.length - 1; i++) out.push(frac(0, 1));
    p.forEach(function (a, i) {
      q.forEach(function (b, j) {
        out[i + j] = pAdd([out[i + j]], [frac(a.n * b.n, a.d * b.d)], 1)[0];
      });
    });
    return out;
  }
  function trim(p) { while (p.length > 1 && p[p.length - 1].n === 0) p.pop(); return p; }

  function polynomial(src) {
    const s = src.replace(/\s+/g, '');
    let i = 0;
    function sum() {
      let left = product();
      while (s[i] === '+' || s[i] === '-') { const sign = s[i++] === '+' ? 1 : -1; left = pAdd(left, product(), sign); }
      return left;
    }
    function product() {
      if (s[i] === '-') { i++; return pMul([frac(-1, 1)], product()); }
      if (s[i] === '+') { i++; return product(); }
      let left = power();
      for (;;) {
        if (s[i] === '*') { i++; left = pMul(left, power()); }
        else if (s[i] === '/') {
          i++;
          const d = trim(power());
          if (d.length !== 1 || d[0].n === 0) throw new Error('division');
          left = pMul(left, [frac(d[0].d, d[0].n)]);
        } else if (i < s.length && /[\d.x(]/.test(s[i])) left = pMul(left, power());
        else return left;
      }
    }
    function power() {
      let base = atom();
      while (s[i] === '^') {
        i++;
        const m = s.slice(i).match(/^\{?(\d)\}?/);
        if (!m) throw new Error('power');
        i += m[0].length;
        let out = [frac(1, 1)];
        for (let k = 0; k < Number(m[1]); k++) out = pMul(out, base);
        base = out;
      }
      return base;
    }
    function atom() {
      if (s[i] === '-') { i++; return pMul([frac(-1, 1)], atom()); }
      if (s[i] === '(') { i++; const inner = sum(); if (s[i] !== ')') throw new Error('bracket'); i++; return inner; }
      if (s[i] === 'x') { i++; return [frac(0, 1), frac(1, 1)]; }
      const m = s.slice(i).match(/^(\d+\.?\d*|\.\d+)/);
      if (!m) throw new Error('symbol');
      i += m[0].length;
      return [fromDecimal(m[0])];
    }
    const out = sum();
    if (i !== s.length) throw new Error('symbol');
    return trim(out);
  }

  function quadratic(raw) {
    const HELP = 'I could not read an equation. Write it like 3x^2 - 5x = 2.';
    const s = clean(raw).toLowerCase().replace(/²/g, '^2')
      .replace(/\bx,? squared\b/g, 'x^2').replace(/\bequals\b/g, '=').replace(/\bplus\b/g, '+')
      .replace(/(^|[^a-z])x ?(\d)(?=\s*(?:[+\-=]|$))/g, '$1x^$2')
      .replace(/(\d|x|\)), (?=[+\-=x\d(])/g, '$1 ').replace(/([+\-=]), /g, '$1 ');
    /* Runs of maths characters that hold one equals sign, not joined to a word. */
    const runs = (s.match(/(?:^|[^a-z\d.])((?:[\dx.^+\-*/(){}\s]|(?:=))+)(?![a-z])/g) || [])
      .map(function (r) { return r.replace(/^[^\dx.(+\-]+/, '').trim().replace(/[.\s]+$/, ''); })
      .filter(function (r) { return /x/.test(r) && r.split('=').length === 2; });
    if (!runs.length && /^[\dx.^+\-*/(){}\s]+$/.test(s) && /x/.test(s)) runs.push(s + '=0');
    for (let k = 0; k < runs.length; k++) {
      try {
        const sides = runs[k].split('=');
        const p = trim(pAdd(polynomial(sides[0]), polynomial(sides[1]), -1));
        if (p.length > 3) return { error: 'This equation has a power higher than 2, so it is not quadratic.' };
        if (p.length < 3) return { error: 'There is no x² term left, so this is not quadratic. Use the linear equation solver.' };
        return { a: text(p[2]), b: text(p[1]), c: text(p[0]) };
      } catch (e) { /* try the next run */ }
    }
    return { error: HELP };
  }

  /* Connect the box. read(text) returns { error } or { message }, after filling the fields. */
  function bind(read, solve) {
    const box = document.getElementById('paste-q');
    const btn = document.getElementById('paste-q-btn');
    const note = document.getElementById('paste-q-note');
    if (!box || !btn || !note) return;
    function run() {
      const res = box.value.trim() === '' ? { error: 'Type or paste your question first.' } : read(box.value);
      note.textContent = res.error || res.message;
      note.classList.toggle('is-error', !!res.error);
      if (res.error) { box.setAttribute('aria-invalid', 'true'); return; }
      box.removeAttribute('aria-invalid');
      solve();
    }
    btn.addEventListener('click', run);
    box.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      e.stopPropagation();
      run();
    });
    const reset = document.getElementById('reset-btn');
    if (reset) reset.addEventListener('click', function () {
      box.value = ''; note.textContent = ''; note.classList.remove('is-error'); box.removeAttribute('aria-invalid');
    });
  }

  function fill(el, value) {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  return { points: points, arithmetic: arithmetic, quadratic: quadratic, bind: bind, fill: fill };
})();
if (typeof module !== 'undefined') module.exports = PasteQuestion;
