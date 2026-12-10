/* picture-resizer-bise: calculator script moved out of the page (tools redesign, Dec 2026) */
(function () {
    'use strict';
    const { trackEvent } = ToolsCommon;
    const CALC_NAME = 'picture-resizer-bise';
    const MIN_KB = 6;
    const DPI = 300; // board portals ask for 70 x 70 DPI or more; canvas JPEGs carry no DPI of their own
    const minKbEl = document.getElementById('min-kb');
    /* Write the resolution into the JPEG's JFIF header (units = dots per inch). Adds the header if the browser left it out. */
    function setJpegDpi(bytes, dpi) {
      if (bytes[0] !== 0xFF || bytes[1] !== 0xD8) return bytes;
      const isJfif = bytes[2] === 0xFF && bytes[3] === 0xE0 && bytes[6] === 0x4A && bytes[7] === 0x46 && bytes[8] === 0x49 && bytes[9] === 0x46 && bytes[10] === 0;
      if (isJfif) {
        bytes[13] = 1; bytes[14] = dpi >> 8; bytes[15] = dpi & 255; bytes[16] = dpi >> 8; bytes[17] = dpi & 255;
        return bytes;
      }
      const app0 = [0xFF, 0xE0, 0, 16, 0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 1, dpi >> 8, dpi & 255, dpi >> 8, dpi & 255, 0, 0];
      const out = new Uint8Array(bytes.length + app0.length);
      out.set(bytes.subarray(0, 2)); out.set(app0, 2); out.set(bytes.subarray(2), 2 + app0.length);
      return out;
    }
    /* Read the DPI back, to show it and to prove the header is right */
    function readJpegDpi(bytes) {
      if (bytes[2] === 0xFF && bytes[3] === 0xE0 && bytes[13] === 1) return [(bytes[14] << 8) | bytes[15], (bytes[16] << 8) | bytes[17]];
      return null;
    }
    /* Pad the file to a minimum size with JPEG comment segments (FF FE), which every viewer ignores */
    function padJpeg(bytes, minBytes) {
      let need = minBytes - bytes.length;
      if (need <= 0) return bytes;
      const at = (bytes[2] === 0xFF && bytes[3] === 0xE0) ? 4 + ((bytes[4] << 8) | bytes[5]) : 2;
      const segs = [];
      while (need > 0) {
        const payload = Math.max(1, Math.min(65533, need - 4));
        const seg = new Uint8Array(payload + 4);
        seg[0] = 0xFF; seg[1] = 0xFE; seg[2] = (payload + 2) >> 8; seg[3] = (payload + 2) & 255;
        seg.fill(0x20, 4);
        segs.push(seg); need -= seg.length;
      }
      const extra = segs.reduce((n, x) => n + x.length, 0);
      const out = new Uint8Array(bytes.length + extra);
      out.set(bytes.subarray(0, at)); let o = at;
      segs.forEach((x) => { out.set(x, o); o += x.length; });
      out.set(bytes.subarray(at), o);
      return out;
    }
    const fileInput = document.getElementById('file-input');
    const dropzone = document.getElementById('dropzone');
    const dropzoneText = document.getElementById('dropzone-text');
    const fileInfo = document.getElementById('file-info');
    const origNameEl = document.getElementById('orig-name');
    const origDimsEl = document.getElementById('orig-dims');
    const origSizeEl = document.getElementById('orig-size');
    const settingsCard = document.getElementById('settings-card');
    const widthEl = document.getElementById('width');
    const heightEl = document.getElementById('height');
    const qualityEl = document.getElementById('quality');
    const qualityVal = document.getElementById('quality-val');
    const targetKbEl = document.getElementById('target-kb');
    const processBtn = document.getElementById('process-btn');
    const resetBtn = document.getElementById('reset-btn');
    const resultPanel = document.getElementById('result-panel');
    const siteNav = document.querySelector('.site-header');
    const answerLive = document.getElementById('answer-live');
    let originalImage = null, originalFile = null;
    const coarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function revealResult() {
      const box = resultPanel.firstElementChild; if (!box) return;
      const ae = document.activeElement;
      if (coarsePointer && ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) ae.blur();
      const run = (behavior) => {
        const vv = window.visualViewport; const vh = vv ? vv.height : window.innerHeight;
        const stickyH = (siteNav && getComputedStyle(siteNav).position === 'sticky') ? siteNav.offsetHeight : 0;
        const r = box.getBoundingClientRect();
        if (r.top >= stickyH + 8 && r.bottom <= vh - 80) return;
        window.scrollBy({ top: r.top - (stickyH + 12), left: 0, behavior: reduceMotion ? 'auto' : behavior });
      };
      requestAnimationFrame(() => { run('smooth'); if (coarsePointer) setTimeout(() => run('auto'), 350); });
    }
    function announce(text) { if (!answerLive) return; answerLive.textContent = ''; setTimeout(() => { answerLive.textContent = text; }, 60); }
    function formatBytes(bytes) { if (bytes < 1024) return bytes + ' B'; if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'; return (bytes / (1024 * 1024)).toFixed(2) + ' MB'; }
    qualityEl.addEventListener('input', () => { qualityVal.textContent = parseFloat(qualityEl.value).toFixed(2); });
    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        widthEl.value = btn.dataset.w; heightEl.value = btn.dataset.h;
        qualityEl.value = btn.dataset.q; qualityVal.textContent = parseFloat(btn.dataset.q).toFixed(2);
        targetKbEl.value = btn.dataset.target || '';
        if (minKbEl) minKbEl.value = btn.dataset.min || '';
      });
    });
    function loadFile(file) {
      if (!file) return;
      if (!file.type.startsWith('image/')) { alert('Please choose an image file (JPG, PNG, or WEBP).'); return; }
      if (file.size > 20 * 1024 * 1024) { alert('File is too large. Please choose an image under 20 MB.'); return; }
      originalFile = file;
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          originalImage = img;
          origNameEl.textContent = file.name;
          origDimsEl.textContent = `${img.naturalWidth} × ${img.naturalHeight} px`;
          origSizeEl.textContent = formatBytes(file.size);
          fileInfo.style.display = 'block';
          settingsCard.style.display = 'block';
          resultPanel.classList.remove('is-visible'); resultPanel.innerHTML = '';
          if (dropzoneText) dropzoneText.textContent = '✓ Photo loaded. Click to choose a different one.';
          trackEvent(CALC_NAME, 'file_loaded');
        };
        img.onerror = () => alert('Could not load the image. Please try a different file.');
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    }
    fileInput.addEventListener('change', (e) => loadFile(e.target.files[0]));
    ['dragenter','dragover'].forEach(evt => dropzone.addEventListener(evt, (e) => { e.preventDefault(); e.stopPropagation(); dropzone.classList.add('dragover'); }));
    ['dragleave','drop'].forEach(evt => dropzone.addEventListener(evt, (e) => { e.preventDefault(); e.stopPropagation(); dropzone.classList.remove('dragover'); }));
    dropzone.addEventListener('drop', (e) => { loadFile(e.dataTransfer.files[0]); });
    function processImage() {
      if (!originalImage) { alert('Please upload a photo first.'); return; }
      const w = parseInt(widthEl.value, 10), h = parseInt(heightEl.value, 10);
      let quality = parseFloat(qualityEl.value);
      const targetKb = parseFloat(targetKbEl.value);
      if (!w || !h || w < 20 || h < 20) { alert('Please enter valid dimensions (at least 20×20).'); return; }
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(originalImage, 0, 0, w, h);
      function tryEncode(q, callback) {
        canvas.toBlob((blob) => {
          if (!blob) { callback(null); return; }
          const kb = blob.size / 1024;
          if (targetKb && kb > targetKb && kb > MIN_KB && q > 0.15) tryEncode(q - 0.05, callback);
          else callback({ blob, quality: q });
        }, 'image/jpeg', q);
      }
      const minKb = minKbEl ? parseFloat(minKbEl.value) : NaN;
      tryEncode(quality, async (result) => {
        if (!result) { alert('Image processing failed. Please try a different image.'); return; }
        const usedQ = result.quality;
        let bytes = setJpegDpi(new Uint8Array(await result.blob.arrayBuffer()), DPI);
        const rawKB = bytes.length / 1024;
        let padded = false;
        if (minKb > 0 && rawKB < minKb && !(targetKb && minKb > targetKb)) { bytes = padJpeg(bytes, Math.ceil(minKb * 1024) + 64); padded = true; }
        const dpi = readJpegDpi(bytes);
        const blob = new Blob([bytes], { type: 'image/jpeg' });
        const sizeKB = blob.size / 1024;
        const url = URL.createObjectURL(blob);
        const baseName = (originalFile.name || 'photo').replace(/\.[^.]+$/, '');
        const outName = `${baseName}_bise_${w}x${h}.jpg`;
        const atFloor = sizeKB <= MIN_KB + 0.05;
        const meetsTarget = !targetKb || sizeKB <= targetKb;
        let sizeClass = 'good', sizeNote = '';
        if (padded) { sizeNote = ` (raised from ${rawKB.toFixed(1)} KB to meet the ${minKb} KB minimum)`; }
        else if (!meetsTarget && atFloor) { sizeClass = 'warn'; sizeNote = ` — hit the ${MIN_KB} KB floor (photo kept legible)`; }
        else if (!meetsTarget) { sizeClass = 'bad'; sizeNote = ` (target ≤ ${targetKb} KB not met)`; }
        else if (targetKb) { sizeNote = ` (target ≤ ${targetKb} KB)`; }
        resultPanel.innerHTML = `
          <div class="preview-box">
            <div class="result-label">Resized Photo Ready</div>
            <div style="display:flex; flex-wrap:wrap; gap:1.5rem; align-items:flex-start; margin-top:1rem;">
              <div style="flex:1 1 200px; min-width:180px;"><img src="${url}" alt="Resized preview" class="preview-img" style="max-width:${Math.min(w, 260)}px;" /></div>
              <div style="flex:1 1 260px;">
                <div class="info-row"><span class="info-label">Output dimensions</span><span class="info-value">${w} × ${h} px</span></div>
                <div class="info-row"><span class="info-label">Output format</span><span class="info-value">JPG</span></div>
                <div class="info-row"><span class="info-label">File size</span><span class="info-value ${sizeClass}">${sizeKB.toFixed(2)} KB${sizeNote}</span></div>
                <div class="info-row"><span class="info-label">Resolution</span><span class="info-value good">${dpi ? dpi[0] + ' × ' + dpi[1] + ' DPI' : 'not set'}</span></div>
                <div class="info-row"><span class="info-label">JPEG quality used</span><span class="info-value">${usedQ.toFixed(2)}</span></div>
                <div class="info-row"><span class="info-label">Output filename</span><span class="info-value" style="font-size:0.8rem; word-break:break-all;">${outName}</span></div>
                <a href="${url}" download="${outName}" class="btn-calc btn-primary-calc mt-4 inline-flex w-full" id="download-btn" style="text-decoration:none;">⬇ Download Resized JPG</a>
              </div>
            </div>
          </div>`;
        resultPanel.classList.add('is-visible');
        trackEvent(CALC_NAME, 'process_success');
        announce(`Result: Photo resized to ${w} by ${h} pixels, ${sizeKB.toFixed(2)} kilobytes`);
        revealResult();
      });
    }
    processBtn.addEventListener('click', processImage);
    resetBtn.addEventListener('click', () => {
      originalImage = null; originalFile = null; fileInput.value = '';
      fileInfo.style.display = 'none'; settingsCard.style.display = 'none';
      resultPanel.classList.remove('is-visible'); resultPanel.innerHTML = '';
      widthEl.value = 130; heightEl.value = 130;
      qualityEl.value = 0.95; qualityVal.textContent = '0.95';
      targetKbEl.value = 20; if (minKbEl) minKbEl.value = 12;
      document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('is-active'));
      document.querySelector('.preset-btn[data-target="20"]').classList.add('is-active');
      if (dropzoneText) dropzoneText.textContent = 'Click to choose a photo, or drag and drop';
      if (answerLive) answerLive.textContent = '';
      trackEvent(CALC_NAME, 'reset');
    });
    const btn = (document.getElementById('mobile-menu-button') || document.createElement('div'));
    const menu = (document.getElementById('mobile-menu') || document.createElement('div'));
    const io = (document.getElementById('menu-icon-open') || document.createElement('div'));
    const ic = (document.getElementById('menu-icon-close') || document.createElement('div'));
    if (btn) btn.addEventListener('click', () => { menu.classList.toggle('hidden'); if (io) io.classList.toggle('hidden'); if (ic) ic.classList.toggle('hidden'); });
    const btt = (document.getElementById('backToTop') || document.createElement('div'));
    window.addEventListener('scroll', () => { if (window.pageYOffset > 400) btt.classList.add('show'); else btt.classList.remove('show'); });
    btt.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  })();
