/* محكي عُمان — نافذة تعريفية عن المساعد الذكي (ابن فارس)
   تظهر عند أول نقرة على زر المساعد في التنقل، ويمكن إخفاؤها نهائيًا بزر (لا تظهر مرة أخرى). */

(function () {
  'use strict';

  var DISMISS_KEY = 'mahki.assistant.intro.dismissed.v1';
  var LINK_SELECTOR = '.header-nav-assistant, .bottom-nav-assistant, .site-menu .menu-links a';

  if (window.__mahkiAssistantIntroReady) return;
  window.__mahkiAssistantIntroReady = true;

  var sheet = null;
  var pendingHref = null;
  var lastFocus = null;

  function dismissed() {
    try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch (e) { return false; }
  }

  function setDismissed() {
    try { localStorage.setItem(DISMISS_KEY, '1'); } catch (e) { /* التخزين ممنوع */ }
  }

  function isAssistantHref(href) {
    try {
      var path = new URL(href, window.location.href).pathname.replace(/\/+$/, '');
      return /\/ai$/.test(path);
    } catch (e) {
      return /\/ai\/?(\?|$)/.test(href || '');
    }
  }

  function logoUrl() {
    var base = (document.querySelector('meta[name="lisan-base"]') || {}).content || '/';
    return base + 'assets/img/ibnfaris-mark-black.png';
  }

  function buildSheet() {
    if (sheet) return sheet;

    var wrap = document.createElement('div');
    wrap.className = 'ai-intro';
    wrap.id = 'ai-intro';
    wrap.hidden = true;
    wrap.innerHTML =
      '<div class="ai-intro-scrim" data-ai-intro-close></div>' +
      '<div class="ai-intro-panel" role="dialog" aria-modal="true" aria-labelledby="ai-intro-title">' +
        '<button type="button" class="ai-intro-close" data-ai-intro-close aria-label="إغلاق">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>' +
        '</button>' +
        '<img class="ai-intro-logo" src="' + logoUrl() + '" alt="شعار ابن فارس" width="320" height="408" decoding="async">' +
        '<h2 class="ai-intro-title" id="ai-intro-title">ابن فارس · المساعد الذكي</h2>' +
        '<p class="ai-intro-lead">مساعد لغوي يجيب عن أسئلة اللهجة العمانية، مستندًا إلى معجم محكي عُمان وأمثاله الموثّقة.</p>' +
        '<ul class="ai-intro-points">' +
          '<li>يعرّف بالمفردة: معناها وأصلها ومنطقتها.</li>' +
          '<li>يقارن بين المفردات ويشرح الأمثال الشعبية.</li>' +
          '<li>يشير إلى المناطق والمصادر في كل إجابة.</li>' +
        '</ul>' +
        '<div class="ai-intro-actions">' +
          '<a class="ai-intro-open" data-ai-intro-open href="#">افتح المساعد</a>' +
          '<button type="button" class="ai-intro-never" data-ai-intro-never>لا تظهر مرة أخرى</button>' +
        '</div>' +
        '<p class="ai-intro-note">ابن فارس في محكي عُمان قد تنتج عنه أخطاء.</p>' +
      '</div>';

    document.body.appendChild(wrap);

    wrap.addEventListener('click', function (event) {
      if (event.target.closest('[data-ai-intro-close]')) {
        event.preventDefault();
        closeSheet();
      }
    });

    sheet = wrap;
    return sheet;
  }

  function onKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeSheet();
      return;
    }
    if (event.key !== 'Tab') return;
    var focusables = sheet.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])');
    if (!focusables.length) return;
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function openSheet(href) {
    pendingHref = href;
    lastFocus = document.activeElement;
    buildSheet();
    var openLink = sheet.querySelector('[data-ai-intro-open]');
    if (openLink) openLink.setAttribute('href', href);
    sheet.hidden = false;
    document.body.classList.add('ai-intro-lock');
    document.addEventListener('keydown', onKeydown);
    var closeBtn = sheet.querySelector('.ai-intro-close');
    if (closeBtn) closeBtn.focus();
  }

  function closeSheet() {
    if (!sheet) return;
    sheet.hidden = true;
    document.body.classList.remove('ai-intro-lock');
    document.removeEventListener('keydown', onKeydown);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
    lastFocus = null;
  }

  document.addEventListener('click', function (event) {
    if (dismissed()) return;
    var link = event.target.closest(LINK_SELECTOR);
    if (!link) return;
    if (link.closest('#ai-intro')) return;
    var href = link.getAttribute('href');
    if (!href || !isAssistantHref(href)) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    openSheet(link.href);
  });

  document.addEventListener('click', function (event) {
    if (!sheet || sheet.hidden) return;
    var never = event.target.closest('[data-ai-intro-never]');
    if (!never) return;
    setDismissed();
    var href = pendingHref;
    closeSheet();
    if (href) window.location.href = href;
  });

  /* عند الدخول إلى صفحة المساعد مباشرة من رابط خارجي لا حاجة للنافذة */
})();
