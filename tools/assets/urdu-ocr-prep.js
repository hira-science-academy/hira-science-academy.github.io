/* ============================================================
   Hira Science Academy: Urdu PDF OCR, image clean-up worker
   ------------------------------------------------------------
   Runs as a Web Worker (new Worker('assets/urdu-ocr-prep.js')),
   so the page never freezes while a big page is cleaned up.
   It receives the raw pixels of one page and sends back a small
   grayscale BMP file that Tesseract reads directly (no slow PNG
   encoding on the main thread).

   Steps, each one optional:
     1. crop the top / bottom margin (headers and footers)
     2. grayscale
     3. resize (upscale small images towards ~300 DPI)
     4. contrast stretch
     5. watermark suppression (light grey pixels become white)
     6. deskew (straighten a slightly rotated scan)
     7. binarize: Otsu (global) or adaptive (Sauvola per tile)
     8. remove speckle noise (single dots), Urdu nuqtas are kept

   The same file also works in Node (module.exports) for testing.
   Plain JavaScript, no libraries.
   ============================================================ */
(function (root) {
  'use strict';

  /* ---------- 2. grayscale ---------- */
  function toGray(px, w, h, channels) {
    if (channels === 1) return px instanceof Uint8Array ? px : new Uint8Array(px);
    const g = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < g.length; i++, j += channels) {
      // ITU-R BT.601 luma, integer maths for speed
      g[i] = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8;
    }
    return g;
  }

  /* ---------- 1. crop rows (percent of height) ---------- */
  function cropRows(g, w, h, topPct, bottomPct) {
    const top = Math.round(h * Math.max(0, Math.min(40, topPct || 0)) / 100);
    const bottom = Math.round(h * Math.max(0, Math.min(40, bottomPct || 0)) / 100);
    if (!top && !bottom) return { g, w, h };
    const nh = Math.max(1, h - top - bottom);
    return { g: g.slice(top * w, (top + nh) * w), w, h: nh };
  }

  /* ---------- 3. bilinear resize ---------- */
  function resize(g, w, h, nw, nh) {
    const out = new Uint8Array(nw * nh);
    const sx = w / nw, sy = h / nh;
    for (let y = 0; y < nh; y++) {
      const fy = Math.min(h - 1, Math.max(0, (y + 0.5) * sy - 0.5));
      const y0 = fy | 0, y1 = Math.min(h - 1, y0 + 1), dy = fy - y0;
      for (let x = 0; x < nw; x++) {
        const fx = Math.min(w - 1, Math.max(0, (x + 0.5) * sx - 0.5));
        const x0 = fx | 0, x1 = Math.min(w - 1, x0 + 1), dx = fx - x0;
        const a = g[y0 * w + x0], b = g[y0 * w + x1], c = g[y1 * w + x0], d = g[y1 * w + x1];
        out[y * nw + x] = (a + (b - a) * dx) * (1 - dy) + (c + (d - c) * dx) * dy;
      }
    }
    return out;
  }

  function histogram(g) {
    const hist = new Uint32Array(256);
    for (let i = 0; i < g.length; i++) hist[g[i]]++;
    return hist;
  }

  /* Otsu threshold: the grey level that best splits ink from paper. */
  function otsu(hist, total) {
    let sum = 0;
    for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sumB = 0, wB = 0, best = 0, t = 127;
    for (let i = 0; i < 256; i++) {
      wB += hist[i];
      if (!wB) continue;
      const wF = total - wB;
      if (!wF) break;
      sumB += i * hist[i];
      const mB = sumB / wB, mF = (sum - sumB) / wF;
      const between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; t = i; }
    }
    return t;
  }

  /* ---------- 4. contrast stretch (0.5% darkest -> black, paper -> white) ---------- */
  function stretch(g) {
    const hist = histogram(g), n = g.length;
    let lo = 0, hi = 255, acc = 0;
    for (; lo < 255; lo++) { acc += hist[lo]; if (acc > n * 0.005) break; }
    // paper level: the brightest common grey (60th percentile from the top is too low on text-heavy pages)
    acc = 0;
    for (; hi > 0; hi--) { acc += hist[hi]; if (acc > n * 0.2) break; }
    if (hi - lo < 40) return g; // already flat or blank, leave it
    const lut = new Uint8Array(256);
    for (let i = 0; i < 256; i++) lut[i] = Math.max(0, Math.min(255, Math.round((i - lo) * 255 / (hi - lo))));
    for (let i = 0; i < n; i++) g[i] = lut[g[i]];
    return g;
  }

  /* ---------- 5. watermark suppression ----------
     Diagonal "Web Version of ... Textbook" style watermarks are printed
     in light grey. Text is dark. Everything lighter than a cut point
     between the ink level (Otsu) and white becomes pure white.
     strength 0..1: higher removes darker greys too.                    */
  function suppressWatermark(g, strength) {
    const t = otsu(histogram(g), g.length);
    const s = strength == null ? 0.45 : strength;
    const cut = Math.round(t + (255 - t) * (1 - s));
    for (let i = 0; i < g.length; i++) if (g[i] > cut) g[i] = 255;
    return { g, cut };
  }

  /* ---------- 6. deskew ----------
     Tries angles from -4 to +4 degrees on a small black/white copy and
     keeps the one where text lines give the sharpest row profile.     */
  function estimateSkew(g, w, h) {
    const f = Math.max(1, Math.round(Math.max(w, h) / 900));
    const sw = Math.floor(w / f), sh = Math.floor(h / f);
    if (sw < 50 || sh < 50) return 0;
    const t = otsu(histogram(g), g.length);
    // collect ink points of the small copy
    const xs = [], ys = [];
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        if (g[(y * f) * w + x * f] < t) { xs.push(x - sw / 2); ys.push(y); }
      }
    }
    if (xs.length < 500 || xs.length > sw * sh * 0.5) return 0;
    const rows = new Float64Array(sh * 2 + 4);
    function score(deg) {
      const k = Math.tan(deg * Math.PI / 180);
      rows.fill(0);
      for (let i = 0; i < xs.length; i++) {
        const r = Math.round(ys[i] + xs[i] * k + sh / 2);   // must be a whole number: "+ sh / 2" outside round() switched deskew off on half of all pages
        if (r >= 0 && r < rows.length) rows[r]++;
      }
      let s = 0;
      for (let i = 1; i < rows.length; i++) { const d = rows[i] - rows[i - 1]; s += d * d; }
      return s;
    }
    let best = 0, bestScore = score(0);
    for (let a = -4; a <= 4.001; a += 0.5) {
      const sc = score(a);
      if (sc > bestScore) { bestScore = sc; best = a; }
    }
    // refine around the best coarse angle
    for (let a = best - 0.4; a <= best + 0.401; a += 0.1) {
      const sc = score(a);
      if (sc > bestScore) { bestScore = sc; best = a; }
    }
    return Math.round(best * 10) / 10;
  }

  function rotate(g, w, h, deg) {
    const rad = -deg * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad);
    const out = new Uint8Array(w * h).fill(255);
    const cx = w / 2, cy = h / 2;
    for (let y = 0; y < h; y++) {
      const dy = y - cy;
      for (let x = 0; x < w; x++) {
        const dx = x - cx;
        const sx = c * dx - s * dy + cx, sy = s * dx + c * dy + cy;
        const x0 = sx | 0, y0 = sy | 0;
        if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) continue;
        const fx = sx - x0, fy = sy - y0, i = y0 * w + x0;
        const a = g[i], b = g[i + 1], cc = g[i + w], d = g[i + w + 1];
        out[y * w + x] = (a + (b - a) * fx) * (1 - fy) + (cc + (d - cc) * fx) * fy;
      }
    }
    return out;
  }

  /* ---------- 7. binarize ---------- */
  function binarizeOtsu(g) {
    const t = otsu(histogram(g), g.length);
    for (let i = 0; i < g.length; i++) g[i] = g[i] <= t ? 0 : 255;
    return g;
  }

  /* Adaptive (Sauvola) threshold computed per tile and blended between
     tiles, so it copes with shadows and uneven scans but needs very
     little memory (no full-size integral image).                     */
  function binarizeAdaptive(g, w, h, k) {
    const K = k == null ? 0.25 : k;
    const S = Math.max(24, Math.round(Math.min(w, h) / 30));
    const tx = Math.ceil(w / S), ty = Math.ceil(h / S);
    const thr = new Float32Array(tx * ty);
    const globalT = otsu(histogram(g), g.length);
    for (let j = 0; j < ty; j++) {
      for (let i = 0; i < tx; i++) {
        // window = this tile plus half a tile around it
        const x0 = Math.max(0, i * S - (S >> 1)), x1 = Math.min(w, (i + 1) * S + (S >> 1));
        const y0 = Math.max(0, j * S - (S >> 1)), y1 = Math.min(h, (j + 1) * S + (S >> 1));
        let sum = 0, sq = 0, n = 0;
        for (let y = y0; y < y1; y += 2) {
          for (let x = x0; x < x1; x += 2) { const v = g[y * w + x]; sum += v; sq += v * v; n++; }
        }
        const m = sum / n, sd = Math.sqrt(Math.max(0, sq / n - m * m));
        // flat tiles (blank paper) get a low threshold so noise stays white
        thr[j * tx + i] = sd < 8 ? Math.min(globalT, m - 40) : m * (1 + K * (sd / 128 - 1));
      }
    }
    for (let y = 0; y < h; y++) {
      const fy = Math.min(ty - 1, Math.max(0, (y + 0.5) / S - 0.5));
      const j0 = fy | 0, j1 = Math.min(ty - 1, j0 + 1), dy = fy - j0;
      for (let x = 0; x < w; x++) {
        const fx = Math.min(tx - 1, Math.max(0, (x + 0.5) / S - 0.5));
        const i0 = fx | 0, i1 = Math.min(tx - 1, i0 + 1), dx = fx - i0;
        const t = (thr[j0 * tx + i0] * (1 - dx) + thr[j0 * tx + i1] * dx) * (1 - dy) +
                  (thr[j1 * tx + i0] * (1 - dx) + thr[j1 * tx + i1] * dx) * dy;
        const p = y * w + x;
        g[p] = g[p] <= t ? 0 : 255;
      }
    }
    return g;
  }

  /* ---------- 8. speckle removal ----------
     Removes black pixels with no black neighbour (scanner dust).
     Urdu dots (nuqta) are many pixels wide at OCR resolution, so they stay. */
  function despeckle(g, w, h) {
    const out = g.slice();
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        if (g[p] > 127) continue;
        let n = 0;
        if (g[p - w - 1] < 128) n++; if (g[p - w] < 128) n++; if (g[p - w + 1] < 128) n++;
        if (g[p - 1] < 128) n++; if (g[p + 1] < 128) n++;
        if (g[p + w - 1] < 128) n++; if (g[p + w] < 128) n++; if (g[p + w + 1] < 128) n++;
        if (n === 0) out[p] = 255;
      }
    }
    return out;
  }

  /* Share of dark pixels: used to spot blank pages without OCR. */
  function inkRatio(g, dark) {
    let n = 0;
    const cut = dark || 128;
    for (let i = 0; i < g.length; i += 4) if (g[i] < cut) n++;
    return n / Math.ceil(g.length / 4);
  }

  /* ---------- 8-bit grayscale BMP (Tesseract/Leptonica reads it directly) ---------- */
  function toBmp(g, w, h) {
    const rowSize = (w + 3) & ~3;
    const dataOffset = 14 + 40 + 1024;
    const size = dataOffset + rowSize * h;
    const buf = new Uint8Array(size);
    const dv = new DataView(buf.buffer);
    buf[0] = 0x42; buf[1] = 0x4d;                 // "BM"
    dv.setUint32(2, size, true);
    dv.setUint32(10, dataOffset, true);
    dv.setUint32(14, 40, true);                   // BITMAPINFOHEADER
    dv.setInt32(18, w, true);
    dv.setInt32(22, h, true);                     // bottom-up rows
    dv.setUint16(26, 1, true);
    dv.setUint16(28, 8, true);                    // 8 bits per pixel
    dv.setUint32(34, rowSize * h, true);
    dv.setInt32(38, 11811, true);                 // 300 DPI in pixels per metre
    dv.setInt32(42, 11811, true);
    dv.setUint32(46, 256, true);
    for (let i = 0; i < 256; i++) {               // grey palette
      const o = 54 + i * 4; buf[o] = buf[o + 1] = buf[o + 2] = i;
    }
    for (let y = 0; y < h; y++) {
      buf.set(g.subarray((h - 1 - y) * w, (h - y) * w), dataOffset + y * rowSize);
    }
    return buf;
  }

  /* ---------- the whole pipeline ----------
     input: { pixels, width, height, channels (4 = RGBA, 1 = gray), options }
     options: { cropTop, cropBottom, scale, enhance, watermark, watermarkStrength,
                deskew, binarize: 'none'|'otsu'|'adaptive', despeckle }
     output: { bmp, width, height, skew, ink, cropTopPx }                     */
  function process(input) {
    const o = input.options || {};
    let w = input.width, h = input.height;
    let g = toGray(input.pixels, w, h, input.channels || 4);
    const fullH = h;
    ({ g, w, h } = cropRows(g, w, h, o.cropTop, o.cropBottom));
    const cropTopPx = Math.round(fullH * Math.max(0, Math.min(40, o.cropTop || 0)) / 100);
    let scale = 1;
    if (o.scale && Math.abs(o.scale - 1) > 0.05) {
      scale = o.scale;
      const nw = Math.round(w * scale), nh = Math.round(h * scale);
      g = resize(g, w, h, nw, nh); w = nw; h = nh;
    }
    if (o.enhance) g = stretch(g);
    if (o.watermark) g = suppressWatermark(g, o.watermarkStrength).g;
    let skew = 0;
    if (o.deskew) {
      skew = estimateSkew(g, w, h);
      if (Math.abs(skew) >= 0.3) g = rotate(g, w, h, skew);
    }
    if (o.binarize === 'otsu') g = binarizeOtsu(g);
    else if (o.binarize === 'adaptive') g = binarizeAdaptive(g, w, h);
    if (o.despeckle && o.binarize && o.binarize !== 'none') g = despeckle(g, w, h);
    const ink = inkRatio(g);
    return { bmp: toBmp(g, w, h), width: w, height: h, skew, ink, cropTopPx, scale };
  }

  const api = { process, toGray, stretch, suppressWatermark, estimateSkew, rotate, binarizeOtsu, binarizeAdaptive, despeckle, toBmp, otsu, histogram, inkRatio };

  /* ---------- Worker wiring ---------- */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else if (typeof self !== 'undefined' && typeof self.postMessage === 'function' && typeof document === 'undefined') {
    self.UrduOcrPrep = api;                       // used by urdu-ocr-engine.js (importScripts)
    self.onmessage = function (e) {
      const msg = e.data || {};
      try {
        const res = process(msg);
        self.postMessage({ id: msg.id, ok: true, bmp: res.bmp, width: res.width, height: res.height, skew: res.skew, ink: res.ink, cropTopPx: res.cropTopPx, scale: res.scale }, [res.bmp.buffer]);
      } catch (err) {
        self.postMessage({ id: msg.id, ok: false, error: String(err && err.message || err) });
      }
    };
  } else {
    root.UrduOcrPrep = api;
  }
})(typeof self !== 'undefined' ? self : this);
