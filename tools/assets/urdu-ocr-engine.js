/* ============================================================
   Hira Science Academy: Urdu + Arabic OCR engine (Web Worker)
   ------------------------------------------------------------
   Everything heavy happens in this worker, so the page never
   freezes. One worker reads one page at a time:

     1. straighten the page (skew) and clean the margins
     2. FIND the text lines: PP-OCRv5 mobile detector
        (PaddleOCR, Apache 2.0). It ignores watermarks, borders
        and pictures, and it keeps table cells apart.
     3. crop every line; choose the colour channel with the best
        contrast; turn white-on-dark text round; stretch contrast
     4. READ each line: our own model (CNN + BiLSTM + CTC), trained
        on Urdu (Nastaliq and Naskh), Arabic with and without
        harakat, English and numbers
     5. put lines in reading order: right to left, columns, table rows

   The letters come out in logical (Unicode) order. Nothing here
   reverses finished text: the picture is read from the right, so
   only numbers and English words, which run the other way, are
   turned back into their normal order.

   Runtime: onnxruntime-web 1.17.3 (MIT, WebAssembly).
   ============================================================ */
'use strict';
importScripts('urdu-ocr-prep.js');

const REC_H = 56;                // line height the reading model was trained on
const CACHE = 'hsa-ocr-models';  // Cache Storage: models are downloaded once
let ortReady = null, det = null, rec = null, CHARS = null;
const Prep = self.UrduOcrPrep;

/* ---------- loading ---------- */
async function fetchModel(url, onBytes) {
  let cache = null;
  try { cache = await caches.open(CACHE); } catch (_) { /* private mode: download each time */ }
  if (cache) {
    const hit = await cache.match(url);
    if (hit) return new Uint8Array(await hit.arrayBuffer());
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error('load ' + url + ' ' + res.status);
  let buf;
  if (res.body && res.body.getReader) {
    const reader = res.body.getReader(), parts = [];
    let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); n += value.length; onBytes(value.length);
    }
    buf = new Uint8Array(n);
    let o = 0; parts.forEach((p) => { buf.set(p, o); o += p.length; });
  } else buf = new Uint8Array(await res.arrayBuffer());
  if (cache) {
    try {
      // drop older versions of the same model, then keep this one
      const stem = url.split('/').pop().replace(/-v\d+\.\w+$/, '');
      for (const k of await cache.keys()) if (k.url.indexOf('/' + stem + '-v') !== -1) await cache.delete(k);
      await cache.put(url, new Response(buf, { headers: { 'Content-Type': 'application/octet-stream' } }));
    } catch (_) { /* storage full: fine */ }
  }
  return buf;
}
async function load(cfg) {
  if (ortReady) return ortReady;
  ortReady = (async () => {
    importScripts(cfg.ortBase + 'ort.wasm.min.js');
    ort.env.wasm.wasmPaths = cfg.ortBase;
    ort.env.wasm.numThreads = 1;      // GitHub Pages cannot send the headers threads need
    ort.env.logLevel = 'error';
    let bytes = 0;
    const tick = (n) => { bytes += n; self.postMessage({ type: 'load', bytes }); };
    const [d, r, lm, c] = await Promise.all([fetchModel(cfg.det, tick), fetchModel(cfg.rec, tick), fetchModel(cfg.lm, tick).catch(() => null) /* reads without it too */, fetch(cfg.chars).then((x) => { if (!x.ok) throw new Error('load chars'); return x.json(); })]);
    CHARS = [''].concat(c);
    LMC = CHARS.map((x) => (x ? lmClass(x) : 0));
    if (lm) setLM(lm.buffer);
    const opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
    det = await ort.InferenceSession.create(d, opt);
    rec = await ort.InferenceSession.create(r, opt);
  })();
  try { await ortReady; } catch (e) { ortReady = null; throw e; }
  return ortReady;
}

