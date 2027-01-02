/* ============================================================
   Hira Science Academy: Urdu + Arabic OCR, text rules
   ------------------------------------------------------------
   Plain functions with no page or network code, so they can be
   tested on their own (also loads in Node):
     - which language is each word? Urdu and Arabic share letters
       but not spelling: Urdu uses ی ک ہ, Arabic uses ي ك ه ة ى
     - Urdu spelling and spacing fixer (word lists)
     - lines -> paragraphs, lists and table rows
     - is the text inside a PDF real, or broken?
   Text is always kept in normal Unicode order. The browser, Word
   and PDF readers show it from right to left by themselves.
   ============================================================ */
(function (root) {
  'use strict';

  const RE_AR = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
  const RE_LAT = /[A-Za-z]/g;
  const RE_MATHSYM = /[0-9=+\-−×÷*/^√∑∫()[\]{}<>≤≥±πθαβ∞%|_]/g;
  const RE_MARKS = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
  const MATH_MARK = '[Math/figure – see image]';
  const count = (s, re) => (s.match(re) || []).length;

  /* --- Urdu word-list spelling and spacing fixer ---------------------------
     OCR of Nastaliq often breaks one word into pieces, joins two words, or
     loses the dots of a letter (ب/ت/ث/ن/ی look alike without dots). For each
     run of Urdu words we try the ways of cutting the letters into words and
     keep the cut that best matches Urdu as it is written: how common each
     word is, and how often it follows the word before it (word and word-pair
     counts from the open Makhzan corpus, MIT licence). A word that only
     matches after its dots change costs more, unknown words cost the most,
     and every change from the OCR's own spacing costs a little, so correct
     text is left alone. */
  const SPELL = { P_COMMA: 6, P_SKEL: 10, P_UNK: 4, P_SPACE: 2, P_FORM: 7, P_INS: 9, P_SURE: 2, P_SURESKEL: 10, LAM: 0.9, CANDS: 3, BEAM: 6, MAXL: 20, MAXRUN: 200 };
  const SKEL_MAP = { 'ب': 'ٮ', 'پ': 'ٮ', 'ت': 'ٮ', 'ٹ': 'ٮ', 'ث': 'ٮ', 'ن': 'ٮ', 'ی': 'ٮ', 'ئ': 'ٮ', 'ۓ': 'ے', 'ج': 'ح', 'چ': 'ح', 'خ': 'ح', 'ڈ': 'د', 'ذ': 'د', 'ڑ': 'ر', 'ز': 'ر', 'ژ': 'ر', 'ش': 'س', 'ض': 'ص', 'ظ': 'ط', 'غ': 'ع', 'ف': 'ڡ', 'ق': 'ڡ', 'گ': 'ک', 'ھ': 'ہ', 'ۃ': 'ہ', 'ۂ': 'ہ', 'آ': 'ا', 'أ': 'ا', 'إ': 'ا' };
  const RE_DIAC = /[\u064B-\u065F\u0670\u0610-\u061A]/g;
  function skel(w) { let o = ''; for (const c of w.replace(RE_DIAC, '')) o += SKEL_MAP[c] || c; return o; }
  const MISSED = 'منیحخ';                            // small letters that are easy to miss in a stacked word
  let LEX = null;
  let SURE = new Set();                              // words of this page whose every letter was read clearly
  function buildLexicon(wordsTxt, pairsTxt) {
    const words = new Map(), sk = new Map(), pairs = new Map(); let tot = 0;
    const plainAllah = (t) => (t || '').replace(/لل[ّٰ]+ہ/g, 'للہ');
    plainAllah(wordsTxt).split('\n').forEach((line) => {
      const p = line.split(' ');
      if (p.length !== 2) return;
      const f = Number(p[1]);
      if (!f) return;
      words.set(p[0], (words.get(p[0]) || 0) + f); tot += f;
    });
    words.forEach((f, w) => {
      const k = skel(w);
      if (!sk.has(k)) sk.set(k, []);
      sk.get(k).push([f, w]);
    });
    sk.forEach((list, k) => { list.sort((a, b) => b[0] - a[0]); if (list.length > SPELL.CANDS) list.length = SPELL.CANDS; });
    plainAllah(pairsTxt).split('\n').forEach((line) => {
      const p = line.split(' ');
      if (p.length !== 3) return;
      const c = Number(p[2]);
      if (c) pairs.set(p[0] + ' ' + p[1], c);
    });
    // words with one small letter left out -> the commonest such word, for the missed-letter rule below
    const miss = new Map();
    words.forEach((f, w) => {
      if (f <= 40 || w.length < 5) return;
      for (let i = 0; i < w.length; i++) {
        if (MISSED.indexOf(w[i]) === -1) continue;
        const k = w.slice(0, i) + w.slice(i + 1), old = miss.get(k);
        if (!old || f > words.get(old)) miss.set(k, w);
      }
    });
    return { words, sk, pairs, tot, miss, memo: new Map() };
  }
  function candidates(s) {
    const sure = SURE.has(s), key = sure ? '!' + s : s, old = LEX.memo.get(key);
    if (old) return old;
    const out = findCandidates(s, sure);
    if (LEX.memo.size > 60000) LEX.memo.clear();
    LEX.memo.set(key, out);
    return out;
  }
  function findCandidates(s, sure) {
    const out = [], bare = s.replace(RE_DIAC, '');
    if (LEX.words.has(s)) out.push([0, s]);
    else if (bare !== s && LEX.words.has(bare)) out.push([0, bare, '', s]);   // known word, written with its marks
    const list = LEX.sk.get(skel(s));
    if (list) list.forEach((x) => { if (x[1] !== s && x[1] !== bare) out.push([SPELL.P_SKEL + (sure ? SPELL.P_SURESKEL : 0), x[1]]); });
    if (sure && !LEX.words.has(bare)) out.push([null, s]);        // a clear word that is not in the list, such as a name
    // the Urdu comma (،) is often read as ء or ہ stuck to the end of the word
    if (!out.length && s.length > 2 && 'ءہۂ'.indexOf(s[s.length - 1]) !== -1) {
      const base = s.slice(0, -1);
      if (LEX.words.has(base)) out.push([SPELL.P_COMMA, base, '،']);
      const l2 = LEX.sk.get(skel(base));
      if (l2) l2.forEach((x) => { if (x[1] !== base) out.push([SPELL.P_COMMA + SPELL.P_SKEL, x[1], '،']); });
    }
    // a small stacked letter was missed (ختلف -> مختلف, کائات -> کائنات) or read twice (الستلام -> السلام)
    if (bare.length >= 4 && !LEX.words.has(bare)) {
      let best = null, bf = 40;
      const test = (w) => { const f = LEX.words.get(w); if (f > bf) { bf = f; best = w; } };
      const m = LEX.miss.get(bare);
      if (m) test(m);
      if (bare.length >= 5 && !sure) for (let i = 1; i < bare.length; i++) {
        const a = SKEL_MAP[bare[i - 1]] || bare[i - 1], b = SKEL_MAP[bare[i]] || bare[i];
        if (a === b || a + b === 'سٮ' || a + b === 'ٮس') test(bare.slice(0, a === 'ٮ' && b === 'س' ? i - 1 : i) + bare.slice(a === 'ٮ' && b === 'س' ? i : i + 1));
      }
      if (best) out.push([SPELL.P_INS, best]);
    }
    if (!out.length || out.every((x) => x[0] !== null && x[0] >= SPELL.P_INS && !LEX.words.has(bare))) out.push([null, s]);
    return out;
  }
  function wordCost(prev, w) {
    const pu = (LEX.words.get(w) || 0) / LEX.tot;
    let p;
    if (prev === null) p = pu;
    else {
      const c = LEX.pairs.get(prev + ' ' + w);
      p = c ? SPELL.LAM * c / LEX.words.get(prev) + (1 - SPELL.LAM) * pu : (1 - SPELL.LAM) * pu;
    }
    return p > 0 ? -Math.log(p) : 30;
  }
  /* Price of adding or removing a space before letter p. After ا د ر و ے and the like the
     picture looks the same with or without a space, so that is cheap. Other letters have a
     different shape at the end of a word, so there the reading is trusted. */
  function gap(chars, p) {
    let q = p - 1;
    while (q > 0 && /[\u064B-\u065F\u0670]/.test(chars[q])) q--;
    return /[اآأإدڈذرڑزژوؤےۓںۂۃةء]/.test(chars[q]) ? SPELL.P_SPACE : SPELL.P_FORM;
  }
  /* Beam search over cut points; a state is the last known word (null after an unknown one). */
  function fixRun(chars, spaces) {
    const n = chars.length, states = [];
    for (let j = 0; j <= n; j++) states.push(new Map());
    states[0].set(null, { c: 0, back: null });
    for (let j = 1; j <= n; j++) {
      const here = states[j];
      for (let i = Math.max(0, j - SPELL.MAXL); i < j; i++) {
        if (!states[i].size) continue;
        let joins = 0, glued = 0;                       // never glue two unknown words into one
        for (let p = i + 1; p < j; p++) if (spaces.has(p)) { joins += gap(chars, p); glued++; }
        const split = (i === 0 || spaces.has(i)) ? 0 : gap(chars, i);
        const sp = joins + split;
        const cands = candidates(chars.slice(i, j));
        states[i].forEach((st, prev) => {
          cands.forEach(([pen, w, tail, shown]) => {
            const wc = pen === null ? 12 + (SURE.has(w) ? SPELL.P_SURE : SPELL.P_UNK) * w.length : wordCost(prev, w) + pen;
            const c = st.c + wc + sp + (pen === null ? 14 * glued : 0), key = pen === null ? null : w;
            const old = here.get(key);
            if (!old || old.c > c) here.set(key, { c, back: [i, prev, shown || (tail ? w + tail : w)] });
          });
        });
      }
      if (here.size > SPELL.BEAM) {
        const keep = Array.from(here.entries()).sort((a, b) => a[1].c - b[1].c).slice(0, SPELL.BEAM);
        states[j] = new Map(keep);
      }
    }
    let key = null, bestC = Infinity;
    states[n].forEach((st, k) => { if (st.c < bestC) { bestC = st.c; key = k; } });
    const out = [];
    for (let j = n; j > 0;) {
      const b = states[j].get(key).back;
      out.push(b[2]); j = b[0]; key = b[1];
    }
    return out.reverse().join(' ');
  }
  const RE_URDU_RUN = /[\u0621-\u063A\u0641-\u064A\u0679-\u06D3\u064B-\u065F\u0670]+(?: [\u0621-\u063A\u0641-\u064A\u0679-\u06D3\u064B-\u065F\u0670]+)*/g;
  function fixSpellingLine(line) {
    if (!LEX) return line;
    line = line.replace(/(^|[ (])نبر(?= ?[\d۰-۹٠-٩:])/g, '$1نمبر');       // the small م of نمبر is easy to miss
    return line.replace(RE_URDU_RUN, (run) => {
      let chars = '';
      const spaces = new Set();
      run.split(' ').forEach((t) => { if (chars) spaces.add(chars.length); chars += t; });
      return chars.length > SPELL.MAXRUN ? run : fixRun(chars, spaces);
    });
  }
  function setLexicon(w, p) { LEX = buildLexicon(w, p); }


  /* =========================================================
     Urdu or Arabic?
     ========================================================= */
  const TO_URDU = { 'ي': 'ی', 'ى': 'ی', 'ك': 'ک', 'ه': 'ہ', 'ة': 'ۃ', 'ۀ': 'ۂ', 'ٱ': 'ا' };
  const TO_ARABIC = { 'ی': 'ي', 'ک': 'ك', 'ہ': 'ه', 'ھ': 'ه', 'ۃ': 'ة', 'ۂ': 'ه', 'ں': 'ن', 'ے': 'ي', 'ۓ': 'ئ', '۔': '.' };
  const AR_FINAL_YA = new Set(['على', 'إلى', 'الى', 'حتى', 'متى', 'موسى', 'عيسى', 'مصطفى', 'هدى', 'أخرى', 'تعالى', 'مضى', 'رأى', 'سوى', 'لدى', 'أدنى', 'أعلى', 'معنى', 'المعنى', 'بنى', 'الأولى', 'أولى', 'كبرى', 'الكبرى', 'يحيى', 'صلى', 'وعلى', 'وإلى', 'المصطفى', 'قضى', 'روى', 'أتى', 'نهى', 'ترى', 'يرى', 'بلى', 'مرضى', 'القرى', 'ذكرى', 'الهدى', 'اليتامى', 'النصارى', 'الدعوى', 'الفتوى', 'فتوى', 'التقوى', 'تقوى', 'شتى', 'أبى', 'كفى', 'اشترى', 'يسمى', 'المسمى', 'انتهى', 'ادعى', 'القربى', 'الحسنى', 'العظمى', 'الوسطى', 'اليمنى', 'اليسرى']);
  function clean(s) {
    return s.normalize('NFC')
      .replace(/[\uFB50-\uFDEF\uFDF0-\uFDF1\uFDF3-\uFDF9\uFDFB-\uFDFC\uFE70-\uFEFF]/g, (c) => c.normalize('NFKC')) // presentation forms -> letters (ﷺ and ﷲ stay)
      .replace(/ﷲ/g, 'اللہ')
      .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u0640]/g, '');
  }
  function tidySpaces(s) {
    s = s.replace(/([^\s]) +([\u064b-\u0652\u0670]+)/g, '$1$2 ');              // a vowel mark belongs to the letter before it
    s = s.replace(/([\u0621-\u06d3]) \.(?=\s|$)/g, '$1.');
    s = s.replace(/[ ]+([۔،؟؛!:])/g, '$1').replace(/([۔،؟؛])(?=[^\s\d۰-۹٠-٩۔،؟؛)\]»"'”’])/g, '$1 ');
    return s.replace(/ {2,}/g, ' ').replace(/ ?\t ?/g, '\t').replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').trim();
  }
  const wordToUrdu = (w) => w.replace(/[٠-٩]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x90)).replace(/[يىكهةۀٱ]/g, (c) => TO_URDU[c]).replace(/(ا?ل)ل[ّٰ]+(?=ہ)/g, '$1ل');  // Urdu spells اللہ without marks
  function wordToArabic(w) {
    let o = w.replace(/[یکہھۃۂںےۓ۔]/g, (c) => TO_ARABIC[c]).replace(/[۰-۹]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x90));
    const bare = o.replace(RE_MARKS, '');
    // the last ya: على and علي differ only by dots, common words decide
    if (/ي$/.test(bare) && AR_FINAL_YA.has(bare.slice(0, -1) + 'ى')) o = o.replace(/ي(?=[^ء-ي]*$)/, 'ى');
    return o;
  }
  /* > 0 looks Arabic, < 0 looks Urdu */
  function wordScore(w) {
    const bare = w.replace(RE_MARKS, ''), n = count(bare, /[ء-يٱ-ۓ]/g);
    if (!n || /^[وبف]?ا?لل[هہ]$/.test(bare)) return 0;       // اللہ is written the same in both
    let s = 0;
    const marks = w.length - bare.length;
    if (marks >= 2 && marks / n >= 0.35) s += 3;
    s += Math.min(3, 2 * count(bare, /[كيىةإ]/g));
    s -= Math.min(5, 2.5 * count(bare, /[ٹڈڑںےھپچگژۓۂ]/g));
    s -= Math.min(2, count(bare, /[یکہۃ]/g));
    if (/^(و|ف|ب|ل)?ال../.test(bare)) s += 0.7;
    if (LEX) { const f = LEX.words.get(wordToUrdu(bare)); if (f > 300) s -= 1; }
    return s;
  }
  /* Best split of the words into Urdu and Arabic stretches (changing over costs 3). */
  function labelWords(words, prior) {
    const SW = 3, sc = words.map((w) => wordScore(w) + (prior || 0));
    let u = 0, a = 0; const back = [];
    sc.forEach((s) => {
      const bu = u >= a - SW ? 0 : 1, ba = a >= u - SW ? 1 : 0;
      const nu = Math.max(u, a - SW) - s, na = Math.max(a, u - SW) + s;
      back.push([bu, ba]); u = nu; a = na;
    });
    const out = new Array(words.length);
    let cur = a > u ? 1 : 0;
    for (let i = words.length - 1; i >= 0; i--) { out[i] = cur; cur = back[i][cur]; }
    return out;                                     // 1 = Arabic, 0 = Urdu
  }
  /* Spelling of one line in the right language. mode: 'urd' | 'ara' | 'urd+ara' */
  function resolveLine(line, mode, prior, spell) {
    const parts = line.split(/([ \t]+)/), words = [];
    for (let i = 0; i < parts.length; i += 2) words.push(parts[i]);
    const lab = mode === 'ara' ? words.map(() => 1) : mode === 'urd' ? words.map(() => 0) : labelWords(words, prior);
    let out = '', i = 0; const n = { ur: 0, ar: 0 };
    while (i < words.length) {
      let j = i, seg = '';
      while (j < words.length && lab[j] === lab[i]) {
        const w = words[j];
        if (count(w, RE_AR)) n[lab[i] ? 'ar' : 'ur']++;
        seg += (lab[i] ? wordToArabic(w) : wordToUrdu(w)) + (j < words.length - 1 ? parts[j * 2 + 1] : '');
        j++;
      }
      if (!lab[i] && spell) seg = fixSpellingLine(seg);
      if (lab[i]) seg = seg.replace(/(^|[ \t(«"“])(و[\u064b-\u0652]?) (?=[ء-ي]{2})/g, '$1$2');  // Arabic writes "and" joined to the next word
      out += seg; if (/\S$/.test(out) && j < words.length) out += ' ';
      i = j;
    }
    return { text: tidySpaces(out), ur: n.ur, ar: n.ar };
  }
  function resolveText(text, mode, spell) {
    const lines = clean(text).split('\n');
    let sum = 0, k = 0;
    lines.forEach((l) => l.split(/\s+/).forEach((w) => { const s = wordScore(w); if (s) { sum += Math.max(-3, Math.min(3, s)); k++; } }));
    const prior = k ? Math.max(-0.8, Math.min(0.8, sum / k)) : 0;
    let ur = 0, ar = 0;
    const out = lines.map((l) => {
      if (l === MATH_MARK) return l;
      const r = resolveLine(l, mode, prior, spell); ur += r.ur; ar += r.ar; return r.text;
    });
    // what the page itself looks like, whatever language was chosen
    return { text: out.join('\n'), ur, ar, looks: prior > 0.35 ? 'ara' : prior < -0.35 ? 'urd' : 'mixed' };
  }
  /* Finished text -> stretches of one language (for fonts in Word). */
  function segments(line) {
    const parts = line.split(/( +)/), words = [], out = [];
    for (let i = 0; i < parts.length; i += 2) words.push(parts[i]);
    labelWords(words, 0).forEach((l, i) => {
      const t = words[i] + (parts[i * 2 + 1] || ''), last = out[out.length - 1];
      if (last && last.ar === !!l) last.text += t; else out.push({ text: t, ar: !!l });
    });
    return out;
  }
  const normalizeUrdu = (s) => tidySpaces(s.split('\n').map((l) => wordToUrdu(clean(l))).join('\n'));

  /* =========================================================
     Lines from the engine -> paragraphs, lists and table rows
     ========================================================= */
  const LIST_START = /^(?:[•●◦▪*\-–]|[(\[]?(?:[0-9۰-۹٠-٩]{1,3}|[A-Da-d]|[ivx]{1,5}|الف|ا|أ|ب|ج|د|ہ)[)\]]|[0-9۰-۹٠-٩]{1,3}\s?[.۔\-–)])/;
  const LABEL_START = /^(?:ترجمہ|تشریح|مفہوم|سوال|جواب|نوٹ|مثال|حل|سوال نمبر|ملاحظہ|ملاحظة|السؤال|الجواب|مثال|الترجمة|تنبيه)\s*[^\s\u0600-\u06ff]?\s*[:؛]/;
  /* Share of vowel marks: a fully marked Arabic line and a plain Urdu line are separate paragraphs. */
  const vowels = (t) => count(t, /[\u064b-\u0652\u0670]/g) / Math.max(1, count(t, RE_AR));
  const cellText = (c) => c.ch.map((x) => x[0]).join('').replace(/\s+/g, ' ').trim();
  const cellConf = (c) => { const k = c.ch.filter((x) => x[0].trim()); return k.length ? k.reduce((s, x) => s + x[1], 0) / k.length : 0; };
  function buildPage(page, o) {
    SURE = new Set();
    (page.rows || []).forEach((r) => (r.cells || []).forEach((c) => {
      let w = '', ok = true;
      c.ch.concat([[' ', 100]]).forEach((q) => {
        if (/[\u0621-\u06d3]/.test(q[0])) { w += q[0]; if (q[1] < 90) ok = false; } else { if (ok && w.length > 2) SURE.add(wordToUrdu(w)); w = ''; ok = true; }
      });
    }));
    const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
    const items = [], regions = [];
    let math = null;
    (page.rows || []).forEach((r) => {
      if (r.brk) { items.push(null); return; }
      const cells = r.cells.map((c) => ({ c, t: cellText(c), conf: cellConf(c) })).filter((x) => {
        const s = x.t.replace(/\s/g, '');
        if (!s) return false;
        if (o.skipNoise && x.conf < (r.cells.length > 2 ? 30 : 45)) return false;                               // pictures, stamps, calligraphy
        if (o.skipNoise && s.length <= 2 && x.conf < 65 && r.cells.length === 1) return false;
        return true;
      });
      if (!cells.length) return;
      const all = cells.map((x) => x.t).join('').replace(/\s/g, ''), conf = med(cells.map((x) => x.conf));
      const letters = count(all, RE_AR) + count(all, RE_LAT);
      if (o.markMath && all.length >= 3 && conf < 72 && count(all, RE_MATHSYM) / all.length > 0.35 && letters < all.length * 0.5) {
        const b = { x0: Math.min(...cells.map((x) => x.c.x0)), x1: Math.max(...cells.map((x) => x.c.x1)), y0: Math.min(...cells.map((x) => x.c.y0)), y1: Math.max(...cells.map((x) => x.c.y1)) };
        if (math) { math.x0 = Math.min(math.x0, b.x0); math.y0 = Math.min(math.y0, b.y0); math.x1 = Math.max(math.x1, b.x1); math.y1 = Math.max(math.y1, b.y1); }
        else { math = b; regions.push(b); items.push({ mark: true }); }
        return;
      }
      math = null;
      items.push({ cells, x0: Math.min(...cells.map((x) => x.c.x0)), x1: Math.max(...cells.map((x) => x.c.x1)), y0: Math.min(...cells.map((x) => x.c.y0)), y1: Math.max(...cells.map((x) => x.c.y1)) });
    });
    const real = items.filter((i) => i && i.cells);
    const lh = med(real.map((i) => med(i.cells.map((x) => x.c.y1 - x.c.y0)))) || 1;
    const rtl = real.reduce((s, i) => s + i.cells.reduce((t, x) => t + count(x.t, RE_AR) - count(x.t, RE_LAT), 0), 0) >= 0;
    const out = [];
    let prev = null, blockL = 0, blockR = 0, k = -1;
    items.forEach((it) => {
      if (!it) { prev = null; return; }
      if (it.mark) { out.push(MATH_MARK); prev = null; return; }
      k++;
      let line = '';
      it.cells.forEach((x, i) => {
        if (i) { const p = it.cells[i - 1].c, gap = rtl ? p.x0 - x.c.x1 : x.c.x0 - p.x1; line += gap > 1.1 * lh ? '\t' : ' '; }
        line += x.t;
      });
      // the text block around this line: nearby lines set its left and right edge
      const near = real.slice(Math.max(0, k - 4), k + 5).filter((q) => q.x1 > it.x0 && q.x0 < it.x1);
      blockL = Math.min(...near.map((q) => q.x0)); blockR = Math.max(...near.map((q) => q.x1));
      const h = it.y1 - it.y0;
      const start = rtl ? blockR - it.x1 : it.x0 - blockL;
      const join = o.joinLines && prev && line.indexOf('\t') === -1 && prev.line.indexOf('\t') === -1 &&
        (rtl ? prev.x0 - blockL : blockR - prev.x1) < 2.2 * lh &&                  // the line before is full
        start < 1.2 * lh && !LIST_START.test(line) && !LABEL_START.test(line) && Math.abs(vowels(prev.line) - vowels(line)) < 0.35 &&                              // this one starts at the edge
        it.y0 - prev.y1 < 0.9 * lh && h < 1.6 * (prev.y1 - prev.y0) && h > 0.6 * (prev.y1 - prev.y0) &&
        (it.x1 - it.x0 > 6 * lh || prev.x1 - prev.x0 > 12 * lh);
      if (join) out[out.length - 1] += ' ' + line; else out.push(line);
      prev = { x0: it.x0, x1: it.x1, y0: it.y0, y1: it.y1, line };
    });
    const mode = o.lang === 'urd' || o.lang === 'ara' ? o.lang : 'urd+ara';
    const res = resolveText(out.join('\n'), mode, o.spell);
    // words with their places, for the hidden text of the searchable PDF
    const words = [];
    let cs = 0, cn = 0, ln = 0;
    real.forEach((it) => it.cells.forEach((x) => {
      x.c.ch.forEach((q) => { if (q[0].trim()) { cs += q[1]; cn++; } });
      if (!o.words) return;
      ln++;
      const fixed = resolveLine(clean(x.t), mode, res.looks === 'ara' ? 0.5 : res.looks === 'urd' ? -0.5 : 0, o.spell).text;
      const pos = x.c.ch.filter((q) => q[0].trim()), len = fixed.replace(/\s/g, '').length, W = x.c.x1 - x.c.x0;
      const isRtl = count(x.t, RE_AR) > 0;
      let i = 0;
      fixed.split(/\s+/).forEach((w) => {
        if (!w) return;
        let a, b;
        if (len === pos.length) { const q = pos.slice(i, i + w.length); a = Math.min(...q.map((z) => z[3])); b = Math.max(...q.map((z) => z[4])); }
        else { a = i / len; b = (i + w.length) / len; if (!isRtl) { const t = a; a = 1 - b; b = 1 - t; } }
        i += w.length;
        words.push([w, Math.round(x.c.x1 - b * W), Math.round(x.c.y0), Math.round(x.c.x1 - a * W), Math.round(x.c.y1), ln]);
      });
    }));
    return { text: res.text, regions, words, marked: vowels(res.text) > 0.15, ur: res.ur, ar: res.ar, looks: res.looks, conf: cn ? Math.round(cs / cn) : 0 };
  }

  /* =========================================================
     Is the text inside a PDF real text?
     Many Urdu PDFs hold broken text: letters backwards, or letter
     pairs swapped by old Nastaliq fonts. Real Urdu, Arabic and
     English have common little words; broken text does not.
     ========================================================= */
  const URDU_COMMON = new Set(['کے', 'کی', 'کا', 'میں', 'ہے', 'اور', 'سے', 'کو', 'نے', 'پر', 'یہ', 'ہیں', 'کہ', 'ایک', 'بھی', 'تھا', 'ہو', 'جو', 'اس', 'ان', 'کر', 'گیا', 'لیے', 'وہ', 'تھے', 'ہوتا', 'تھی', 'جس', 'کیا', 'تو', 'ہی', 'ہوئے', 'کوئی', 'لکھیں', 'کریں']);
  const ARABIC_COMMON = new Set(['من', 'في', 'على', 'إلى', 'الى', 'عن', 'أن', 'ان', 'إن', 'ما', 'لا', 'لم', 'هذا', 'هذه', 'ذلك', 'التي', 'الذي', 'الذين', 'هو', 'هي', 'كان', 'كانت', 'قد', 'قال', 'أو', 'ثم', 'كل', 'بعد', 'قبل', 'بين', 'مع', 'الله', 'عليه', 'له', 'به', 'فيه', 'منه', 'يا', 'إذا', 'حتى', 'غير', 'أي', 'وهو', 'ولا', 'وما', 'ومن', 'وفي', 'وقد', 'فإن', 'لله', 'رب', 'عليهم', 'هم', 'كما', 'يوم']);
  const ENGLISH_COMMON = new Set(['the', 'of', 'and', 'to', 'is', 'in', 'a', 'for', 'that', 'are', 'by', 'with', 'as', 'on', 'be', 'find', 'if', 'then', 'exercise']);
  const WATERMARK_WORDS = ['web', 'version', 'pctb', 'pectaa', 'textbook', 'not', 'for', 'sale', 'pesrp', 'punjab'];
  function textLayerKind(text, phrases) {
    let t = clean(text);
    (phrases || []).forEach((p) => { if (p) t = t.split(p).join(' '); });
    const letters = count(t, /\p{L}/gu);
    if (letters < 30) return null;
    if (count(t, /[\uFFFD\uE000-\uF8FF\u0000-\u0008]/g) / t.length > 0.02) return null;
    const ar = count(t.replace(RE_MARKS, ''), RE_AR), lat = count(t, RE_LAT);
    const words = t.split(/[\s،۔.,;:!?()«»؟؛"'“”]+/).filter(Boolean);
    // a watermark drawn letter by letter gives single letters; real text has real words
    if (words.filter((w) => w.length >= 2 && WATERMARK_WORDS.indexOf(w.toLowerCase()) === -1).length < 6) return null;
    if (ar >= lat * 0.6 && ar > 15) {
      const aw = words.filter((w) => count(w, RE_AR)), n = Math.max(1, aw.length);
      const bare = aw.map((w) => w.replace(RE_MARKS, ''));
      const urdu = bare.filter((w) => URDU_COMMON.has(wordToUrdu(w))).length / n;
      const arabic = bare.filter((w) => ARABIC_COMMON.has(w)).length / n;
      const al = bare.filter((w) => /^[وفبكل]?ال../.test(w)).length, la = bare.filter((w) => /..لا$/.test(w)).length;
      const long = bare.filter((w) => w.length > 14).length / n;                    // words stuck together: spaces were lost
      if (long > 0.08) return null;
      if (urdu >= 0.1 && urdu >= arabic) return 'urd';
      if (arabic + al / n >= 0.14 && arabic >= 0.04 && al >= la) return 'ara';
      return null;
    }
    if (lat / letters >= 0.7) return words.filter((w) => ENGLISH_COMMON.has(w.toLowerCase())).length / words.length >= 0.04 ? 'eng' : null;
    return null;
  }

  const api = { MATH_MARK, buildPage, resolveText, resolveLine, segments, normalizeUrdu, clean, tidySpaces, textLayerKind, setLexicon, hasLexicon: () => !!LEX, fixSpellingLine, wordScore, URDU_COMMON, ENGLISH_COMMON, WATERMARK_WORDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.UrduOcrText = api;
})(typeof self !== 'undefined' ? self : this);
