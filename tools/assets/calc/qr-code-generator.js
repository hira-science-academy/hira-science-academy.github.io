'use strict';
/* QR Code Generator. Needs fin-kit.js and qr-encode.js (our own encoder). Nothing is uploaded. */
(function () {
  let last = null;
  const esc = (s) => String(s).replace(/([\;,:"])/g, '\\$1');
  function payload(K) {
    const t = K.val('type'), c = K.val('content').trim(), x = K.val('extra').trim();
    if (t === 'wifi') {
      const ssid = K.val('ssid').trim(); if (!ssid) { K.fail('ssid', 'Enter the Wi-Fi network name.'); return null; }
      const sec = K.val('wsec');
      return 'WIFI:T:' + sec + ';S:' + esc(ssid) + ';' + (sec !== 'nopass' ? 'P:' + esc(K.val('wpass')) + ';' : '') + (K.checked('whidden') ? 'H:true;' : '') + ';';
    }
    if (!c) { K.fail('content', 'Enter the ' + ({ url: 'link', text: 'text', email: 'email address', tel: 'phone number', sms: 'phone number' })[t] + '.'); return null; }
    if (t === 'url') return /^[a-z][a-z0-9+.-]*:/i.test(c) ? c : 'https://' + c;
    if (t === 'email') return 'mailto:' + c + (x ? '?subject=' + encodeURIComponent(x) : '');
    if (t === 'tel') return 'tel:' + c.replace(/[^\d+]/g, '');
    if (t === 'sms') return 'SMSTO:' + c.replace(/[^\d+]/g, '') + ':' + x;
    return c;
  }
  const hex = (v, d) => /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim() : d;
  function svg(q, fg, bg) {
    const n = q.size + 8; let p = '';
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.get(x, y)) p += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="' + bg + '"/><path fill="' + fg + '" d="' + p + '"/></svg>';
  }
  function canvas(q, px, fg, bg) {
    const n = q.size + 8, scale = Math.max(1, Math.floor(px / n)), cv = document.createElement('canvas');
    cv.width = cv.height = n * scale; const ctx = cv.getContext('2d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, cv.width, cv.height); ctx.fillStyle = fg;
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.get(x, y)) ctx.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale);
    return cv;
  }
  function lum(h) { const v = [1, 3, 5].map((i) => { const c = parseInt(h.substr(i, 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }
  FinKit.tool('qr_code_generator', function (K) {
    const data = payload(K); if (!K.ok || data === null) return;
    const bytes = Array.from(new TextEncoder().encode(data)), ecl = K.val('ecl');
    if (bytes.length > QREncode.capacity(ecl)) { K.fail('content', 'Too long for a QR code at this error correction level (' + bytes.length + ' bytes; the limit is ' + QREncode.capacity(ecl) + '). Shorten it or choose Low.'); return; }
    const q = QREncode.make(bytes, ecl), fg = hex(K.val('fg'), '#000000'), bg = hex(K.val('bg'), '#ffffff'), px = Number(K.val('px'));
    const cv = canvas(q, px, fg, bg), l1 = lum(fg), l2 = lum(bg), contrast = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    last = { q: q, fg: fg, bg: bg, px: px, cv: cv };
    K.publish(
      '<div class="qr-out"><img src="' + cv.toDataURL('image/png') + '" alt="QR code for: ' + K.esc(data.slice(0, 120)) + '" width="280" height="280">' +
      '<div class="tu-actions"><button type="button" class="tu-btn tu-btn--primary" data-dl="png">Download PNG</button><button type="button" class="tu-btn tu-btn--ghost" data-dl="svg">Download SVG</button></div></div>' +
      (contrast < 4 || l1 > l2 ? K.banner(l1 > l2 ? 'The code is lighter than its background. Many scanners cannot read inverted codes; use a dark colour on a light background.' : 'Low contrast between the colours may make the code hard to scan.', 'warn') : '') +
      K.summary([['Version', q.version + ' (' + q.size + '×' + q.size + ' modules)'], ['Error correction', ecl], ['Data', bytes.length + ' bytes'], ['PNG size', cv.width + ' px']]) +
      K.details('What is inside the code', '<p style="word-break:break-all">' + K.esc(data) + '</p>') +
      K.context(['Scan it with your phone camera to test before printing. Static code: it never expires.']),
      'QR code ready.');
  }, {
    live: true,
    visible: function (K) { const t = K.val('type'), w = t === 'wifi'; return { content: !w, extra: t === 'email' || t === 'sms', ssid: w, wpass: w && K.val('wsec') !== 'nopass', wsec: w, whidden: w }; },
    init: function (K) {
      K.$('type').addEventListener('change', function () {
        const ph = { url: 'https://example.com', text: 'Your message', email: 'name@example.com', tel: '+44 20 7946 0000', sms: '+1 555 0100' }[this.value];
        if (ph) K.$('content').placeholder = ph;
        K.run();
      });
      ['ecl', 'px', 'wsec', 'whidden'].forEach((id) => K.$(id).addEventListener('change', () => K.run()));
      K.$('result-panel').addEventListener('click', function (e) {
        const b = e.target.closest('[data-dl]'); if (!b || !last) return;
        const a = document.createElement('a');
        if (b.getAttribute('data-dl') === 'png') { a.href = last.cv.toDataURL('image/png'); a.download = 'qr-code.png'; }
        else { a.href = URL.createObjectURL(new Blob([svg(last.q, last.fg, last.bg)], { type: 'image/svg+xml' })); a.download = 'qr-code.svg'; }
        document.body.appendChild(a); a.click(); a.remove();
        ToolsCommon.trackEvent('qr_code_generator', 'download_' + b.getAttribute('data-dl'));
      });
    }
  });
})();