/* ---------- page helpers (RGBA in, RGBA out) ---------- */
function rotateRgba(px, w, h, deg) {
  const rad = -deg * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad);
  const out = new Uint8ClampedArray(w * h * 4).fill(255);
  const cx = w / 2, cy = h / 2;
  for (let y = 0; y < h; y++) {
    const dy = y - cy;
    for (let x = 0; x < w; x++) {
      const dx = x - cx, sx = c * dx - s * dy + cx, sy = s * dx + c * dy + cy;
      const x0 = sx | 0, y0 = sy | 0;
      if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) continue;
      const fx = sx - x0, fy = sy - y0, i = (y0 * w + x0) * 4, o = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) {
        const a = px[i + k], b = px[i + 4 + k], cc = px[i + w * 4 + k], d = px[i + w * 4 + 4 + k];
        out[o + k] = (a + (b - a) * fx) * (1 - fy) + (cc + (d - cc) * fx) * fy;
      }
    }
  }
  return out;
}
/* Mean over each target pixel's area when shrinking, bilinear when growing. */
function resizeGray(g, w, h, nw, nh) {
  if (nw === w && nh === h) return g;
  const mid = new Float32Array(nw * h), out = new Uint8ClampedArray(nw * nh);
  // for each target pixel: first source pixel, how many, and their weights
  const span = (n, m) => {
    const f = n / m, most = f > 1 ? Math.ceil(f) + 2 : 2;
    const from = new Int32Array(m), cnt = new Int32Array(m), wt = new Float32Array(m * most);
    for (let i = 0; i < m; i++) {
      if (f > 1) {
        const a = i * f, e = a + f, k0 = Math.floor(a), k1 = Math.min(n, Math.ceil(e));
        let t = 0;
        for (let k = k0; k < k1; k++) t += Math.min(e, k + 1) - Math.max(a, k);
        for (let k = k0; k < k1; k++) wt[i * most + k - k0] = (Math.min(e, k + 1) - Math.max(a, k)) / (t || 1);
        from[i] = k0; cnt[i] = k1 - k0;
      } else {
        const p = Math.min(n - 1, Math.max(0, (i + 0.5) * f - 0.5)), k0 = p | 0;
        from[i] = k0; cnt[i] = k0 + 1 < n ? 2 : 1; wt[i * most] = cnt[i] === 2 ? 1 - (p - k0) : 1; wt[i * most + 1] = p - k0;
      }
    }
    return { from, cnt, wt, most };
  };
  const cols = span(w, nw), rows = span(h, nh);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < nw; x++) {
      const o = y * w + cols.from[x], q = x * cols.most, c = cols.cnt[x];
      let v = 0; for (let k = 0; k < c; k++) v += g[o + k] * cols.wt[q + k];
      mid[y * nw + x] = v;
    }
  }
  const line = new Float32Array(nw);
  for (let y = 0; y < nh; y++) {
    line.fill(0);
    for (let k = 0; k < rows.cnt[y]; k++) {
      const t = rows.wt[y * rows.most + k], o = (rows.from[y] + k) * nw;
      for (let x = 0; x < nw; x++) line[x] += mid[o + x] * t;
    }
    out.set(line, y * nw);
  }
  return out;
}
function median3(g, w, h) {
  const out = new Uint8ClampedArray(g), v = new Uint8Array(9);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    let k = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const p = g[(y + j) * w + x + i];
      let m = k++; while (m > 0 && v[m - 1] > p) { v[m] = v[m - 1]; m--; } v[m] = p;
    }
    out[y * w + x] = v[4];
  }
  return out;
}

/* Uneven or grey paper (phone photos, old scans): measure the paper colour in
   small squares and lift it to white, so shadows are not taken for ink. */
function flattenPaper(px, gray, w, h) {
  const B = Math.max(24, Math.round(Math.max(w, h) / 45)), bw = Math.ceil(w / B), bh = Math.ceil(h / B);
  const raw = new Float32Array(bw * bh), hist = new Uint32Array(256);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    hist.fill(0); let n = 0;
    for (let y = by * B; y < Math.min(h, by * B + B); y += 2) for (let x = bx * B; x < Math.min(w, bx * B + B); x += 2) { hist[gray[y * w + x]]++; n++; }
    let a = 0, v = 255; for (; v > 0; v--) { a += hist[v]; if (a > n * 0.25) break; }
    raw[by * bw + bx] = v;
  }
  const s = Array.from(raw).sort((a, b) => a - b), at = (f) => s[Math.floor((s.length - 1) * f)];
  const paper = at(0.8);
  if (paper < 90 || (at(0.5) > 243 && at(0.15) > 225)) return false;     // clean white page: nothing to do
  // a square much darker than the paper is a picture or a dark box, so use its neighbours
  const map = new Float32Array(raw.length);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const v = [];
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = raw[Math.min(bh - 1, Math.max(0, y + j)) * bw + Math.min(bw - 1, Math.max(0, x + i))]; v.push(q); }
    v.sort((a, b) => a - b); map[y * bw + x] = Math.max(v[4], paper * 0.55);
  }
  for (let y = 0; y < h; y++) {
    const fy = Math.min(bh - 1, Math.max(0, (y + 0.5) / B - 0.5)), y0 = fy | 0, y1 = Math.min(bh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(bw - 1, Math.max(0, (x + 0.5) / B - 0.5)), x0 = fx | 0, x1 = Math.min(bw - 1, x0 + 1), tx = fx - x0;
      const b = (map[y0 * bw + x0] * (1 - tx) + map[y0 * bw + x1] * tx) * (1 - ty) + (map[y1 * bw + x0] * (1 - tx) + map[y1 * bw + x1] * tx) * ty;
      const k = 250 / b, i = (y * w + x) * 4;
      px[i] *= k; px[i + 1] *= k; px[i + 2] *= k;       // Uint8ClampedArray keeps this inside 0-255
    }
  }
  return true;
}

