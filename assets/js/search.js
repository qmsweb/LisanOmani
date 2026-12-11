/* البحث المتقدم — استعلام + تصفية بالأصل والمنطقة والنوع، وتحديث فوري */
(function () {
  'use strict';

  const { fetchJSON, normalizeArabic, escapeHtml, getParam, debounce } = window.Lisan;

  const form = document.getElementById('search-form');
  const input = document.getElementById('search-q');
  const originSelect = document.getElementById('search-origin');
  const regionSelect = document.getElementById('search-region');
  const typeSelect = document.getElementById('search-type');
  const results = document.getElementById('search-results');
  const count = document.getElementById('search-count');
  const noteEl = document.getElementById('search-note');
  const clearBtn = document.getElementById('search-clear');

  if (!form || !input || !results) return;

  let entries = [];
  let note = '';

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

  function score(entry, query) {
    if (!query) return 0;
    const word = normalizeArabic(entry.word || '');
    if (word === query) return 0;
    if (word.startsWith(query)) return 1;
    if (word.includes(query)) return 2;
    return 3;
  }

  function card(entry) {
    const href = 'word/' + encodeURIComponent(entry.id) + '/';
    const originBadge = entry.origin
      ? `<span class="badge">${escapeHtml(entry.origin)}</span>`
      : '';
    const example = entry.example
      ? `<p class="entry-example">${escapeHtml(entry.example)}</p>`
      : '';
    const source = entry.source === 'samarrai' && entry.page
      ? `<p class="entry-note">السمرائي، إبراهيم، ص ${escapeHtml(entry.page)}</p>`
      : (entry.note ? `<p class="entry-note">${escapeHtml(entry.note)}</p>` : '');

    return `
      <article class="entry">
        <a class="entry-cover" href="${href}" tabindex="-1" aria-hidden="true"></a>
        <div class="entry-top">
          <h2 class="entry-word"><a href="${href}">${escapeHtml(entry.word)}</a></h2>
          <span class="badge badge-soft">${escapeHtml(entry.region)}</span>
        </div>
        <p class="entry-meaning">${escapeHtml(entry.meaning)}</p>
        ${example}
        <div class="entry-meta">${originBadge}</div>
        ${source}
      </article>`;
  }

  function currentParams() {
    return {
      q: input.value.trim(),
      origin: originSelect.value,
      region: regionSelect.value,
      type: typeSelect.value
    };
  }

  function syncUrl(params) {
    const search = new URLSearchParams();
    if (params.q) search.set('q', params.q);
    if (params.origin) search.set('origin', params.origin);
    if (params.region) search.set('region', params.region);
    if (params.type) search.set('type', params.type);
    const query = search.toString();
    history.replaceState(null, '', 'search.html' + (query ? '?' + query : ''));
  }

  function render() {
    const params = currentParams();
    const query = normalizeArabic(params.q);

    let filtered = entries.filter(function (entry) {
      if (params.origin && entry.originLang !== params.origin) return false;
      if (params.region && entry.region !== params.region) return false;
      if (params.type && entry.type !== params.type) return false;
      if (!query) return true;
      return normalizeArabic([entry.word, entry.meaning, entry.origin, entry.note].join(' ')).includes(query);
    });

    if (query) {
      filtered = filtered.slice().sort(function (a, b) {
        const diff = score(a, query) - score(b, query);
        return diff !== 0 ? diff : a.word.localeCompare(b.word, 'ar');
      });
    }

    count.textContent = filtered.length;
    clearBtn.hidden = !(params.q || params.origin || params.region || params.type);

    if (!filtered.length) {
      const message = params.q
        ? `لا توجد مفردة تطابق «${escapeHtml(params.q)}». جرّب تهجئة أخرى أو أزل بعض التصفية.`
        : 'لا توجد مفردات بهذه التصفية.';
      results.innerHTML = '<div class="empty-state"><b>لا نتائج</b>' + message + '</div>';
      results.classList.add('is-ready');
      syncUrl(params);
      return;
    }

    results.innerHTML = filtered.map(card).join('');
    results.classList.add('is-ready');
    syncUrl(params);
  }

  function fillRegions() {
    const regions = Array.from(new Set(entries.map(function (entry) { return entry.region; }))).filter(Boolean);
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

  function reset() {
    input.value = '';
    originSelect.value = '';
    regionSelect.value = '';
    typeSelect.value = '';
    render();
    input.focus();
  }

  input.addEventListener('input', debounce(function () {
    render();
    noteEl.textContent = '';
  }, 140));
  originSelect.addEventListener('change', render);
  regionSelect.addEventListener('change', render);
  typeSelect.addEventListener('change', render);
  clearBtn.addEventListener('click', reset);

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    render();
    input.blur();
  });

  showSkeletons();
  fetchJSON('data/dialect.json').then(function (data) {
    entries = data.entries || [];
    note = data.note || '';
    if (noteEl && note) noteEl.textContent = note;
    fillRegions();
    fillOrigins();

    const q = getParam('q');
    const origin = getParam('origin');
    const region = getParam('region');
    const type = getParam('type');
    if (q) input.value = q;
    if (origin) originSelect.value = origin;
    if (region) regionSelect.value = region;
    if (type) typeSelect.value = type;

    render();
    if (!q && !origin && !region && !type) input.focus();
  }).catch(function (error) {
    results.innerHTML = '<div class="error-state">' + escapeHtml(error.message) + '</div>';
  });
})();
