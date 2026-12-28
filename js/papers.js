/* Past papers and mock papers: a paper is always open in the Google Drive viewer at the top of the page.
   "View paper" changes that paper on the same page. It never opens a new window. */
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var now = $('pp-now'); if (!now) return;
  var items = [].slice.call(document.querySelectorAll('[data-pid]')), current = null;
  var canon = document.querySelector('link[rel="canonical"]');
  function track(name) { if (window.gtag && current) gtag('event', name, { paper_id: current.dataset.pid }); }
  function shareUrl() {
    return (canon ? canon.href : location.origin + location.pathname) + (current ? '?paper=' + current.dataset.pid : '');
  }
  function mark(item) {
    if (current) current.removeAttribute('aria-current');
    current = item; item.setAttribute('aria-current', 'true');
  }
  function show(item) {
    var d = item.dataset; mark(item);
    $('pp-title').textContent = d.title; $('pp-line').textContent = d.line;
    $('pp-name').textContent = d.title + ' PDF'; $('pp-from').textContent = d.line;
    $('pp-dl').href = 'https://drive.google.com/uc?export=download&id=' + d.drive;
    $('pp-open').href = 'https://drive.google.com/file/d/' + d.drive + '/view';
    var u = encodeURIComponent(shareUrl()), m = encodeURIComponent(d.title + ', ' + d.line);
    $('pp-wa').href = 'https://api.whatsapp.com/send?text=' + m + '%20' + u;
    $('pp-fb').href = 'https://www.facebook.com/sharer/sharer.php?u=' + u;
    $('pp-x').href = 'https://twitter.com/intent/tweet?text=' + m + '&url=' + u;
    var f = document.createElement('iframe');
    f.src = 'https://drive.google.com/file/d/' + d.drive + '/preview';
    f.title = d.title; f.allow = 'fullscreen'; f.allowFullscreen = true;
    $('pp-frame').replaceChildren(f);
  }
  document.addEventListener('click', function (e) {
    var v = e.target.closest('.pp-v'); if (!v) return;
    var item = v.closest('[data-pid]');
    if (item !== current) {
      show(item); track('paper_view');
      try { history.replaceState(null, '', location.pathname + '?paper=' + item.dataset.pid); } catch (x) {}
    }
    now.scrollIntoView({ block: 'start' });
  });
  $('pp-dl').addEventListener('click', function () { track('paper_download'); });
  $('pp-copy').addEventListener('click', function () {
    var t = this.querySelector('span');
    navigator.clipboard.writeText(shareUrl())
      .then(function () { t.textContent = 'Link copied'; }, function () { t.textContent = 'Copy failed'; })
      .then(function () { setTimeout(function () { t.textContent = 'Copy link'; }, 2000); });
  });
  // Group tabs (subject groups, boards): only one group of buttons is open at a time.
  [].slice.call(document.querySelectorAll('.pp-tabs button')).forEach(function (b) {
    b.addEventListener('click', function () {
      [].slice.call(document.querySelectorAll('.pp-tabs button')).forEach(function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
      [].slice.call(document.querySelectorAll('.pp-chips')).forEach(function (c) { c.hidden = c.id !== b.dataset.g; });
    });
  });
  var first = document.querySelector('.pp-chips'); if (first) [].slice.call(document.querySelectorAll('.pp-chips')).forEach(function (c) { c.hidden = c !== first; });
  if (!items.length) return;
  var want = new URLSearchParams(location.search).get('paper');
  var item = want && items.filter(function (p) { return p.dataset.pid === want; })[0];
  if (item && item !== items[0]) show(item); else mark(items[0]);
})();