/* ---------- 2. find the text lines ---------- */
async function detect(px, w, h, side) {
  const r = Math.min(1, side / Math.max(w, h));
  const nw = Math.max(1, Math.round(w * r / 32)) * 32, nh = Math.max(1, Math.round(h * r / 32)) * 32;
  const data = new Float32Array(3 * nw * nh), n = nw * nh;
  const mean = [0.485, 0.456, 0.406], sd = [0.229, 0.224, 0.225];
  const plane = new Uint8Array(w * h);
  for (let k = 0; k < 3; k++) {
    // the detector was trained on BGR pictures
    for (let i = 0, j = 2 - k; i < plane.length; i++, j += 4) plane[i] = px[j];
    const s = resizeGray(plane, w, h, nw, nh);
    for (let i = 0; i < n; i++) data[k * n + i] = (s[i] / 255 - mean[k]) / sd[k];
  }
  const feeds = {}; feeds[det.inputNames[0]] = new ort.Tensor('float32', data, [1, 3, nh, nw]);
  const res = (await det.run(feeds))[det.outputNames[0]], p = res.data;
  // connected areas of the text map
  const seen = new Uint8Array(n), stack = new Int32Array(n), boxes = [];
  const sx = w / nw, sy = h / nh;
  const grow = (i, th, mark) => {                     // one connected area above th, starting at i
    let top = 0, x0 = nw, x1 = 0, y0 = nh, y1 = 0, sum = 0, cnt = 0;
    const cells = [], add = (q) => { if (seen[q] !== mark && p[q] > th) { seen[q] = mark; stack[top++] = q; } };
    stack[top++] = i; seen[i] = mark;
    while (top) {
      const q = stack[--top], x = q % nw, y = (q / nw) | 0;
      sum += p[q]; cnt++; cells.push(q);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0) add(q - 1); if (x < nw - 1) add(q + 1); if (y > 0) add(q - nw); if (y < nh - 1) add(q + nw);
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (bw < 4 || bh < 4) return;
    if (cnt < bw * bh * 0.45 && bh > 14 && mark < 3) {
      if (bw > nw * 0.15) boxes.tied = true;
      // lines tied together by a watermark or a border: cut again at a higher level
      const next = [0.55, 0.75][mark - 1];
      cells.forEach((q) => { if (seen[q] === mark && p[q] > next) grow(q, next, mark + 1); });
      return;
    }
    if (sum / cnt < 0.55 || cnt < bw * bh * 0.35) return;
    const d = bw * bh * [1.6, 1.8, 2][mark - 1] / (2 * (bw + bh));
    boxes.push({
      x0: Math.max(0, Math.round((x0 - d) * sx)), y0: Math.max(0, Math.round((y0 - d) * sy)),
      x1: Math.min(w, Math.round((x1 + 1 + d) * sx)), y1: Math.min(h, Math.round((y1 + 1 + d) * sy))
    });
  };
  for (let i = 0; i < n; i++) if (!seen[i] && p[i] > 0.3) grow(i, 0.3, 1);
  return boxes;
}
/* Pieces of one line that overlap are one box; tiny boxes inside others go. */
function tidyBoxes(b) {
  b.sort((p, q) => (q.x1 - q.x0) * (q.y1 - q.y0) - (p.x1 - p.x0) * (p.y1 - p.y0));
  const out = [];
  b.forEach((x) => {
    const inside = out.some((o) => {
      const iw = Math.min(o.x1, x.x1) - Math.max(o.x0, x.x0), ih = Math.min(o.y1, x.y1) - Math.max(o.y0, x.y0);
      return iw > 0 && ih > 0 && iw * ih > 0.7 * (x.x1 - x.x0) * (x.y1 - x.y0);
    });
    if (!inside) out.push(x);
  });
  return out;
}

