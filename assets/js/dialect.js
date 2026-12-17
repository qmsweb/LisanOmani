/* المعجم — بحث وتصفية بحسب الأصل اللغوي والمنطقة */
(function () {
  'use strict';

  const { fetchJSON, normalizeArabic, escapeHtml, getParam, debounce, url } = window.Lisan;

  const input = document.getElementById('dialect-q');
  const regionSelect = document.getElementById('dialect-region');
  const originSelect = document.getElementById('dialect-origin');
  const categorySelect = document.getElementById('dialect-category');
  const results = document.getElementById('dialect-results');
  const count = document.getElementById('dialect-count');

  const PAGE_SIZE = 30;

  let entries = [];
  let note = '';
  let filtered = [];
  let visibleCount = PAGE_SIZE;

  function showSkeletons() {
    results.innerHTML = Array.from({ length: 6 }, function () {
      return `
        <div class="skeleton-card" aria-hidden="true">
          <div class="skeleton skeleton-line skeleton-line-title"></div>
          <div class="skeleton skeleton-line"></div>
          <div class="skeleton skeleton-line skeleton-line-short"></div>
          <div class="skeleton skeleton-line skeleton-line-meta"></div>
        </div>`;
    }).join('');
  }

  function entryHtml(entry) {
    const href = url('word/' + encodeURIComponent(entry.id) + '/');
    const originBadge = entry.origin
      ? `<span class="badge">${escapeHtml(entry.origin)}</span>`
      : '';
    const categoryBadge = entry.category
      ? `<span class="badge badge-soft">${escapeHtml(entry.category)}</span>`
      : '';
    const example = entry.example
      ? `<p class="entry-example">${escapeHtml(entry.example)}</p>`
      : '';
    const source = entry.source === 'samarrai' && entry.page
      ? `<p class="entry-note">السمرائي، إبراهيم، ص ${escapeHtml(entry.page)}</p>`
      : (entry.note ? `<p class="entry-note">${escapeHtml(entry.note)}</p>`
        : (entry.sharh ? `<p class="entry-note">${escapeHtml(entry.sharh)}</p>` : ''));

    return `
        <article class="entry">
          <a class="entry-cover" href="${href}" tabindex="-1" aria-hidden="true"></a>
          <div class="entry-top">
            <h2 class="entry-word"><a href="${href}">${escapeHtml(entry.word)}</a></h2>
            <span class="badge badge-soft">${escapeHtml(entry.region)}</span>
          </div>
          <p class="entry-meaning">${escapeHtml(entry.meaning)}</p>
          ${example}
          ${(originBadge || categoryBadge) ? `<div class="entry-meta">${categoryBadge}${originBadge}</div>` : ''}
          ${source}
        </article>`;
  }

  function updateMore(total) {
    let more = document.getElementById('dialect-more');
    if (total <= visibleCount) {
      if (more) more.remove();
      return;
    }
    if (!more) {
      more = document.createElement('div');
      more.id = 'dialect-more';
      more.className = 'proverb-more';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-ghost';
      btn.textContent = 'عرض المزيد';
      btn.addEventListener('click', function () {
        visibleCount += PAGE_SIZE;
        render(false);
      });
      more.appendChild(btn);
      results.parentNode.insertBefore(more, results.nextSibling);
    }
    const btn = more.querySelector('button');
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'عرض المزيد';
    }
  }

  function render(reset) {
    const query = normalizeArabic(input.value);
    const region = regionSelect.value;
    const origin = originSelect.value;
    const category = categorySelect ? categorySelect.value : '';

    filtered = entries.filter(function (entry) {
      if (region && entry.region !== region) return false;
      if (category && entry.category !== category) return false;
      if (origin && entry.originLang !== origin) return false;
      if (!query) return true;
      const haystack = normalizeArabic(
        [entry.word, entry.meaning, entry.origin, entry.note, entry.sharh].join(' ')
      );
      return haystack.includes(query);
    });

    if (reset !== false) visibleCount = PAGE_SIZE;
    count.textContent = filtered.length;

    if (!filtered.length) {
      results.innerHTML = '<div class="empty-state"><b>لا توجد نتائج</b>جرّب كلمة أخرى أو أزل التصفية.</div>';
      results.classList.add('is-ready');
      updateMore(0);
      return;
    }

    results.innerHTML = filtered.slice(0, visibleCount).map(entryHtml).join('');
    results.classList.add('is-ready');
    updateMore(filtered.length);
  }

  function fillRegions() {
    const regions = Array.from(new Set(entries.map(function (entry) { return entry.region; })));
    regionSelect.innerHTML = '<option value="">كل المناطق</option>' +
      regions.map(function (region) {
        return `<option value="${escapeHtml(region)}">${escapeHtml(region)}</option>`;
      }).join('');
  }

  function fillOrigins() {
    const order = ['فصيح', 'فارسية', 'هندية', 'إنجليزية', 'تركية', 'سريانية', 'إيطالية',
      'سواحيلية', 'آرامية', 'عبرانية', 'قبطية', 'مصرية قديمة', 'هيروغليفية', 'مغولية',
      'إفريقية', 'بربرية', 'لارستانية'];
    const present = Array.from(new Set(entries.map(function (entry) { return entry.originLang; })))
      .filter(Boolean);
    present.sort(function (a, b) {
      const ia = order.indexOf(a); const ib = order.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    originSelect.innerHTML = '<option value="">كل الأصول</option>' +
      present.map(function (origin) {
        return `<option value="${escapeHtml(origin)}">${escapeHtml(origin)}</option>`;
      }).join('');
  }

  function fillCategories() {
    if (!categorySelect) return;
    const order = ['اسم', 'فعل', 'حرف', 'ظرف', 'عبارة'];
    const present = Array.from(new Set(entries.map(function (entry) { return entry.category; }))).filter(Boolean);
    present.sort(function (a, b) {
      const ia = order.indexOf(a); const ib = order.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    categorySelect.innerHTML = '<option value="">كل الأنواع</option>' +
      present.map(function (cat) {
        return `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`;
      }).join('');
  }

  function init() {
    showSkeletons();
    fetchJSON(url('data/dialect.json')).then(function (data) {
      entries = data.entries || [];
      note = data.note || '';
      const noteEl = document.getElementById('dialect-note');
      if (noteEl && note) noteEl.textContent = note;
      fillRegions();
      fillOrigins();
      fillCategories();

      const q = getParam('q');
      const lang = getParam('origin');
      const region = getParam('region');
      const category = getParam('category');
      if (q) input.value = q;
      if (lang) originSelect.value = lang;
      if (region) regionSelect.value = region;
      if (category && categorySelect) categorySelect.value = category;
      render();
    }).catch(function (error) {
      results.innerHTML = '<div class="error-state">' + escapeHtml(error.message) + '</div>';
    });
  }

  input.addEventListener('input', debounce(function () { render(true); }, 120));
  regionSelect.addEventListener('change', function () { render(true); });
  originSelect.addEventListener('change', function () { render(true); });
  if (categorySelect) categorySelect.addEventListener('change', function () { render(true); });
  init();
})();
