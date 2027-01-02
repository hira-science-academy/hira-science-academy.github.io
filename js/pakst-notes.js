/* Pakistan Studies notes: the shared quiz script writes A, B, C, D; these pages use the Urdu option letters. */
(function () {
  'use strict';
  var L = { A: 'الف', B: 'ب', C: 'ج', D: 'د' };
  function one(e) { var t = e.textContent; if (L[t]) e.textContent = L[t]; }
  /* full book page: score of each chapter, shown with the result */
  function chapters() {
    var box = document.getElementById('pk-chs'), m = {}; if (!box) return;
    document.querySelectorAll('.mq-q[data-ch]').forEach(function (a) {
      var c = a.getAttribute('data-ch'), s = a.querySelector('.mcq-option[aria-pressed="true"]'), r = m[c] || (m[c] = [0, 0, 0]);
      r[2]++; if (s) { r[1]++; if (s.getAttribute('data-o') === a.getAttribute('data-ans')) r[0]++; }
    });
    box.innerHTML = '<table><thead><tr><th>Chapter</th><th>Correct</th><th>Answered</th><th>Total</th></tr></thead><tbody>' + Object.keys(m).map(function (c) { return '<tr><td>Ch&nbsp;' + c + '</td><td>' + m[c][0] + '</td><td>' + m[c][1] + '</td><td>' + m[c][2] + '</td></tr>'; }).join('') + '</tbody></table>';
  }
  function fix() {
    document.querySelectorAll('#n-review .ol').forEach(one);
    document.querySelectorAll('.n-fb').forEach(function (p) {
      var t = p.textContent, n = t.replace(/\b(answer(?: is)?) \(?([ABCD])\)?(?![A-Za-z])/g, function (m, w, k) { return w + ' (' + L[k] + ')'; });
      if (n !== t) p.textContent = n;
    });
  }
  /* full book page: a chapter tile opens the first question of that chapter */
  document.querySelectorAll('.pk-jump a').forEach(function (a) { a.addEventListener('click', function (e) {
    var b = document.querySelector('.question-number-btn[data-i="' + (+a.getAttribute('href').slice(4) - 1) + '"]'), t = document.getElementById('n-qtop');
    if (!b || !t) return; e.preventDefault(); b.click(); t.scrollIntoView({ block: 'start' });
  }); });
  var q = document.getElementById('n-quiz'), r = document.getElementById('n-review');
  if (!q || !r || !window.MutationObserver) return;
  var o = new MutationObserver(fix);
  o.observe(q, { childList: true, subtree: true, characterData: true }); o.observe(r, { childList: true });
  new MutationObserver(chapters).observe(document.getElementById('n-rline'), { childList: true });
})();