/* ---------- 5. reading order ---------- */
const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
function rowsOf(b, rtl) {
  // boxes whose middles are level belong to one row
  const s = b.slice().sort((p, q) => (p.y0 + p.y1) - (q.y0 + q.y1)), rows = [];
  s.forEach((x) => {
    const c = (x.y0 + x.y1) / 2, hh = x.y1 - x.y0;
    const r = rows.slice(-3).find((o) => Math.abs(o.c - c) < 0.45 * Math.min(o.h, hh) + 0.1 * Math.max(o.h, hh) && !o.b.some((q) => Math.min(q.x1, x.x1) - Math.max(q.x0, x.x0) > 0.3 * Math.min(q.x1 - q.x0, x.x1 - x.x0)));
    if (r) { r.b.push(x); r.c = r.b.reduce((t, q) => t + (q.y0 + q.y1) / 2, 0) / r.b.length; r.h = med(r.b.map((q) => q.y1 - q.y0)); }
    else rows.push({ c, h: hh, b: [x] });
  });
  rows.sort((p, q) => p.c - q.c);
  rows.forEach((r) => r.b.sort((p, q) => (rtl ? q.x1 - p.x1 : p.x0 - q.x0)));
  return rows.map((r) => r.b);
}
function order(b, rtl, depth) {
  if (!b.length) return [];
  const x0 = Math.min(...b.map((q) => q.x0)), x1 = Math.max(...b.map((q) => q.x1)), W = x1 - x0;
  const lh = med(b.map((q) => q.y1 - q.y0));
  if ((depth || 0) < 3 && b.length >= 6) {
    // full-width lines cut the page into bands; a band of narrow lines may be columns
    const wide = b.filter((q) => q.x1 - q.x0 > 0.62 * W).sort((p, q) => p.y0 - q.y0);
    const cuts = wide.map((q) => (q.y0 + q.y1) / 2);
    const bands = [];
    b.filter((q) => wide.indexOf(q) === -1).forEach((q) => {
      const c = (q.y0 + q.y1) / 2; let i = 0; while (i < cuts.length && cuts[i] < c) i++;
      (bands[i] = bands[i] || []).push(q);
    });
    const cols = bands.map((band) => {
      if (!band || band.length < 6) return null;
      const bins = new Uint8Array(Math.ceil(W / 4) + 1);
      band.forEach((q) => bins.fill(1, Math.floor((q.x0 - x0) / 4), Math.ceil((q.x1 - x0) / 4)));
      let best = null, s = -1;
      for (let i = Math.floor(bins.length * 0.15); i < bins.length * 0.85; i++) {
        if (!bins[i]) { if (s < 0) s = i; if (!best || i - s > best[1] - best[0]) best = [s, i]; } else s = -1;
      }
      if (!best || (best[1] - best[0]) * 4 < 0.5 * lh) return null;
      const m = x0 + (best[0] + best[1]) * 2, L = band.filter((q) => q.x1 <= m + 8), R = band.filter((q) => q.x0 >= m - 8);
      if (L.length < 3 || R.length < 3 || L.length + R.length !== band.length) return null;
      const long = (a) => med(a.map((q) => q.x1 - q.x0)) > 7 * lh;
      if (!long(L) || !long(R)) return null;       // short cells: a table or answer options, read row by row
      return rtl ? [R, L] : [L, R];
    });
    if (cols.some(Boolean)) {
      const out = [];
      let plain = [];
      const flush = () => { if (plain.length) { out.push(...rowsOf(plain, rtl).map((r) => ({ cells: r }))); plain = []; } };
      for (let i = 0; i <= cuts.length; i++) {
        if (cols[i]) { flush(); cols[i].forEach((c) => { out.push(...order(c, rtl, (depth || 0) + 1)); out.push({ brk: true }); }); }
        else if (bands[i]) plain.push(...bands[i]);
        if (i < cuts.length) plain.push(wide[i]);
      }
      flush();
      return out;
    }
  }
  return rowsOf(b, rtl).map((r) => ({ cells: r }));
}

