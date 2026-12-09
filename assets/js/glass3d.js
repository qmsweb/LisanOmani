/* زجاج 3D: ميل خفيف مع مؤشر الفأرة فقط. لا تأثير عند النقر أو اللمس. */
(function () {
  'use strict';

  var SELECTOR = [
    '.card', '.result-card', '.word-card', '.home-pick', '.home-index',
    '.proverb', '.entry', '.value-card', '.tool-card', '.detail-card',
    '.contact-card', '.panel', '.search-item', '.word-nav-link',
    '.word-nav-all', '.mk-table-wrap'
  ].join(',');

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

  var current = null;
  var frame = 0;
  var lastX = 0;
  var lastY = 0;

  function enabled() {
    return finePointer.matches && !reduceMotion.matches;
  }

  function mark() {
    var nodes = document.querySelectorAll(SELECTOR);
    for (var i = 0; i < nodes.length; i += 1) {
      if (!nodes[i].classList.contains('g3d')) nodes[i].classList.add('g3d');
    }
  }

  function paint() {
    frame = 0;
    if (!current || !enabled()) return;
    var rect = current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var x = (lastX - rect.left) / rect.width;
    var y = (lastY - rect.top) / rect.height;
    x = Math.min(1, Math.max(0, x));
    y = Math.min(1, Math.max(0, y));

    current.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
    current.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
    current.style.setProperty('--rx', ((0.5 - y) * 4).toFixed(2) + 'deg');
    current.style.setProperty('--ry', ((x - 0.5) * 5).toFixed(2) + 'deg');
  }

  function release(el) {
    if (!el) return;
    el.classList.remove('g3d-active');
    el.style.removeProperty('--rx');
    el.style.removeProperty('--ry');
    el.style.removeProperty('--gx');
    el.style.removeProperty('--gy');
  }

  function onMove(event) {
    if (!enabled() || event.pointerType === 'touch') return;
    var el = event.target && event.target.closest ? event.target.closest(SELECTOR) : null;
    if (!el) return;
    if (current && current !== el) release(current);
    current = el;
    el.classList.add('g3d-active');
    lastX = event.clientX;
    lastY = event.clientY;
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function onOut(event) {
    if (!current) return;
    if (event.relatedTarget && current.contains(event.relatedTarget)) return;
    release(current);
    current = null;
  }

  function reset() {
    if (current) release(current);
    current = null;
  }

  mark();

  if ('MutationObserver' in window) {
    var observer = new MutationObserver(function () { mark(); });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerout', onOut, { passive: true });

  if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', reset);
  if (finePointer.addEventListener) finePointer.addEventListener('change', reset);
})();
