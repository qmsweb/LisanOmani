/* صفحة المفردة/المثل — المشاركة: Web Share، وإن لم يكن متاحًا ينسخ الرابط */
(function () {
  'use strict';

  const shareBtn = document.querySelector('[data-share-link]');
  const status = document.querySelector('[data-share-status]');
  const canonical = document.querySelector('link[rel="canonical"]');
  const shareUrl = (canonical && canonical.href) || window.location.href;

  let resetTimer = null;

  function setStatus(message) {
    if (status) status.textContent = message || '';
  }

  function fallbackCopy(text) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, area.value.length);

    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (error) {
      copied = false;
    }
    document.body.removeChild(area);
    return copied;
  }

  function afterCopy(copied) {
    if (copied) {
      setStatus('نُسخ الرابط');
    } else {
      setStatus('تعذّر النسخ تلقائيًا، حدّد الرابط من شريط العنوان.');
    }
    clearTimeout(resetTimer);
    resetTimer = setTimeout(function () { setStatus(''); }, 2000);
  }

  function copyLink() {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareUrl).then(function () {
        afterCopy(true);
      }).catch(function () {
        afterCopy(fallbackCopy(shareUrl));
      });
    } else {
      afterCopy(fallbackCopy(shareUrl));
    }
  }

  if (shareBtn) {
    shareBtn.addEventListener('click', function () {
      if (navigator.share) {
        navigator.share({
          title: document.title,
          text: document.title,
          url: shareUrl
        }).catch(function () {
          /* إلغاء المشاركة من المستخدم ليس خطأ. */
        });
      } else {
        copyLink();
      }
    });
  }
})();
