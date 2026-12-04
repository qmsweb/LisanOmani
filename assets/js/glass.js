/* ============================================================
   محكي عُمان — سلوك «الزجاج السائل» (تجريبي)
   يوضع قرص المؤشر المنزلق على العنصر الحالي، ويرفع العنصر عند اللمس.
   لا يعمل شيئًا إن لم يوجد الشريط الزجاجي في الصفحة.
   ============================================================ */
(function () {
  'use strict';

  var nav = document.querySelector('.bottom-nav--glass');
  if (!nav) return;

  var thumb = nav.querySelector('.glass-thumb');
  var items = Array.prototype.slice.call(nav.querySelectorAll('a'));
  if (!thumb || !items.length) return;

  var current = nav.querySelector('a[aria-current="page"]');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function place(el) {
    if (!el) { thumb.classList.remove('is-shown'); return; }
    var n = nav.getBoundingClientRect();
    var r = el.getBoundingClientRect();
    var x = r.left - n.left + nav.scrollLeft;
    thumb.style.width = r.width + 'px';
    thumb.style.transform = 'translateX(' + x + 'px)';
    thumb.classList.add('is-shown');
  }

  function refresh() { place(current); }

  refresh();
  window.addEventListener('resize', refresh);
  window.addEventListener('orientationchange', refresh);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);

  // معاينة الانتقال أثناء اللمس قبل الإبحار
  items.forEach(function (item) {
    item.addEventListener('pointerdown', function () {
      place(item);
      item.classList.add('is-lifted');
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
      item.addEventListener(ev, function () {
        item.classList.remove('is-lifted');
        if (ev !== 'pointerleave' || !item.matches(':active')) refresh();
      });
    });
    item.addEventListener('focus', function () { place(item); });
    item.addEventListener('blur', function () { refresh(); });
  });

  if (reduceMotion.addEventListener) {
    reduceMotion.addEventListener('change', function () { refresh(); });
  }
})();
