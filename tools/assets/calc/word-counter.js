'use strict';
/* Word & Character Counter. Needs fin-kit.js. Text never leaves the browser. */
(function () {
  const STOP = new Set('a an and are as at be but by for from has have he her his i if in into is it its me my not of on or our she so that the their them they this to was we were what when which who will with you your i\'m it\'s don\'t can do did does than then there these those been being about would could should also just more most some any all no yes up out how why our ours us'.split(' '));
  FinKit.tool('word_counter', function (K) {
    const t = K.$('text').value;
    const words = t.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || [];
    const chars = Array.from(t).length, noSp = Array.from(t.replace(/\s/g, '')).length;
    const sentences = t.trim() ? (t.match(/[^.!?。]+[.!?。]+|[^.!?。]+$/g) || []).filter((s) => /[\p{L}\p{N}]/u.test(s)).length : 0;
    const paras = t.split(/\n\s*\n|\n/).filter((p) => p.trim()).length;
    const wc = words.length, avg = wc ? words.reduce((s, w) => s + w.length, 0) / wc : 0;
    const mins = (n, wpm) => { const s = Math.round(n / wpm * 60); return s < 60 ? s + ' sec' : Math.floor(s / 60) + ' min ' + (s % 60) + ' sec'; };
    const freq = {}; words.forEach((w) => { const k = w.toLowerCase(); if (k.length > 2 && !STOP.has(k) && !/^\d+$/.test(k)) freq[k] = (freq[k] || 0) + 1; });
    const top = Object.keys(freq).sort((a, b) => freq[b] - freq[a] || a.localeCompare(b)).slice(0, 8);
    const lim = [['Title tag (60)', 60], ['Meta description (160)', 160], ['Post on X (280)', 280], ['SMS (160)', 160], ['UCAS statement (4,000)', 4000]];
    K.publish(
      K.answer('Words', K.fmt(wc, 0), wc + ' words, ' + chars + ' characters', K.fmt(chars, 0) + ' characters · ' + K.fmt(noSp, 0) + ' without spaces') +
      K.summary([['Characters', K.fmt(chars, 0)], ['Without spaces', K.fmt(noSp, 0)], ['Sentences', K.fmt(sentences, 0)], ['Paragraphs', K.fmt(paras, 0)], ['Reading time', mins(wc, 238)], ['Speaking time', mins(wc, 150)]]) +
      (top.length ? K.table('Most used words', ['Word', 'Times', 'Density'], top.map((w) => [K.esc(w), freq[w], K.pct(freq[w] / wc * 100, 1)])) : '') +
      K.table('Length checks', ['Limit', 'Status'], lim.map((l) => [l[0], chars <= l[1] ? '✓ fits (' + (l[1] - chars) + ' left)' : '✗ ' + (chars - l[1]) + ' over'])) +
      K.context(['Average word length ' + K.fmt(avg, 1) + ' letters' + (sentences ? ' · average sentence ' + K.fmt(wc / sentences, 1) + ' words' : '') + '.']),
      wc + ' words');
  }, { live: true, currency: '' });
})();