/* ---------- 3. one line picture for the reading model ---------- */
function lineGray(px, w, h, b) {
  const bw = b.x1 - b.x0, bh = b.y1 - b.y0, n = bw * bh;
  const lum = new Uint8Array(n), mn = new Uint8Array(n), mx = new Uint8Array(n);
  for (let y = 0, o = 0; y < bh; y++) {
    let i = ((y + b.y0) * w + b.x0) * 4;
    for (let x = 0; x < bw; x++, o++, i += 4) {
      const r = px[i], g = px[i + 1], bl = px[i + 2];
      lum[o] = (r * 77 + g * 150 + bl * 29) >> 8; mn[o] = Math.min(r, g, bl); mx[o] = Math.max(r, g, bl);
    }
  }
  // coloured text (for example light blue) is faint in grey but clear in one of these
  const stat = (g) => {
    const hist = Prep.histogram(g), at = (f) => { let a = 0; for (let i = 0; i < 256; i++) { a += hist[i]; if (a > n * f) return i; } return 255; };
    const lo = at(0.01), hi = at(0.9), md = at(0.5), top = at(0.99);
    return { lo, hi, md, top, inv: md < (lo + top) / 2, span: md < (lo + top) / 2 ? top - at(0.1) : hi - lo };
  };
  let g = lum, st = stat(lum);
  [mn, mx].forEach((c) => { const s = stat(c); if (s.span > st.span * 1.25) { g = c; st = s; } });
  let lo = st.lo, hi = st.hi;
  if (st.inv) { for (let i = 0; i < n; i++) g[i] = 255 - g[i]; const s = stat(g); lo = s.lo; hi = s.hi; }
  return { g, w: bw, h: bh, lo, hi, span: hi - lo };
}
function lineInput(px, w, h, b, o) {
  const L = lineGray(px, w, h, b);
  let g = L.g;
  if (o.denoise) g = median3(g, L.w, L.h);
  const k = 255 / Math.max(20, L.hi - L.lo), lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) lut[i] = (i - L.lo) * k;
  for (let i = 0; i < g.length; i++) g[i] = lut[g[i]];
  if (o.binarize) g = Prep.binarizeAdaptive(g, L.w, L.h);
  const nw = Math.max(16, Math.round(L.w * REC_H / L.h * (o.stretch || 1)));
  return { g: resizeGray(g, L.w, L.h, nw, REC_H), w: nw, span: L.span };
}

/* ---------- 4. read lines ---------- */
async function readBatch(list) {
  const W = Math.ceil(Math.max(...list.map((l) => l.w)) / 16) * 16, B = list.length;
  const x = new Float32Array(B * REC_H * W);
  list.forEach((l, b) => {
    for (let y = 0; y < REC_H; y++) for (let i = 0; i < l.w; i++) x[(b * REC_H + y) * W + i] = (255 - l.g[y * l.w + l.w - 1 - i]) / 255; // read from the right
  });
  const out = (await rec.run({ x: new ort.Tensor('float32', x, [B, 1, REC_H, W]) }))[rec.outputNames[0]];
  const T = out.dims[1], C = out.dims[2], d = out.data;
  return list.map((l, b) => decode(d, b * T * C, Math.min(T, Math.ceil(l.w * T / W)), C));
}
/* CTC decoding with a small beam: the same letter can be placed on neighbouring picture steps, so the
   chances of all placements are added up. Taking the best symbol of every step on its own doubles or
   drops letters where the model hesitates. Keeps the second choice too (used by the word fixer). */
const BEAM = 12;

/* Language model: how likely a letter is after the five letters before it, counted from open Urdu
   and Arabic books and word lists. Where the picture alone leaves two readings close together, the
   one that makes a real word wins. Vowel marks are left out of the count; digits, Latin letters
   and signs are one class each. File: 16-byte head, then a hash table (2-byte check, 1-byte chance,
   1-byte back-off, both as -16 x natural log). */
