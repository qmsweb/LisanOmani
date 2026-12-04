/* ============================================================
   محكي عُمان — السكربت المشترك
   ترويسة + قائمة منسدلة + تذييل
   ============================================================ */

(function () {
  'use strict';

  /* صفحات word/<id>/ تبعد مستويين عن جذر الموقع، وبقية الصفحات في الجذر. */
  function rootPrefix() {
    const path = window.location.pathname.replace(/index\.html$/, '');
    const segments = path.split('/').filter(Boolean);
    if (segments.length >= 2 && segments[segments.length - 2] === 'word') {
      return '../../';
    }
    return '';
  }

  const NAV = [
    { href: 'index.html', label: 'الرئيسة', nav: 'home' },
    { href: 'dialect.html', label: 'المعجم اللهجي', nav: 'dialect' },
    { href: 'map.html', label: 'الخريطة', nav: 'map' },
    { href: 'proverbs.html', label: 'الأمثال', nav: 'proverbs' },
    { href: 'assistant.html', label: 'المساعد الذكي', nav: 'assistant' },
    { href: 'sources.html', label: 'المصادر', nav: 'sources' },
    { href: 'about.html', label: 'عن المشروع', nav: 'about' },
    { href: 'contact.html', label: 'اتصل بنا', nav: 'contact' }
  ];

  function navHtml(current, prefix, exclude) {
    return NAV.filter(function (item) { return item.nav !== exclude; }).map(function (item) {
      const currentAttr = item.nav === current ? ' aria-current="page"' : '';
      return `<a href="${prefix}${item.href}"${currentAttr}>${item.label}</a>`;
    }).join('');
  }

  const BOTTOM_NAV = [
    {
      href: 'index.html',
      label: 'الرئيسة',
      nav: 'home',
      icon: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>'
    },
    {
      href: 'dialect.html',
      label: 'المعجم',
      nav: 'dialect',
      icon: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M9 7h7M9 11h5"/>'
    },
    {
      href: 'map.html',
      label: 'الخريطة',
      nav: 'map',
      icon: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>'
    },
    {
      href: 'proverbs.html',
      label: 'الأمثال',
      nav: 'proverbs',
      icon: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 8h8M8 12h5"/>'
    },
    {
      href: 'assistant.html',
      label: 'المساعد',
      nav: 'assistant',
      icon: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z"/>'
    }
  ];

  function bottomNavHtml(current, prefix) {
    return `
      <nav class="bottom-nav" aria-label="التنقل السريع">
        ${BOTTOM_NAV.map(function (item) {
          const currentAttr = item.nav === current ? ' aria-current="page"' : '';
          return `<a href="${prefix}${item.href}"${currentAttr}>
            <span class="bottom-nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${item.icon}</svg>
            </span>
            <span class="bottom-nav-label">${item.label}</span>
          </a>`;
        }).join('')}
      </nav>`;
  }

  function headerHtml(current, prefix) {
    return `
      <a class="skip-link" href="#main">تجاوز إلى المحتوى</a>
      <header class="site-header">
        <div class="header-inner">
          <a class="brand" href="${prefix}index.html" aria-label="محكي عُمان — الصفحة الرئيسة">
            <img class="brand-logo" src="${prefix}assets/img/logo-wordmark.png" alt="محكي عُمان" width="1832" height="396">
          </a>

          <button class="menu-btn" id="menu-btn" aria-label="فتح القائمة" aria-expanded="false" aria-controls="site-menu">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
          </button>
        </div>
      </header>`;
  }

  /* القائمة تُضاف إلى body لا إلى الترويسة، لأن backdrop-filter في
     .site-header يجعل position: fixed للأبناء محسوبًا نسبةً إليها. */
  function menuHtml(current, prefix) {
    return `
      <div class="menu-scrim" id="menu-scrim" aria-hidden="true"></div>
      <nav class="site-menu" id="site-menu" aria-label="التنقل الرئيسي">
        <div class="menu-head">
          <a class="brand menu-brand" href="${prefix}index.html" aria-label="محكي عُمان — الصفحة الرئيسة">
            <img class="brand-logo" src="${prefix}assets/img/logo-wordmark.png" alt="محكي عُمان" width="1832" height="396">
          </a>
          <button class="menu-close" id="menu-close" type="button" aria-label="إغلاق القائمة">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
          </button>
        </div>
        <div class="menu-links">${navHtml(current, prefix)}</div>
      </nav>`;
  }

  function footerHtml(prefix) {
    return `
      <footer class="site-footer">
        <div class="container footer-inner">
          <nav class="footer-nav" aria-label="روابط التذييل">${navHtml('', prefix, 'sources')}</nav>
          <p class="footer-note">© <span id="year">2026</span> محكي عُمان</p>
        </div>
      </footer>`;
  }

  function mountLayout() {
    const current = document.body.dataset.nav || 'home';
    const prefix = rootPrefix();
    const headerMount = document.getElementById('site-header');
    const footerMount = document.getElementById('site-footer');

    if (headerMount) headerMount.innerHTML = headerHtml(current, prefix);
    /* التذييل مقصور على الصفحات التعريفية. */
    const FOOTER_PAGES = ['about', 'contact', 'sources'];
    if (footerMount && FOOTER_PAGES.indexOf(current) !== -1) {
      footerMount.innerHTML = footerHtml(prefix);
    }

    /* القائمة خارج الترويسة (fixed نسبةً للشاشة لا للترويسة). */
    document.body.insertAdjacentHTML('beforeend', menuHtml(current, prefix));

    let bottomMount = document.getElementById('site-bottom');
    if (!bottomMount) {
      bottomMount = document.createElement('div');
      bottomMount.id = 'site-bottom';
      document.body.appendChild(bottomMount);
    }
    bottomMount.innerHTML = bottomNavHtml(current, prefix);

    const year = document.getElementById('year');
    if (year) year.textContent = new Date().getFullYear();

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

    /* على سطح المكتب فقط: الإغلاق بالنقر خارج القائمة (السلوك السابق). */
    document.addEventListener('click', function (event) {
      if (!isOpen || mobileQuery.matches) return;
      if (event.target.closest('#site-menu') || event.target.closest('#menu-btn')) return;
      setMenu(false, { restoreFocus: false });
    });

    /* عند تغيير المقاس بين الهاتف وسطح المكتب نغلق القائمة ونحرّر التمرير. */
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
    normalizeArabic: normalizeArabic,
    escapeHtml: escapeHtml,
    fetchJSON: fetchJSON,
    getParam: getParam,
    debounce: debounce,
    rootPrefix: rootPrefix,
    bottomNavHtml: bottomNavHtml
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountLayout);
  } else {
    mountLayout();
  }
})();
