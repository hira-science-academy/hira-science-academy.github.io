'use strict';
/* InPage (legacy Urdu) text to Unicode Urdu, and Unicode Urdu back to InPage text. Pure functions, no page code; runs in the browser and in Node.
   InPage 2.x writes each Urdu character as two bytes: 0x04 and a code. On the Windows clipboard the code byte
   becomes the character that the active Windows code page (1252 or 1256) gives it, so both are read here. */
(function (root) {
  var MARK = '\u0004', BAD = '\uFFFD';

  /* code byte -> Unicode ("-" = no known meaning, "0" = prints nothing) */
  var MAP = {};
  function row(start, chars) {
    chars.split(' ').forEach(function (h, i) { if (h !== '-') MAP[start + i] = h === '0' ? '' : String.fromCharCode(parseInt(h, 16)); });
  }
  row(0x81, '627 628 67E 62A 679 62B 62C 686 62D 62E 62F 688 630 631 691');            /* alef to rreh */
  row(0x90, '632 698 633 634 635 636 637 638 639 63A 641 642 6A9 6AF 644 645');       /* zain to meem */
  row(0xA0, '646 6BA 648 621 6CC 6D2 6C1 6BE 64D 640 650 64E 64F 651 611 -');
  row(0xB0, '656 652 - 653 0 64C 624 626 6CC 6C3 - - - 670 657 654');
  row(0xC0, '- 657 654 655 - - 651 64B 622 623 625 FDF2 614 60C - 614');
  row(0xD0, '6F0 6F1 6F2 6F3 6F4 6F5 6F6 6F7 6F8 6F9 21 FD3E FD3F - 25 2F');
  row(0xE0, '2026 29 28 - 2B - 613 612 66D 3A 61B D7 3D 60C 61F F7');
  row(0xF0, '- 2F 60E 6D4 - 2D FDFA 601 610 2C 5D 5B 2E 2018 2019 -');
  row(0x2C, '620 - 6C4 6CD');                                                          /* Kashmiri letters */
  row(0x3A, '65B 65A 654 655 654 65F');                                                /* Kashmiri marks */
  MAP[0x20] = ' ';

  /* clipboard character -> byte. The two code pages never give one character to two different bytes. */
  var P1252 = '20AC 81 201A 192 201E 2026 2020 2021 2C6 2030 160 2039 152 8D 17D 8F 90 2018 2019 201C 201D 2022 2013 2014 2DC 2122 161 203A 153 9D 17E 178';
  var P1256 = '20AC 67E 201A 192 201E 2026 2020 2021 2C6 2030 679 2039 152 686 698 688 6AF 2018 2019 201C 201D 2022 2013 2014 6A9 2122 691 203A 153 200C 200D 6BA ' +
    'A0 60C A2 A3 A4 A5 A6 A7 A8 A9 6BE AB AC AD AE AF B0 B1 B2 B3 B4 B5 B6 B7 B8 B9 61B BB BC BD BE 61F ' +
    '6C1 621 622 623 624 625 626 627 628 629 62A 62B 62C 62D 62E 62F 630 631 632 633 634 635 636 D7 637 638 639 63A 640 641 642 643 ' +
    'E0 644 E2 645 646 647 648 E7 E8 E9 EA EB 649 64A EE EF 64B 64C 64D 64E F4 64F 650 F7 651 F9 652 FB FC 200E 200F 6D2';
  var BYTE = Object.create(null), W1252 = Object.create(null), C1256 = [], C1252 = [];
  for (var n0 = 0; n0 < 256; n0++) { BYTE[String.fromCharCode(n0)] = n0; W1252[String.fromCharCode(n0)] = n0; }
  P1252.split(' ').forEach(function (h, k) { var c = String.fromCharCode(parseInt(h, 16)); BYTE[c] = W1252[c] = 0x80 + k; C1252[k] = c; });
  for (n0 = 0xA0; n0 < 256; n0++) C1252[n0 - 0x80] = String.fromCharCode(n0);
  P1256.split(' ').forEach(function (h, k) { var c = String.fromCharCode(parseInt(h, 16)); C1256[k] = c; if (BYTE[c] === undefined) BYTE[c] = 0x80 + k; });

  var LETTER = '[\u0620-\u063A\u0641-\u064A\u0671-\u06D3\u06D5]', VOWEL = '[\u064B-\u065F\u0670]';
  var JOINS = new RegExp('^' + VOWEL + '*' + LETTER);
  function rx(s) { return new RegExp(s, 'g'); }
  function isArabic(c) { return c >= '\u0600' && c <= '\u06FF'; }

  /* ---------- InPage ---------- */
  function decodeInpage(s, o) {
    var marked = s.indexOf(MARK) !== -1, out = '', unknown = {}, bad = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i), b;
      if (marked) {
        if (c !== MARK) { out += c; continue; }
        if (i + 1 >= s.length) break;
        c = s.charAt(i + 1); b = BYTE[c];
        if (b === 13 || b === 10 || b === 9 || b === 4) continue;      /* marker with no code: keep the break */
        i++;
      } else {
        b = BYTE[c];
        if (b === undefined || b < 0x81) { out += c; continue; }       /* markers were lost on the way */
      }
      if (b !== undefined && MAP[b] !== undefined) out += MAP[b];
      else {
        var name = b === undefined ? 'U+' + c.charCodeAt(0).toString(16).toUpperCase() : b.toString(16).toUpperCase();
        unknown[name] = (unknown[name] || 0) + 1; bad++; out += BAD;
      }
    }
    return { text: tidyInpage(out, o), unknown: unknown, bad: bad, marked: marked };
  }

  function tidyInpage(t, o) {
    t = t.replace(/\u0627\u0653/g, '\u0622').replace(/\u0627\u0654/g, '\u0623').replace(/\u0627\u0655/g, '\u0625')
      .replace(/\u0648\u0654/g, '\u0624').replace(/\u06CC\u0654/g, '\u0626').replace(/\u06C1\u0654/g, '\u06C2').replace(/\u06D2\u0654/g, '\u06D3')
      /* InPage draws these joined inside a word; Unicode needs a different letter */
      .replace(/\u0621\u0648/g, '\u0624')
      .replace(rx('\u0621(?=' + VOWEL + '*' + LETTER + ')'), '\u0626')
      .replace(rx('\u06D2(?=' + VOWEL + '*' + LETTER + ')'), '\u06CC')
      .replace(rx('\u06BA(?=' + LETTER + ')'), '\u06BA ');
    if (o.fixNumbers !== false) {
      /* InPage keeps numbers in the order they are drawn from the right: 6202 for 2026 */
      t = t.replace(NUMBER, function (n) { return n.split('').reverse().join(''); });
      t = t.replace(/([\u06F0-\u06F9]+)[ ]?\u0601/g, '\u0601$1');      /* the year sign comes first in Unicode */
    }
    return t;
  }

  /* ---------- Windows-1256 text shown as Western letters ---------- */
  function decode1256(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) { var b = W1252[s.charAt(i)]; out += b >= 0x80 ? C1256[b - 0x80] : s.charAt(i); }
    return out.replace(/[\u064A\u0649]/g, '\u06CC').replace(/\u0643/g, '\u06A9');
  }

  /* ---------- UTF-8 text shown as Western letters ---------- */
  function decodeUtf8(s) {
    var out = '', good = 0, bad = 0;
    for (var i = 0; i < s.length; i++) {
      var b = W1252[s.charAt(i)];
      if (b === undefined || b < 0x80) { out += s.charAt(i); continue; }
      var n = b >= 0xC2 && b <= 0xDF ? 1 : b >= 0xE0 && b <= 0xEF ? 2 : b >= 0xF0 && b <= 0xF4 ? 3 : 0, cp = b & (0x3F >> n), k = 1;
      for (; n && k <= n; k++) { var x = W1252[s.charAt(i + k)]; if (!(x >= 0x80 && x <= 0xBF)) break; cp = cp * 64 + (x & 63); }
      if (!n || k <= n || cp > 0x10FFFF) { out += s.charAt(i); bad++; continue; }
      out += String.fromCodePoint(cp); good++; i += n;
    }
    return { text: out, good: good, bad: bad };
  }

  /* ---------- What did the person paste? ---------- */
  function detect(s) {
    if (/\u0004[^\r\n\t]/.test(s)) return 'inpage';
    var ar = 0, lat = 0, sym = 0, west = 0, high = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i), b = W1252[c];
      if (isArabic(c)) ar++;
      else if (/[A-Za-z]/.test(c)) lat++;
      else if (b >= 0x80) { high++; if (b >= 0x81 && b <= 0xA7) sym++; else if (b >= 0xC0) west++; }
    }
    if (!ar && !high) return 'none';
    if (high) {
      var u = decodeUtf8(s);
      if (u.good >= 2 && u.good > u.bad * 4 && /[\u0600-\u06FF]/.test(u.text)) return 'utf8';
    }
    /* InPage letters sit at 81-A7; Windows-1256 Urdu has most letters above C0 (InPage digits are there too) */
    if (sym > ar && sym >= west * 0.6 && sym > lat / 2) return 'inpage';
    if (ar) return sym > ar * 0.35 ? 'inpage' : 'unicode';
    /* European text has single accented letters; Windows-1256 Urdu has runs of them */
    if (west > sym && (west > lat || (s.match(/[\u00C0-\u00FF\u0152\u0178]{3,}/g) || []).length > 1)) return 'cp1256';
    return 'none';
  }

  function clean(t, o) {
    if (o.noKashida) t = t.replace(/\u0640/g, '');
    if (o.noVowels) t = t.replace(rx(VOWEL), '');
    if (o.englishDigits) t = t.replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x6F0); });
    return t;
  }

  function convert(input, o) {
    o = o || {};
    var s = String(input).replace(/\r\n?/g, '\n'), kind = o.format && o.format !== 'auto' ? o.format : detect(s);
    var r = { kind: kind, text: s, unknown: {}, bad: 0, alefMissing: false };
    if (kind === 'inpage') {
      var d = decodeInpage(s, o); r.text = d.text; r.unknown = d.unknown; r.bad = d.bad;
      var n = (d.text.match(rx(LETTER)) || []).length;
      /* alef is a very common Urdu letter; none in a long text means hidden characters were removed on the way */
      r.alefMissing = !d.marked && n >= 40 && !/[\u0627\u0622]/.test(d.text);
    } else if (kind === 'cp1256') r.text = decode1256(s);
    else if (kind === 'utf8') r.text = decodeUtf8(s).text;
    r.text = clean(r.text, o);
    if (kind !== 'unicode' && kind !== 'none' && r.text.normalize) r.text = r.text.normalize('NFC');
    return r;
  }

  /* ---------- Unicode to InPage ---------- */
  /* Unicode character -> code byte, turned round from MAP. Where MAP has two codes for one character, the usual one is named here. */
  var CODE = Object.create(null);
  Object.keys(MAP).forEach(function (b) { if (MAP[b] && CODE[MAP[b]] === undefined) CODE[MAP[b]] = +b; });
  [[0x651, 0xAD], [0x654, 0xBF], [0x655, 0xC3], [0x657, 0xBE], [0x60C, 0xED], [0x614, 0xCF], [0x2F, 0xDF]]
    .forEach(function (p) { CODE[String.fromCharCode(p[0])] = p[1]; });
  /* letters that InPage writes as a letter and a mark */
  var PAIR = { '\u0622': [0x81, 0xB3], '\u0623': [0x81, 0xBF], '\u0625': [0x81, 0xC3], '\u0624': [0xA2, 0xBF],
    '\u0626': [0xA4, 0xBF], '\u06C2': [0xA6, 0xBF], '\u06D3': [0xA5, 0xBF] };
  /* Arabic keyboard letters and signs -> the ones that InPage has */
  var URDU = { '\u064A': '\u06CC', '\u0649': '\u06CC', '\u0643': '\u06A9', '\u0647': '\u06C1', '\u06D5': '\u06C1',
    '\u06C0': '\u06C2', '\u0629': '\u06C3', '\u066A': '%', '\u066B': '.', '\u066C': ',', '\u00A0': ' ' };
  var NUMBER = /[\u06F0-\u06F9]+(?:[\/.,:\-+][\u06F0-\u06F9]+)*/g;

  /* For every position: is a sign, space or digit here part of an English phrase? It follows the letter before it
     (an opening bracket follows the letter after it), or the other side at the start or end of a line. */
  function englishSpots(s) {
    var n = s.length, before = [], after = [], spots = [], i, last;
    function side(c, old) { return c === '\n' ? 0 : /[A-Za-z\u00C0-\u024F]/.test(c) ? 1 : /[\u0620-\u065F\u066E-\u06D5\u06FA-\u06FF]/.test(c) ? 2 : old; }
    for (i = 0, last = 0; i < n; i++) { before[i] = last; last = side(s.charAt(i), last); }
    for (i = n - 1, last = 0; i >= 0; i--) { after[i] = last; last = side(s.charAt(i), last); }
    for (i = 0; i < n; i++) spots[i] = (/[(\[]/.test(s.charAt(i)) ? after[i] || before[i] : before[i] || after[i]) === 1;
    return spots;
  }

  function toInpage(input, o) {
    o = o || {};
    var s = String(input).replace(/\r\n?/g, '\n'), r = { kind: 'inpage-out', text: '', lost: {}, bad: 0 };
    if (s.indexOf(MARK) !== -1 || detect(s) === 'inpage') { r.kind = 'inpage'; return r; }
    s = s.replace(/[\uFB50-\uFDFF\uFE70-\uFEFC]/g, function (c) { return CODE[c] !== undefined || !c.normalize ? c : c.normalize('NFKC'); });
    if (s.normalize) s = s.normalize('NFC');
    s = s.replace(/[\u064A\u0649\u0643\u0647\u06D5\u06C0\u0629\u066A-\u066C\u00A0]/g, function (c) { return URDU[c]; });
    /* InPage has no "do not join" sign: a space does that job, except after a letter that never joins */
    s = s.replace(/([\u0600-\u06FF])\u200C(?=[\u0600-\u06FF])/g, function (m, c) { return /[\u0622-\u0625\u0627\u062F-\u0632\u0648\u0688\u0691\u0698\u06BA\u06D2\u06D3]/.test(c) ? c : c + ' '; })
      .replace(/[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '');
    if (!/[\u0620-\u064A\u066E-\u06D3]/.test(s)) { r.kind = 'none'; return r; }
    s = clean(s, { noKashida: o.noKashida, noVowels: o.noVowels });

    var eng = englishSpots(s), t = '';
    for (var k = 0; k < s.length; k++) {
      var c0 = s.charAt(k), d = c0.charCodeAt(0);
      d = d >= 0x660 && d <= 0x669 ? d - 0x660 : d >= 0x6F0 && d <= 0x6F9 ? d - 0x6F0 : d >= 0x30 && d <= 0x39 && !eng[k] ? d - 0x30 : -1;
      t += d < 0 ? c0 : o.englishDigits ? String(d) : String.fromCharCode(0x6F0 + d);
    }
    if (o.fixNumbers !== false) {
      /* InPage has the year sign after its number, and the number itself from the right. The length stays the same. */
      t = t.replace(/\u0601([\u06F0-\u06F9]+)/g, '$1\u0601').replace(NUMBER, function (n) { return n.split('').reverse().join(''); });
    }

    var page = String(o.codePage) === '1256' ? C1256 : C1252, out = '';
    function put(b) { out += MARK + (b < 0x80 ? String.fromCharCode(b) : page[b - 0x80]); }
    for (var i = 0; i < t.length; i++) {
      var c = t.charAt(i), next = t.slice(i + 1, i + 12);
      if (c === '\n' || c === '\t') { out += c; continue; }
      if (c < '\u0080') {
        if (eng[i] || /[A-Za-z0-9]/.test(c)) { out += c; continue; }
        if (c === '?') c = '\u061F'; else if (c === ';') c = '\u061B';
        if (CODE[c] !== undefined) put(CODE[c]); else out += c;
        continue;
      }
      /* InPage joins a plain hamza to the next letter; before waw that would read as waw with hamza */
      if (c === '\u0626' && JOINS.test(next) && !/^[\u064B-\u065F\u0670]*[\u0648\u0624]/.test(next)) { put(0xA3); continue; }
      if (PAIR[c]) { PAIR[c].forEach(put); continue; }
      if (CODE[c] !== undefined) { put(CODE[c]); continue; }
      if (!isArabic(c) && page.indexOf(c) !== -1) { out += c; continue; }
      if (c >= '\uD800' && c <= '\uDBFF' && i + 1 < t.length) c += t.charAt(++i);
      r.lost[c] = (r.lost[c] || 0) + 1; r.bad++; out += '?';
    }
    r.text = out;
    return r;
  }

  var api = { convert: convert, toInpage: toInpage, detect: detect, MAP: MAP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.InpageConvert = api;
})(typeof self !== 'undefined' ? self : this);
