/* Older tools in the unified layout (Dec 2026): input | result side by side, like the new tools.
   Shows the dashed "Your result appears here" card until the page's own script reveals its result. */
(function () {
  'use strict';
  function shown(el) {
    if (!el || el.hidden) return false;
    var cs = window.getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && el.offsetHeight > 0 && el.textContent.trim().length > 0;
  }
  function wire(app) {
    var out = app.querySelector('.tu-out');
    var ph = out && out.querySelector('.tu-result-empty');
    if (!ph) return;
    var results = Array.prototype.filter.call(out.children, function (c) { return c !== ph; });
    var pending = false;
    function update() {
      pending = false;
      ph.hidden = results.some(shown);
    }
    function queue() { if (!pending) { pending = true; window.requestAnimationFrame(update); } }
    new MutationObserver(queue).observe(out, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    update();
  }
  function run() { Array.prototype.forEach.call(document.querySelectorAll('.tu-app--legacy'), wire); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
