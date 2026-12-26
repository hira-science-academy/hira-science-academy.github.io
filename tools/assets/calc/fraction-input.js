/* fraction-input: lets number boxes accept fractions such as 1/2, -3/4 or 1 1/2.
   Used by slope-calculator and proportion-calculator. Load after tools-common.js. */
const FractionInput = (function () {
  'use strict';

  const MAX_DEN = 1e6;

  function clean(raw) {
    return String(raw === null || raw === undefined ? '' : raw)
      .replace(/[\u2212\u2013\u2014]/g, '-').replace(/\u2044/g, '/').replace(/,/g, '').trim();
  }

  function isFraction(raw) { return clean(raw).indexOf('/') !== -1; }

  /* Returns a number, or NaN when the text is not a number or a fraction. */
  function parse(raw) {
    const s = clean(raw);
    if (s === '') return NaN;
    if (s.indexOf('/') === -1) return ToolsCommon.parseNum(s);
    const p = s.match(/^([+-]?)\s*(?:(\d+)\s+)?(\d+(?:\.\d+)?|\.\d+)\s*\/\s*([+-]?)(\d+(?:\.\d+)?|\.\d+)$/);
    if (!p) return NaN;
    const den = Number(p[5]);
    if (den === 0 || (p[2] && p[4])) return NaN;
    const value = Number(p[2] || 0) + Number(p[3]) / den;
    return ((p[1] === '-') !== (p[4] === '-') ? -value : value) || 0;
  }

  /* Nearest simple fraction { n, d } in lowest terms, or null when there is none. */
  function toFraction(x) {
    if (!Number.isFinite(x) || Math.abs(x) >= 1e9) return null;
    const v = Math.abs(x);
    const tol = Math.max(1e-10, v * 1e-12);
    let h1 = 1, h0 = 0, k1 = 0, k0 = 1, b = v;
    for (let i = 0; i < 30; i++) {
      const a = Math.floor(b);
      const h2 = a * h1 + h0, k2 = a * k1 + k0;
      if (k2 > MAX_DEN) return null;
      h0 = h1; h1 = h2; k0 = k1; k1 = k2;
      if (Math.abs(v - h1 / k1) < tol) return { n: (x < 0 ? -h1 : h1) || 0, d: k1 };
      b = 1 / (b - a);
      if (!Number.isFinite(b)) return null;
    }
    return null;
  }

  /* "3/4", "-2" or null */
  function text(x) {
    const f = toFraction(x);
    if (!f) return null;
    return f.d === 1 ? String(f.n) : f.n + '/' + f.d;
  }

  /* Buttons for phone number pads that have no minus or slash key. */
  function bindKeys(row, inputs) {
    if (!row) return;
    let active = inputs[0];
    inputs.forEach(function (el) { el.addEventListener('focus', function () { active = el; }); });
    row.querySelectorAll('button[data-key]').forEach(function (btn) {
      btn.addEventListener('pointerdown', function (e) { e.preventDefault(); });
      btn.addEventListener('click', function () {
        const el = active, v = el.value;
        el.focus();
        if (btn.dataset.key === '-') {
          el.value = /^\s*[-\u2212]/.test(v) ? v.replace(/^\s*[-\u2212]\s*/, '') : '-' + v;
          el.setSelectionRange(el.value.length, el.value.length);
        } else if (v.indexOf('/') === -1) {
          const at = el.selectionStart === null ? v.length : el.selectionStart;
          el.value = v.slice(0, at) + '/' + v.slice(at);
          el.setSelectionRange(at + 1, at + 1);
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
    });
  }

  return { parse: parse, isFraction: isFraction, toFraction: toFraction, text: text, bindKeys: bindKeys };
})();
