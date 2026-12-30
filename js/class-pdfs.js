/* Class 11 and 12 Smart Syllabus: shows one subject PDF at a time in the viewer on the page.
   A link can open one directly: ?subject=physics&pdf=pairing-scheme */
(function () {
  var box = document.getElementById('cp'); if (!box) return;
  var $ = function (i) { return document.getElementById(i); };
  var data = JSON.parse($('cp-data').textContent);
  var tiles = [].slice.call(box.querySelectorAll('.cp-tile')), types = [].slice.call(box.querySelectorAll('.cp-type'));
  var state = { s: tiles[0].dataset.s, t: types[0].dataset.t };
  function press(list, key, val) { list.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset[key] === val ? 'true' : 'false'); }); }
  function view(id, title, line) {
    $('cp-title').textContent = title; $('cp-line').textContent = line;
    $('cp-dl').href = 'https://drive.google.com/uc?export=download&id=' + id;
    $('cp-open').href = 'https://drive.google.com/file/d/' + id + '/view';
    var f = document.createElement('iframe');
    f.src = 'https://drive.google.com/file/d/' + id + '/preview';
    f.title = title; f.allow = 'fullscreen'; f.allowFullscreen = true;
    $('cp-frame').replaceChildren(f);
  }
  function show(user) {
    var p = data.subjects[state.s][state.t];
    press(tiles, 's', state.s); press(types, 't', state.t);
    view(p.id, p.title, p.line);
    var n = box.querySelector('.cp-tile[data-s="' + state.s + '"]').textContent.trim(), k = data.cls.slice(-2), a = $('cp-page');
    a.href = { 'smart-syllabus': '/smart-syllabus/' + k + 'th-class/' + state.s + '.html', 'pairing-scheme': '/class' + k + '-' + state.s + '-pairing-scheme.html', 'model-paper': '/model-papers/' + k + 'th-class/' + state.s + '.html' }[state.t];
    a.textContent = 'Open the ' + n + ' ' + state.t.replace('-', ' ') + ' page'; a.parentNode.hidden = false;
    if (!user) return;
    if (window.gtag) gtag('event', 'paper_view', { paper_id: data.cls + '-' + state.s + '-' + state.t });
    try { history.replaceState(null, '', location.pathname + '?subject=' + state.s + '&pdf=' + state.t); } catch (e) {}
  }
  tiles.forEach(function (b) { b.addEventListener('click', function () { state.s = b.dataset.s; show(true); }); });
  types.forEach(function (b) { b.addEventListener('click', function () { state.t = b.dataset.t; show(true); }); });
  $('cp-all').addEventListener('click', function () {
    press(tiles, 's', ''); press(types, 't', ''); view(data.full.id, data.full.title, data.full.line); $('cp-page').parentNode.hidden = true;
    $('cp-title').scrollIntoView({ block: 'center' });
  });
  var q = new URLSearchParams(location.search), s = q.get('subject'), t = q.get('pdf');
  var okS = s && Object.prototype.hasOwnProperty.call(data.subjects, s), okT = okS && t && Object.prototype.hasOwnProperty.call(data.subjects[s], t);
  if (okS) { state.s = s; if (okT) state.t = t; show(false); box.scrollIntoView({ block: 'start' }); }
})();
