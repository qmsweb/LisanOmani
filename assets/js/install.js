/* محكي عُمان — زر (أضف إلى الشاشة الرئيسة)
   يظهر الزر فقط إذا كان المتصفح/النظام يدعم الإضافة فعلًا:
   - Chrome / Edge / Samsung Internet: عبر beforeinstallprompt (تثبيت حقيقي).
   - سفاري على iOS/iPadOS: لا يوجد حدث تثبيت، فنعرض تعليمات الإضافة يدويًا.
   - غير ذلك (فايرفوكس، سفاري ماك، متصفحات بلا دعم): يبقى الزر مخفيًا.
   - إن كان الموقع مضافًا أصلًا (وضع standalone): يبقى مخفيًا دائمًا. */

(function () {
  'use strict';

  var btn = document.getElementById('install-btn');
  if (!btn) return;
  if (window.__mahkiInstallReady) return;
  window.__mahkiInstallReady = true;

  var COOLDOWN_KEY = 'mahki.install.cooldown.v1';
  var COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000; /* أسبوعان بعد رفض العرض */

  var ua = navigator.userAgent || '';
  var isIOS = /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isSafariIOS = isIOS && /safari/i.test(ua) &&
    !/crios|fxios|edgios|opios|mercury/i.test(ua);

  var promptEvent = null;
  var sheet = null;
  var lastFocus = null;

  function standalone() {
    var mq = window.matchMedia;
    return (mq && (mq('(display-mode: standalone)').matches ||
      mq('(display-mode: minimal-ui)').matches ||
      mq('(display-mode: fullscreen)').matches)) ||
      navigator.standalone === true;
  }

  function coolingDown() {
    try {
      var until = parseInt(localStorage.getItem(COOLDOWN_KEY) || '0', 10);
      return until > Date.now();
    } catch (e) {
      return false;
    }
  }

  function setCooldown() {
    try {
      localStorage.setItem(COOLDOWN_KEY, String(Date.now() + COOLDOWN_MS));
    } catch (e) { /* التخزين ممنوع: لا شيء */ }
  }

  function show() {
    if (standalone() || coolingDown()) return;
    btn.hidden = false;
  }

  function hide() {
    btn.hidden = true;
  }

  /* ---------- تعليمات iOS ---------- */

  var SHARE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3.6"/><path d="M8.4 6.8 12 3.2l3.6 3.6"/><path d="M6 11H4.5v9h15v-9H18"/></svg>';

  function buildSheet() {
    if (sheet) return sheet;

    var stepsSafari = [
      'اضغط زر المشاركة في شريط سفاري: ' + SHARE_ICON,
      'اختر (إضافة إلى الشاشة الرئيسة) من القائمة.',
      'اضغط (إضافة) في أعلى الشاشة.'
    ];

    var wrap = document.createElement('div');
    wrap.className = 'install-sheet';
    wrap.id = 'install-sheet';
    wrap.hidden = true;
    wrap.innerHTML =
      '<div class="install-sheet-scrim" data-install-close></div>' +
      '<div class="install-sheet-panel" role="dialog" aria-modal="true" aria-labelledby="install-sheet-title">' +
        '<div class="install-sheet-head">' +
          '<h2 id="install-sheet-title">أضف محكي عُمان إلى شاشة هاتفك</h2>' +
          '<button type="button" class="install-sheet-close" data-install-close aria-label="إغلاق">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>' +
          '</button>' +
        '</div>' +
        (isSafariIOS
          ? '<p class="install-sheet-lead">يُضاف الموقع كأيقونة على شاشتك الرئيسة، ويعمل بملء الشاشة بلا شريط عنوان.</p>'
          : '<p class="install-sheet-lead">الإضافة إلى الشاشة الرئيسة متاحة من سفاري فقط. افتح الموقع في سفاري ثم اتبِع الخطوات.</p>') +
        '<ol class="install-steps">' +
          stepsSafari.map(function (text, i) {
            return '<li><span class="install-step-n" aria-hidden="true">' + (i + 1) + '</span>' +
              '<span class="install-step-text">' + text + '</span></li>';
          }).join('') +
        '</ol>' +
        '<p class="install-sheet-note">يفتح الموقع من الأيقونة بملء الشاشة، وتصل إليه بانقرة واحدة.</p>' +
      '</div>';

    document.body.appendChild(wrap);

    wrap.addEventListener('click', function (event) {
      if (event.target.closest('[data-install-close]')) closeSheet();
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

  function openSheet() {
    lastFocus = document.activeElement;
    buildSheet();
    sheet.hidden = false;
    document.body.classList.add('install-sheet-open');
    document.addEventListener('keydown', onKeydown);
    var closeBtn = sheet.querySelector('.install-sheet-close');
    if (closeBtn) closeBtn.focus();
  }

  function closeSheet() {
    if (!sheet) return;
    sheet.hidden = true;
    document.body.classList.remove('install-sheet-open');
    document.removeEventListener('keydown', onKeydown);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
    lastFocus = null;
  }

  /* ---------- الأحداث ---------- */

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    promptEvent = event;
    show();
  });

  window.addEventListener('appinstalled', function () {
    promptEvent = null;
    closeSheet();
    hide();
  });

  if (window.matchMedia) {
    var mq = window.matchMedia('(display-mode: standalone)');
    var onChange = function (e) {
      if (e.matches) {
        closeSheet();
        hide();
      }
    };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  if (standalone()) {
    hide();
    return;
  }

  if (isIOS) show();

  btn.addEventListener('click', function () {
    if (promptEvent) {
      var ev = promptEvent;
      promptEvent = null;
      btn.disabled = true;

      var released = false;
      var release = function () {
        if (released) return;
        released = true;
        btn.disabled = false;
      };
      /* شبكة أمان: لو لم يُحسم اختيار المستخدم يبقى الزر صالحًا للنقر */
      window.setTimeout(release, 20000);

      ev.prompt();
      ev.userChoice.then(function (choice) {
        release();
        if (choice && choice.outcome === 'accepted') {
          hide();
        } else {
          setCooldown();
          hide();
        }
      }).catch(function () {
        release();
        setCooldown();
        hide();
      });
      return;
    }
    if (isIOS) openSheet();
  });
})();
