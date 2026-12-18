/* محكي عُمان — قائمة التنقل وأدوات الصفحات المشتركة */

(function () {
  'use strict';

  /* ---------- قائمة التنقل ---------- */

  function initMenu() {
    const btn = document.getElementById('menu-btn');
    const menu = document.getElementById('site-menu');
    const scrim = document.getElementById('menu-scrim');
    const closeBtn = document.getElementById('menu-close');
    if (!btn || !menu || !scrim || !closeBtn) return;

    const mobileQuery = window.matchMedia('(max-width: 899.98px)');
    let isOpen = false;
    let scrollbarComp = '';

    function lockScroll() {
      if (!mobileQuery.matches) return;
      const scrollbarW = window.innerWidth - document.documentElement.clientWidth;
      if (scrollbarW > 0) {
        scrollbarComp = scrollbarW + 'px';
        document.body.style.setProperty('--scrollbar-w', scrollbarComp);
      }
      document.body.classList.add('menu-open');
    }

    function unlockScroll() {
      document.body.classList.remove('menu-open');
      if (scrollbarComp) {
        document.body.style.removeProperty('--scrollbar-w');
        scrollbarComp = '';
      }
    }

    function setMenu(open, options) {
      open = !!open;
      const restoreFocus = !options || options.restoreFocus !== false;
      if (open === isOpen) return;
      isOpen = open;

      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? 'إغلاق القائمة' : 'فتح القائمة');
      menu.classList.toggle('is-open', open);
      scrim.classList.toggle('is-open', open);

      if (open) {
        lockScroll();
        window.requestAnimationFrame(function () {
          closeBtn.focus();
        });
      } else {
        unlockScroll();
        if (restoreFocus) btn.focus();
      }
    }

    btn.addEventListener('click', function () {
      setMenu(!isOpen);
    });

    closeBtn.addEventListener('click', function () {
      setMenu(false);
    });

    scrim.addEventListener('click', function () {
      setMenu(false);
    });

    menu.addEventListener('click', function (event) {
      if (event.target.closest('a')) setMenu(false);
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && isOpen) {
        setMenu(false);
      }
    });

    /* على سطح المكتب فقط: الإغلاق بالنقر خارج القائمة. */
    document.addEventListener('click', function (event) {
      if (!isOpen || mobileQuery.matches) return;
      if (event.target.closest('#site-menu') || event.target.closest('#menu-btn')) return;
      setMenu(false, { restoreFocus: false });
    });

    /* عند تغيير المقاس نغلق القائمة ونحرّر التمرير. */
    if (typeof mobileQuery.addEventListener === 'function') {
      mobileQuery.addEventListener('change', function () {
        if (isOpen) setMenu(false, { restoreFocus: false });
        else unlockScroll();
      });
    }
  }

  /* ---------- أدوات مشتركة للصفحات ---------- */

  function normalizeArabic(text) {
    if (!text) return '';
    return String(text)
      .trim()
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/[ؤ]/g, 'و')
      .replace(/[ئ]/g, 'ي')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ');
  }

  function escapeHtml(text) {
    return String(text == null ? '' : text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const jsonCache = new Map();
  function fetchJSON(url) {
    if (jsonCache.has(url)) return jsonCache.get(url);
    const promise = fetch(url).then(function (response) {
      if (!response.ok) throw new Error('تعذر تحميل البيانات (' + response.status + ')');
      return response.json();
    });
    jsonCache.set(url, promise);
    promise.catch(function () { jsonCache.delete(url); });
    return promise;
  }

  function getParam(name) {
    return new URLSearchParams(window.location.search).get(name) || '';
  }

  function debounce(fn, wait) {
    let timer = null;
    return function () {
      const args = arguments;
      clearTimeout(timer);
      timer = setTimeout(function () { fn.apply(null, args); }, wait || 200);
    };
  }

  window.Lisan = {
    base: (document.querySelector('meta[name="lisan-base"]') || {}).content || '/',
    url: function (path) {
      var base = (document.querySelector('meta[name="lisan-base"]') || {}).content || '/';
      return base + String(path == null ? '' : path).replace(/^\/+/, '');
    },
    normalizeArabic: normalizeArabic,
    escapeHtml: escapeHtml,
    fetchJSON: fetchJSON,
    getParam: getParam,
    debounce: debounce
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMenu);
  } else {
    initMenu();
  }


  // البحث المتقدم: نقل نص مربع البحث الحالي تلقائيًا عند النقر
  function syncAdvancedSearch() {
    document.querySelectorAll('.toolbar-advanced').forEach(function (link) {
      var panel = link.closest('.panel') || document;
      var input = panel.querySelector('input[type="search"]');
      if (!input) return;
      if (!link.dataset.base) link.dataset.base = link.href.split('?')[0];
      var q = input.value.trim();
      link.href = q ? link.dataset.base + '?q=' + encodeURIComponent(q) : link.dataset.base;
    });
  }
  document.addEventListener('input', function (e) {
    if (e.target && e.target.type === 'search') syncAdvancedSearch();
  });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncAdvancedSearch);
  } else {
    syncAdvancedSearch();
  }

  // حفظ ملفات الخط في المتصفح عبر Service Worker (مرة واحدة فقط)
  const swAllowed = location.protocol === 'https:' ||
    location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if ('serviceWorker' in navigator && swAllowed) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {
        /* المتصفح لا يدعم أو رُفض: يبقى التخزين العادي */
      });
    });
  }
})();