const LM_WEIGHT = 0.42, LM_BONUS = 0.7;           // share of the language model; make-up for its cost per letter
let LM = null, LMC = [];
const LM_ID = new Map([...' ابپتٹثجچحخدڈذرڑزژسشصضطظعغفقکگلمنںوہھءیےئؤأإآۂۃۓيكهةىٱ'].map((c, i) => [c, i + 1]));
const lmClass = (c) => LM_ID.get(c) || (/[\u0610-\u061a\u064b-\u065f\u0670\u0640]/.test(c) ? 0 : /[0-9٠-٩۰-۹]/.test(c) ? 61 : /[A-Za-z]/.test(c) ? 62 : 60);
function setLM(buf) {
  const h = new Uint32Array(buf, 0, 4), n = h[1];
  if (h[0] !== 0x314d4c48) return;
  LM = { n, order: h[2], key: new Uint16Array(buf, 16, n), p: new Uint8Array(buf, 16 + 2 * n, n), b: new Uint8Array(buf, 16 + 3 * n, n), memo: new Map() };
}
function lmFind(key) {
  const hi = Math.floor(key / 16777216), lo = key - hi * 16777216;
  let h = Math.imul(lo, 0x9E3779B1) ^ Math.imul(hi, 0x85EBCA6B);
  h ^= h >>> 15; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 13;
  const c = (((Math.imul(h, 0x27D4EB2F) ^ Math.imul(hi, 31)) >>> 8) & 0xffff) || 1;
  let i = (h >>> 0) % LM.n;
  while (LM.key[i]) { if (LM.key[i] === c) return i; i = i + 1 === LM.n ? 0 : i + 1; }
  return -1;
}
/* Natural log of the chance of class c after ctx (the last len classes, packed 6 bits each). */
function lmLog(ctx, len, c) {
  const id = (ctx * 8 + len) * 64 + c, old = LM.memo.get(id);
  if (old !== undefined) return old;
  let s = 0, x = ctx;
  for (let n = len; ; n--, x %= Math.pow(64, n)) {
    const tag = Math.pow(64, n), i = lmFind((tag + x) * 64 + c);
    if (i >= 0) { s -= LM.p[i] / 16; break; }
    if (!n) { s -= 14; break; }
    const j = lmFind(tag + x);                     // not seen after this many letters: try one fewer
    if (j >= 0) s -= LM.b[j] / 16;
  }
  if (LM.memo.size > 200000) LM.memo.clear();
  LM.memo.set(id, s);
  return s;
}
function decode(d, off, T, C) {
  // ctx, len: letters before, for the language model; cls: the last of them
  let beam = [{ s: '', b: 1, n: 0, last: 0, node: null, ctx: 1, len: 1, cls: 1 }];
  const wrap = LM ? Math.pow(64, LM.order - 1) : 0;
  for (let t = 0; t < T; t++) {
    const o = off + t * C;
    let m = 0;
    for (let c = 1; c < C; c++) if (d[o + c] > d[o + m]) m = c;
    const mx = d[o + m], near = [];                  // symbols worth a try here: [symbol, chance]
    let z = 0;
    for (let c = 0; c < C; c++) if (d[o + c] > mx - 12) { const e = Math.exp(d[o + c] - mx); z += e; if (e > 0.003) near.push([c, e]); }
    const top = [];
    for (const n of near) { n[1] /= z; if (n[1] > 0.003) top.push(n); }
    if (top.length === 1 && !top[0][0]) { beam.forEach((q) => { q.b += q.n; q.n = 0; }); continue; }
    top.sort((x, y) => y[1] - x[1]);
    const next = new Map();
    const get = (s, last, node, q) => { let e = next.get(s); if (!e) { e = { s, b: 0, n: 0, last, node, ctx: q.ctx, len: q.len, cls: q.cls }; next.set(s, e); } return e; };
    for (const q of beam) for (const [c, p] of top) {
      if (!c) { get(q.s, q.last, q.node, q).b += (q.b + q.n) * p; continue; }
      if (c === q.last) {                            // the same letter goes on
        const e = get(q.s, q.last, q.node, q); e.n += q.n * p;
        if (e.node && (p > e.node.p || t / T > e.node.e - 1e-9)) e.node = Object.assign({}, e.node, { p: Math.max(p, e.node.p), e: p > 0.3 ? (t + 1) / T : e.node.e });
      }
      const from = c === q.last ? q.b : q.b + q.n;
      if (from * p < 1e-9) continue;
      const other = top.find((x) => x[0] && x[0] !== c);
      const e = get(q.s + CHARS[c], c, null, q), m = LM ? LMC[c] : 0;
      let gain = 1;
      if (m && !(m === q.cls && (m === 1 || m >= 60))) {      // a run of digits, signs or spaces counts once
        gain = Math.exp(LM_WEIGHT * lmLog(q.ctx, q.len, m) + LM_BONUS);
        e.cls = m; e.ctx = (q.ctx * 64 + m) % wrap; e.len = Math.min(LM.order - 1, q.len + 1);
      }
      if (!e.node) e.node = { c: CHARS[c], p, a: other && other[1] > 0.08 ? CHARS[other[0]] : '', t: t / T, e: (t + 1) / T, prev: q.node };
      e.n += from * p * gain;
    }
    beam = Array.from(next.values()).sort((x, y) => y.b + y.n - x.b - x.n).slice(0, BEAM);
    const k = beam[0].b + beam[0].n; beam.forEach((q) => { q.b /= k; q.n /= k; });
  }
  const chars = [];
  for (let q = beam[0].node; q; q = q.prev) chars.push({ c: q.c, p: q.p, a: q.a, t: q.t, e: q.e });
  return chars.reverse();
}

/* Numbers and English run left to right: turn those runs round.
   (Same rule as in the training script, so it is its own inverse.) */
