'use strict';

/* suvat-calculator: solves constant-acceleration motion from any three of s, u, v, a, t.
   Part 1 is the solver (SI units only, no page access, so it can be tested on its own).
   Part 2 is the page. Design: assets/calc/suvat-calculator.css. Helpers: assets/calculator-ui.js. */
(function (root) {

  /* ============ 1. Solver ============ */
  const EPS = 1e-10;
  function near(x, y, scale) { return Math.abs(x - y) <= EPS * Math.max(Math.abs(x), Math.abs(y), scale || 0); }

  function none(title, why) { return { status: 'none', title: title, why: why }; }
  function many(why) { return { status: 'many', title: 'More information is needed', why: why }; }
  function ok(list) { return { status: 'ok', solutions: list }; }

  const BACK_IN_TIME = 'These values only fit a moment before the clock started (t would be negative). Check the signs: every value in the same direction must have the same sign.';
  const ONLY_START = 'These values are true only at the very start (t = 0), before the object has moved. There is no later moment that fits.';

  /* Roots shared by "u, a, s known" and "v, a, s known". Returns the pairs with t > 0, earliest first. */
  function timed(pairs, a, s) {
    const out = [];
    let atStart = false;
    pairs.forEach(function (p) {
      const sum = p.u + p.v, diff = p.v - p.u;
      // both formulas are exact; the one with the larger numerator and denominator loses fewer digits
      let t = Math.abs(sum) > Math.abs(diff) ? 2 * s / sum : diff / a;
      if (Math.abs(diff) <= EPS * (Math.abs(p.u) + Math.abs(p.v)) && Math.abs(s) === 0) t = 0;
      if (t > 0) out.push({ s: s, u: p.u, v: p.v, a: a, t: t });
      else if (t === 0) atStart = true;
    });
    out.sort(function (x, y) { return x.t - y.t; });
    if (out.length) return ok(out);
    return atStart ? none('Only true at the start', ONLY_START) : none('No solution after t = 0', BACK_IN_TIME);
  }

  function steady(speed, s) {            // a = 0, so u = v
    if (speed === 0) {
      return s === 0 ? many('The object is at rest and stays at rest, so any time fits.')
        : none('No solution', 'The object is at rest and has no acceleration, so its displacement can never change from 0.');
    }
    const t = s / speed;
    if (t > 0) return ok([{ s: s, u: speed, v: speed, a: 0, t: t }]);
    return t === 0 ? none('Only true at the start', ONLY_START) : none('No solution after t = 0', BACK_IN_TIME);
  }

  function solve(g) {
    const has = function (k) { return typeof g[k] === 'number' && Number.isFinite(g[k]); };
    const key = ['s', 'u', 'v', 'a', 't'].filter(has).join('');
    const s = g.s, u = g.u, v = g.v, a = g.a, t = g.t;
    let r;
    if (key.length !== 3) return { status: 'input', title: 'Enter exactly three values', why: '' };
    if (has('t') && !(t > 0)) return none('Time must be more than 0', 'Time is measured from the start of the motion, so it must be greater than 0 s.');

    switch (key) {
      case 'uva':
        if (a === 0) {
          r = near(u, v) ? many('With a = 0 the velocity never changes, so u = v at every moment. Enter s or t as well, in place of v.')
            : none('No solution', 'With a = 0 the velocity cannot change, but u and v are different.');
        } else if (near(u, v)) r = none('Only true at the start', ONLY_START);
        else {
          const tt = (v - u) / a;
          r = tt > 0 ? ok([{ s: (v - u) * (v + u) / (2 * a), u: u, v: v, a: a, t: tt }]) : none('No solution after t = 0', BACK_IN_TIME);
        }
        break;
      case 'uvt':
        r = ok([{ s: (u + v) * t / 2, u: u, v: v, a: (v - u) / t, t: t }]);
        break;
      case 'suv':
        if (s === 0) {
          if (near(u, v) && u !== 0) r = none('Only true at the start', ONLY_START);
          else if (near(u, -v)) r = many('An object that comes back to its starting point always returns with v = −u, so these values fit many different motions. Enter a or t in place of one of them.');
          else r = none('No solution', 'With constant acceleration, an object that is back at its starting point (s = 0) must have v = u or v = −u.');
        } else if (near(u, -v)) {
          r = none('No solution', 'If v = −u, the object is back at its starting point, so s would have to be 0. If both are 0, it never moves.');
        } else {
          const tt = 2 * s / (u + v);
          r = tt > 0 ? ok([{ s: s, u: u, v: v, a: near(u, v) ? 0 : (v - u) * (v + u) / (2 * s), t: tt }]) : none('No solution after t = 0', BACK_IN_TIME);
        }
        break;
      case 'uat':
        r = ok([{ s: u * t + a * t * t / 2, u: u, v: u + a * t, a: a, t: t }]);
        break;
      case 'vat':
        r = ok([{ s: v * t - a * t * t / 2, u: v - a * t, v: v, a: a, t: t }]);
        break;
      case 'sut':
        r = ok([{ s: s, u: u, v: 2 * s / t - u, a: 2 * (s - u * t) / (t * t), t: t }]);
        break;
      case 'svt':
        r = ok([{ s: s, u: 2 * s / t - v, v: v, a: 2 * (v * t - s) / (t * t), t: t }]);
        break;
      case 'sat':
        r = ok([{ s: s, u: s / t - a * t / 2, v: s / t + a * t / 2, a: a, t: t }]);
        break;
      case 'sua': {
        if (a === 0) { r = steady(u, s); break; }
        let d = u * u + 2 * a * s;
        if (Math.abs(d) <= EPS * (u * u + Math.abs(2 * a * s))) d = 0;
        if (d < 0) {
          r = none('No real solution', '');
          r.square = { of: 'v', value: d };
          r.turn = u * s > 0 ? -u * u / (2 * a) : null;      // furthest point reached before turning back
          break;
        }
        const q = Math.sqrt(d);
        r = timed(q === 0 ? [{ u: u, v: 0 }] : [{ u: u, v: q }, { u: u, v: -q }], a, s);
        break;
      }
      case 'sva': {
        if (a === 0) { r = steady(v, s); break; }
        let d = v * v - 2 * a * s;
        if (Math.abs(d) <= EPS * (v * v + Math.abs(2 * a * s))) d = 0;
        if (d < 0) {
          r = none('No real solution', '');
          r.square = { of: 'u', value: d };
          r.least = Math.sqrt(2 * a * s);                    // speed reached when starting from rest
          break;
        }
        const q = Math.sqrt(d);
        r = timed(q === 0 ? [{ u: 0, v: v }] : [{ u: q, v: v }, { u: -q, v: v }], a, s);
        break;
      }
    }
    r.key = key;
    return r;
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { solve: solve }; return; }

  /* ============ 2. Page ============ */
  const { trackEvent, bindEnterKey, parseNum, showError, clearAllErrors, showResult, hideResult, copyToClipboard } = ToolsCommon;
  const CALC_NAME = 'suvat-calculator';
  const KEYS = ['s', 'u', 'v', 'a', 't'];
  const NAME = { s: 'Displacement', u: 'Initial velocity', v: 'Final velocity', a: 'Acceleration', t: 'Time' };
  const SI = { s: 'm', u: 'm/s', v: 'm/s', a: 'm/s²', t: 's' };
  const SI_TEX = { s: '\\text{m}', u: '\\text{m/s}', v: '\\text{m/s}', a: '\\text{m/s}^2', t: '\\text{s}' };
  const UNIT = {
    'm': 1, 'km': 1000, 'cm': 0.01, 'ft': 0.3048, 'mi': 1609.344,
    'm/s': 1, 'km/h': 1 / 3.6, 'mph': 0.44704, 'ft/s': 0.3048,
    'm/s²': 1, 'ft/s²': 0.3048, 'g': 9.80665,
    's': 1, 'min': 60, 'h': 3600
  };
  const $ = function (id) { return document.getElementById(id); };
  const input = {}, unit = {};
  KEYS.forEach(function (k) { input[k] = $('sv-' + k); unit[k] = $('sv-' + k + '-unit'); });
  const form = $('tool-inputs'), panel = $('result-panel'), count = $('sv-count'), calcBtn = $('calc-btn');

  /* ---------- Numbers: five significant figures, never fewer than the whole-number part ---------- */
  function parts(x) {
    if (x === 0 || Object.is(x, -0)) return { m: '0', e: 0 };
    const ax = Math.abs(x);
    if (ax >= 1e7 || ax < 1e-3) {
      const p = x.toExponential(4).split('e');
      return { m: String(Number(p[0])), e: Number(p[1]) };
    }
    return { m: String(Number(x.toPrecision(Math.max(5, Math.floor(Math.log10(ax)) + 1)))), e: 0 };
  }
  function txt(x) {
    const p = parts(x);
    const sup = String(p.e).replace(/-/g, '⁻').replace(/\d/g, function (d) { return '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]; });
    return p.m.replace('-', '−') + (p.e ? ' × 10' + sup : '');
  }
  function tex(x) { const p = parts(x); return p.m + (p.e ? '\\times 10^{' + p.e + '}' : ''); }
  function par(x) { return x < 0 || parts(x).e ? '(' + tex(x) + ')' : tex(x); }
  /* "=" when the printed number is exact, "≈" when it was rounded */
  function eq(x) { const p = parts(x); return near(Number(p.m + 'e' + p.e), x) ? '=' : '\\approx'; }
  function out(k, x) { return eq(x) + ' ' + tex(x) + '\\ ' + SI_TEX[k]; }

  /* ---------- Steps ---------- */
  const EQN = {
    1: { tex: 'v = u + at', without: 's' },
    2: { tex: 's = ut + \\tfrac{1}{2}at^2', without: 'v' },
    3: { tex: 'v^2 = u^2 + 2as', without: 't' },
    4: { tex: 's = \\tfrac{1}{2}(u + v)t', without: 'a' },
    5: { tex: 's = vt - \\tfrac{1}{2}at^2', without: 'u' }
  };
  function step(find, n, lines) {
    return '<div class="suvat-step"><p><strong>Find \\(' + find + '\\).</strong> Use the equation without \\(' + EQN[n].without + '\\): <span class="suvat-eq">\\(' + EQN[n].tex + '\\)</span></p>' +
      '\\[\\begin{aligned}' + lines.join('\\\\[9pt]') + '\\end{aligned}\\]</div>';
  }
  function plain(find, words, lines) {
    return '<div class="suvat-step"><p><strong>Find \\(' + find + '\\).</strong> ' + words + '</p>\\[\\begin{aligned}' + lines.join('\\\\[9pt]') + '\\end{aligned}\\]</div>';
  }
  function minus(x) { return x < 0 ? '- ' + par(x) : '- ' + tex(x); }
  function frac(a, b) { return '\\frac{' + a + '}{' + b + '}'; }

  function steps(key, r) {
    const s = r.s, u = r.u, v = r.v, a = r.a, t = r.t;
    const steadyTime = function (w) {
      return plain('t', 'With \\(a = 0\\) the velocity is constant, so \\(s = ' + w + 't\\).', ['t &= ' + frac('s', w) + ' = ' + frac(tex(s), tex(r[w])), '&' + out('t', t)]);
    };
    switch (key) {
      case 'uva': return step('t', 1, ['t &= ' + frac('v - u', 'a'), '&= ' + frac(tex(v) + ' ' + minus(u), tex(a)), '&' + out('t', t)]) +
        step('s', 3, ['s &= ' + frac('v^2 - u^2', '2a'), '&= ' + frac(par(v) + '^2 - ' + par(u) + '^2', '2 \\times ' + par(a)), '&' + out('s', s)]);
      case 'uvt': return step('a', 1, ['a &= ' + frac('v - u', 't'), '&= ' + frac(tex(v) + ' ' + minus(u), tex(t)), '&' + out('a', a)]) +
        step('s', 4, ['s &= \\tfrac{1}{2}(' + tex(u) + ' + ' + par(v) + ') \\times ' + par(t), '&' + out('s', s)]);
      case 'suv': return step('a', 3, ['a &= ' + frac('v^2 - u^2', '2s'), '&= ' + frac(par(v) + '^2 - ' + par(u) + '^2', '2 \\times ' + par(s)), '&' + out('a', a)]) +
        step('t', 4, ['t &= ' + frac('2s', 'u + v'), '&= ' + frac('2 \\times ' + par(s), tex(u) + ' + ' + par(v)), '&' + out('t', t)]);
      case 'uat': return step('v', 1, ['v &= ' + tex(u) + ' + ' + par(a) + ' \\times ' + par(t), '&' + out('v', v)]) +
        step('s', 2, ['s &= ' + par(u) + ' \\times ' + par(t) + ' + \\tfrac{1}{2} \\times ' + par(a) + ' \\times ' + par(t) + '^2', '&' + out('s', s)]);
      case 'vat': return step('u', 1, ['u &= v - at', '&= ' + tex(v) + ' - ' + par(a) + ' \\times ' + par(t), '&' + out('u', u)]) +
        step('s', 5, ['s &= ' + par(v) + ' \\times ' + par(t) + ' - \\tfrac{1}{2} \\times ' + par(a) + ' \\times ' + par(t) + '^2', '&' + out('s', s)]);
      case 'sut': return step('v', 4, ['v &= ' + frac('2s', 't') + ' - u', '&= ' + frac('2 \\times ' + par(s), tex(t)) + ' ' + minus(u), '&' + out('v', v)]) +
        step('a', 2, ['a &= ' + frac('2(s - ut)', 't^2'), '&= ' + frac('2(' + tex(s) + ' - ' + par(u) + ' \\times ' + par(t) + ')', par(t) + '^2'), '&' + out('a', a)]);
      case 'svt': return step('u', 4, ['u &= ' + frac('2s', 't') + ' - v', '&= ' + frac('2 \\times ' + par(s), tex(t)) + ' ' + minus(v), '&' + out('u', u)]) +
        step('a', 5, ['a &= ' + frac('2(vt - s)', 't^2'), '&= ' + frac('2(' + par(v) + ' \\times ' + par(t) + ' ' + minus(s) + ')', par(t) + '^2'), '&' + out('a', a)]);
      case 'sat': return step('u', 2, ['u &= ' + frac('s', 't') + ' - \\tfrac{1}{2}at', '&= ' + frac(tex(s), tex(t)) + ' - \\tfrac{1}{2} \\times ' + par(a) + ' \\times ' + par(t), '&' + out('u', u)]) +
        step('v', 1, ['v &= ' + tex(u) + ' + ' + par(a) + ' \\times ' + par(t), '&' + out('v', v)]);
      case 'sua': {
        if (a === 0) return plain('v', 'With \\(a = 0\\) the velocity does not change.', ['v &= u ' + out('v', v)]) + steadyTime('u');
        const d = v * v;
        return step('v', 3, ['v^2 &= ' + par(u) + '^2 + 2 \\times ' + par(a) + ' \\times ' + par(s), '&' + eq(d) + ' ' + tex(d), 'v &= ' + (v < 0 ? '-' : '') + '\\sqrt{' + tex(d) + '}', '&' + out('v', v)]) +
          step('t', 1, ['t &= ' + frac('v - u', 'a'), '&= ' + frac(tex(v) + ' ' + minus(u), tex(a)), '&' + out('t', t)]);
      }
      case 'sva': {
        if (a === 0) return plain('u', 'With \\(a = 0\\) the velocity does not change.', ['u &= v ' + out('u', u)]) + steadyTime('v');
        const d = u * u;
        return step('u', 3, ['u^2 &= v^2 - 2as', '&= ' + par(v) + '^2 - 2 \\times ' + par(a) + ' \\times ' + par(s), '&' + eq(d) + ' ' + tex(d), 'u &= ' + (u < 0 ? '-' : '') + '\\sqrt{' + tex(d) + '}', '&' + out('u', u)]) +
          step('t', 1, ['t &= ' + frac('v - u', 'a'), '&= ' + frac(tex(v) + ' ' + minus(u), tex(a)), '&' + out('t', t)]);
      }
    }
    return '';
  }

  /* ---------- Inputs ---------- */
  function read() {
    const g = {}, typed = [], bad = [];
    KEYS.forEach(function (k) {
      const raw = input[k].value.trim();
      if (!raw) return;
      typed.push(k);
      const n = parseNum(raw);
      if (Number.isFinite(n)) g[k] = n * UNIT[unit[k].value]; else bad.push(k);
    });
    return { g: g, typed: typed, bad: bad };
  }
  function list(keys) { return keys.join(' and '); }

  function refresh() {
    const n = read().typed;
    const blank = KEYS.filter(function (k) { return n.indexOf(k) === -1; });
    KEYS.forEach(function (k) { input[k].closest('.tu-field').classList.toggle('is-find', n.length === 3 && blank.indexOf(k) !== -1); });
    count.className = 'suvat-count' + (n.length === 3 ? ' is-ready' : n.length > 3 ? ' is-bad' : '');
    count.textContent = n.length === 3 ? 'Ready. The calculator will find ' + list(blank) + '.'
      : n.length > 3 ? 'You entered ' + n.length + ' values. Clear ' + (n.length - 3) + ' so that exactly three are left.'
        : n.length + ' of 3 values entered. Leave the two you want to find blank.';
  }

  /* ---------- Result ---------- */
  function big(k, x) {
    const un = unit[k].value, shown = x / UNIT[un];
    let alt = '';
    if (un !== SI[k]) alt = '= ' + txt(x) + ' ' + SI[k];
    else if ((k === 'u' || k === 'v') && x !== 0) alt = '= ' + txt(x * 3.6) + ' km/h';
    return '<div class="suvat-big"><p class="suvat-big-name">' + NAME[k] + ' <em>' + k + '</em></p><p class="suvat-big-value">' + txt(shown) + ' <small>' + un + '</small></p>' +
      (alt ? '<p class="suvat-big-alt">' + alt + '</p>' : '') + '</div>';
  }

  function block(key, r, title) {
    const found = KEYS.filter(function (k) { return key.indexOf(k) === -1; });
    let html = '<div class="suvat-ans">' + (title ? '<h3>' + title + '</h3>' : '') + '<div class="suvat-pair">' + found.map(function (k) { return big(k, r[k]); }).join('') + '</div>';
    html += '<table class="suvat-all"><caption class="sr-only">All five values in SI units</caption><tbody>' + KEYS.map(function (k) {
      return '<tr' + (found.indexOf(k) !== -1 ? ' class="is-found"' : '') + '><th scope="row">' + NAME[k] + ' <em>' + k + '</em></th><td>' + txt(r[k]) + ' ' + SI[k] + '</td></tr>';
    }).join('') + '</tbody></table>';
    if (r.u * r.v < 0) {
      html += '<div class="tu-note"><p>The object stops and turns back after ' + txt(-r.u / r.a) + ' s. The total distance it covers is ' + txt((r.u * r.u + r.v * r.v) / (2 * Math.abs(r.a))) + ' m, which is not the same as its displacement of ' + txt(r.s) + ' m.</p></div>';
    }
    return html + '<div class="suvat-steps"><h4>Steps (SI units)</h4>' + steps(key, r) + '</div></div>';
  }

  function converted(keys) {
    const rows = keys.filter(function (k) { return unit[k].value !== SI[k]; });
    if (!rows.length) return '';
    return '<div class="tu-note"><p><strong>Changed to SI units first:</strong> ' + rows.map(function (k) {
      const n = parseNum(input[k].value);
      return '<em>' + k + '</em> = ' + txt(n) + ' ' + unit[k].value + ' = ' + txt(n * UNIT[unit[k].value]) + ' ' + SI[k];
    }).join('; ') + '.</p></div>';
  }

  function explain(r, g) {
    if (!r.square) return '<p>' + r.why + '</p>';
    const d = r.square.value;
    let html = '<p>The equation gives a negative square:</p>\\[\\begin{aligned}' + (r.square.of === 'v'
      ? 'v^2 &= u^2 + 2as\\\\ &= ' + par(g.u) + '^2 + 2 \\times ' + par(g.a) + ' \\times ' + par(g.s)
      : 'u^2 &= v^2 - 2as\\\\ &= ' + par(g.v) + '^2 - 2 \\times ' + par(g.a) + ' \\times ' + par(g.s)) +
      '\\\\ &' + eq(d) + ' ' + tex(d) + '\\end{aligned}\\]<p>No real number has a negative square, so this motion cannot happen.</p>';
    if (r.square.of === 'u') {
      html += '<p>Even starting from rest, the object would already be moving at ' + txt(r.least) + ' m/s after this displacement, so the size of <em>v</em> cannot be less than that.</p>';
    } else if (r.turn !== null) {
      html += '<p>The object stops and turns back at <em>s</em> = ' + txt(r.turn) + ' m, so it never reaches <em>s</em> = ' + txt(g.s) + ' m.</p>';
    } else {
      html += '<p>The object moves away from <em>s</em> = ' + txt(g.s) + ' m and never gets there. Check the signs of <em>u</em>, <em>a</em> and <em>s</em>.</p>';
    }
    return html;
  }

  function say(msg) { $('answer-live').textContent = msg; }

  function calculate() {
    clearAllErrors(form);
    refresh();
    const d = read();
    if (d.bad.length) {
      d.bad.forEach(function (k) { showError(input[k], 'Enter a number, for example 12.5 or −9.8.'); });
      input[d.bad[0]].focus();
      trackEvent(CALC_NAME, 'invalid_input');
      return;
    }
    if (d.typed.length !== 3) {
      hideResult(panel);
      count.classList.remove('is-ready');
      count.classList.add('is-bad');
      if (d.typed.length < 3) {
        count.textContent = 'Enter three values first. You have entered ' + d.typed.length + '.';
        input[KEYS.filter(function (k) { return d.typed.indexOf(k) === -1; })[0]].focus();
      }
      say(count.textContent);
      trackEvent(CALC_NAME, 'invalid_input');
      return;
    }
    if (d.typed.indexOf('t') !== -1 && !(d.g.t > 0)) {
      showError(input.t, 'Time must be greater than 0.');
      input.t.focus();
      trackEvent(CALC_NAME, 'invalid_input');
      return;
    }

    const r = solve(d.g);
    const usable = r.status !== 'ok' || r.solutions.every(function (x) { return KEYS.every(function (k) { return Number.isFinite(x[k]); }); });
    if (!usable) {
      showResult(panel, '<div class="tu-banner tu-banner--bad">These numbers are too large or too small to calculate.</div>');
      trackEvent(CALC_NAME, 'invalid_input');
      return;
    }
    if (r.status !== 'ok') {
      showResult(panel, '<div class="tu-banner tu-banner--' + (r.status === 'many' ? 'warn' : 'bad') + '">' + r.title + '</div><div class="tu-note">' + explain(r, d.g) + '</div>' + converted(d.typed));
      say(r.title);
      trackEvent(CALC_NAME, 'calculate_no_solution');
      return;
    }

    const two = r.solutions.length === 2;
    const found = KEYS.filter(function (k) { return r.key.indexOf(k) === -1; });
    // the button stays at the top of the panel, away from the ad below it
    let html = '<div class="suvat-head"><p>' + (two ? 'Two answers' : 'Answer') + '</p><button type="button" class="tu-btn tu-btn--ghost tu-btn--small" id="sv-copy">Copy answer</button></div>';
    if (two) {
      html += '<div class="tu-note suvat-two"><p>' + (r.key === 'sua'
        ? 'The object is at <em>s</em> = ' + txt(d.g.s) + ' m twice: once before it turns back and once after.'
        : 'The object could have started in either direction. In one case it turns back on the way.') + ' Use the answer that matches your question.</p></div>';
    }
    html += r.solutions.map(function (x, i) { return block(r.key, x, two ? 'Answer ' + (i + 1) + (r.key === 'sua' ? (i ? ': second time' : ': first time') : '') : ''); }).join('');
    html += converted(d.typed);
    showResult(panel, html);

    const words = r.solutions.map(function (x) {
      return found.map(function (k) { return k + ' = ' + txt(x[k] / UNIT[unit[k].value]) + ' ' + unit[k].value; }).join(', ');
    }).join(' or ');
    say('Answer: ' + words);
    $('sv-copy').addEventListener('click', function () { copyToClipboard(words, this); trackEvent(CALC_NAME, 'copy_result'); });
    trackEvent(CALC_NAME, 'calculate');
  }

  /* ---------- Events ---------- */
  function changed() { clearAllErrors(form); hideResult(panel); say(''); refresh(); }
  KEYS.forEach(function (k) { input[k].addEventListener('input', changed); unit[k].addEventListener('change', changed); });
  calcBtn.addEventListener('click', calculate);
  $('reset-btn').addEventListener('click', function () {
    KEYS.forEach(function (k) { input[k].value = ''; unit[k].selectedIndex = 0; });
    changed();
    input.s.focus();
  });
  form.querySelectorAll('[data-example]').forEach(function (b) {
    b.addEventListener('click', function () {
      const ex = JSON.parse(b.getAttribute('data-example'));
      KEYS.forEach(function (k) { input[k].value = k in ex ? ex[k] : ''; unit[k].selectedIndex = 0; });
      changed();
      calculate();
    });
  });
  bindEnterKey(form, calcBtn);
  refresh();
})(this);
