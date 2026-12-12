/* الأمثال — عرض وبحث */
(function () {
  'use strict';

  const { fetchJSON, normalizeArabic, escapeHtml, getParam, debounce } = window.Lisan;

  const input = document.getElementById('proverb-q');
  const list = document.getElementById('proverb-list');
  const count = document.getElementById('proverb-count');

  const PAGE_SIZE = 60;
  let entries = [];
  let filtered = [];
  let shown = 0;

  function showSkeletons() {
    list.innerHTML = Array.from({ length: 5 }, function () {
      return `
        <div class="skeleton-card" aria-hidden="true">
          <div class="skeleton skeleton-line skeleton-line-label"></div>
          <div class="skeleton skeleton-line skeleton-line-title"></div>
          <div class="skeleton skeleton-line"></div>
          <div class="skeleton skeleton-line skeleton-line-short"></div>
        </div>`;
    }).join('');
  }

  function itemHtml(entry, index) {
    const theme = entry.theme
      ? `<span class="badge badge-soft">${escapeHtml(entry.theme)}</span>`
      : '';
    const meaning = entry.meaning
      ? `<p class="proverb-meaning">${escapeHtml(entry.meaning)}</p>`
      : '';
    return `
        <article class="proverb">
          <div class="proverb-head">
            <span class="proverb-num">${String(index + 1).padStart(2, '0')}</span>
            ${theme}
          </div>
          <h2 class="proverb-text">${escapeHtml(entry.text)}</h2>
          ${meaning}
        </article>`;
  }

  function appendPage() {
    const slice = filtered.slice(shown, shown + PAGE_SIZE);
    const wrapper = document.createElement('div');
    wrapper.innerHTML = slice.map(function (entry, offset) {
      return itemHtml(entry, shown + offset);
    }).join('');
    while (wrapper.firstChild) list.appendChild(wrapper.firstChild);
    shown += slice.length;
    updateMore();
  }

  function updateMore() {
    let more = document.getElementById('proverb-more');
    if (shown >= filtered.length) {
      if (more) more.remove();
      return;
    }
    if (!more) {
      more = document.createElement('div');
      more.id = 'proverb-more';
      more.className = 'proverb-more';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-ghost';
      btn.textContent = 'عرض المزيد';
      btn.addEventListener('click', appendPage);
      more.appendChild(btn);
      list.parentNode.insertBefore(more, list.nextSibling);
    }
  }

  function render() {
    const query = normalizeArabic(input.value);
    filtered = entries.filter(function (entry) {
      if (!query) return true;
      return normalizeArabic([entry.text, entry.meaning, entry.theme].join(' ')).includes(query);
    });

    count.textContent = filtered.length;

    if (!entries.length) {
      list.innerHTML = '<div class="empty-state"><b>لم تُدخل الأمثال بعد</b>يُضاف قسم الأمثال في مرحلة لاحقة، بعد توثيق المادة من مصادرها.</div>';
      list.classList.add('is-ready');
      return;
    }

    if (!filtered.length) {
      list.innerHTML = '<div class="empty-state"><b>لا توجد نتائج</b>جرّب كلمة من المثل.</div>';
      list.classList.add('is-ready');
      return;
    }

    list.innerHTML = '';
    shown = 0;
    appendPage();
    list.classList.add('is-ready');
  }

  function init() {
    showSkeletons();
    fetchJSON(window.Lisan.url('data/proverbs.json')).then(function (data) {
      entries = data.entries || [];
      const noteEl = document.getElementById('proverb-note');
      if (noteEl && data.note) noteEl.textContent = data.note;
      const q = getParam('q');
      if (q) input.value = q;
      render();
    }).catch(function (error) {
      list.innerHTML = '<div class="error-state">' + escapeHtml(error.message) + '</div>';
    });
  }

  input.addEventListener('input', debounce(render, 120));
  init();
})();
