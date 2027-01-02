'use strict';

/* ============================================================
   Hira Science Academy: Urdu + Arabic PDF OCR (tools/urdu-pdf-ocr.html)
   ------------------------------------------------------------
   Turns scanned Urdu and Arabic PDFs and photos into editable text.
   Everything runs in the visitor's browser. Files are never uploaded.

   Files of this tool:
     urdu-pdf-ocr.js      this file: page, job queue, results, downloads
     urdu-ocr-engine.js   Web Worker: finds the text lines and reads them
     urdu-ocr-text.js     text rules: Urdu or Arabic, spelling, paragraphs
     urdu-ocr-prep.js     picture clean-up helpers
     ocr/                 models and word lists (served from this site)

   OCR engine for Urdu, Arabic and mixed pages:
     hsa-det-v1.onnx      line finder, PP-OCRv5 mobile (PaddleOCR, Apache 2.0)
     hsa-rec-v3.onnx      line reader, trained for this site on Urdu
                          (Nastaliq, Naskh), Arabic with harakat, English
     hsa-lm-v1.bin        letter language model for Urdu and Arabic: picks the
                          likelier spelling (sources: ocr/CREDITS.txt)
     run by onnxruntime-web 1.17.3 (MIT)
   English only: Tesseract.js 5.1.1 with eng.traineddata.gz.

   Other libraries, from a CDN, only when needed (versions pinned):
     pdf.js 3.11.174, docx 9.18.0, pdf-lib 1.17.1, JSZip 3.10.1

   How a job runs (streaming, so 300+ page books work on phones):
     for each page: real text inside the PDF? use it. Otherwise draw
     ONE page -> engine worker -> save the text to IndexedDB -> free
     the canvas -> next page.
   ============================================================ */
