/* Class 10 Physics notes: show/hide answers, one-at-a-time MCQs, chapter search (15 Dec 2026). */
(function () {
  'use strict';
  var qs = [].slice.call(document.querySelectorAll('.n-q'));
  var all = document.getElementById('n-all'), count = document.getElementById('n-count');
  var base = count ? count.textContent : '';
  function isMcq(q) { return q.classList.contains('n-mcq'); }
  function openCount() { return qs.filter(function (q) { return q.classList.contains('is-open'); }).length; }
  function sync() {
    var n = openCount(), full = n === qs.length;
    if (all) { all.setAttribute('aria-pressed', full ? 'true' : 'false'); all.firstChild.textContent = all.getAttribute(full ? 'data-on' : 'data-off'); }
    if (count) count.textContent = n ? n + ' of ' + qs.length + ' answers open' : base;
  }
  function toggle(q, open) {
    q.classList.toggle('is-open', open);
    var b = q.querySelector('.n-show');
    if (b) { b.setAttribute('aria-expanded', open ? 'true' : 'false'); var t = b.firstChild; if (t) t.textContent = (open ? 'Hide ' : 'Show ') + (b.textContent.indexOf('solution') > -1 ? 'solution' : 'answer'); }
  }
  qs.forEach(function (q) {
    var b = q.querySelector('.n-show');
    if (b && !isMcq(q)) b.addEventListener('click', function () { toggle(q, !q.classList.contains('is-open')); sync(); });
    var c = q.querySelector('.n-collapse');
    if (c) c.addEventListener('click', function () {
      toggle(q, false); sync();
      if (q.getBoundingClientRect().top < 0) q.scrollIntoView({ block: 'start' });
      var f = q.querySelector(isMcq(q) ? '.n-check' : '.n-show'); if (f) f.focus({ preventScroll: true });
    });
  });
  if (all) all.addEventListener('click', function () { var on = openCount() !== qs.length; qs.forEach(function (q) { toggle(q, on); }); sync(); });
  function openId(id) { var q = document.getElementById(id); if (q && q.classList.contains('n-q')) { toggle(q, true); sync(); } }
  document.querySelectorAll('.n-jump a, [data-open]').forEach(function (a) { a.addEventListener('click', function () { openId(a.getAttribute('href').slice(1)); }); });
  if (location.hash) openId(location.hash.slice(1));
  window.addEventListener('hashchange', function () { openId(location.hash.slice(1)); });
  if (qs[0] && !isMcq(qs[0])) toggle(qs[0], true);
  sync();

  /* MCQs: one question at a time, like the Physics 9th MCQs test */
  var mcqs = qs.filter(isMcq);
  var res = document.getElementById('n-result'), quiz = document.getElementById('n-quiz');
  var qcur = 0, timer;
  var auto = document.getElementById('autoNext'), AKEY = 'hira_mcq_autonext';
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (auto) {
    try { var sv = localStorage.getItem(AKEY); if (sv !== null) auto.checked = sv === '1'; } catch (e) {}
    auto.addEventListener('change', function () { try { localStorage.setItem(AKEY, auto.checked ? '1' : '0'); } catch (e) {} });
  }
  function picked(q) { var p = q.querySelector('.mcq-option[aria-pressed="true"]'); return p ? p.getAttribute('data-o') : ''; }
  function optText(q, k) { var o = q.querySelector('.mcq-option[data-o="' + k + '"] .ot'); return o ? o.innerHTML : ''; }
  var top = document.getElementById('n-qtop'), prevB = document.getElementById('n-prev'), nextB = document.getElementById('n-next');
  var grid = [].slice.call(document.querySelectorAll('.question-number-btn'));
  function progress() {
    var d = 0, r = 0;
    mcqs.forEach(function (q, i) {
      var done = q.hasAttribute('data-done'); if (done) { d++; if (picked(q) === q.getAttribute('data-ans')) r++; }
      if (grid[i]) { grid[i].classList.toggle('answered', done); grid[i].classList.toggle('current', i === qcur); grid[i].classList.toggle('visited', !done && i !== qcur); }
    });
    document.getElementById('n-done').textContent = d; 
    document.getElementById('n-barfill').style.width = (d * 100 / mcqs.length) + '%';
    return d;
  }
  function show(i, focus) {
    if (i < 0 || i >= mcqs.length) return;
    clearTimeout(timer); qcur = i;
    mcqs.forEach(function (q, k) { q.classList.toggle('is-cur', k === i); });
    document.getElementById('n-cur').textContent = i + 1;
    prevB.disabled = i === 0;
    nextB.firstChild.textContent = i === mcqs.length - 1 ? 'See result' : 'Next';
    progress();
    if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
    if (focus) { var f = mcqs[i].querySelector('.mcq-option:not([disabled])') || mcqs[i].querySelector('h3'); if (f) f.focus({ preventScroll: true }); }
  }
  function showResult(scroll) {
    if (!res) return;
    var ok = 0, no = 0, skip = 0, rev = '';
    mcqs.forEach(function (q) {
      var a = q.getAttribute('data-ans'), p = q.hasAttribute('data-done') ? picked(q) : '';
      if (!p) { skip++; return; }
      if (p === a) { ok++; return; }
      no++;
      rev += '<div class="mq-wrong"><h4><span>' + q.querySelector('h3').textContent + '</span><a href="#' + q.id + '">See question</a></h4>' +
        '<p class="n-rq">' + q.querySelector('.mq-stem').innerHTML + '</p>' +
        '<div class="mq-opt no"><span class="ol">' + p + '</span><span>' + optText(q, p) + '</span><span class="tag">Your answer</span></div>' +
        '<div class="mq-opt ok"><span class="ol">' + a + '</span><span>' + optText(q, a) + '</span><span class="tag">Correct</span></div>' +
        (q.querySelector('.mq-exp') ? '<div class="mq-exp">' + q.querySelector('.mq-exp').innerHTML + '</div>' : '') + '</div>';
    });
    var n = mcqs.length, pct = Math.round(ok * 100 / n);
    var lv = pct >= 90 ? ['Outstanding', 'outstanding'] : pct >= 80 ? ['Excellent', 'excellent'] : pct >= 70 ? ['Very good', 'very-good'] : pct >= 60 ? ['Good', 'good'] : pct >= 40 ? ['Keep practising', 'average'] : ['Revise the chapter and try again', 'poor'];
    document.getElementById('n-rline').textContent = 'Your score: ' + ok + ' / ' + n + ' (' + pct + '%)';
    document.getElementById('n-pct').textContent = pct + '%';
    var c = document.getElementById('n-circle'); c.className = 'score-circle score-' + lv[1]; c.style.setProperty('--percentage', pct);
    document.getElementById('n-level').textContent = lv[0];
    document.getElementById('n-ok').textContent = ok; document.getElementById('n-no').textContent = no; document.getElementById('n-skip').textContent = skip;
    document.getElementById('n-review').innerHTML = no ? '<h4 class="n-revh">Review your wrong answers</h4>' + rev : (skip ? '' : '<p class="mq-center n-allok">All answers are correct. Well done!</p>');
    res.hidden = false;
    if (window.MathJax && MathJax.typesetPromise) MathJax.typesetPromise([res]).catch(function () {});
    if (scroll) { res.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }); res.focus({ preventScroll: true }); }
  }
  function nextOpen(from) { for (var k = from + 1; k < mcqs.length; k++) if (!mcqs[k].hasAttribute('data-done')) return k; for (k = 0; k < from; k++) if (!mcqs[k].hasAttribute('data-done')) return k; return -1; }
  function resetQ(q) {
    q.querySelectorAll('.mcq-option').forEach(function (o) { o.disabled = false; o.setAttribute('aria-pressed', 'false'); o.classList.remove('is-right', 'is-wrong', 'selected'); });
    var fb = q.querySelector('.n-fb'); fb.textContent = ''; fb.className = 'n-fb';
    q.removeAttribute('data-done'); toggle(q, false);
  }
  var locked = false;            /* after the result: answers are shown and cannot change */
  function reveal(on) {
    mcqs.forEach(function (q) {
      var ans = q.getAttribute('data-ans'), p = picked(q), fb = q.querySelector('.n-fb');
      q.querySelectorAll('.mcq-option').forEach(function (x) {
        var k = x.getAttribute('data-o');
        x.classList.toggle('is-right', on && k === ans); x.classList.toggle('is-wrong', on && !!p && k === p && p !== ans); x.disabled = on;
      });
      fb.className = 'n-fb' + (on ? (p === ans ? ' ok' : ' no') : '');
      fb.textContent = !on ? '' : !p ? 'Not tried. The correct answer is ' + ans + '.' : p === ans ? 'Correct.' : 'Your answer ' + p + ' is wrong. The correct answer is ' + ans + '.';
      toggle(q, on);
    });
  }
  mcqs.forEach(function (q, idx) {
    var opts = [].slice.call(q.querySelectorAll('.mcq-option'));
    opts.forEach(function (o) { o.addEventListener('click', function () {
      if (locked) return;
      opts.forEach(function (x) { var on = x === o; x.setAttribute('aria-pressed', on ? 'true' : 'false'); x.classList.toggle('selected', on); });
      q.setAttribute('data-done', '');
      var d = progress();
      clearTimeout(timer);
      if (d === mcqs.length) { timer = setTimeout(function () { finish(); }, 600); return; }
      if (auto && auto.checked) { var nx = nextOpen(idx); timer = setTimeout(function () { if (qcur === idx && nx > -1) show(nx, true); }, 450); }
    }); });
  });
  function finish() { locked = true; reveal(true); showResult(true); }
  if (prevB) prevB.addEventListener('click', function () { show(qcur - 1, true); });
  if (nextB) nextB.addEventListener('click', function () { if (qcur === mcqs.length - 1) finish(); else show(qcur + 1, true); });
  grid.forEach(function (b) { b.addEventListener('click', function () { show(+b.getAttribute('data-i'), true); }); });
  if (quiz) {
    quiz.classList.add('js');
    quiz.addEventListener('keydown', function (e) {
      if (e.target.closest('input,textarea')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); show(qcur + 1, true); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); show(qcur - 1, true); }
    });
    /* swipe left or right on a phone */
    var sx = 0, sy = 0;
    quiz.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    quiz.addEventListener('touchend', function (e) { var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) show(qcur + (dx < 0 ? 1 : -1), false); }, { passive: true });
  }
  function hashQ() { var h = location.hash.slice(1), k = mcqs.findIndex(function (q) { return q.id === h; }); if (k > -1) show(k, false); }
  window.addEventListener('hashchange', hashQ);
  var calc = document.getElementById('n-calc'), ra = document.getElementById('n-resetall'), again = document.getElementById('n-again');
  if (calc) calc.addEventListener('click', finish);
  function resetAll() { locked = false; reveal(false); mcqs.forEach(resetQ); if (res) res.hidden = true; show(0, true); if (top) top.scrollIntoView({ block: 'start' }); }
  if (ra) ra.addEventListener('click', resetAll);
  if (again) again.addEventListener('click', resetAll);
  if (mcqs.length) { show(0, false); hashQ(); }

  /* copy link, with a fallback */
  function copyText(t) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t);
    return new Promise(function (res, rej) {
      var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta); ok ? res() : rej();
    });
  }
  document.querySelectorAll('.n-copy').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var b = btn.querySelector('span');
      var done = function (t) { if (b) b.textContent = t; setTimeout(function () { if (b) b.textContent = 'Copy link'; }, 2500); };
      try { copyText(btn.getAttribute('data-url') || location.href).then(function () { done('Copied'); }, function () { done('Copy failed'); }); } catch (e) { done('Copy failed'); }
    });
  });
  var tw = document.querySelector('.n-tabs .n-wrap'), cur = tw && tw.querySelector('[aria-current]');
  if (cur && cur.offsetLeft + cur.offsetWidth > tw.clientWidth) tw.scrollLeft = cur.offsetLeft - 16;
})();
(function(){var q=document.getElementById('searchInput');if(!q)return;var cs=[].slice.call(document.querySelectorAll('.hb-ch')),e=document.getElementById('hb-empty');
q.addEventListener('input',function(){var t=q.value.trim().toLowerCase(),n=0;cs.forEach(function(c){var m=!t||(c.getAttribute('data-name')+' '+c.textContent).toLowerCase().indexOf(t)>-1;c.hidden=!m;if(m){n++;if(t)c.open=true;}});e.style.display=n?'none':'block';});})();
