/* الأمثال — عرض مقسّم يُجلب من السيرفر، وبحث محلي */
(function () {
  'use strict';

  const { fetchJSON, normalizeArabic, escapeHtml, getParam, debounce } = window.Lisan;

  const input = document.getElementById('proverb-q');
  const list = document.getElementById('proverb-list');
  const count = document.getElementById('proverb-count');

  const PAGE_SIZE = 30;

  let loadedPage = 0;
  let totalPages = 1;
  let loading = false;
  let allEntries = null;
  let query = '';

  function showSkeletons() {
    list.innerHTML = Array.from({ length: 3 }, function () {
      return `
        <div class="skeleton-card" aria-hidden="true">
          <div class="skeleton skeleton-line skeleton-line-label"></div>
          <div class="skeleton skeleton-line skeleton-line-title"></div>
          <div class="skeleton skeleton-line skeleton-line-short"></div>
        </div>`;
    }).join('');
  }

  function excerpt(text, limit) {
    const value = String(text || '').trim();
    if (value.length <= limit) return value;
    let cut = value.slice(0, limit);
    const space = cut.lastIndexOf(' ');
    if (space > limit / 2) cut = cut.slice(0, space);
    return cut.trim() + '…';
  }

  function itemHtml(entry, index) {
    const href = window.Lisan.url('proverb/' + entry.id + '/');
    const sharh = entry.sharh
      ? `<p class="proverb-meaning">${escapeHtml(excerpt(entry.sharh, 110))}</p>`
      : '';
    return `
        <article class="proverb">
          <div class="proverb-head">
            <span class="proverb-num">${String(index + 1).padStart(2, '0')}</span>
          </div>
          <h2 class="proverb-text"><a href="${href}">${escapeHtml(entry.text)}</a></h2>
          ${sharh}
        </article>`;
  }

  function updateMore(hasMore) {
    let more = document.getElementById('proverb-more');
    if (!hasMore) {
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
      btn.addEventListener('click', function () {
        loadPage(loadedPage + 1, true);
      });
      more.appendChild(btn);
      list.parentNode.insertBefore(more, list.nextSibling);
    }
    const btn = more.querySelector('button');
    if (btn) {
      btn.disabled = loading;
      btn.textContent = loading ? 'جارٍ التحميل…' : 'عرض المزيد';
    }
  }

  function loadPage(number, append) {
    if (loading) return;
    loading = true;
    if (!append) showSkeletons();
    updateMore(true);

    fetchJSON(window.Lisan.url('data/proverbs/page-' + number + '.json')).then(function (data) {
      const entries = data.entries || [];
      totalPages = data.pages || 1;
      loadedPage = number;

      const offset = append ? (number - 1) * PAGE_SIZE : 0;
      const html = entries.map(function (entry, index) {
        return itemHtml(entry, offset + index);
      }).join('');

      if (append) {
        list.insertAdjacentHTML('beforeend', html);
      } else {
        list.innerHTML = html;
      }
      list.classList.add('is-ready');
      count.textContent = data.total || entries.length;
      loading = false;
      updateMore(number < totalPages);
    }).catch(function (error) {
      loading = false;
      updateMore(false);
      list.innerHTML = '<div class="error-state">' + escapeHtml(error.message) + '</div>';
    });
  }

  function renderFiltered() {
    const normalized = normalizeArabic(query);
    if (!normalized) {
      loadedPage = 0;
      allEntries = null;
      loadPage(1, false);
      return;
    }

    if (!allEntries) {
      showSkeletons();
      fetchJSON(window.Lisan.url('data/proverbs/all.json')).then(function (data) {
        allEntries = data.entries || [];
        renderFiltered();
      }).catch(function (error) {
        list.innerHTML = '<div class="error-state">' + escapeHtml(error.message) + '</div>';
      });
      return;
    }

    const filtered = allEntries.filter(function (entry) {
      return normalizeArabic([entry.text, entry.sharh, entry.source_label].join(' ')).includes(normalized);
    });
    count.textContent = filtered.length;
    updateMore(false);

    if (!filtered.length) {
      list.innerHTML = '<div class="empty-state"><b>لا توجد نتائج</b>جرّب كلمة من المثل.</div>';
      return;
    }

    list.innerHTML = filtered.map(itemHtml).join('');
    list.classList.add('is-ready');
  }

  function onSearch() {
    query = input.value.trim();
    renderFiltered();
  }

  function init() {
    showSkeletons();
    const q = getParam('q');
    if (q) {
      input.value = q;
      query = q;
    }

    fetchJSON(window.Lisan.url('data/proverbs/page-1.json')).then(function (data) {
      if (query) {
        renderFiltered();
        return;
      }

      const entries = data.entries || [];
      totalPages = data.pages || 1;
      loadedPage = 1;
      list.innerHTML = entries.map(itemHtml).join('');
      list.classList.add('is-ready');
      count.textContent = data.total || entries.length;
      updateMore(totalPages > 1);
    }).catch(function (error) {
      list.innerHTML = '<div class="error-state">' + escapeHtml(error.message) + '</div>';
    });
  }

  input.addEventListener('input', debounce(onSearch, 250));
  init();
})();