(function () {
  const T = window.UrduOcrText;

  /* =========================================================
     1. Settings and constants
     ========================================================= */
  const CDN = {
    pdfjs: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
    pdfjsWorker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
    tesseract: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
    tesseractWorker: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
    tesseractCore: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',
    ort: 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.17.3/dist/',
    // models and word lists are served from this site
    ocrData: new URL('assets/ocr', location.href).href,
    docx: 'https://cdn.jsdelivr.net/npm/docx@9.18.0/dist/index.iife.js',
    pdflib: 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js',
    jszip: 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
    urduFontCss: '/css/urdu-font.css'
  };
  const PREP_WORKER_URL = 'assets/urdu-ocr-prep.js';
  const ENGINE_URL = 'assets/urdu-ocr-engine.js';
  // Bump the number when a model changes: browsers keep models by name.
  const MODEL = { det: 'hsa-det-v1.onnx', rec: 'hsa-rec-v3.onnx', chars: 'hsa-rec-v1.json', lm: 'hsa-lm-v1.bin' };
  const ENGINE_VERSION = 'v3.4';                   // saved pages from an older engine are read again

  const IS_PHONE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && window.innerWidth < 900);
  const MAX_FILE_MB = IS_PHONE ? 150 : 400;     // the whole PDF must fit in memory once
  const MAX_PAGES = 1500;                         // per file, a safety limit only
  const MAX_CANVAS_AREA = IS_PHONE ? 9e6 : 16e6;  // iOS refuses canvases above ~16.7 MP
  const LOW_CONF = 80;                            // page confidence below this gets a warning
  const MATH_MARK = T.MATH_MARK;
  const PAGE_SEP = (n) => '--- Page ' + n + ' ---';
  const TOOL = 'Urdu PDF OCR';
  const LANG_NAME = { 'urd+ara': 'Urdu + Arabic', urd: 'Urdu', ara: 'Arabic', eng: 'English' };

  /* Phrases removed by default (textbook watermarks and footers). */
  const DEFAULT_PHRASES = [
    'Web Version of PECTAA Textbook', 'Web Version of PCTB Textbook', 'Web Version',
    'NOT FOR SALE-PESRP', 'Not For Sale', 'PESRP'
  ];
  const WATERMARK_WORDS = T.WATERMARK_WORDS;

  /* Workers: 2 on a desktop with 4+ cores, 1 on phones and small machines. */
  function workerCount() {
    const cores = navigator.hardwareConcurrency || 2;
    const mem = navigator.deviceMemory || 4;
    if (IS_PHONE || cores < 4 || mem < 4) return 1;
    if (mem >= 8) return cores >= 8 ? 4 : 3;      // about 0.6 GB each
    return 2;
  }

  /* =========================================================
     2. Small helpers
     ========================================================= */
  const $ = (id) => document.getElementById(id);
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function fmtBytes(n) { return n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; }
  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) return '–';
    sec = Math.round(sec);
    if (sec < 60) return sec + ' s';
    const m = Math.floor(sec / 60), s = sec % 60;
    if (m < 60) return m + ' min ' + (s ? s + ' s' : '');
    return Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
  }
  function baseName(name) {
    return String(name || 'urdu-ocr').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '').trim().slice(0, 60) || 'urdu-ocr';
  }
  function track(action) {
    try { if (window.ToolsCommon && window.ToolsCommon.trackEvent) window.ToolsCommon.trackEvent(TOOL, action); } catch (_) { /* never break the tool */ }
  }
  function saveBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  /* Friendly messages in English and Urdu. */
  const MSG = {
    type: ['This file type is not supported. Choose a PDF, JPG, PNG or WEBP file.', 'یہ فائل قابلِ قبول نہیں۔ پی ڈی ایف، جے پی جی، پی این جی یا ویب پی فائل منتخب کریں۔'],
    big: ['This file is larger than ' + MAX_FILE_MB + ' MB, which is too much for this device. Split the PDF into parts first (try our PDF Splitter).', 'یہ فائل بہت بڑی ہے۔ پہلے پی ڈی ایف کو حصوں میں تقسیم کریں۔'],
    corrupt: ['This PDF is damaged or is not a real PDF, so it could not be opened.', 'یہ پی ڈی ایف خراب ہے یا درست پی ڈی ایف نہیں، اس لیے کھل نہیں سکی۔'],
    password: ['This PDF is password protected. Enter the password to open it.', 'یہ پی ڈی ایف پاس ورڈ سے محفوظ ہے۔ کھولنے کے لیے پاس ورڈ درج کریں۔'],
    badpass: ['That password is not correct. Try again.', 'پاس ورڈ درست نہیں۔ دوبارہ کوشش کریں۔'],
    nopages: ['This PDF has no pages.', 'اس پی ڈی ایف میں کوئی صفحہ نہیں۔'],
    toomany: ['This PDF has more than ' + MAX_PAGES + ' pages. Split it into parts first.', 'اس پی ڈی ایف میں بہت زیادہ صفحات ہیں۔ پہلے اسے حصوں میں تقسیم کریں۔'],
    empty: ['No text could be read in this file. The pages may be blank, pictures only, or too faint.', 'اس فائل میں کوئی متن نہیں مل سکا۔'],
    failed: ['Some pages could not be read. Press Start again to retry only those pages.', 'کچھ صفحات نہیں پڑھے جا سکے۔ صرف انھیں دوبارہ پڑھنے کے لیے اسٹارٹ دبائیں۔'],
    engine: ['The OCR engine could not be downloaded. Check your internet connection and try again.', 'اردو او سی آر انجن ڈاؤن لوڈ نہیں ہو سکا۔ انٹرنیٹ کنکشن چیک کر کے دوبارہ کوشش کریں۔'],
    lib: ['A part of this tool could not be downloaded. Check your internet connection and try again.', 'ٹول کا ایک حصہ ڈاؤن لوڈ نہیں ہو سکا۔ انٹرنیٹ کنکشن چیک کریں۔'],
    range: ['The page numbers are not valid. Write them like 1-5, 8, 12, up to the last page.', 'صفحات کی حد درست نہیں۔'],
    memory: ['Your device ran low on memory, so the tool lowered the image quality and now uses one worker. The job continues.', 'میموری کم ہونے کی وجہ سے معیار کم کر دیا گیا ہے، کام جاری ہے۔'],
    image: ['This image could not be opened. Try saving it again as JPG or PNG.', 'یہ تصویر کھل نہیں سکی۔ اسے جے پی جی یا پی این جی میں محفوظ کر کے دوبارہ کوشش کریں۔']
  };
  function showError(key, extra) {
    const m = MSG[key] || [String(key), ''];
    const box = $('uo-error');
    box.innerHTML = esc(m[0] + (extra ? ' ' + extra : '')) + (m[1] ? '<span class="uo-ur" lang="ur" dir="rtl">' + esc(m[1]) + '</span>' : '');
    box.hidden = false;
  }
  function clearError() { const b = $('uo-error'); b.hidden = true; b.textContent = ''; }

  /* =========================================================
     3. Library loading (once, on demand)
     ========================================================= */
  const loading = {};
  function loadScript(url, ready) {
    if (ready()) return Promise.resolve();
    if (loading[url]) return loading[url];
    loading[url] = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = url; s.async = true; s.crossOrigin = 'anonymous';
      s.onload = () => (ready() ? resolve() : reject(new Error('load ' + url)));
      s.onerror = () => { delete loading[url]; reject(new Error('load ' + url)); };
      document.head.appendChild(s);
    });
    return loading[url];
  }
  async function loadPdfJs() {
    await loadScript(CDN.pdfjs, () => !!window.pdfjsLib);
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = CDN.pdfjsWorker;
    return window.pdfjsLib;
  }
  const loadTesseract = () => loadScript(CDN.tesseract, () => !!window.Tesseract).then(() => window.Tesseract);
  const loadDocx = () => loadScript(CDN.docx, () => !!window.docx).then(() => window.docx);
  const loadPdfLib = () => loadScript(CDN.pdflib, () => !!window.PDFLib).then(() => window.PDFLib);
  const loadZip = () => loadScript(CDN.jszip, () => !!window.JSZip).then(() => window.JSZip);
  let fontLoaded = false;
  function loadUrduFont() {
    // the 7 MB Nastaleeq web font is loaded only when results are shown
    if (fontLoaded) return;
    fontLoaded = true;
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = CDN.urduFontCss;
    document.head.appendChild(l);
  }

  /* =========================================================
     4. IndexedDB storage: results survive a refresh or a crash
        jobs  : one record per file (name + size + lastModified)
        pages : one record per page  key "<fileKey>#<page>"
        blobs : math crops and text-only PDF layers
     ========================================================= */
  const DB = (function () {
    let dbp = null;
    function open() {
      if (dbp) return dbp;
      dbp = new Promise((resolve) => {
        if (!('indexedDB' in window)) { resolve(null); return; }
        const req = indexedDB.open('hsa-urdu-ocr', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          db.createObjectStore('jobs', { keyPath: 'fileKey' });
          db.createObjectStore('pages', { keyPath: 'id' });
          db.createObjectStore('blobs');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null); // private mode etc.: the tool still works, without resume
      });
      return dbp;
    }
    function tx(store, mode, fn) {
      return open().then((db) => new Promise((resolve) => {
        if (!db) { resolve(undefined); return; }
        let out;
        try {
          const t = db.transaction(store, mode);
          out = fn(t.objectStore(store));
          t.oncomplete = () => resolve(out && 'result' in out ? out.result : out);
          t.onerror = t.onabort = () => resolve(undefined);
        } catch (_) { resolve(undefined); }
      }));
    }
    return {
      putJob: (job) => tx('jobs', 'readwrite', (s) => s.put(job)),
      getJob: (key) => tx('jobs', 'readonly', (s) => s.get(key)),
      allJobs: () => tx('jobs', 'readonly', (s) => s.getAll()),
      putPage: (rec) => tx('pages', 'readwrite', (s) => s.put(rec)),
      pagesOf: (key) => tx('pages', 'readonly', (s) => s.getAll(IDBKeyRange.bound(key + '#', key + '#\uffff'))),
      putBlob: (k, v) => tx('blobs', 'readwrite', (s) => s.put(v, k)),
      getBlob: (k) => tx('blobs', 'readonly', (s) => s.get(k)),
      async removeJob(key) {
        const range = IDBKeyRange.bound(key + '#', key + '#\uffff');
        await tx('pages', 'readwrite', (s) => s.delete(range));
        await tx('blobs', 'readwrite', (s) => s.delete(range));
        await tx('jobs', 'readwrite', (s) => s.delete(key));
      }
    };
  })();

  /* =========================================================
     State
     ========================================================= */
  const S = {
    fileKey: null, fileName: '', kind: null,   // kind: 'pdf' | 'images'
    file: null, images: [], pdf: null, pdfPassword: null, encrypted: false,
    total: 0,
    pages: new Map(),          // page number -> record
    selected: [],              // page numbers chosen for this run
    running: false, paused: false, cancelled: false,
    pauseWaiters: [],
    workers: [],
    warm: null,                // first reader, loaded when a file is chosen
    starting: [],              // readers still loading
    idle: new Set(),           // readers with no page left; they help the others
    queue: [],                 // pages still to read in this run
    ahead: new Map(),          // pages drawn in advance
    prep: null, prepSeq: 0, prepWaiters: new Map(),
    dpiFactor: 1,              // lowered after a memory error
    lowMemory: false,
    started: 0, pausedMs: 0, pausedAt: 0, doneThisRun: 0,
    partial: new Map(),        // worker progress 0..1 for the page it is reading
    current: 1,                // page shown in the viewer
    repeated: new Set(),       // normalised lines that repeat on many pages
    removedCount: 0,
    wakeLock: null,
    opts: null
  };

  /* What the visitor wants: 'same' = the page as it is with copyable text, 'text' = text to edit. */
  function goal() { return $('uo-goal-text').checked ? 'text' : 'same'; }

  /* Reads all options from the form. */
  function readOptions() {
    return {
      lang: LANG_NAME[$('uo-lang').value] ? $('uo-lang').value : 'urd+ara',  // 'urd+ara' | 'urd' | 'ara' | 'eng'
      psm: $('uo-psm').value,                         // '3' | '6' | '11'
      dpi: Number($('uo-dpi').value) || 200,
      enhance: $('uo-enhance').checked,
      watermark: $('uo-watermark').checked,
      deskew: $('uo-deskew').checked,
      binarize: $('uo-binarize').checked ? 'adaptive' : 'none',
      despeckle: $('uo-binarize').checked,
      cropTop: clampNum($('uo-crop-top').value, 0, 25),
      cropBottom: clampNum($('uo-crop-bottom').value, 0, 25),
      textLayer: $('uo-textlayer').checked,
      cleanup: $('uo-cleanup').checked,
      skipNoise: $('uo-skipnoise').checked,
      markMath: $('uo-math').checked,
      keepImages: $('uo-keepimg').checked,
      joinLines: $('uo-join').checked,
      bidiMarks: $('uo-bidi').checked,
      goal: goal(),
      makePdf: $('uo-makepdf').checked,
      spell: $('uo-spell').checked
    };
  }
  function clampNum(v, a, b) { const n = Number(v); return isFinite(n) ? Math.max(a, Math.min(b, n)) : a; }

  /* =========================================================
     5. File opening
     ========================================================= */
  const IMG_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  function isPdf(f) { return f.type === 'application/pdf' || /\.pdf$/i.test(f.name); }
  function isImg(f) { return IMG_TYPES.indexOf(f.type) !== -1 || /\.(jpe?g|png|webp)$/i.test(f.name); }
  function keyOf(files) { return files.map((f) => f.name + '|' + f.size + '|' + f.lastModified).join('/'); }

  /* addPhoto: a camera photo is added to the photos already chosen, as long as
     conversion has not started, so a student can take several pages one by one. */
  async function handleFiles(list, addPhoto) {
    clearError();
    if (S.running) return;
    let files = Array.from(list || []);
    if (!files.length) return;
    const keepOld = addPhoto && S.kind === 'images' && S.images && !S.pages.size;
    if (addPhoto) files = files.map((f, i) => (f.name && !/^image\.\w+$/i.test(f.name) ? f : new File([f], 'photo-' + Date.now() + '-' + i + '.jpg', { type: f.type || 'image/jpeg', lastModified: f.lastModified })));
    if (keepOld) {
      S.images = S.images.concat(files.filter(isImg)); S.total = S.images.length;
      S.fileKey = keyOf(S.images);
      S.fileName = S.images.length + ' photos';
      $('uo-file-name').textContent = S.fileName;
      fileReady(); setSnapLabel();
      return;
    }
    const pdfs = files.filter(isPdf), imgs = files.filter(isImg);
    if (!pdfs.length && !imgs.length) { showError('type'); return; }
    const chosen = pdfs.length ? [pdfs[0]] : (addPhoto ? imgs : imgs.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })));
    const bytes = chosen.reduce((s, f) => s + f.size, 0);
    if (bytes > MAX_FILE_MB * 1048576) { showError('big'); return; }

    await resetAll(false);
    S.fileKey = keyOf(chosen);
    S.fileName = chosen.length === 1 ? chosen[0].name : chosen[0].name + ' + ' + (chosen.length - 1) + ' more';
    $('uo-file-name').textContent = S.fileName;
    $('uo-file-meta').textContent = 'Opening…';
    $('uo-file').hidden = false;
    // start downloading the OCR engine in the background while the file opens
    if ($('uo-lang').value === 'eng') loadTesseract().catch(() => { /* reported when the job starts */ });
    else warmUp();

    if (pdfs.length) {
      S.kind = 'pdf'; S.file = chosen[0];
      await openPdf(null);
    } else {
      S.kind = 'images'; S.images = chosen; S.total = chosen.length;
      fileReady();
    }
    setSnapLabel();
  }
  function setSnapLabel() {
    const more = S.kind === 'images' && S.images && S.images.length && !S.pages.size;
    $('uo-snap-label').textContent = more ? 'Add Another Photo' : 'Take Photo';
  }
  /* English text reads left to right; Urdu right to left. */
  function setTextDir() {
    const lang = (S.opts || readOptions()).lang || '';
    const eng = lang === 'eng', ara = lang === 'ara' || donePages().filter((r) => r.looks === 'ara').length > donePages().length / 2;
    ['uo-page-text', 'uo-full-text'].forEach((id) => { const t = $(id); t.dir = eng ? 'ltr' : 'rtl'; t.lang = eng ? 'en' : ara ? 'ar' : 'ur'; });
  }

  async function openPdf(password) {
    let lib;
    try { lib = await loadPdfJs(); } catch (_) { showError('lib'); return; }
    try {
      const data = new Uint8Array(await S.file.arrayBuffer());
      const task = lib.getDocument({ data, password: password || undefined, isEvalSupported: false });
      S.pdf = await task.promise;
      S.pdfPassword = password || null;
      S.encrypted = !!password;
    } catch (err) {
      const name = err && err.name;
      if (name === 'PasswordException') {
        $('uo-pw').hidden = false;
        showError(password ? 'badpass' : 'password');
        $('uo-pw-input').focus();
        return;
      }
      showError('corrupt');
      $('uo-file-meta').textContent = '';
      return;
    }
    $('uo-pw').hidden = true;
    S.total = S.pdf.numPages;
    if (!S.total) { showError('nopages'); return; }
    if (S.total > MAX_PAGES) { showError('toomany'); return; }
    fileReady();
  }

  async function fileReady() {
    clearError();
    const size = S.kind === 'pdf' ? S.file.size : S.images.reduce((s, f) => s + f.size, 0);
    $('uo-file-meta').textContent = (S.kind === 'pdf' ? S.total + (S.total === 1 ? ' page' : ' pages') : S.total + (S.total === 1 ? ' image' : ' images')) + ' · ' + fmtBytes(size) + (S.encrypted ? ' · password protected' : '');
    $('uo-pages').value = S.total > 1 ? '1-' + S.total : '1';
    buildChunks();
    $('uo-settings').disabled = false;
    $('uo-start').disabled = false;
    $('uo-makepdf-note').hidden = !S.encrypted;
    if (S.encrypted) $('uo-makepdf').checked = false;

    // a saved conversion of the same file? offer to resume it
    const job = await DB.getJob(S.fileKey);
    if (job) {
      const recs = (await DB.pagesOf(S.fileKey)) || [];
      const done = recs.filter((r) => r.status === 'done').length;
      if (done) {
        $('uo-resume-text').textContent = 'You already converted ' + done + ' of ' + job.total + ' pages of this file. Continue where you stopped?';
        $('uo-resume').hidden = false;
        $('uo-resume').dataset.mode = 'file';
      }
    }
    track('file_selected');
  }

  /* Quick chunk buttons for big books: 1-50, 51-100, ... */
  function buildChunks() {
    const box = $('uo-chunks');
    box.innerHTML = '';
    if (S.total <= 50) { box.hidden = true; return; }
    box.hidden = false;
    const all = document.createElement('button');
    all.type = 'button'; all.className = 'uo-chip'; all.textContent = 'All';
    all.addEventListener('click', () => { $('uo-pages').value = '1-' + S.total; });
    box.appendChild(all);
    for (let a = 1; a <= S.total; a += 50) {
      const b = Math.min(S.total, a + 49);
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'uo-chip'; btn.textContent = a + '–' + b;
      btn.addEventListener('click', () => { $('uo-pages').value = a + '-' + b; });
      box.appendChild(btn);
    }
  }

  /* Restores saved pages for the current file (or a saved job without its file). */
  async function restoreSaved(fileKey) {
    const job = await DB.getJob(fileKey);
    if (!job) return false;
    const recs = (await DB.pagesOf(fileKey)) || [];
    S.fileKey = fileKey;
    if (!S.fileName) S.fileName = job.fileName;
    if (!S.total) S.total = job.total;
    recs.forEach((r) => { if (r.status === 'done') S.pages.set(r.n, r); });
    if (job.opts) applyOptions(job.opts);
    recomputeRepeated();
    return true;
  }
  function applyOptions(o) {
    const set = (id, v) => { const el = $(id); if (!el || v == null) return; if (el.type === 'checkbox') el.checked = !!v; else el.value = v; };
    if (o.goal) { set('uo-goal-same', o.goal === 'same'); set('uo-goal-text', o.goal === 'text'); applyGoal(); }
    set('uo-lang', o.lang); set('uo-psm', o.psm); set('uo-dpi', o.dpi);
    set('uo-enhance', o.enhance); set('uo-watermark', o.watermark); set('uo-deskew', o.deskew);
    set('uo-binarize', o.binarize === 'adaptive'); set('uo-crop-top', o.cropTop); set('uo-crop-bottom', o.cropBottom);
    set('uo-textlayer', o.textLayer); set('uo-cleanup', o.cleanup); set('uo-skipnoise', o.skipNoise);
    set('uo-math', o.markMath); set('uo-keepimg', o.keepImages); set('uo-join', o.joinLines); set('uo-bidi', o.bidiMarks);
    if (!S.encrypted) set('uo-makepdf', o.makePdf);
  }

  /* =========================================================
     6. The OCR job
     ========================================================= */
  function selectedPages() {
    // "1-5, 8, 12" (Urdu and Arabic digits and commas are fine too)
    const txt = $('uo-pages').value.replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 0x6F0).replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x660);
    const set = new Set();
    for (const tok of txt.split(/[,،;\s]+(?![-–])/).map((x) => x.replace(/\s/g, '')).filter(Boolean)) {
      const m = tok.match(/^(\d+)(?:[-–](\d+))?$/);
      if (!m) return null;
      const a = Number(m[1]), b = Number(m[2] || m[1]);
      if (!(a >= 1 && b >= a && b <= S.total)) return null;
      for (let i = a; i <= b; i++) set.add(i);
    }
    const out = Array.from(set).sort((x, y) => x - y);
    if (!out.length) return null;
    return out;
  }

  /* --- OCR workers --- */
  const abs = (u) => new URL(u, location.href).href;
  /* One engine worker (Urdu, Arabic, mixed). read() returns the lines of a page. */
  function engineWorker(slot) {
    const w = new Worker(ENGINE_URL);
    let seq = 0, wait = null, ready = null, lent = [];
    const api = {
      kind: 'engine',
      slot,
      init: () => new Promise((resolve, reject) => {
        ready = { resolve, reject };
        w.postMessage({ type: 'init', ortBase: CDN.ort, det: abs('assets/ocr/' + MODEL.det), rec: abs('assets/ocr/' + MODEL.rec), lm: abs('assets/ocr/' + MODEL.lm), chars: abs('assets/ocr/' + MODEL.chars) });
      }),
      read: (img, options) => new Promise((resolve, reject) => {
        const id = ++seq, px = img.data;
        wait = { id, resolve, reject };
        w.postMessage({ type: 'page', id, pixels: px, width: img.width, height: img.height, options }, [px.buffer]);
      }),
      // part of another reader's page: pictures of lines in, letters out
      help: (lines) => new Promise((resolve, reject) => {
        const id = ++seq;
        wait = { id, resolve, reject };
        w.postMessage({ type: 'lines', id, lines });
      }),
      terminate: async () => {
        w.terminate();
        const err = new Error('stopped');
        if (wait) { wait.reject(err); wait = null; } else if (ready) ready.reject(err);
      }
    };
    w.onmessage = (e) => {
      const d = e.data;
      if (d.type === 'load') { if (api.slot === 0 && S.running) setStatus('Downloading the OCR engine… ' + (d.bytes / 1048576).toFixed(1) + ' MB (first time only)'); }
      else if (d.type === 'ready') ready.resolve();
      else if (d.type === 'initerror') ready.reject(new Error(d.error));
      else if (d.type === 'progress') { S.partial.set(api.slot, d.p); renderProgress(); }
      else if (d.type === 'ask') {                          // how many readers are free to help?
        lent = Array.from(S.idle).filter((x) => x !== api);
        w.postMessage({ type: 'helpers', n: lent.length });
      } else if (d.type === 'give') {
        const x = lent[d.part];
        const back = (res) => w.postMessage({ type: 'got', id: d.id, part: d.part, res });
        if (!x || !S.idle.delete(x)) back(null);
        else x.help(d.lines).then((q) => { S.idle.add(x); back(q.res); }, () => back(null));
      } else if ((d.type === 'page' || d.type === 'lines') && wait && wait.id === d.id) { const q = wait; wait = null; if (d.ok) q.resolve(d); else q.reject(new Error(d.error)); }
    };
    w.onerror = (e) => { const err = new Error('memory: ' + (e.message || 'worker stopped')); if (wait) { wait.reject(err); wait = null; } else if (ready) ready.reject(err); };
    return api;
  }
  /* The first reader. It is loaded as soon as a file is chosen, so Start can begin at once. */
  async function warmEngine() {
    if (!S.warm) {
      const w = engineWorker(0);
      S.warm = { w, ready: w.init() };
      S.warm.ready.catch(() => { /* reported when the job starts */ });
    }
    const q = S.warm;
    try { await q.ready; } catch (err) { q.w.terminate(); if (S.warm === q) S.warm = null; throw err; }
    return q.w;
  }
  function warmUp() {
    const net = navigator.connection;
    if (S.running || $('uo-lang').value === 'eng' || (net && net.saveData)) return;
    warmEngine().catch(() => {});
    loadLexicon().catch(() => {});
  }
  async function startWorkers(opts, count) {
    if (opts.lang !== 'eng') {
      setStatus('Loading the Urdu and Arabic OCR engine… (first time only, about 18 MB)');
      const w = await warmEngine();
      S.warm = null;
      S.workers = [w];
      return;
    }
    const Tess = await loadTesseract();
    setStatus('Loading OCR engine… (first time only, about 3 MB)');
    const made = [];
    for (let i = 0; i < count; i++) {
      const slot = i;
      const w = await Tess.createWorker(['eng'], 1 /* LSTM only */, {
        langPath: CDN.ocrData,
        workerPath: CDN.tesseractWorker,
        corePath: CDN.tesseractCore,
        logger: (m) => {
          if (m && m.status === 'recognizing text') { S.partial.set(slot, m.progress || 0); renderProgress(); }
        },
        errorHandler: () => { /* errors come back through recognize() */ }
      });
      await w.setParameters({
        tessedit_pageseg_mode: opts.psm,
        preserve_interword_spaces: '1',
        user_defined_dpi: String(Math.round(opts.dpi * S.dpiFactor))
      });
      made.push(w);
    }
    S.workers = made;
  }
  async function stopWorkers() {
    const ws = S.workers.concat(S.starting); S.workers = []; S.starting = []; S.idle.clear();
    await Promise.all(ws.map((w) => w.terminate().catch(() => {})));
  }

  /* --- image clean-up worker --- */
  function prepWorker() {
    if (S.prep) return S.prep;
    S.prep = new Worker(PREP_WORKER_URL);
    S.prep.onmessage = (e) => {
      const d = e.data, cb = S.prepWaiters.get(d.id);
      if (cb) { S.prepWaiters.delete(d.id); cb(d); }
    };
    return S.prep;
  }
  function prepImage(imageData, options) {
    return new Promise((resolve, reject) => {
      const id = ++S.prepSeq;
      S.prepWaiters.set(id, (d) => (d.ok ? resolve(d) : reject(new Error(d.error))));
      const px = imageData.data;
      prepWorker().postMessage({ id, pixels: px, width: imageData.width, height: imageData.height, channels: 4, options }, [px.buffer]);
    });
  }

  /* --- pause gate --- */
  function waitIfPaused() {
    if (!S.paused) return Promise.resolve();
    return new Promise((r) => S.pauseWaiters.push(r));
  }

  async function startJob() {
    clearError();
    const pages = selectedPages();
    if (!pages) { showError('range'); return; }
    S.opts = readOptions();
    S.selected = pages;
    $('uo-resume').hidden = true;
    // pages read with other settings (for example another language) are read again; reviewed pages are kept
    S.optKey = [ENGINE_VERSION, S.opts.lang, S.opts.dpi, S.opts.textLayer, S.opts.binarize, S.opts.cropTop, S.opts.cropBottom, S.opts.spell, S.opts.joinLines, S.opts.makePdf].join('|');
    const todo = pages.filter((n) => { const r = S.pages.get(n); return !(r && r.status === 'done' && (r.optKey === S.optKey || r.reviewed)); });
    S.running = true; S.paused = false; S.cancelled = false;
    S.started = Date.now(); S.pausedMs = 0; S.doneThisRun = 0; S.partial.clear();
    setRunningUI(true);
    buildGrid();
    showResults();
    await DB.putJob({ fileKey: S.fileKey, fileName: S.fileName, total: S.total, kind: S.kind, opts: S.opts, updated: Date.now() });
    keepAwake(true);
    track('ocr_start');

    try {
      if (S.opts.lang !== 'eng') await loadLexicon();
      S.queue = todo.slice();
      drawAhead();
      if (todo.length) await startWorkers(S.opts, Math.min(workerCount(), todo.length));
    } catch (_) {
      showError('engine'); finishJob(); return;
    }
    renderProgress();
    // one loop per worker; each takes the next page from the shared queue, then helps the others
    const run = async (w, slot) => {
      while (S.queue.length && !S.cancelled) {
        await waitIfPaused();
        if (S.cancelled) break;
        if (S.workers.indexOf(w) === -1) return;            // worker removed after a memory error
        const n = S.queue.shift();
        if (n == null) break;
        const ok = await processPage(n, w, slot);
        if (ok === 'retry') S.queue.unshift(n);
      }
      if (w.kind === 'engine') S.idle.add(w);
    };
    const loops = S.workers.map(run);
    if (todo.length && S.opts.lang !== 'eng') {
      // the other readers join when they are ready; no page waits for them
      for (let i = 1; i < workerCount(); i++) {
        const w = engineWorker(i);
        S.starting.push(w);
        w.init().then(() => {
          const k = S.starting.indexOf(w);
          if (k === -1) return;
          S.starting.splice(k, 1);
          if (S.lowMemory) { w.terminate(); return; }
          S.workers.push(w); loops.push(run(w, i));
        }, () => { const k = S.starting.indexOf(w); if (k !== -1) S.starting.splice(k, 1); w.terminate(); });   // no memory for one more: go on without it
      }
    }
    for (let i = 0; i < loops.length; i++) await loops[i];
    finishJob();
  }

  async function finishJob() {
    const wasCancelled = S.cancelled;
    S.running = false; S.paused = false;
    dropAhead();
    await stopWorkers();
    if (S.prep) { S.prep.terminate(); S.prep = null; S.prepWaiters.clear(); }
    keepAwake(false);
    setRunningUI(false);
    S.partial.clear();
    renderProgress();
    const done = S.selected.filter((n) => S.pages.get(n) && S.pages.get(n).status === 'done').length;
    setStatus(wasCancelled ? 'Stopped. ' + done + ' of ' + S.selected.length + ' pages are done and saved.' : 'Finished: ' + done + ' of ' + S.selected.length + ' pages converted.');
    refreshResults();
    if (!wasCancelled && done) {
      if (S.selected.some((n) => S.pages.get(n) && S.pages.get(n).status === 'error')) showError('failed');
      else if (!donePages().some((r) => pageText(r).trim())) showError('empty');
    } else if (!wasCancelled && !done && $('uo-error').hidden) showError('failed');
    if (!wasCancelled) track('ocr_done');
  }

  /* --- a page before OCR: its real text, or its picture --- */
  async function preparePage(n) {
    const o = S.opts;
    let canvas = null, page = null, rec = null, renderScale = 1;
    if (S.kind === 'pdf') {
      page = await S.pdf.getPage(n);
      // 1) a real text layer? use it and skip OCR
      if (o.textLayer) {
        const found = await textLayerOf(page);
        if (found) {
          const joined = o.joinLines ? joinWrapped(found.text) : found.text;
          const r = found.kind === 'eng' ? { text: T.tidySpaces(T.clean(joined)), looks: 'eng' } : T.resolveText(joined, o.lang === 'eng' ? 'urd+ara' : o.lang, false);
          rec = { source: 'text', raw: r.text, conf: 100, looks: r.looks, ur: r.ur, ar: r.ar };
        }
      }
      if (!rec) {
        // 2) draw the page at the chosen DPI (lowered if the canvas would be too big)
        const base = page.getViewport({ scale: 1 });
        renderScale = (o.dpi * S.dpiFactor) / 72;
        const area = base.width * base.height * renderScale * renderScale;
        if (area > MAX_CANVAS_AREA) renderScale *= Math.sqrt(MAX_CANVAS_AREA / area);
        const vp = page.getViewport({ scale: renderScale });
        canvas = makeCanvas(Math.floor(vp.width), Math.floor(vp.height));
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('memory: canvas');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
      }
    } else {
      canvas = await drawImageFile(S.images[n - 1]);
    }
    return { rec, canvas, page, renderScale };
  }
  /* Draws the next page while the readers are busy, so that they never wait for a picture. */
  function drawAhead() {
    if (IS_PHONE || S.lowMemory || S.cancelled) return;
    const most = S.workers.length > 2 ? 2 : 1;
    for (const n of S.queue) {
      if (S.ahead.size >= most) break;
      if (S.ahead.has(n)) continue;
      const q = preparePage(n);
      q.catch(() => { /* handled when the page is processed */ });
      S.ahead.set(n, q);
    }
  }
  function dropAhead() {
    S.ahead.forEach((q) => q.then((g) => { if (g.canvas) g.canvas.width = g.canvas.height = 0; }, () => {}));
    S.ahead.clear();
  }
  /* --- one page: text layer, or draw + clean + OCR --- */
  async function processPage(n, worker, slot) {
    const o = S.opts;
    setPageState(n, 'processing');
    const t0 = Date.now();
    let canvas = null, page = null;
    try {
      const pre = S.ahead.get(n); S.ahead.delete(n);
      const got = await (pre || preparePage(n));
      let rec = got.rec;
      const renderScale = got.renderScale;
      canvas = got.canvas; page = got.page;
      if (!rec && o.lang !== 'eng') {
        // 3) the engine worker straightens the page, finds the lines and reads them
        const img = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
        S.partial.set(slot, 0);
        const cw = canvas.width, ch = canvas.height;
        const reading = worker.read(img, { deskew: o.deskew, watermark: o.watermark, enhance: o.enhance, binarize: o.binarize === 'adaptive', cropTop: o.cropTop, cropBottom: o.cropBottom, side: o.dpi >= 300 ? 1280 : 960 });
        drawAhead();
        const res = await reading;
        if (res.blank) rec = { source: 'blank', raw: '', conf: null };
        else {
          const built = T.buildPage(res, { lang: o.lang, skipNoise: o.skipNoise, markMath: o.markMath, joinLines: o.joinLines, spell: o.spell, words: true });
          rec = { source: built.text ? 'ocr' : 'blank', raw: built.text, conf: built.text ? built.conf : null, math: built.regions.length, looks: built.looks, marked: built.marked, ur: built.ur, ar: built.ar };
          if (o.keepImages && built.regions.length) {
            rec.crops = [];
            for (let i = 0; i < built.regions.length; i++) {
              const blob = await cropRegion(canvas, built.regions[i], { scale: 1, cropTopPx: 0 }, renderScale);
              if (blob) { const k = S.fileKey + '#' + n + ':m' + i; await DB.putBlob(k, blob); rec.crops.push(k); }
            }
          }
          if (built.words.length) rec.words = { list: built.words, w: cw, h: ch, skew: res.skew };
        }
      }
      if (!rec) {
        // 3) English: clean up the picture in the prep worker
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        // small photos are upscaled towards ~300 DPI equivalent (long side about 2400 px)
        let scale = 1;
        const long = Math.max(canvas.width, canvas.height);
        if (S.kind === 'images' && long < 2000) scale = Math.min(2.5, 2400 / long);
        const prep = await prepImage(img, {
          cropTop: o.cropTop, cropBottom: o.cropBottom, scale,
          enhance: o.enhance, watermark: o.watermark, deskew: o.deskew,
          binarize: o.binarize, despeckle: o.despeckle
        });
        if (prep.ink < 0.0015) {
          rec = { source: 'blank', raw: '', conf: null };
        } else {
          // 4) OCR
          S.partial.set(slot, 0);
          const res = await worker.recognize(prep.bmp, { pdfTitle: 'Urdu OCR', pdfTextOnly: true }, { text: true, blocks: true, pdf: !!o.makePdf && S.kind === 'pdf' });
          const data = res.data;
          const built = buildText(data, o);
          rec = { source: 'ocr', raw: built.text, conf: Math.round(data.confidence || 0), math: built.regions.length };
          // keep crops of math/diagram regions for the Word file
          if (o.keepImages && built.regions.length && canvas) {
            rec.crops = [];
            for (let i = 0; i < built.regions.length && i < 12; i++) {
              const blob = await cropRegion(canvas, built.regions[i], prep, renderScale);
              if (blob) { const k = S.fileKey + '#' + n + '#crop' + i; await DB.putBlob(k, blob); rec.crops.push(k); }
            }
          }
          const ew = englishWords(data, prep);
          if (ew.length) rec.words = { list: ew, w: canvas.width, h: canvas.height, skew: prep.skew || 0 };
          // text-only PDF layer for the searchable PDF
          if (data.pdf && data.pdf.length) {
            const k = S.fileKey + '#' + n + '#pdf';
            await DB.putBlob(k, new Uint8Array(data.pdf));
            rec.pdfKey = k;
            rec.layer = { ocrW: prep.width, ocrH: prep.height, cropTopPx: prep.cropTopPx, renderScale, prepScale: prep.scale, canvasH: canvas.height };
          }
        }
      }
      if (page) page.cleanup();
      rec.n = n; rec.id = S.fileKey + '#' + n; rec.status = 'done'; rec.ms = Date.now() - t0;
      rec.edited = null; rec.reviewed = false; rec.optKey = S.optKey; rec.lang = o.lang;
      S.pages.set(n, rec);
      await DB.putPage(rec);
      S.doneThisRun++;
      S.partial.delete(slot);
      recomputeRepeated();
      setPageState(n, stateOf(rec));
      renderProgress();
      if (n === S.current || S.pages.size === 1) showPage(S.pages.size === 1 ? n : S.current);
      updateExportLabels();
      return true;
    } catch (err) {
      S.partial.delete(slot);
      if (page) { try { page.cleanup(); } catch (_) { /* ignore */ } }
      if (S.cancelled) { S.pages.delete(n); setPageState(n, 'queued'); return false; } // stopped by the user, not an error
      const msg = String(err && err.message || err);
      if (msg === 'stopped' && S.workers.indexOf(worker) === -1) { setPageState(n, 'queued'); return 'retry'; }   // its reader was closed to save memory
      // memory trouble: lower the quality, keep one worker, try the page again once
      if (/memory|allocation|RangeError|canvas/i.test(msg) && !S.lowMemory) {
        S.lowMemory = true;
        S.dpiFactor = 0.7;
        dropAhead();
        showError('memory');
        while (S.workers.length > 1) { const w = S.workers.pop(); w.terminate().catch(() => {}); }
        setPageState(n, 'queued');
        return 'retry';
      }
      const rec = { n, id: S.fileKey + '#' + n, status: 'error', source: 'error', raw: '', conf: null, error: msg };
      S.pages.set(n, rec);
      setPageState(n, 'error');
      return false;
    } finally {
      if (canvas) { canvas.width = 0; canvas.height = 0; canvas = null; } // free the pixels now
    }
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, w); c.height = Math.max(1, h);
    return c;
  }

  async function drawImageFile(file) {
    let bmp;
    try { bmp = await createImageBitmap(file); } catch (_) {
      // older Safari: decode with an <img>
      bmp = await new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file), im = new Image();
        im.onload = () => { URL.revokeObjectURL(url); resolve(im); };
        im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
        im.src = url;
      });
    }
    let w = bmp.width, h = bmp.height;
    if (w * h > MAX_CANVAS_AREA) { const f = Math.sqrt(MAX_CANVAS_AREA / (w * h)); w = Math.floor(w * f); h = Math.floor(h * f); }
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('memory: canvas');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    if (bmp.close) bmp.close();
    return c;
  }

  /* English words with their places on the page picture, for copying straight from the page. */
  function englishWords(data, prep) {
    const out = [], k = prep.scale || 1, top = prep.cropTopPx || 0; let ln = 0;
    (data.blocks || []).forEach((b) => (b.paragraphs || []).forEach((p) => (p.lines || []).forEach((l) => {
      ln++;
      (l.words || []).forEach((w) => {
        if (!w.text.trim() || w.confidence < 30) return;
        out.push([w.text.trim(), Math.round(w.bbox.x0 / k), Math.round(w.bbox.y0 / k + top), Math.round(w.bbox.x1 / k), Math.round(w.bbox.y1 / k + top), ln]);
      });
    })));
    return out;
  }

  /* Crops a math/diagram region (OCR image coordinates) from the original page canvas. */
  function cropRegion(canvas, r, prep, renderScale) {
    const s = prep.scale || 1, pad = 12;
    const x = Math.max(0, r.x0 / s - pad), y = Math.max(0, r.y0 / s + prep.cropTopPx - pad);
    const w = Math.min(canvas.width - x, (r.x1 - r.x0) / s + pad * 2), h = Math.min(canvas.height - y, (r.y1 - r.y0) / s + pad * 2);
    if (w < 8 || h < 8) return Promise.resolve(null);
    const c = makeCanvas(Math.round(w), Math.round(h));
    c.getContext('2d').drawImage(canvas, x, y, w, h, 0, 0, c.width, c.height);
    return new Promise((resolve) => c.toBlob((b) => { c.width = c.height = 0; resolve(b); }, 'image/jpeg', 0.85));
  }

  /* --- pause / resume / cancel --- */
  function togglePause() {
    if (!S.running) return;
    S.paused = !S.paused;
    if (S.paused) {
      S.pausedAt = Date.now();
      $('uo-pause').textContent = 'Resume';
      setStatus('Paused. The page being read now will finish, then the tool waits. Finished pages are saved.');
    } else {
      S.pausedMs += Date.now() - S.pausedAt;
      $('uo-pause').textContent = 'Pause';
      const w = S.pauseWaiters; S.pauseWaiters = []; w.forEach((r) => r());
      renderProgress();
    }
  }
  function cancelJob() {
    if (!S.running) return;
    S.cancelled = true;
    if (S.paused) { S.paused = false; const w = S.pauseWaiters; S.pauseWaiters = []; w.forEach((r) => r()); }
    setStatus('Stopping after the current page…');
    // terminating the workers stops the page being read right now
    stopWorkers();
  }

  /* --- screen wake lock + leave warning --- */
  async function keepAwake(on) {
    try {
      if (on && 'wakeLock' in navigator && !S.wakeLock && document.visibilityState === 'visible') {
        S.wakeLock = await navigator.wakeLock.request('screen');
        S.wakeLock.addEventListener('release', () => { S.wakeLock = null; });
      } else if (!on && S.wakeLock) {
        await S.wakeLock.release(); S.wakeLock = null;
      }
    } catch (_) { /* not supported or refused: fine */ }
  }
  document.addEventListener('visibilitychange', () => { if (S.running && document.visibilityState === 'visible') keepAwake(true); });
  window.addEventListener('beforeunload', (e) => { if (S.running) { e.preventDefault(); e.returnValue = ''; } });

  /* =========================================================
     7. Text building and clean-up
     ========================================================= */
  const RE_AR = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
  const RE_LAT = /[A-Za-z]/g;
  const RE_MATHSYM = /[0-9۰-۹٠-٩=+\-−×÷*/^√∑∫()[\]{}<>≤≥±πθαβ∞%|_]/g;
  const count = (s, re) => (s.match(re) || []).length;
  const ENGLISH_COMMON = T.ENGLISH_COMMON;

  const normalizeUrdu = T.normalizeUrdu;
  async function loadLexicon() {
    if (T.hasLexicon()) return;
    try {
      const [w, p] = await Promise.all(['urdu-words.txt', 'urdu-pairs.txt'].map((f) => fetch(CDN.ocrData + '/' + f).then((r) => (r.ok ? r.text() : ''))));
      if (w) T.setLexicon(w, p);
    } catch (_) { /* without the list the text is simply not corrected */ }
  }
  /* Text layers keep the printed line breaks. Joins a line with the next one
     when it is a long line that does not end a sentence. */
  function joinWrapped(text) {
    const lines = text.split('\n');
    const longest = lines.reduce((m, l) => Math.max(m, l.length), 0);
    const out = [];
    lines.forEach((l) => {
      const prev = out.length ? out[out.length - 1] : null;
      if (prev != null && prev.length > longest * 0.7 && !/[۔؟!.:؛]\s*$/.test(prev)) out[out.length - 1] = prev + ' ' + l;
      else out.push(l);
    });
    return out.join('\n');
  }

  /* Reads the text layer of a PDF page. Returns null if the page has no
     real Urdu/English text (scans, garbage fonts, watermark only).     */
  async function textLayerOf(page) {
    let tc;
    try { tc = await page.getTextContent(); } catch (_) { return null; }
    const items = tc.items.filter((it) => it.str && it.str.trim());
    if (!items.length) return null;
    // group items into lines by their baseline
    const lines = [];
    items.forEach((it) => {
      const y = it.transform[5], h = Math.abs(it.transform[3]) || it.height || 10;
      let line = lines.find((l) => Math.abs(l.y - y) < h * 0.5);
      if (!line) { line = { y, h, items: [] }; lines.push(line); }
      line.items.push(it);
    });
    lines.sort((a, b) => b.y - a.y);
    const text = lines.map(lineFromItems).join('\n');
    const kind = T.textLayerKind(text, DEFAULT_PHRASES.concat(userPhrases()));
    if (!kind) return null;
    // a scanned picture with only a typed header or stamp on it still needs OCR
    if (text.replace(/\s/g, '').length < 350 && await bigPicture(page)) return null;
    return { text, kind };
  }
  /* Does one picture cover a large part of the page? */
  async function bigPicture(page) {
    try {
      const ops = await page.getOperatorList(), O = window.pdfjsLib.OPS, vp = page.getViewport({ scale: 1 });
      let m = [1, 0, 0, 1, 0, 0]; const st = [];
      const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
      for (let i = 0; i < ops.fnArray.length; i++) {
        const f = ops.fnArray[i];
        if (f === O.save) st.push(m); else if (f === O.restore) m = st.pop() || [1, 0, 0, 1, 0, 0];
        else if (f === O.transform) m = mul(m, ops.argsArray[i]);
        else if (f === O.paintImageXObject || f === O.paintJpegXObject || f === O.paintImageMaskXObject || f === O.paintInlineImageXObject) {
          if (Math.abs(m[0] * m[3] - m[1] * m[2]) > 0.35 * vp.width * vp.height) return true;
        }
      }
    } catch (_) { /* unknown: trust the text */ }
    return false;
  }

  /* Builds one line of text from pdf.js text items. Some PDFs (for example
     ones printed from a browser) store every Urdu letter as its own item in
     visual order, so items are sorted by position, spaces are added only at
     real gaps, and English/number runs inside an Urdu line are put back in
     left-to-right order. */
  const HAS_AR = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
  const HAS_LTR = /[A-Za-z0-9]/;
  const MARKS_ONLY = /^[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]+$/;
  function lineFromItems(l) {
    const ar = l.items.reduce((s, it) => s + count(it.str, RE_AR), 0);
    const lat = l.items.reduce((s, it) => s + count(it.str, RE_LAT), 0);
    const rtl = ar >= lat;
    const xs = (it) => it.transform[4];
    l.items.sort((a, b) => (rtl ? xs(b) - xs(a) : xs(a) - xs(b)));
    const toks = [];
    let edge = null;
    l.items.forEach((it) => {
      const left = xs(it), right = left + (it.width || 0);
      const str = it.str.replace(/[\u0000-\u001F]/g, '');
      if (!str) return;                                                     // empty glyphs from some PDF makers
      if (MARKS_ONLY.test(str.trim())) { toks.push({ s: str.trim(), ltr: false, mark: true }); return; } // harakat: no space, no edge change
      if (edge != null) {
        const gap = rtl ? edge - right : left - edge;
        if (gap > l.h * 0.18) toks.push({ s: ' ', ltr: null });
      }
      toks.push({ s: str, ltr: HAS_LTR.test(str) && !HAS_AR.test(str) });
      edge = rtl ? left : right;
    });
    // a diacritic stored before its letter (same x position) goes after that letter
    for (let i = 0; i < toks.length - 1; i++) {
      if (toks[i].mark && !toks[i + 1].mark && toks[i + 1].s.trim()) { const t = toks[i]; toks[i] = toks[i + 1]; toks[i + 1] = t; i++; }
    }
    if (rtl) {
      // reverse each run of left-to-right tokens (spaces inside the run included)
      for (let i = 0; i < toks.length; i++) {
        if (!toks[i].ltr) continue;
        let j = i;
        while (j + 1 < toks.length && (toks[j + 1].ltr || (toks[j + 1].ltr === null && toks[j + 2] && toks[j + 2].ltr))) j++;
        const run = toks.slice(i, j + 1).reverse();
        toks.splice(i, run.length, ...run);
        i = j;
      }
    }
    return toks.map((t) => t.s).join('').replace(/\s+/g, ' ').trim();
  }

  /* Builds clean text from Tesseract's blocks / paragraphs / lines / words:
     reading order (right to left), noise and diagram filtering, math marking. */
  function buildText(data, o) {
    const blocks = (data.blocks || []).filter((b) => b && b.paragraphs && b.paragraphs.length);
    if (!blocks.length) return { text: T.tidySpaces(data.text || ''), regions: [] };
    // Reading order: group blocks into horizontal bands, right-most block first in a band
    blocks.sort((a, b) => a.bbox.y0 - b.bbox.y0);
    const bands = [];
    blocks.forEach((b) => {
      const band = bands.find((bd) => overlapY(bd, b.bbox) > 0.5);
      if (band) { band.items.push(b); band.y0 = Math.min(band.y0, b.bbox.y0); band.y1 = Math.max(band.y1, b.bbox.y1); }
      else bands.push({ y0: b.bbox.y0, y1: b.bbox.y1, items: [b] });
    });
    const ordered = [];
    bands.forEach((bd) => { bd.items.sort((a, b) => b.bbox.x1 - a.bbox.x1); ordered.push(...bd.items); });

    const outParas = [];
    const regions = [];
    let mathRun = null; // consecutive math lines become one region
    const flushMath = () => {
      if (!mathRun) return;
      regions.push(mathRun);
      outParas.push(MATH_MARK);
      mathRun = null;
    };
    ordered.forEach((block) => {
      block.paragraphs.forEach((para) => {
        const kept = [];
        (para.lines || []).forEach((line) => {
          const words = (line.words || []).filter((w) => w.text && w.text.trim());
          let txt = words.length ? orderWords(words) : (line.text || '').trim();
          if (!txt) return;
          const nonSpace = txt.replace(/\s/g, '');
          const ar = count(nonSpace, RE_AR), lat = count(nonSpace, RE_LAT), sym = count(nonSpace, RE_MATHSYM);
          const conf = line.confidence || 0;
          // diagram labels, dots and speckles: very low confidence and hardly any letters
          if (o.skipNoise && conf < 35 && ar < 4 && lat < 4) return;
          if (o.skipNoise && nonSpace.length <= 2 && conf < 60) return;
          // math: many symbols / digits / single letters and a low confidence
          const symRatio = sym / Math.max(1, nonSpace.length);
          const urduPoor = ar < nonSpace.length * 0.3;
          const isMath = o.markMath && nonSpace.length >= 3 && ((symRatio > 0.35 && conf < 75) || (conf < 45 && urduPoor && symRatio > 0.15));
          // garbage from pictures, borders and calligraphy: low confidence, no real words
          if (!isMath && o.skipNoise && conf < 45 && urduPoor && !hasEnglishWord(txt)) return;
          if (isMath) {
            if (kept.length) { outParas.push(kept.join(o.joinLines ? ' ' : '\n')); kept.length = 0; }
            const b = line.bbox;
            if (mathRun) { mathRun.x0 = Math.min(mathRun.x0, b.x0); mathRun.y0 = Math.min(mathRun.y0, b.y0); mathRun.x1 = Math.max(mathRun.x1, b.x1); mathRun.y1 = Math.max(mathRun.y1, b.y1); }
            else mathRun = { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 };
            return;
          }
          flushMath();
          // drop junk words inside a good line: in an Urdu line, Latin "words" the
          // English model guessed with low confidence are almost always misreads
          if (o.skipNoise && words.length > 1) {
            const urduLine = ar >= (ar + lat) * 0.6;
            const good = words.filter((w) => {
              const wa = count(w.text, RE_AR), wl = count(w.text, RE_LAT);
              if (wa) return true;
              if (urduLine && wl && w.confidence < 70) return false;
              if (!wl && /^[^0-9۰-۹]+$/.test(w.text) && w.confidence < 50) return false; // stray symbols
              return !(w.confidence < 20);
            });
            if (good.length !== words.length) txt = orderWords(good);
            if (!txt) return;
          }
          kept.push(txt);
        });
        if (kept.length) { flushMath(); outParas.push(kept.join(o.joinLines ? ' ' : '\n')); }
      });
    });
    flushMath();
    return { text: T.tidySpaces(outParas.join('\n')), regions };
  }
  function hasEnglishWord(t) {
    return t.toLowerCase().split(/[^a-z]+/).some((w) => w.length > 1 && ENGLISH_COMMON.has(w));
  }
  function overlapY(band, b) {
    const inter = Math.min(band.y1, b.y1) - Math.max(band.y0, b.y0);
    return inter / Math.max(1, Math.min(band.y1 - band.y0, b.y1 - b.y0));
  }
  /* Tesseract gives words in reading order already; we keep that order and
     only join them, so English and numbers stay where they belong. */
  function orderWords(words) { return words.map((w) => w.text.trim()).join(' '); }

  /* Adds invisible direction marks around English words and numbers in
     Urdu text, so they do not jump around when pasted elsewhere.     */
  function addBidiMarks(s) {
    return s.split('\n').map((line) => {
      if (count(line, RE_AR) === 0) return line;
      return line.replace(/[A-Za-z0-9][A-Za-z0-9.,:;%+\-=/()^ ]*[A-Za-z0-9)%]|[A-Za-z0-9]/g, (m) => '\u2066' + m + '\u2069');
    }).join('\n');
  }

  /* =========================================================
     8. Repeated line (header, footer, watermark) removal
     ========================================================= */
  function lineKey(line) {
    return line.toLowerCase()
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[0-9۰-۹٠-٩]/g, '')
      .replace(/[\s\p{P}\p{S}]/gu, '');
  }
  function userPhrases() {
    return ($('uo-phrases') ? $('uo-phrases').value : '').split('\n').map((s) => s.trim()).filter(Boolean);
  }
  /* Lines that appear on more than ~40% of the finished pages. */
  function recomputeRepeated() {
    const done = Array.from(S.pages.values()).filter((r) => r.status === 'done' && r.raw);
    const set = new Set();
    if (done.length >= 4) {
      const counts = new Map();
      done.forEach((r) => {
        const seen = new Set();
        r.raw.split('\n').forEach((l) => {
          if (l.trim() === MATH_MARK) return;
          const k = lineKey(l);
          if (k.length >= 4 && k.length <= 80 && !seen.has(k)) { seen.add(k); counts.set(k, (counts.get(k) || 0) + 1); }
        });
      });
      const need = Math.max(3, Math.ceil(done.length * 0.4));
      counts.forEach((c, k) => { if (c >= need) set.add(k); });
    }
    S.repeated = set;
  }
  function looksLikeWatermark(line) {
    const lat = count(line, RE_LAT);
    if (lat < 4 || lat < line.replace(/\s/g, '').length * 0.5) return false;
    const words = line.toLowerCase().split(/[^a-z]+/).filter(Boolean);
    return words.filter((w) => WATERMARK_WORDS.indexOf(w) !== -1).length >= 2;
  }
  const RE_PAGE_NO = /^\s*(page|صفحہ|ص)?\s*[\-–(]?\s*[0-9۰-۹٠-٩]{1,4}\s*[\-–)]?\s*$/i;

  /* The text shown and exported for one page. */
  function pageText(rec, o) {
    if (!rec) return '';
    if (rec.edited != null) return rec.edited;
    if (!rec.raw) return '';
    const opts = o || readOptions();
    if (!opts.cleanup) return rec.raw;
    const phrases = DEFAULT_PHRASES.concat(userPhrases());
    const out = [];
    rec.raw.split('\n').forEach((line) => {
      if (line.trim() === MATH_MARK) { out.push(MATH_MARK); return; }
      let l = line;
      phrases.forEach((p) => {
        if (!p) return;
        const re = new RegExp(p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
        l = l.replace(re, ' ');
      });
      l = l.replace(/ {2,}/g, ' ').trim();
      if (!l) return;
      if (RE_PAGE_NO.test(l)) return;
      if (looksLikeWatermark(l)) return;
      if (S.repeated.has(lineKey(l))) return;
      out.push(l);
    });
    return out.join('\n');
  }
  function removedLinesCount() {
    let n = 0;
    S.pages.forEach((r) => {
      if (r.status !== 'done' || !r.raw || r.edited != null) return;
      const before = r.raw.split('\n').filter((l) => l.trim()).length;
      const after = pageText(r).split('\n').filter((l) => l.trim()).length;
      n += Math.max(0, before - after);
    });
    return n;
  }

  /* =========================================================
     9. Results view, progress, search and replace
     ========================================================= */
  function setStatus(text) { $('uo-status').textContent = text; }

  function setRunningUI(on) {
    $('uo-start').hidden = on;
    $('uo-pause').hidden = !on; $('uo-pause').textContent = 'Pause';
    $('uo-cancel').hidden = !on;
    $('uo-settings').disabled = on;
    $('uo-dropzone').classList.toggle('is-disabled', on);
    $('uo-progress').hidden = false;
    $('uo-partial').hidden = !on;
  }

  function renderProgress() {
    const total = S.selected.length || 0;
    if (!total) return;
    const done = S.selected.filter((n) => S.pages.get(n) && (S.pages.get(n).status === 'done' || S.pages.get(n).status === 'error')).length;
    let partial = 0; S.partial.forEach((v) => { partial += v; });
    const pct = Math.min(100, Math.round(((done + partial) / total) * 100));
    const bar = $('uo-bar');
    bar.style.width = pct + '%';
    $('uo-progress-bar').setAttribute('aria-valuenow', String(pct));
    if (!S.running) { $('uo-meta').textContent = ''; return; }
    const active = S.selected.filter((n) => S.pages.get(n) && S.pages.get(n).status === 'processing');
    const elapsed = (Date.now() - S.started - S.pausedMs - (S.paused ? Date.now() - S.pausedAt : 0)) / 1000;
    const ppm = S.doneThisRun && elapsed > 1 ? S.doneThisRun / (elapsed / 60) : 0;
    const remaining = total - done;
    const eta = ppm ? (remaining / ppm) * 60 : NaN;
    if (!S.paused) setStatus('Page ' + (active.length ? active.join(', ') : Math.min(total, done + 1)) + ' of ' + S.total + ' · ' + pct + '% done' + (S.workers.length > 1 ? ' · ' + S.workers.length + ' workers' : ''));
    $('uo-meta').textContent = (ppm ? ppm.toFixed(1) + ' pages/min · ' : '') + 'about ' + fmtTime(eta) + ' left';
  }
  setInterval(() => { if (S.running && !S.paused) renderProgress(); }, 2000);

  /* Status grid: one small square per selected page. */
  function buildGrid() {
    const grid = $('uo-grid');
    grid.innerHTML = '';
    const frag = document.createDocumentFragment();
    S.selected.forEach((n) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'uo-cell'; b.id = 'uo-cell-' + n; b.textContent = n;
      const st = S.pages.get(n) ? stateOf(S.pages.get(n)) : 'queued';
      b.dataset.state = st;
      b.setAttribute('aria-label', 'Page ' + n + ': ' + stateLabel(st));
      b.addEventListener('click', () => showPage(n, true));
      frag.appendChild(b);
    });
    grid.appendChild(frag);
    $('uo-grid-wrap').hidden = false;
  }
  function stateOf(rec) {
    if (!rec) return 'queued';
    if (rec.status === 'error') return 'error';
    if (rec.status !== 'done') return rec.status;
    if (rec.source === 'text') return 'text';
    if (rec.source === 'blank') return 'blank';
    return rec.conf != null && rec.conf < LOW_CONF ? 'low' : 'done';
  }
  function stateLabel(st) {
    return { queued: 'waiting', processing: 'reading now', done: 'done', low: 'done, low confidence', text: 'text layer used', blank: 'blank page', error: 'could not be read' }[st] || st;
  }
  function setPageState(n, st) {
    const rec = S.pages.get(n);
    if (rec && (st === 'processing' || st === 'queued') && rec.status !== 'done') rec.status = st;
    if (!rec && st === 'processing') S.pages.set(n, { n, status: 'processing' });
    const cell = $('uo-cell-' + n);
    if (cell) { cell.dataset.state = st; cell.setAttribute('aria-label', 'Page ' + n + ': ' + stateLabel(st)); }
  }

  function donePages() {
    return Array.from(S.pages.values()).filter((r) => r.status === 'done').sort((a, b) => a.n - b.n);
  }

  function showResults() {
    loadUrduFont();
    $('uo-results').hidden = false;
  }

  /* Page viewer: original image on the left, editable text on the right. */
  let previewToken = 0, previewUrl = null;
  async function showPage(n, focus) {
    const pages = donePages();
    if (!pages.length) return;
    if (!S.pages.get(n) || S.pages.get(n).status !== 'done') n = pages[0].n;
    S.current = n;
    const rec = S.pages.get(n);
    $('uo-page-no').textContent = 'Page ' + n;
    $('uo-page-src').textContent = rec.source === 'text' ? 'Text layer' : rec.source === 'blank' ? 'Blank page' : 'OCR · ' + rec.conf + '% confidence';
    // say what language the page is in, and warn if another one was chosen
    const looks = { urd: 'Urdu', ara: 'Arabic', mixed: 'Urdu + Arabic', eng: 'English' }[rec.looks];
    if (looks && rec.raw) $('uo-page-src').textContent += ' · ' + (rec.looks !== 'eng' && Math.min(rec.ur, rec.ar) > 0.1 * (rec.ur + rec.ar) ? 'Urdu + Arabic' : looks);
    const wrong = rec.source !== 'blank' && ((rec.lang === 'urd' && rec.looks === 'ara') || (rec.lang === 'ara' && rec.looks === 'urd'));
    $('uo-langnote').hidden = !wrong;
    if (wrong) $('uo-langnote').textContent = 'This page looks like ' + looks + ', but ' + LANG_NAME[rec.lang] + ' was chosen. Set Language to ' + looks + ' or Urdu + Arabic and press Start again.';
    $('uo-page-src').dataset.src = rec.source;
    $('uo-lowconf').hidden = !(rec.source === 'ocr' && rec.conf < LOW_CONF);
    const ta = $('uo-page-text');
    ta.lang = rec.looks === 'ara' ? 'ar' : rec.looks === 'eng' || rec.lang === 'eng' ? 'en' : 'ur';
    ta.dir = ta.lang === 'en' ? 'ltr' : 'rtl';
    ta.classList.toggle('uo-naskh', !!rec.marked);      // اعراب are clearer in Naskh
    ta.value = pageText(rec);
    $('uo-reviewed').checked = !!rec.reviewed;
    const idx = pages.findIndex((r) => r.n === n);
    $('uo-prev').disabled = idx <= 0;
    $('uo-next').disabled = idx >= pages.length - 1;
    const sel = $('uo-page-select');
    if (sel.options.length !== pages.length) {
      sel.innerHTML = pages.map((r) => '<option value="' + r.n + '">Page ' + r.n + (r.reviewed ? ' ✓' : '') + '</option>').join('');
    }
    sel.value = String(n);
    document.querySelectorAll('.uo-cell.is-current').forEach((c) => c.classList.remove('is-current'));
    const cell = $('uo-cell-' + n); if (cell) cell.classList.add('is-current');
    if (focus) { $('uo-viewer').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    // preview image (only while the original file is open)
    const token = ++previewToken;
    const box = $('uo-preview');
    if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
    box.innerHTML = '';
    if (S.kind === 'pdf' && S.pdf) {
      try {
        const page = await S.pdf.getPage(n);
        if (token !== previewToken) return;
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(2, 900 / base.width);
        const vp = page.getViewport({ scale });
        const c = makeCanvas(Math.floor(vp.width), Math.floor(vp.height));
        c.className = 'uo-preview-img';
        c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Original page ' + n);
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        if (token === previewToken) {
          box.appendChild(pageLayer(c, rec, c.width, c.height));
          if (!rec.words && rec.source === 'text') await ownTextLayer(box.firstChild, page, base, token);
        }
      } catch (_) { /* preview is optional */ }
    } else if (S.kind === 'images' && S.images[n - 1]) {
      previewUrl = URL.createObjectURL(S.images[n - 1]);
      const im = new Image(); im.className = 'uo-preview-img'; im.alt = 'Original image ' + n; im.src = previewUrl;
      box.appendChild(pageLayer(im, rec));
    } else {
      box.innerHTML = '<p class="uo-noprev">Choose the same file again to see the original page here.</p>';
    }
  }
  /* The page picture with its words lying over it, invisible but selectable, so text can be
     copied straight from the page. One block per line; words keep their own widths. */
  let measure = null;
  function pageLayer(pic, rec) {
    const wrap = document.createElement('div'); wrap.className = 'uo-page'; wrap.appendChild(pic);
    const W = rec.words;
    if (!W || !W.list.length) return wrap;
    const layer = document.createElement('div'); layer.className = 'uo-layer';
    layer.style.width = W.w + 'px'; layer.style.height = W.h + 'px';
    const turn = document.createElement('div'); turn.className = 'uo-turn';
    if (W.skew) turn.style.transform = 'rotate(' + (-W.skew) + 'deg)';
    layer.appendChild(turn);
    if (!measure) measure = document.createElement('canvas').getContext('2d');
    linesOf(correctedWords(rec)).forEach((list) => {
      const rtl = lineIsRtl(list);
      const x0 = Math.min(...list.map((w) => w[1])), x1 = Math.max(...list.map((w) => w[3])), y0 = Math.min(...list.map((w) => w[2])), y1 = Math.max(...list.map((w) => w[4]));
      const el = document.createElement('div'); el.className = 'uo-line'; el.dir = rtl ? 'rtl' : 'ltr'; el.lang = rtl ? 'ar' : 'en';
      el.style.cssText = 'left:' + x0 + 'px;top:' + y0 + 'px;width:' + (x1 - x0 + 2) + 'px;height:' + (y1 - y0) + 'px;line-height:' + (y1 - y0) + 'px';
      const size = (y1 - y0) * 0.6;
      measure.font = '100px "OCR Naskh", serif';
      list.forEach((w, i) => {
        const next = list[i + 1];
        const width = next ? Math.max(4, rtl ? w[3] - next[3] : next[1] - w[1]) : w[3] - w[1];
        const sp = document.createElement('span'); sp.textContent = w[0] + (next ? ' ' : '');
        const m = measure.measureText(w[0] + ' ').width / 100;
        sp.style.width = width + 'px'; sp.style.fontSize = Math.max(4, Math.min(size, width / Math.max(0.1, m))).toFixed(1) + 'px';
        el.appendChild(sp);
      });
      turn.appendChild(el);
    });
    layer.addEventListener('copy', copyLines);
    wrap.appendChild(layer);
    const fit = () => { const b = wrap.clientWidth; if (b) layer.style.transform = 'scale(' + b / W.w + ')'; };
    if (window.ResizeObserver) new ResizeObserver(fit).observe(wrap); else setTimeout(fit, 50);
    return wrap;
  }
  /* Copying from the page picture: each printed line stays a line. */
  function copyLines(e) {
    const g = window.getSelection();
    if (!g || !g.rangeCount || !e.clipboardData) return;
    const range = g.getRangeAt(0), out = [];
    e.currentTarget.querySelectorAll('.uo-line').forEach((line) => {
      if (!range.intersectsNode(line)) return;
      const r = document.createRange(); r.selectNodeContents(line);
      if (line.contains(range.startContainer)) r.setStart(range.startContainer, range.startOffset);
      if (line.contains(range.endContainer)) r.setEnd(range.endContainer, range.endOffset);
      const t = r.toString().trim(); if (t) out.push(t);
    });
    if (!out.length) return;
    e.clipboardData.setData('text/plain', out.join('\n')); e.preventDefault();
    track('copy_from_page');
  }
  /* Pages that already hold real text: the PDF's own text goes over the picture. */
  async function ownTextLayer(wrap, page, base, token) {
    const lib = window.pdfjsLib;
    if (!lib || !lib.renderTextLayer) return;
    try {
      const tc = await page.getTextContent();
      if (token !== previewToken) return;
      const layer = document.createElement('div'); layer.className = 'uo-layer uo-own';
      layer.style.width = base.width + 'px'; layer.style.height = base.height + 'px'; layer.style.setProperty('--scale-factor', '1');
      wrap.appendChild(layer);
      await lib.renderTextLayer({ textContentSource: tc, container: layer, viewport: base, textDivs: [] }).promise;
      const fit = () => { const b = wrap.clientWidth; if (b) layer.style.transform = 'scale(' + b / base.width + ')'; };
      if (window.ResizeObserver) new ResizeObserver(fit).observe(wrap); else fit();
    } catch (_) { /* the text box still has the text */ }
  }
  function linesOf(list) {
    const out = []; let no = null;
    list.forEach((w) => { if (!out.length || w[5] !== no) { out.push([]); no = w[5]; } out[out.length - 1].push(w); });
    return out;
  }
  function lineIsRtl(list) { return list.some((w) => count(w[0], RE_AR) > 0); }

  /* Corrections typed in the text box also go into the page copy: a changed word takes the
     place of the old one. Words that were added or removed as whole lines are left alone. */
  function correctedWords(rec) {
    const list = rec.words.list;
    if (rec.edited == null || rec.edited === rec.raw) return list;
    const plain = (t) => t.replace(/[\u2066-\u2069\u200E\u200F]/g, '').split(/\s+/).filter(Boolean);
    const a = list.map((w) => w[0]), b = plain(rec.edited), n = a.length, m = b.length;
    if (!m || n * m > 4e6) return list;
    // longest common run of words, then swap the words between two matches when their number is equal
    const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out = list.map((w) => w.slice()); let i = 0, j = 0, pi = 0, pj = 0;
    const swap = () => {
      const c = i - pi, d = j - pj;
      if (!c || !d) return;
      if (c === d) for (let k = 0; k < c; k++) out[pi + k][0] = b[pj + k];
      else if (c <= 3 && d <= 4) {                   // a word was split or two were joined
        out[pi][0] = b.slice(pj, j).join(' ');
        for (let k = 1; k < c; k++) { if (out[pi + k][5] === out[pi][5]) { out[pi][1] = Math.min(out[pi][1], out[pi + k][1]); out[pi][3] = Math.max(out[pi][3], out[pi + k][3]); } out[pi + k][0] = ''; }
      }
    };
    while (i < n && j < m) {
      if (a[i] === b[j]) { swap(); i++; j++; pi = i; pj = j; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
    }
    i = n; j = m; swap();
    return out.filter((w) => w[0]);
  }
  function stepPage(d) {
    const pages = donePages(), idx = pages.findIndex((r) => r.n === S.current);
    const next = pages[idx + d]; if (next) showPage(next.n);
  }
  function savePageEdit() {
    const rec = S.pages.get(S.current);
    if (!rec || rec.status !== 'done') return;
    const v = $('uo-page-text').value;
    if (v !== pageText(rec)) { rec.edited = v; DB.putPage(rec); }
  }

  /* Full text: all pages with separators, editable; edits are split back per page. */
  function fullText(o, pages) {
    const list = pages || donePages();
    return list.map((r) => PAGE_SEP(r.n) + '\n' + pageText(r, o)).join('\n\n');
  }
  function saveFullEdit() {
    const v = $('uo-full-text').value;
    const parts = v.split(/^--- Page (\d+) ---$/m);
    for (let i = 1; i < parts.length; i += 2) {
      const n = Number(parts[i]), txt = (parts[i + 1] || '').replace(/^\n+|\n+$/g, '');
      const rec = S.pages.get(n);
      if (rec && rec.status === 'done' && txt !== pageText(rec)) { rec.edited = txt; DB.putPage(rec); }
    }
  }

  function refreshResults() {
    setTextDir();
    if (!donePages().length) return;
    showResults();
    const tab = document.querySelector('.uo-tab[aria-selected="true"]');
    if (tab && tab.dataset.tab === 'full') $('uo-full-text').value = fullText();
    else showPage(S.current);
    updateExportLabels();
    const removed = removedLinesCount();
    S.removedCount = removed;
    $('uo-removed').textContent = removed ? removed + ' repeated header, footer or watermark lines removed.' : '';
  }

  /* The chosen result comes first and in blue. */
  function applyGoal() {
    const same = goal() === 'same' && !S.encrypted;
    $('uo-results').dataset.goal = same ? 'same' : 'text';
    [['uo-dl-pdf', same], ['uo-dl-docx', !same], ['uo-dl-txt', !same]].forEach(([id, on]) => {
      $(id).classList.toggle('btn-primary-calc', on); $(id).classList.toggle('btn-secondary-calc', !on);
    });
  }

  function updateExportLabels() {
    applyGoal();
    const pages = donePages();
    const n = pages.length;
    const lowCount = pages.filter((r) => r.source === 'ocr' && r.conf < LOW_CONF).length;
    const textCount = pages.filter((r) => r.source === 'text').length;
    $('uo-summary').textContent = n + (n === 1 ? ' page' : ' pages') + ' ready' + (textCount ? ' · ' + textCount + ' from text layer' : '') + (lowCount ? ' · ' + lowCount + ' low confidence' : '');
    // contiguous pages done from the start of the selection, for "pages 1-45 so far"
    let last = 0;
    for (const p of S.selected) { const r = S.pages.get(p); if (r && r.status === 'done') last = p; else break; }
    const btn = $('uo-partial');
    if (S.running && n) {
      btn.hidden = false;
      btn.textContent = last ? 'Download pages ' + (S.selected[0]) + '–' + last + ' so far' : 'Download ' + n + ' pages so far';
    }
    const canPdf = (S.kind === 'pdf' ? !!S.file && !S.encrypted : !!(S.images && S.images.length)) && pages.some((r) => r.pdfKey || r.words || r.source === 'text');
    $('uo-dl-pdf').disabled = !canPdf;
    $('uo-dl-pdf').title = canPdf ? '' : S.encrypted ? 'Not possible for a password-protected PDF' : 'Choose the same file again to make this PDF';
  }

  /* Urdu-aware search: ignores harakat and Arabic/Urdu letter variants. */
  function searchKey(s) {
    return normalizeUrdu(String(s)).toLowerCase().replace(/[\u064B-\u065F\u0670\u2066-\u2069\u200C-\u200F]/g, '');
  }
  function runSearch() {
    const q = searchKey($('uo-search').value.trim());
    const out = $('uo-search-results');
    out.innerHTML = '';
    if (q.length < 2) { $('uo-search-count').textContent = ''; return; }
    let hits = 0;
    const frag = document.createDocumentFragment();
    donePages().forEach((r) => {
      const t = pageText(r), k = searchKey(t);
      let i = k.indexOf(q);
      while (i !== -1) {
        hits++;
        if (hits <= 60) {
          const li = document.createElement('li');
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'uo-hit';
          b.innerHTML = '<span class="uo-hit-page">Page ' + r.n + '</span><span class="uo-hit-snip" lang="ur" dir="rtl">' + esc(k.slice(Math.max(0, i - 30), i + q.length + 30)) + '</span>';
          b.addEventListener('click', () => { selectTab('page'); showPage(r.n, true); });
          li.appendChild(b); frag.appendChild(li);
        }
        i = k.indexOf(q, i + q.length);
      }
    });
    out.appendChild(frag);
    $('uo-search-count').textContent = hits ? hits + ' match' + (hits === 1 ? '' : 'es') + (hits > 60 ? ' (first 60 shown)' : '') : 'No matches';
  }
  /* Find and replace across all pages (exact text, one click). */
  function replaceAll() {
    const f = $('uo-find').value, r = $('uo-replace').value;
    if (!f) return;
    let n = 0;
    donePages().forEach((rec) => {
      const t = pageText(rec);
      const parts = t.split(f);
      if (parts.length > 1) { n += parts.length - 1; rec.edited = parts.join(r); DB.putPage(rec); }
    });
    $('uo-replace-note').textContent = n ? 'Replaced ' + n + ' time' + (n === 1 ? '' : 's') + '.' : 'Not found.';
    refreshResults();
  }

  function selectTab(name) {
    document.querySelectorAll('.uo-tab').forEach((t) => {
      const on = t.dataset.tab === name;
      t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
      $(t.getAttribute('aria-controls')).hidden = !on;
    });
    if (name === 'full') { savePageEdit(); $('uo-full-text').value = fullText(); }
    else { saveFullEdit(); showPage(S.current); }
  }

  /* =========================================================
     10. Exports
     ========================================================= */
  function exportPages(list) {
    savePageEdit();
    if (document.querySelector('.uo-tab[data-tab="full"][aria-selected="true"]')) saveFullEdit();
    return list || donePages();
  }
  function txtOf(pages, o) {
    const opts = o || readOptions();
    let t = fullText(opts, pages);
    if (opts.bidiMarks) t = addBidiMarks(t);
    return t;
  }
  function txtBlob(pages) {
    // UTF-8 with BOM so Notepad and Excel open Urdu correctly; Windows line ends
    return new Blob(['\uFEFF' + txtOf(pages).replace(/\r?\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' });
  }

  /* Word file. In Word a right-to-left paragraph needs the "bidirectional" flag and
     NO "right" alignment: Word swaps left and right in such paragraphs, so
     "right" would push Urdu to the left side. */
  const FONT_UR = 'Jameel Noori Nastaleeq', FONT_AR = 'Times New Roman';
  async function docxBlob(pages) {
    const d = await loadDocx();
    const o = readOptions();
    const children = [];
    const isRtl = (t) => count(t, RE_AR) > 0;
    const para = (line) => new d.Paragraph(Object.assign(isRtl(line) ? { bidirectional: true } : {}, { spacing: { after: 120, line: 360 }, children: runsOf(d, line) }));
    for (let pi = 0; pi < pages.length; pi++) {
      const r = pages[pi];
      children.push(new d.Paragraph({
        pageBreakBefore: pi > 0,
        children: [new d.TextRun({ text: 'Page ' + r.n + (r.source === 'text' ? ' (text layer)' : r.source === 'ocr' ? ' (OCR ' + r.conf + '%)' : ''), color: '808080', size: 18 })]
      }));
      let cropIdx = 0;
      const lines = pageText(r, o).split('\n');
      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        if (line.trim() === MATH_MARK && r.crops && r.crops[cropIdx]) {
          const blob = await DB.getBlob(r.crops[cropIdx++]);
          if (blob) {
            const buf = new Uint8Array(await blob.arrayBuffer());
            const dim = await imageSize(blob);
            const w = Math.min(560, dim.w), h = Math.round(dim.h * (w / dim.w));
            children.push(new d.Paragraph({ alignment: d.AlignmentType.CENTER, children: [new d.ImageRun({ type: 'jpg', data: buf, transformation: { width: w, height: h } })] }));
            continue;
          }
        }
        // two or more rows with the same number of cells (3+): a real table
        const n = line.split('\t').length;
        let end = li + 1;
        while (n >= 3 && end < lines.length && lines[end].split('\t').length === n) end++;
        if (n >= 3 && end - li >= 2) {
          const part = lines.slice(li, end), rtl = isRtl(part.join(''));
          children.push(new d.Table({
            visuallyRightToLeft: rtl,
            width: { size: 100, type: d.WidthType.PERCENTAGE },
            rows: part.map((l) => new d.TableRow({ children: l.split('\t').map((c) => new d.TableCell({ width: { size: Math.floor(100 / n), type: d.WidthType.PERCENTAGE }, children: [new d.Paragraph(Object.assign(rtl ? { bidirectional: true } : {}, { children: runsOf(d, c) }))] })) }))
          }));
          children.push(new d.Paragraph({ children: [] }));
          li = end - 1;
          continue;
        }
        children.push(para(line));
      }
    }
    const doc = new d.Document({
      creator: 'Hira Science Academy Urdu PDF OCR',
      title: baseName(S.fileName),
      styles: { default: { document: { run: { font: { ascii: 'Calibri', hAnsi: 'Calibri', cs: FONT_UR }, size: 26, sizeComplexScript: 32 } } } },
      sections: [{ properties: { page: { margin: { top: 1000, bottom: 1000, left: 1000, right: 1000 } } }, children }]
    });
    return d.Packer.toBlob(doc);
  }
  /* Splits a line into Urdu, Arabic (each with its font and language) and
     English/number runs. The text itself stays in normal Unicode order. */
  function runsOf(d, line) {
    const out = [];
    line.split('\t').forEach((cell, ci) => {
      if (ci) out.push(new d.TextRun({ children: [new d.Tab()] }));
      T.segments(cell).forEach((seg) => {
        const parts = seg.text.match(/[A-Za-z0-9][A-Za-z0-9.,:;%+\-=/()^ ]*[A-Za-z0-9)%]|[A-Za-z0-9]|[^A-Za-z0-9]+/g) || [''];
        parts.forEach((p) => {
          if (/[A-Za-z0-9]/.test(p[0])) out.push(new d.TextRun({ text: p, font: 'Calibri', size: 26, sizeComplexScript: 26 }));
          else out.push(new d.TextRun({ text: p, rightToLeft: true, font: { ascii: 'Calibri', hAnsi: 'Calibri', cs: seg.ar ? FONT_AR : FONT_UR }, size: 26, sizeComplexScript: 32, language: { value: 'en-US', bidirectional: seg.ar ? 'ar-SA' : 'ur-PK' } }));
        });
      });
    });
    return out;
  }
  function imageSize(blob) {
    return createImageBitmap(blob).then((b) => { const r = { w: b.width, h: b.height }; if (b.close) b.close(); return r; }).catch(() => ({ w: 400, h: 200 }));
  }

  /* The same pages with copyable text: original page + invisible text over each word. */
  async function pdfBlob(pages) {
    const L = await loadPdfLib();
    const out = await L.PDFDocument.create();
    if (S.kind === 'pdf') {
      const src = await L.PDFDocument.load(new Uint8Array(await S.file.arrayBuffer()), { updateMetadata: false });
      const copied = await out.copyPages(src, pages.map((r) => r.n - 1));
      let hidden = null;
      for (let i = 0; i < pages.length; i++) {
        const r = pages[i];
        if (r.words && S.pdf) {
          if (!hidden) hidden = hiddenFont(L, out);
          // a page with broken hidden text would give that text when copied: use its picture instead
          const flat = await brokenTextPicture(r.n);
          if (flat) { await picturePage(L, out, flat.jpg, flat.w, flat.h, r, hidden); continue; }
        }
        const pg = out.addPage(copied[i]);
        if (r.words && S.pdf) {
          try { await addHiddenText(L, out, pg, r, hidden); } catch (_) { /* this page stays a picture */ }
          continue;
        }
        if (!r.pdfKey || !r.layer) continue;
        if (pg.getRotation().angle % 360 !== 0) continue; // rotated pages: keep the original only
        const bytes = await DB.getBlob(r.pdfKey);
        if (!bytes) continue;
        try {
          const [emb] = await out.embedPdf(bytes);
          const cb = pg.getCropBox();
          const k = r.layer.renderScale * (r.layer.prepScale || 1);
          const w = r.layer.ocrW / k, h = r.layer.ocrH / k;
          const top = (r.layer.cropTopPx || 0) / r.layer.renderScale;
          pg.drawPage(emb, { x: cb.x, y: cb.y + cb.height - top - h, width: w, height: h });
        } catch (_) { /* skip this page's layer */ }
      }
    }
    if (S.kind === 'images') {
      const hidden = hiddenFont(L, out);
      for (const r of pages) {
        if (!S.images[r.n - 1]) continue;
        const c = await drawImageFile(S.images[r.n - 1]);
        const k = 595.28 / Math.min(c.width, c.height);      // short side as wide as A4
        await picturePage(L, out, await jpegOf(c), c.width * k, c.height * k, r, hidden);
      }
    }
    out.setTitle(baseName(S.fileName));
    out.setProducer('Hira Science Academy Urdu PDF OCR');
    return new Blob([await out.save()], { type: 'application/pdf' });
  }

  function jpegOf(c) {
    return new Promise((ok, no) => c.toBlob((b) => (b ? b.arrayBuffer().then((x) => ok(new Uint8Array(x)), no) : no(new Error('memory: canvas'))), 'image/jpeg', 0.92));
  }
  async function picturePage(L, out, jpg, w, h, r, hidden) {
    const im = await out.embedJpg(jpg), pg = out.addPage([w, h]);
    pg.drawImage(im, { x: 0, y: 0, width: w, height: h });
    if (r.words) { const W = r.words; await addHiddenText(L, out, pg, r, hidden, (x, y) => [x * w / W.w, h - y * h / W.h]); }
  }
  /* Picture of a page whose own text layer is broken, or null. A few letters, such as a watermark, do not matter. */
  async function brokenTextPicture(n) {
    const page = await S.pdf.getPage(n), tc = await page.getTextContent().catch(() => null);
    if (!tc || tc.items.reduce((t, i) => t + (i.str || '').replace(/\s/g, '').length, 0) < 200) return null;
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: Math.min(200 / 72, Math.sqrt(MAX_CANVAS_AREA / (base.width * base.height))) });
    const c = makeCanvas(Math.floor(vp.width), Math.floor(vp.height)), ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise; page.cleanup();
    return { jpg: await jpegOf(c), w: base.width, h: base.height };
  }

  /* A tiny font without shapes (from Tesseract's PDF writer, Apache 2.0). Its codes are
     Unicode numbers, so copied and searched text is exact. */
  const GLYPHLESS = 'AAEAAAAKAIAAAwAgT1MvMlbeyJQAAAEoAAAAYGNtYXAACgA0AAABkAAAAB5nbHlmFSJBJAAAAbgAAAAYaGVhZAt48WUAAACsAAAANmhoZWEMAgQCAAAA5AAAACRobXR4BAAAAAAAAYgAAAAIbG9jYQAMAAAAAAGwAAAABm1heHAABAAFAAABCAAAACBuYW1l8usW2gAAAdAAAABLcG9zdAABAAEAAAIcAAAAIAABAAAAAQAAsJRxEF8PPPUEBwgAAAAAAM+a/G4AAAAA1MOn8gAAAAAEAAgAAAAAEAACAAAAAAAAAAEAAAgA//8AAAQAAAAAAAQAAAEAAAAAAAAAAAAAAAAAAAACAAEAAAACAAQAAQAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAwAAAZAABQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAUAAQABAAAAAAAAAAAAAAAAAAAAAAAAAAAAR09PRwBAAAAAAAAB//8AAAABAAGAAAAAAAAAAAAAAAAAAAABAAAAAAAABAAAAAAAAAIAAQAAAAAAFAADAAAAAAAUAAYACgAAAAAAAAAAAAAAAAAMAAAAAQAAAAAEAAgAAAMAADEhESEEAPwACAAAAAADACoAAAADAAAABQAWAAAAAQAAAAAABQALABYAAwABBAkABQAWAAAAVgBlAHIAcwBpAG8AbgAgADEALgAwVmVyc2lvbiAxLjAAAAEAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAA=';
  function hiddenFont(L, doc) {
    const c = doc.context, N = L.PDFName.of, bytes = Uint8Array.from(atob(GLYPHLESS), (x) => x.charCodeAt(0));
    const file = c.register(c.flateStream(bytes, { Length1: bytes.length }));
    const cmap = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identify-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n1 beginbfrange\n<0000> <FFFF> <0000>\nendbfrange\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n';
    const gid = new Uint8Array(131072); for (let i = 1; i < gid.length; i += 2) gid[i] = 1;
    const desc = c.register(c.obj({ Type: 'FontDescriptor', FontName: 'GlyphLessFont', Ascent: 1000, CapHeight: 1000, Descent: -1, Flags: 5, FontBBox: [0, 0, 500, 1000], ItalicAngle: 0, StemV: 80, FontFile2: file }));
    const cid = c.register(c.obj({ Type: 'Font', Subtype: 'CIDFontType2', BaseFont: 'GlyphLessFont', CIDToGIDMap: c.register(c.flateStream(gid)), CIDSystemInfo: { Registry: L.PDFString.of('Adobe'), Ordering: L.PDFString.of('Identity'), Supplement: 0 }, FontDescriptor: desc, DW: 500 }));
    return c.register(c.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: 'GlyphLessFont', Encoding: 'Identity-H', DescendantFonts: [cid], ToUnicode: c.register(c.flateStream(cmap)) }));
  }
  /* Puts every word, invisible, exactly over its picture. Urdu and Arabic words start
     at their right edge and run to the left, letters in normal order. */
  async function addHiddenText(L, doc, pg, r, font, toPdf) {
    const W = r.words;
    if (!toPdf) {
      const src = await S.pdf.getPage(r.n), base = src.getViewport({ scale: 1 }), vp = src.getViewport({ scale: W.w / base.width });
      toPdf = (x, y) => vp.convertToPdfPoint(x, y);
    }
    const rad = -(W.skew || 0) * Math.PI / 180, cs = Math.cos(rad), sn = Math.sin(rad), cx = W.w / 2, cy = W.h / 2;
    const pt = (x, y) => { const dx = x - cx, dy = y - cy; return toPdf(cs * dx - sn * dy + cx, sn * dx + cs * dy + cy); };
    const f = (v) => (Math.abs(v) < 1e-5 ? '0' : v.toFixed(3));
    const key = pg.node.newFontDictionary ? pg.node.newFontDictionary('HSAOCR', font) : null;
    if (!key) return;
    let s = 'q BT 3 Tr\n';
    const put = (w, x0, y0, x1, y1, rtl) => {
      const y = y1 - (y1 - y0) * 0.25;
      const a = rtl ? pt(x1, y) : pt(x0, y), b = rtl ? pt(x0, y) : pt(x1, y), up = pt(rtl ? x1 : x0, y - (y1 - y0) * 0.7);
      const wd = Math.hypot(b[0] - a[0], b[1] - a[1]), ht = Math.hypot(up[0] - a[0], up[1] - a[1]);
      if (wd < 0.5 || ht < 0.5) return;
      const txt = w + ' ';
      let hex = ''; for (let i = 0; i < txt.length; i++) hex += txt.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase();
      s += [f((b[0] - a[0]) / wd), f((b[1] - a[1]) / wd), f((up[0] - a[0]) / ht), f((up[1] - a[1]) / ht), f(a[0]), f(a[1])].join(' ') + ' Tm ' + key.toString() + ' ' + f(ht) + ' Tf ' + f(100 * wd / (w.length * 0.5 * ht)) + ' Tz <' + hex + '> Tj\n';
    };
    correctedWords(r).forEach(([w, x0, y0, x1, y1]) => put(w, x0, y0, x1, y1, count(w, RE_AR) > 0));
    s += 'ET Q\n';
    const c = doc.context;
    pg.node.normalize();
    pg.node.wrapContentStreams(c.register(c.stream('q\n')), c.register(c.stream('\nQ\n')));
    pg.node.addContentStream(c.register(c.flateStream(s)));
  }

  async function blobFor(format, pages) {
    if (format === 'docx') return docxBlob(pages);
    if (format === 'pdf') return pdfBlob(pages);
    return txtBlob(pages);
  }
  const EXT = { txt: '.txt', docx: '.docx', pdf: '.pdf' };

  async function download(format, pages, suffix) {
    const list = exportPages(pages);
    if (!list.length) return;
    const btnNote = $('uo-export-note');
    btnNote.textContent = 'Preparing your file…';
    try {
      const blob = await blobFor(format, list);
      const name = baseName(S.fileName) + (suffix || (list.length < (S.selected.length || list.length) ? '-pages-' + list[0].n + '-' + list[list.length - 1].n : '')) + (format === 'pdf' ? '-copyable' : '-urdu-ocr') + EXT[format];
      saveBlob(blob, name);
      btnNote.textContent = '';
      track('download_' + format);
    } catch (err) {
      btnNote.textContent = 'Could not make the file: ' + (err && err.message ? err.message : err);
      if (/load/.test(String(err && err.message))) showError('lib');
    }
  }

  /* Split export: one file per N pages, or custom ranges such as chapters, all in one ZIP. */
  async function downloadZip() {
    const list = exportPages();
    if (!list.length) return;
    const format = $('uo-split-format').value;
    const mode = $('uo-split-mode').value;
    let groups = [];
    if (mode === 'ranges') {
      const txt = $('uo-split-ranges').value;
      txt.split(/[,،\n]+/).map((s) => s.trim()).filter(Boolean).forEach((tok) => {
        const m = tok.match(/^(\d+)\s*[-–]\s*(\d+)$/) || tok.match(/^(\d+)$/);
        if (!m) return;
        const a = Number(m[1]), b = Number(m[2] || m[1]);
        const g = list.filter((r) => r.n >= a && r.n <= b);
        if (g.length) groups.push({ label: a + '-' + b, pages: g });
      });
    } else {
      const size = Math.max(1, Math.round(Number($('uo-split-size').value) || 25));
      for (let i = 0; i < list.length; i += size) {
        const g = list.slice(i, i + size);
        groups.push({ label: g[0].n + '-' + g[g.length - 1].n, pages: g });
      }
    }
    if (!groups.length) { $('uo-export-note').textContent = 'Enter ranges such as 1-20, 21-45.'; return; }
    const note = $('uo-export-note');
    try {
      const Z = await loadZip();
      const zip = new Z();
      for (let i = 0; i < groups.length; i++) {
        note.textContent = 'Making part ' + (i + 1) + ' of ' + groups.length + '…';
        await tick();
        zip.file(baseName(S.fileName) + '-pages-' + groups[i].label + EXT[format], await blobFor(format, groups[i].pages));
      }
      note.textContent = 'Zipping…';
      const blob = await zip.generateAsync({ type: 'blob', compression: format === 'txt' ? 'DEFLATE' : 'STORE' });
      saveBlob(blob, baseName(S.fileName) + '-urdu-ocr-' + format + '-parts.zip');
      note.textContent = '';
      track('download_zip');
    } catch (err) {
      note.textContent = 'Could not make the ZIP: ' + (err && err.message ? err.message : err);
    }
  }

  async function copyText(text, btn) {
    try { await navigator.clipboard.writeText(text); }
    catch (_) {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (__) { /* ignore */ }
      ta.remove();
    }
    const old = btn.textContent; btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = old; }, 1500);
    track('copy');
  }

  /* =========================================================
     Reset / start over
     ========================================================= */
  async function resetAll(deleteSaved) {
    if (S.running) { S.cancelled = true; await stopWorkers(); }
    if (deleteSaved && S.fileKey) await DB.removeJob(S.fileKey);
    if (S.pdf) { try { S.pdf.destroy(); } catch (_) { /* ignore */ } }
    if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
    Object.assign(S, { fileKey: null, fileName: '', kind: null, file: null, images: [], pdf: null, pdfPassword: null, encrypted: false, total: 0, selected: [], running: false, paused: false, cancelled: false, lowMemory: false, dpiFactor: 1 });
    S.pages = new Map(); S.repeated = new Set();
    ['uo-file', 'uo-pw', 'uo-resume', 'uo-results', 'uo-grid-wrap', 'uo-progress', 'uo-chunks'].forEach((id) => { $(id).hidden = true; });
    $('uo-settings').disabled = true; $('uo-start').disabled = true;
    $('uo-grid').innerHTML = ''; $('uo-preview').innerHTML = ''; $('uo-page-text').value = ''; $('uo-full-text').value = '';
    $('uo-page-select').innerHTML = '';
    setStatus(''); $('uo-meta').textContent = ''; $('uo-removed').textContent = '';
    $('uo-input').value = '';
    clearError();
  }

  /* On page load: show the most recent saved conversion, if any. */
  async function offerLastJob() {
    const jobs = (await DB.allJobs()) || [];
    if (!jobs.length) return;
    jobs.sort((a, b) => (b.updated || 0) - (a.updated || 0));
    const job = jobs[0];
    const recs = (await DB.pagesOf(job.fileKey)) || [];
    const done = recs.filter((r) => r.status === 'done').length;
    if (!done) return;
    $('uo-resume-text').textContent = 'Saved conversion found: “' + job.fileName + '”, ' + done + ' of ' + job.total + ' pages. Open the saved text, or choose the same file again to continue.';
    $('uo-resume').hidden = false;
    $('uo-resume').dataset.mode = 'saved';
    $('uo-resume').dataset.key = job.fileKey;
  }

  /* =========================================================
     11. Wiring
     ========================================================= */
  function init() {
    const dz = $('uo-dropzone'), input = $('uo-input');
    if (!dz) return;
    const cam = $('uo-camera');
    $('uo-pick').addEventListener('click', () => { if (!S.running) input.click(); });
    $('uo-snap').addEventListener('click', () => { if (!S.running) cam.click(); });
    cam.addEventListener('change', () => { handleFiles(cam.files, true); cam.value = ''; });
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-drag'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('is-drag'); }));
    dz.addEventListener('drop', (e) => handleFiles(e.dataTransfer && e.dataTransfer.files));
    input.addEventListener('change', () => handleFiles(input.files));

    $('uo-pw-btn').addEventListener('click', () => openPdf($('uo-pw-input').value));
    $('uo-pw-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); openPdf($('uo-pw-input').value); } });

    $('uo-start').addEventListener('click', startJob);
    $('uo-pause').addEventListener('click', togglePause);
    $('uo-cancel').addEventListener('click', cancelJob);

    $('uo-resume-yes').addEventListener('click', async () => {
      const box = $('uo-resume');
      box.hidden = true;
      if (box.dataset.mode === 'saved') {
        await restoreSaved(box.dataset.key);
        S.selected = Array.from(S.pages.keys()).sort((a, b) => a - b);
        buildGrid(); refreshResults();
        setStatus('Saved text opened. Choose the same file again to see page images or to continue.');
      } else {
        await restoreSaved(S.fileKey);
        const pages = selectedPages() || [];
        S.selected = pages; buildGrid(); refreshResults();
        startJob();
      }
    });
    $('uo-resume-no').addEventListener('click', async () => {
      const box = $('uo-resume');
      box.hidden = true;
      const key = box.dataset.mode === 'saved' ? box.dataset.key : S.fileKey;
      if (key) await DB.removeJob(key);
    });

    // keep the user's own "remove these phrases" list
    const ph = $('uo-phrases');
    try { ph.value = localStorage.getItem('hsa-urdu-ocr-phrases') || ''; } catch (_) { /* ignore */ }
    ph.addEventListener('input', () => { try { localStorage.setItem('hsa-urdu-ocr-phrases', ph.value); } catch (_) { /* ignore */ } });
    ph.addEventListener('change', refreshResults);
    $('uo-cleanup').addEventListener('change', refreshResults);
    $('uo-keepimg').addEventListener('change', () => { if ($('uo-keepimg').checked) $('uo-math').checked = true; });

    // results
    $('uo-prev').addEventListener('click', () => { savePageEdit(); stepPage(-1); });
    $('uo-next').addEventListener('click', () => { savePageEdit(); stepPage(1); });
    $('uo-page-select').addEventListener('change', (e) => { savePageEdit(); showPage(Number(e.target.value)); });
    $('uo-page-text').addEventListener('change', savePageEdit);
    $('uo-page-text').addEventListener('blur', savePageEdit);
    $('uo-reviewed').addEventListener('change', (e) => {
      const rec = S.pages.get(S.current); if (!rec) return;
      rec.reviewed = e.target.checked; DB.putPage(rec);
      const opt = $('uo-page-select').querySelector('option[value="' + S.current + '"]');
      if (opt) opt.textContent = 'Page ' + S.current + (rec.reviewed ? ' ✓' : '');
      const cell = $('uo-cell-' + S.current); if (cell) cell.classList.toggle('is-reviewed', rec.reviewed);
    });
    $('uo-full-text').addEventListener('change', saveFullEdit);
    document.querySelectorAll('.uo-tab').forEach((t) => {
      t.addEventListener('click', () => selectTab(t.dataset.tab));
      t.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          const tabs = Array.from(document.querySelectorAll('.uo-tab')), i = tabs.indexOf(t);
          const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
          n.focus(); selectTab(n.dataset.tab);
        }
      });
    });
    $('uo-copy-page').addEventListener('click', (e) => { savePageEdit(); copyText(readOptions().bidiMarks ? addBidiMarks($('uo-page-text').value) : $('uo-page-text').value, e.currentTarget); });
    $('uo-copy-all').addEventListener('click', (e) => copyText(txtOf(exportPages()), e.currentTarget));
    $('uo-dl-txt').addEventListener('click', () => download('txt'));
    ['uo-goal-same', 'uo-goal-text'].forEach((id) => $(id).addEventListener('change', () => { applyGoal(); track('goal_' + goal()); }));
    applyGoal();
    $('uo-dl-docx').addEventListener('click', () => download('docx'));
    $('uo-dl-pdf').addEventListener('click', () => download('pdf'));
    $('uo-partial').addEventListener('click', () => {
      let list = [];
      for (const p of S.selected) { const r = S.pages.get(p); if (r && r.status === 'done') list.push(r); else break; }
      if (!list.length) list = donePages();
      download('txt', list, '-pages-' + list[0].n + '-' + list[list.length - 1].n + '-so-far');
    });
    $('uo-split-mode').addEventListener('change', () => {
      const r = $('uo-split-mode').value === 'ranges';
      $('uo-split-size-wrap').hidden = r; $('uo-split-ranges-wrap').hidden = !r;
    });
    $('uo-zip').addEventListener('click', downloadZip);
    let searchTimer = 0;
    $('uo-search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 250); });
    $('uo-replace-btn').addEventListener('click', () => { savePageEdit(); replaceAll(); });

    // start over: a second press confirms (no pop-up dialogs)
    const clear = $('uo-clear');
    let armed = 0;
    clear.addEventListener('click', async () => {
      if (!armed) {
        armed = setTimeout(() => { armed = 0; clear.textContent = 'Clear and start over'; }, 4000);
        clear.textContent = 'Press again to delete the text';
        return;
      }
      clearTimeout(armed); armed = 0; clear.textContent = 'Clear and start over';
      await resetAll(true);
      dz.focus();
      track('clear');
    });

    if (!workerCount() || IS_PHONE) $('uo-phone-note').hidden = false;
    offerLastJob();
  }

  // exposed for the automated test only (project files urdu-ocr/URDU-OCR-README.md)
  window.UrduOcr = { state: S, pageText, fullText: () => fullText(), normalizeUrdu, buildText, handleFiles, docxBlob: () => docxBlob(donePages()), pdfBlob: () => pdfBlob(donePages()), removedLinesCount };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
