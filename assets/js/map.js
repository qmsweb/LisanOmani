/* الخريطة — مناطق اللهجات */
(function () {
  'use strict';

  const { fetchJSON, escapeHtml, url } = window.Lisan;

  const list = document.getElementById('region-list');
  const detail = document.getElementById('region-detail');
  const mapEl = document.getElementById('map');

  let regions = [];
  let entries = [];
  let map = null;
  let markers = {};
  let activeId = null;

  function wordsHtml(region) {
    const words = entries.filter(function (entry) {
      return entry.region === region.name || entry.region === region.capital ||
        (Array.isArray(region.wilayas) && region.wilayas.indexOf(entry.region) !== -1);
    });
    if (!words.length) return '';

    const shown = words.slice(0, 12);
    const rest = words.length - shown.length;
    const filterValue = entries.some(function (entry) { return entry.region === region.name; })
      ? region.name
      : (region.capital || region.name);
    const more = rest > 0
      ? `<a class="region-word region-word-all" href="${url('dialect/?region=' + encodeURIComponent(filterValue))}">اعرض الكل في المعجم</a>`
      : '';

    return `
      <div class="region-words">
        <span class="region-words-label">مفرداتها في المعجم: ${words.length}</span>
        ${shown.map(function (entry) {
          return `<a class="region-word" href="${url('word/' + encodeURIComponent(entry.id) + '/')}">${escapeHtml(entry.word)}</a>`;
        }).join('')}
        ${more}
      </div>`;
  }

  function detailHtml(region) {
    if (!region) {
      return '<p class="muted">اختر منطقة من القائمة أو من الخريطة لعرض مفرداتها.</p>';
    }
    const note = region.note ? `<p class="region-note">${escapeHtml(region.note)}</p>` : '';
    return `
      <h2 class="region-name">${escapeHtml(region.name)}</h2>
      <p class="region-capital">المركز: ${escapeHtml(region.capital)}</p>${note}${wordsHtml(region)}`;
  }

  function select(id) {
    activeId = id;
    const region = regions.find(function (item) { return item.id === id; });
    detail.innerHTML = detailHtml(region);

    list.querySelectorAll('.region-btn').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.id === id);
    });

    Object.keys(markers).forEach(function (key) {
      const isActive = key === id;
      const item = regions.find(function (region) { return region.id === key; });
      const documented = item && item.coverage === 'documented';
      markers[key].setStyle({
        radius: isActive ? 11 : 8,
        fillColor: isActive ? '#7d2b20' : (documented ? '#a33a2b' : '#b3b8ad'),
        color: isActive ? '#7d2b20' : '#ffffff',
        weight: isActive ? 3 : 2
      });
    });

    if (map && region) map.flyTo([region.lat, region.lng], 7, { duration: .6 });
    if (region && window.innerWidth < 900) mapEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function renderList() {
    list.innerHTML = regions.map(function (region) {
      const capital = region.capital && region.capital !== region.name
        ? `<span class="region-btn-capital">${escapeHtml(region.capital)}</span>`
        : '';
      const status = region.coverage === 'documented'
        ? ''
        : '<span class="region-btn-status">بلا بيانات</span>';
      return `<button type="button" class="region-btn" data-id="${region.id}">
        <span class="region-btn-name">${escapeHtml(region.name)}</span>
        ${capital}${status}
      </button>`;
    }).join('');

    list.querySelectorAll('.region-btn').forEach(function (btn) {
      btn.addEventListener('click', function () { select(btn.dataset.id); });
    });
    list.classList.add('is-ready');
  }

  function showSkeletons() {
    list.innerHTML = Array.from({ length: 6 }, function () {
      return `
        <div class="skeleton-row" aria-hidden="true">
          <div class="skeleton skeleton-row-name"></div>
          <div class="skeleton skeleton-row-capital"></div>
        </div>`;
    }).join('');
  }

  function initMap() {
    if (typeof window.L === 'undefined') {
      mapEl.innerHTML = '<div class="map-fallback">تعذر تحميل الخريطة التفاعلية. يمكنك اختيار المنطقة من القائمة.</div>';
      return;
    }

    const OMAN_BOUNDS = [[15.0, 51.0], [27.4, 60.9]];

    map = L.map(mapEl, {
      scrollWheelZoom: false,
      zoomControl: true,
      minZoom: 6,
      maxZoom: 11,
      maxBounds: OMAN_BOUNDS,
      maxBoundsViscosity: 1.0
    }).setView([20.8, 56.4], 6);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 11,
      noWrap: true,
      bounds: [[14.5, 50.5], [28.0, 61.5]],
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);

    const bounds = [];

    regions.forEach(function (region) {
      bounds.push([region.lat, region.lng]);
      const marker = L.circleMarker([region.lat, region.lng], {
        radius: 8,
        color: '#ffffff',
        weight: 2,
        fillColor: region.coverage === 'documented' ? '#a33a2b' : '#b3b8ad',
        fillOpacity: .92
      }).addTo(map);

      marker.bindTooltip(region.name, { direction: 'top', offset: [0, -6] });
      marker.on('click', function () { select(region.id); });
      markers[region.id] = marker;
    });

    if (bounds.length) {
      map.fitBounds(bounds, { padding: [30, 30] });
    }

    setTimeout(function () { map.invalidateSize(); }, 250);
  }

  function init() {
    showSkeletons();
    Promise.all([
      fetchJSON(url('data/regions.json')),
      fetchJSON(url('data/dialect.json'))
    ]).then(function (data) {
      regions = data[0].regions || [];
      entries = data[1].entries || [];
      renderList();
      detail.innerHTML = detailHtml(null);
      initMap();
    }).catch(function (error) {
      list.innerHTML = '';
      detail.innerHTML = '<div class="error-state">' + escapeHtml(error.message) + '</div>';
    });
  }

  init();
})();
