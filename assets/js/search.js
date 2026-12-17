/* البحث — في المفردات والأمثال والمحافظات وصفحات المنصة، بتصفية للمفردات */
(function () {
  'use strict';

  const { fetchJSON, normalizeArabic, escapeHtml, getParam, debounce, url } = window.Lisan;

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

  const PAGES = [
    { href: '', title: 'الرئيسة', desc: 'مفردة اليوم والبحث السريع', keys: 'رئيسة بداية' },
    { href: 'dialect/', title: 'المعجم', desc: 'المفردات العمانية بمعانيها وأصولها', keys: 'مفردات معجم كلمات كلمة' },
    { href: 'map/', title: 'الخريطة', desc: 'محافظات عُمان ومفردات كل محافظة', keys: 'محافظات مناطق خريطة' },
    { href: 'proverbs/', title: 'الأمثال', desc: 'أمثال شعبية عُمانية مع البحث', keys: 'أمثال حكم مثل' },
    { href: 'ai/', title: 'المساعد', desc: 'اسأل عن مفردة أو أصلها', keys: 'مساعد سؤال' },
    { href: 'sources/', title: 'المصادر', desc: 'مصادر مادة المعجم', keys: 'مصادر مراجع' },
    { href: 'about/', title: 'عن المشروع', desc: 'فكرة محكي عُمان وهدفه', keys: 'عن مشروع تعريف' },
    { href: 'contact/', title: 'اتصل بنا', desc: 'ملاحظة أو تصحيح', keys: 'تواصل اتصال بريد' }
  ];

  let entries = [];
  let regions = [];
  let proverbs = [];
  let proverbNote = '';

  function showSkeletons() {
    results.innerHTML = '<div class="entry-grid">' + Array.from({ length: 6 }, function () {
      return `
        <div class="skeleton-card" aria-hidden="true">
          <div class="skeleton skeleton-line skeleton-line-title"></div>
          <div class="skeleton skeleton-line"></div>
          <div class="skeleton skeleton-line skeleton-line-short"></div>
          <div class="skeleton skeleton-line skeleton-line-meta"></div>
        </div>`;
    }).join('') + '</div>';
  }

  function score(entry, query) {
    if (!query) return 0;
    const word = normalizeArabic(entry.word || '');
    if (word === query) return 0;
    if (word.startsWith(query)) return 1;
    if (word.includes(query)) return 2;
    return 3;
  }

  function wordCard(entry) {
    const href = url('word/' + encodeURIComponent(entry.id) + '/');
    const originBadge = entry.origin
      ? `<span class="badge">${escapeHtml(entry.origin)}</span>`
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
        ${originBadge ? `<div class="entry-meta">${originBadge}</div>` : ''}
        ${source}
      </article>`;
  }

  function linkList(items) {
    if (!items.length) return '';
    return '<ul class="search-links">' + items.map(function (item) {
      return `<li><a href="${url(item.href)}">
        <span class="search-link-title">${escapeHtml(item.title)}</span>
        <span class="search-link-meta">${escapeHtml(item.desc)}</span>
      </a></li>`;
    }).join('') + '</ul>';
  }

  function group(title, total, body, hint) {
    if (!total) return '';
    const meta = hint ? `<span class="search-group-meta">${escapeHtml(hint)}</span>` : '';
    return `<section class="search-group">
      <h2 class="search-group-title">${escapeHtml(title)} <span class="badge badge-soft">${total}</span>${meta}</h2>
      ${body}
    </section>`;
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
    history.replaceState(null, '', url('search/') + (query ? '?' + query : ''));
  }

  function render() {
    const params = currentParams();
    const query = normalizeArabic(params.q);
    const hasFilters = Boolean(params.origin || params.region || params.type);
    const wordsActive = Boolean(query || hasFilters);

    // المفردات: لا تُعرض كل الـ141 عند غياب الاستعلام، بل تُطلب كلمة.
    const words = !wordsActive ? [] : entries.filter(function (entry) {
      if (params.origin && entry.originLang !== params.origin) return false;
      if (params.region && entry.region !== params.region) return false;
      if (params.type && entry.type !== params.type) return false;
      if (!query) return true;
      return normalizeArabic([entry.word, entry.meaning, entry.origin, entry.note, entry.sharh].join(' ')).includes(query);
    });

    if (query) {
      words.sort(function (a, b) {
        const diff = score(a, query) - score(b, query);
        return diff !== 0 ? diff : a.word.localeCompare(b.word, 'ar');
      });
    }

    // المحافظات
    const matchedRegions = regions.filter(function (region) {
      if (!query) return true;
      return normalizeArabic([region.name, region.capital, region.note].join(' ')).includes(query);
    }).map(function (region) {
      const status = region.coverage === 'documented' ? 'مفرداتها موثّقة' : 'بلا مفردات بعد';
      return {
        href: 'map/',
        title: region.name,
        desc: 'المركز: ' + region.capital + ' — ' + status
      };
    });

    // الصفحات
    const pages = PAGES.filter(function (page) {
      if (!query) return true;
      return normalizeArabic([page.title, page.desc, page.keys].join(' ')).includes(query);
    });

    // الأمثال
    const matchedProverbs = proverbs.filter(function (item) {
      if (!query) return true;
      return normalizeArabic([item.text, item.sharh, item.meaning, item.theme, item.source_label].join(' ')).includes(query);
    });

    const total = words.length + matchedRegions.length + pages.length + matchedProverbs.length;
    count.textContent = total;
    clearBtn.hidden = !(params.q || hasFilters);

    const blocks = [];
    blocks.push(group('صفحات المنصة', pages.length, linkList(pages)));
    if (wordsActive) {
      blocks.push(group(
        'المفردات',
        words.length,
        words.length
          ? `<div class="entry-grid">${words.map(wordCard).join('')}</div>`
          : `<p class="search-empty">لا توجد مفردة تطابق (${escapeHtml(params.q)})${hasFilters ? ' بهذه التصفية' : ''}.</p>`,
        hasFilters ? 'التصفية مطبقة' : ''
      ));
    } else {
      blocks.push(`<section class="search-group">
        <h2 class="search-group-title">المفردات</h2>
        <p class="search-empty">اكتب كلمة أو معنى للبحث في ${entries.length} مفردة.</p>
      </section>`);
    }
    blocks.push(group('المحافظات', matchedRegions.length, linkList(matchedRegions)));
    if (matchedProverbs.length) {
      blocks.push(group('الأمثال', matchedProverbs.length, linkList(matchedProverbs.map(function (item) {
        const desc = item.sharh || item.meaning || item.source_label || '';
        return { href: 'proverb/' + item.id + '/', title: item.text, desc: desc.slice(0, 140) };
      }))));
    } else if (query && !proverbs.length) {
      blocks.push(`<section class="search-group">
        <h2 class="search-group-title">الأمثال</h2>
        <p class="search-empty">${escapeHtml(proverbNote || 'لم تُجمع الأمثال بعد.')}</p>
      </section>`);
    }

    results.innerHTML = blocks.filter(Boolean).join('') ||
      '<div class="empty-state"><b>لا نتائج</b>جرّب كلمة أخرى أو أزل التصفية.</div>';
    results.classList.add('is-ready');
    syncUrl(params);
  }

  function fillRegions() {
    const names = Array.from(new Set(entries.map(function (entry) { return entry.region; }))).filter(Boolean);
    regionSelect.innerHTML = '<option value="">كل المناطق</option>' +
      names.map(function (region) {
        return `<option value="${escapeHtml(region)}">${escapeHtml(region)}</option>`;
      }).join('');
  }

  function fillOrigins() {
    const order = ['فصيح', 'فارسية', 'هندية', 'إنجليزية', 'تركية', 'سريانية', 'إيطالية',
      'سواحيلية', 'آرامية', 'عبرانية', 'قبطية', 'مصرية قديمة', 'هيروغليفية', 'مغولية',
      'إفريقية', 'بربرية', 'لارستانية'];
    const present = Array.from(new Set(entries.map(function (entry) { return entry.originLang; }))).filter(Boolean);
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

  input.addEventListener('input', debounce(render, 140));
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
  Promise.all([
    fetchJSON(url('data/dialect.json')),
    fetchJSON(url('data/regions.json')),
    fetchJSON(url('data/proverbs.json')).catch(function () { return { entries: [], note: '' }; })
  ]).then(function (payload) {
    entries = (payload[0] && payload[0].entries) || [];
    regions = (payload[1] && payload[1].regions) || [];
    proverbs = (payload[2] && payload[2].entries) || [];
    proverbNote = (payload[2] && payload[2].note) || '';
    if (noteEl && entries.length) noteEl.textContent = entries.length + ' مفردة في المعجم';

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
  }).catch(function (error) {
    results.innerHTML = '<div class="error-state">' + escapeHtml(error.message) + '</div>';
  });
})();
