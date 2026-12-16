/* صفحة المصادر — تحديد المصدر المشار إليه عبر #src-<key> أو ?src=<key> والتمرير إليه */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var current = null;

  function keyFromLocation() {
    var match = /^#src-(.+)$/.exec(window.location.hash || '');
    if (match) {
      try { return decodeURIComponent(match[1]); } catch (error) { return match[1]; }
    }
    if (window.URLSearchParams) {
      return new URLSearchParams(window.location.search).get('src');
    }
    return null;
  }

  function findSource(key) {
    if (!key) return null;
    var selector = '[data-source-key="' + String(key).replace(/["\\]/g, '\\$&') + '"]';
    return document.querySelector(selector);
  }

  function highlight(key, shouldScroll) {
    var target = findSource(key);
    if (!target) return;
    if (current && current !== target) current.classList.remove('is-target');
    current = target;
    /* إعادة تشغيل وميض التحديد إن نُقر على المصدر نفسه مرتين */
    target.classList.remove('is-target');
    void target.offsetWidth;
    target.classList.add('is-target');
    if (shouldScroll && target.scrollIntoView) {
      target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    }
  }

  function run() {
    highlight(keyFromLocation(), true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run);
  } else {
    run();
  }
  window.addEventListener('hashchange', run);
})();