const D = '0-9۰-۹٠-٩';
const RUN = new RegExp("(?:[²³°%" + D + "]+[ .:/-]?)?[A-Za-z](?:[A-Za-z" + D + " .,:;/\\\\+=*^°²³'’%&@_#()\\[\\]-]*[A-Za-z])?|[%°]?[" + D + "]+(?:[.,:/\\-–−×x+=*]*[" + D + "]+)*", 'g');
const RTL = /[\u0600-\u0605\u0608\u060b\u060d\u061b-\u065f\u066d-\u06ef\u06fa-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/;
const MIR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '«': '»', '»': '«' };
function logical(ch) {
  const s = ch.map((c) => c.c).join('');
  if (!RTL.test(s)) return ch.slice().reverse();
  const out = []; let p = 0, m;
  const plain = (a, b) => { for (let i = a; i < b; i++) out.push(MIR[ch[i].c] ? Object.assign({}, ch[i], { c: MIR[ch[i].c] }) : ch[i]); };
  RUN.lastIndex = 0;
  while ((m = RUN.exec(s))) {
    plain(p, m.index);
    for (let i = m.index + m[0].length - 1; i >= m.index; i--) out.push(ch[i]);
    p = m.index + m[0].length;
  }
  plain(p, ch.length);
  return out;
}

/* Rough noise level: how much each pixel differs from the mean of its neighbours. */
function noiseLevel(g, w, h) {
  let s = 0, n = 0;
  for (let y = 2; y < h - 2; y += 7) for (let x = 2; x < w - 2; x += 7) {
    const i = y * w + x;
    if (g[i] < 150) continue;                         // paper only
    s += Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]) ; n++;
  }
  return n ? s / n / 4 : 0;
}

