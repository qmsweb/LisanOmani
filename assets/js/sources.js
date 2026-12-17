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

  /* ---------- التصنيفات ---------- */
  var catButtons = Array.prototype.slice.call(document.querySelectorAll('.source-cats [data-cat]'));
  var catItems = Array.prototype.slice.call(document.querySelectorAll('.sources-panel .source-item[data-cat]'));
  var catGroups = Array.prototype.slice.call(document.querySelectorAll('.sources-panel .source-group'));

  function applyCategory(cat) {
    cat = cat || 'all';
    catButtons.forEach(function (btn) {
      var on = btn.getAttribute('data-cat') === cat;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    catItems.forEach(function (item) {
      item.hidden = !(cat === 'all' || item.getAttribute('data-cat') === cat);
    });
    catGroups.forEach(function (group) {
      var visible = group.querySelector('.source-item[data-cat]:not([hidden])');
      group.hidden = !visible;
    });
  }

  catButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      applyCategory(btn.getAttribute('data-cat'));
    });
  });

  /* لا يُعرض «الكل»: يبدأ التصنيف الأول مفعّلًا */
  var initial = catButtons.filter(function (b) { return b.classList.contains('is-active'); })[0] || catButtons[0];
  if (initial) applyCategory(initial.getAttribute('data-cat'));

  function highlight(key, shouldScroll) {
    var target = findSource(key);
    if (!target) return;
    /* إن كان المصدر المطلوب مخفيًا بتصنيف آخر فاعرض تصنيفه أولًا */
    var item = target.closest ? target.closest('.source-item[data-cat]') : null;
    if (item && item.hidden) applyCategory(item.getAttribute('data-cat'));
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
