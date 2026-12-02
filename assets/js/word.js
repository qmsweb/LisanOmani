/* صفحة المفردة — نسخ الرابط والمشاركة */
(function () {
  'use strict';

  const copyBtn = document.querySelector('[data-copy-link]');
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

  function announceCopied() {
    if (copyBtn) {
      if (!copyBtn.dataset.label) copyBtn.dataset.label = copyBtn.textContent;
      copyBtn.textContent = 'نُسخ الرابط';
    }
    setStatus('نُسخ الرابط');
    clearTimeout(resetTimer);
    resetTimer = setTimeout(function () {
      if (copyBtn && copyBtn.dataset.label) copyBtn.textContent = copyBtn.dataset.label;
      setStatus('');
    }, 2000);
  }

  function afterCopy(copied) {
    if (copied) {
      announceCopied();
    } else {
      setStatus('تعذّر النسخ تلقائيًا، حدّد الرابط من شريط العنوان.');
    }
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(shareUrl).then(function () {
          afterCopy(true);
        }).catch(function () {
          afterCopy(fallbackCopy(shareUrl));
        });
      } else {
        afterCopy(fallbackCopy(shareUrl));
      }
    });
  }

  if (shareBtn && navigator.share) {
    shareBtn.hidden = false;
    shareBtn.addEventListener('click', function () {
      navigator.share({
        title: document.title,
        text: document.title,
        url: shareUrl
      }).catch(function () {
        /* إلغاء المشاركة من المستخدم ليس خطأ. */
      });
    });
  }
})();
