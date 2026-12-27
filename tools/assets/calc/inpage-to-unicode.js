'use strict';
/* InPage to Unicode converter page, with Unicode to InPage as the second choice. Needs calculator-ui.js, fin-kit.js and inpage-convert.js. The text never leaves the browser. */
(function () {
  const TC = ToolsCommon, NAME = 'inpage_to_unicode';
  const $ = (id) => document.getElementById(id);
  const input = $('text'), panel = $('result-panel');
  const KIND = {
    inpage: ['ok', 'InPage text found and changed to Unicode Urdu.'],
    cp1256: ['ok', 'Windows-1256 text found and changed to Unicode Urdu.'],
    utf8: ['ok', 'Broken Unicode (UTF-8) text found and repaired.'],
    unicode: ['ok', 'This text is already Unicode Urdu, so its letters did not need converting. To paste it into InPage 2, choose Unicode to InPage above.'],
    none: ['warn', 'No InPage or broken Urdu text was found here. Copy the text again straight from InPage, or choose the text type yourself.']
  };
  /* words that change with the direction: [InPage to Unicode, Unicode to InPage] */
  const WORDS = {
    'iu-title': ['Your InPage text', 'Your Unicode Urdu text'],
    'iu-hint': ['Your text stays in your browser. It converts as soon as you paste.', 'Paste Urdu from Word, WhatsApp or a website. Your text stays in your browser.']
  };
  const HOLD = ['Copied InPage text looks like symbols. That is normal.', 'یہاں اردو متن پیسٹ کریں'];
  const EMPTY = ['Your Unicode Urdu text appears here.', 'Your InPage text appears here.'];
  const back = () => $('dir-back').checked;
  let output = '', shown = null;

  function showDirection() {
    const b = back() ? 1 : 0;
    if (shown === b) return;
    shown = b;
    Object.keys(WORDS).forEach(function (id) { $(id).textContent = WORDS[id][b]; });
    input.placeholder = HOLD[b]; input.dir = b ? 'rtl' : 'ltr'; input.lang = b ? 'ur' : '';
    input.classList.toggle('iu-in', !b); input.classList.toggle('iu-in-ur', !!b);
    panel.setAttribute('data-empty', EMPTY[b]);
  }

  function toInpage(K) {
    const r = InpageConvert.toInpage(input.value, {
      codePage: $('codepage').value, fixNumbers: K.checked('fix-numbers'), noKashida: K.checked('no-kashida'),
      noVowels: K.checked('no-vowels'), englishDigits: K.checked('english-digits')
    });
    output = r.text;
    if (!output) {
      K.publish(K.banner(r.kind === 'inpage' ? 'This looks like InPage text already. Choose InPage to Unicode above to read it.' : 'No Urdu letters were found here. Paste normal Urdu text.', 'warn'), 'Nothing to convert');
      K.ok = false; return;
    }
    const lost = Object.keys(r.lost), words = (input.value.match(/\S+/g) || []).length;
    K.publish(
      K.banner('Changed to InPage 2 text. It looks like symbols here and turns into Urdu inside InPage.', 'ok') +
      (r.bad ? K.banner(r.bad + (r.bad === 1 ? ' character has' : ' characters have') + ' no InPage code and became a question mark: <bdi>' + K.esc(lost.slice(0, 8).join(' ')) + '</bdi>. Type these places by hand in InPage.', 'warn') : '') +
      '<div class="iu-actions"><button type="button" class="tu-btn tu-btn--primary" data-iu="copy">Copy InPage text</button></div>' +
      '<label class="tu-label" for="iu-out">InPage text</label><textarea class="tu-textarea iu-code-out" id="iu-out" rows="5" readonly dir="ltr" spellcheck="false"></textarea>' +
      '<p class="iu-stats">' + K.fmt(words, 0) + ' words. Use the Copy button, then press Ctrl + V in an InPage text box and choose an Urdu font. Test one line first.</p>',
      words + ' words converted');
    $('iu-out').value = output;
  }

  FinKit.tool(NAME, function (K) {
    showDirection();
    if (!input.value.trim()) { K.ok = false; output = ''; TC.hideResult(panel); return; }
    if (back()) { toInpage(K); return; }
    const r = InpageConvert.convert(input.value, {
      format: $('format').value, fixNumbers: K.checked('fix-numbers'), noKashida: K.checked('no-kashida'),
      noVowels: K.checked('no-vowels'), englishDigits: K.checked('english-digits')
    });
    output = r.text;
    const codes = Object.keys(r.unknown), words = (output.match(/\S+/g) || []).length;
    K.publish(
      K.banner(KIND[r.kind][1], KIND[r.kind][0]) +
      (r.alefMissing ? K.banner('The letter alef is missing everywhere. An app on the way removed hidden characters, so this copy is incomplete. Copy straight from InPage and paste here.', 'bad') : '') +
      (r.bad ? K.banner(r.bad + (r.bad === 1 ? ' character was' : ' characters were') + ' not recognised and shown as \uFFFD (code ' + K.esc(codes.slice(0, 8).join(', ')) + '). Check these places against the original.', 'warn') : '') +
      '<div class="iu-actions"><button type="button" class="tu-btn tu-btn--primary" data-iu="copy">Copy Unicode text</button>' +
      '<button type="button" class="tu-btn tu-btn--ghost" data-iu="save">Save as .txt</button></div>' +
      '<label class="tu-label" for="iu-out">Unicode Urdu text</label><textarea class="tu-textarea iu-out" id="iu-out" rows="5" readonly lang="ur" dir="rtl"></textarea>' +
      '<p class="iu-stats">' + K.fmt(words, 0) + ' words, ' + K.fmt(Array.from(output).length, 0) + ' characters. Read it once against the original before you use it.</p>',
      words + ' words converted');
    $('iu-out').value = output;
    if (r.kind === 'none') K.ok = false;                /* not a real use of the tool */
  }, {
    live: true, currency: '',
    visible: function () { return { format: !back(), codepage: back() }; },
    onReset: function () { $(shown ? 'dir-back' : 'dir-to').checked = true; }        /* Clear keeps the direction */
  });

  $('calc-btn').addEventListener('click', function () {
    if (!input.value.trim()) { TC.showError(input, back() ? 'Paste your Urdu text first.' : 'Paste your InPage text first.'); input.focus(); }
  });
  $('tool-card').addEventListener('change', function (e) {
    if (e.target.tagName === 'SELECT') input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  /* Changing the direction carries the result over as the new text, like the swap button of a translator. */
  ['dir-to', 'dir-back'].forEach(function (id) {
    $(id).addEventListener('input', function () { if (output) input.value = output; });
  });
  /* The examples belong to one direction each; this runs before FinKit fills the box. */
  document.addEventListener('click', function (e) {
    const chip = e.target.closest ? e.target.closest('.quick-chip[data-dir]') : null;
    if (chip) $(chip.dataset.dir).checked = true;
  }, true);

  /* Insert the clipboard text exactly as it is, so InPage's hidden marker characters are kept. */
  function insert(t) {
    input.setRangeText(t, input.selectionStart, input.selectionEnd, 'end');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  input.addEventListener('paste', function (e) {
    const t = e.clipboardData && e.clipboardData.getData('text/plain');
    if (!t) return;
    e.preventDefault(); insert(t);
  });

  panel.addEventListener('click', function (e) {
    const b = e.target.closest('[data-iu]'); if (!b) return;
    if (b.dataset.iu === 'copy') { TC.copyToClipboard(output, b); TC.trackEvent(NAME, 'copy_answer'); return; }
    const url = URL.createObjectURL(new Blob(['\uFEFF' + output.replace(/\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'unicode-urdu.txt'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    TC.trackEvent(NAME, 'download');
  });
})();