let greyMarks = false;
/* Reads lines in batches of similar width; very long lines alone. */
async function readAll(list, done) {
  list.sort((a, b) => a.w - b.w);
  for (let i = 0; i < list.length;) {
    let n = 1; while (i + n < list.length && n < 8 && list[i + n].w < list[i].w * 1.06 + 16) n++;
    const part = list.slice(i, i + n), res = await readBatch(part);
    res.forEach((c, k) => { part[k].chars = logical(c); part[k].conf = c.reduce((t, q) => t + q.p, 0) / Math.max(1, c.length); });
    i += n; done(i / list.length);
  }
}
/* Work sharing goes through the page script, which knows the idle readers. */
let asked = null;
const out = new Map();
const ask = (id) => new Promise((ok) => { asked = ok; self.postMessage({ type: 'ask', id }); });
function give(id, part, list) {
  return new Promise((ok) => {
    out.set(id + ':' + part, ok);
    self.postMessage({ type: 'give', id, part, lines: list.map((l) => ({ g: l.g, w: l.w })) });
  }).then((res) => (res ? list.forEach((l, i) => Object.assign(l, res[i])) : readAll(list, () => {})));   // the helper failed: read them here
}
async function readPage(msg) {
  const o = msg.options || {};
  let px = msg.pixels, w = msg.width, h = msg.height;
  // white out the cut margins
  const cut = (a, b) => px.fill(255, Math.round(a) * w * 4, Math.round(b) * w * 4);
  if (o.cropTop) cut(0, h * o.cropTop / 100);
  if (o.cropBottom) cut(h * (1 - o.cropBottom / 100), h);
  let gray = Prep.toGray(px, w, h, 4);
  if (Prep.inkRatio(gray, 235) < 0.0008) return { blank: true, rows: [], w, h, skew: 0 };
  if (flattenPaper(px, gray, w, h)) gray = Prep.toGray(px, w, h, 4);
  let skew = 0;
  if (o.deskew) {
    skew = Prep.estimateSkew(gray, w, h);
    if (Math.abs(skew) >= 0.3) px = rotateRgba(px, w, h, skew); else skew = 0;
  }
  if (o.watermark) {                                 // grey, colourless, light pixels -> paper
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i], b = px[i + 1], c = px[i + 2];
      if (a > 175 && Math.abs(a - b) < 14 && Math.abs(b - c) < 14) px[i] = px[i + 1] = px[i + 2] = 255;
    }
  }
  const noise = noiseLevel(gray, w, h);
  self.postMessage({ type: 'progress', id: msg.id, p: 0.05 });
  // A grey watermark ties lines together. If the print itself is clearly black, the lines are found on
  // a copy without any grey; they are still read from the untouched picture. Once one page of a file
  // had such a watermark, the next pages start with that copy, so they are searched only once.
  const noGrey = () => {
    let dark = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i] < 70 && px[i + 1] < 70 && px[i + 2] < 70) dark++;
    if (!o.watermark || dark <= w * h * 0.008) return null;
    const find = new Uint8ClampedArray(px);
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i], b = px[i + 1], c = px[i + 2];
      if (a > 105 && Math.abs(a - b) < 14 && Math.abs(b - c) < 14) find[i] = find[i + 1] = find[i + 2] = 255;
    }
    return find;
  };
  const findLines = async (side) => {
    const first = greyMarks ? noGrey() : null;
    let b = await detect(first || px, w, h, side);
    if (!first && b.tied) {
      const find = noGrey();
      if (find) {
        greyMarks = true;
        const again = await detect(find, w, h, side);
        if (again.length >= b.length * 0.7) b = again;
      }
    }
    return b;
  };
  const side = o.side || 960;
  let boxes = await findLines(side);
  // very small print: look again on a larger picture
  if (boxes.length > 8 && med(boxes.map((b) => b.y1 - b.y0)) * side / Math.max(w, h) < 15 && Math.max(w, h) > side * 1.2) boxes = await findLines(Math.round(side * 1.35));
  boxes = tidyBoxes(boxes);
  self.postMessage({ type: 'progress', id: msg.id, p: 0.3 });
  const pad = (b) => ({ x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1 });
  const opts = (b, stretch) => ({ denoise: o.enhance && noise > 9 && (b.y1 - b.y0) > 34, binarize: o.binarize, stretch });
  const lines = boxes.map((b) => Object.assign({ box: b }, lineInput(px, w, h, b, opts(b, 1)))).filter((l) => l.span > 45);
  const say = (p) => self.postMessage({ type: 'progress', id: msg.id, p });
  // readers with nothing to do take a share of the lines (one page, or the last pages of a book)
  const helpers = lines.length > 5 ? await ask(msg.id) : 0;
  const mine = [], given = [];
  if (helpers) {
    const shares = Array.from({ length: helpers + 1 }, () => ({ w: 0, l: [] }));
    lines.sort((a, b) => b.w - a.w).forEach((l) => { const s = shares.reduce((x, y) => (y.w < x.w ? y : x)); s.l.push(l); s.w += l.w + 60; });
    mine.push(...shares[0].l);
    shares.slice(1).forEach((s, part) => given.push(give(msg.id, part, s.l)));
  } else mine.push(...lines);
  await readAll(mine, (f) => say(0.3 + 0.5 * f));
  await Promise.all(given);
  // second look: letters set very close together are clearer when the line is a little wider
  const again = lines.filter((l) => l.conf < 0.9 && l.chars.length > 3);
  const wide = again.map((l) => Object.assign({ first: l }, lineInput(px, w, h, l.box, opts(l.box, 1.12))));
  await readAll(wide, (f) => say(0.8 + 0.2 * f));
  wide.forEach((l) => { if (l.conf > l.first.conf) { l.first.chars = l.chars; l.first.conf = l.conf; } });
  const ok = lines.filter((l) => l.chars.some((c) => c.c.trim()));
  let ar = 0, lat = 0;
  ok.forEach((l) => l.chars.forEach((c) => { if (RTL.test(c.c)) ar++; else if (/[A-Za-z]/.test(c.c)) lat++; }));
  const byBox = new Map(ok.map((l) => [l.box, l]));
  const rows = order(ok.map((l) => l.box), ar >= lat * 0.6, 0).map((r) => (r.brk ? r : {
    cells: r.cells.map((b) => {
      const l = byBox.get(b);
      return { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, ch: l.chars.map((c) => [c.c, Math.round(c.p * 100), c.a, +c.t.toFixed(4), +c.e.toFixed(4)]) };
    })
  }));
  return { blank: false, rows, w, h, skew, noise };
}

self.onmessage = async function (e) {
  const m = e.data || {};
  try {
    if (m.type === 'init') { await load(m); self.postMessage({ type: 'ready' }); return; }
    if (m.type === 'helpers') { if (asked) { asked(m.n); asked = null; } return; }
    if (m.type === 'got') { const k = m.id + ':' + m.part, ok = out.get(k); out.delete(k); if (ok) ok(m.res); return; }
    if (m.type === 'lines') {
      const list = m.lines.map((l, i) => Object.assign(l, { i }));
      await readAll(list, () => {});
      self.postMessage({ type: 'lines', id: m.id, ok: true, res: list.sort((a, b) => a.i - b.i).map((l) => ({ chars: l.chars, conf: l.conf })) });
      return;
    }
    if (m.type === 'page') {
      const r = await readPage(m);
      self.postMessage(Object.assign({ type: 'page', id: m.id, ok: true }, r));
    }
  } catch (err) {
    self.postMessage({ type: m.type === 'init' ? 'initerror' : m.type, id: m.id, ok: false, error: String(err && err.message || err) });
  }
};
