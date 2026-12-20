/* الخريطة 2 — حدود المحافظات، لوحة غنية، جولة، وروابط عميقة */
(function () {
  'use strict';

  const { fetchJSON, escapeHtml, url } = window.Lisan;

  const list = document.getElementById('region-list');
  const detail = document.getElementById('region-detail');
  const mapEl = document.getElementById('map');
  const hint = document.getElementById('map-hint');
  const tourStart = document.getElementById('tour-start');
  const tourBar = document.getElementById('tour-bar');
  const tourStep = document.getElementById('tour-step');
  const tourName = document.getElementById('tour-name');
  const tourPrev = document.getElementById('tour-prev');
  const tourNext = document.getElementById('tour-next');
  const tourExit = document.getElementById('tour-exit');

  const ACCENT = '#a33a2b';
  const ACCENT_DARK = '#7d2b20';
  const MUTED_FILL = '#b3b8ad';

  let regions = [];
  let entries = [];
  let geo = null;
  let map = null;
  let layers = {};        // id -> GeoJSON layer
  let markers = {};       // fallback only
  let labels = {};        // id -> divIcon marker
  let geoBounds = null;
  let activeId = null;
  let tourIndex = -1;
  let maxCount = 1;

  /* ---------- البيانات ---------- */

  function regionWords(region) {
    return entries.filter(function (entry) {
      return entry.region === region.name || entry.region === region.capital ||
        (Array.isArray(region.wilayas) && region.wilayas.indexOf(entry.region) !== -1);
    });
  }

  function filterValue(region) {
    return entries.some(function (entry) { return entry.region === region.name; })
      ? region.name
      : (region.capital || region.name);
  }

  function fillOpacity(id) {
    const region = regions.find(function (r) { return r.id === id; });
    if (!region) return .2;
    const count = regionWords(region).length;
    const ratio = maxCount > 0 ? count / maxCount : 0;
    return 0.16 + 0.42 * ratio;
  }

  function iconHtml(region) {
    return `<b>${escapeHtml(region.name)}</b><span>${regionWords(region).length} مفردة</span>`;
  }

  function styleFor(id, state) {
    const region = regions.find(function (r) { return r.id === id; });
    const documented = region && region.coverage === 'documented';
    const base = {
      color: '#ffffff',
      weight: 1.1,
      opacity: 1,
      fillColor: documented ? ACCENT : MUTED_FILL,
      fillOpacity: fillOpacity(id),
      className: 'm2-region'
    };
    if (state === 'hover') {
      base.weight = 2.2;
      base.fillOpacity = Math.min(.72, base.fillOpacity + .14);
    } else if (state === 'active') {
      base.color = ACCENT_DARK;
      base.weight = 2.6;
      base.fillOpacity = Math.min(.78, base.fillOpacity + .26);
    }
    return base;
  }

  /* ---------- اللوحة الجانبية ---------- */

  function featuredHtml(region, words) {
    const picked = words.filter(function (entry) { return entry.meaning; }).slice(0, 3);
    if (!picked.length) return '';
    return `
      <div class="m2-featured">
        ${picked.map(function (entry) {
          return `<a class="m2-feat" href="${url('word/' + encodeURIComponent(entry.id) + '/')}">
            <span class="m2-feat-word">${escapeHtml(entry.word)}</span>
            <span class="m2-feat-meaning">${escapeHtml(entry.meaning)}</span>
          </a>`;
        }).join('')}
      </div>`;
  }

  function detailHtml(region) {
    if (!region) {
      return `
        <div class="m2-intro">
          <p>اختر محافظة من القائمة أو من الخريطة لعرض مفرداتها وتوصيف موجز لها.</p>
          <p>أو ابدأ <strong>جولة موجزة</strong> تنتقل بك بين محافظات السلطنة واحدةً تلو الأخرى.</p>
          <button type="button" class="m2-btn m2-btn-primary m2-cta-tour">ابدأ الجولة</button>
        </div>`;
    }

    const words = regionWords(region);
    const wilayaCount = Array.isArray(region.wilayas) && region.wilayas.length
      ? region.wilayas.length
      : 1;
    const note = region.note ? `<p class="region-note">${escapeHtml(region.note)}</p>` : '';
    const ask = url('ai/?ask=' + encodeURIComponent('عرّفني بلهجة ' + region.name + ' في اللهجة العمانية وبعض مفرداتها.'));
    const browse = url('dialect/?region=' + encodeURIComponent(filterValue(region)));

    return `
      <h2 class="region-name">${escapeHtml(region.name)}</h2>
      <p class="region-capital">المركز: ${escapeHtml(region.capital)}</p>
      <div class="m2-stats">
        <span class="m2-stat"><b>${words.length}</b> مفردة</span>
        <span class="m2-stat"><b>${wilayaCount}</b> ولاية</span>
        ${region.coverage === 'documented' ? '<span class="m2-stat">لهجة موثّقة</span>' : ''}
      </div>
      ${note}
      ${featuredHtml(region, words)}
      <div class="m2-actions">
        <a class="m2-btn" href="${browse}">تصفّح مفردات المنطقة</a>
        <a class="m2-btn" href="${ask}">اسأل ابن فارس عن لهجة ${escapeHtml(region.name)}</a>
      </div>`;
  }

  function renderList() {
    list.innerHTML = regions.map(function (region) {
      const capital = region.capital && region.capital !== region.name
        ? `<span class="region-btn-capital">${escapeHtml(region.capital)}</span>`
        : '';
      return `<button type="button" class="region-btn" data-id="${region.id}">
        <span class="region-btn-name">${escapeHtml(region.name)}</span>
        ${capital}
      </button>`;
    }).join('');

    list.querySelectorAll('.region-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        select(btn.dataset.id, { scroll: true });
      });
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

  /* ---------- الاختيار والروابط العميقة ---------- */

  function updateLabels() {
    if (!map) return;
    const zoomed = map.getZoom() >= 8;
    Object.keys(labels).forEach(function (id) {
      const el = labels[id].getElement();
      if (!el) return;
      el.style.display = (zoomed || id === activeId) ? '' : 'none';
    });
  }

  function select(id, opts) {
    opts = opts || {};
    const region = regions.find(function (item) { return item.id === id; });
    if (!region) return;
    activeId = id;

    detail.innerHTML = detailHtml(region);
    const cta = detail.querySelector('.m2-cta-tour');
    if (cta) cta.addEventListener('click', function () { startTour(); });

    list.querySelectorAll('.region-btn').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.id === id);
    });

    Object.keys(layers).forEach(function (key) {
      layers[key].setStyle(styleFor(key, key === id ? 'active' : 'base'));
    });
    Object.keys(markers).forEach(function (key) {
      const regionItem = regions.find(function (r) { return r.id === key; });
      const documented = regionItem && regionItem.coverage === 'documented';
      markers[key].setStyle({
        radius: key === id ? 11 : 8,
        fillColor: key === id ? ACCENT_DARK : (documented ? ACCENT : MUTED_FILL),
        color: key === id ? ACCENT_DARK : '#ffffff',
        weight: key === id ? 3 : 2
      });
    });

    updateLabels();

    if (map && !opts.noFly) {
      const targetZoom = Math.max(map.getZoom(), 7);
      if (Math.abs(targetZoom - map.getZoom()) < 0.01 && opts.duration) {
        map.panTo([region.lat, region.lng], { duration: opts.duration, animate: true });
      } else {
        map.flyTo([region.lat, region.lng], targetZoom, { duration: opts.duration || .9 });
      }
    }

    if (!opts.noHistory) {
      try {
        history.pushState({ region: id }, '', '#' + encodeURIComponent(id));
      } catch (e) { /* ignore */ }
    }

    if (opts.scroll && window.innerWidth < 900) {
      mapEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function idFromLocation() {
    const hash = decodeURIComponent((window.location.hash || '').replace(/^#/, ''));
    if (hash) return hash;
    try {
      return new URLSearchParams(window.location.search).get('region') || '';
    } catch (e) { return ''; }
  }

  function syncFromLocation() {
    const id = idFromLocation();
    if (id && regions.some(function (r) { return r.id === id; })) {
      select(id, { noHistory: true, noFly: true, duration: .6 });
    }
  }

  /* ---------- الجولة ---------- */

  const TOUR_ORDER = [
    'musandam', 'north-batinah', 'south-batinah', 'dhahirah', 'dakhiliyah',
    'muscat', 'north-sharqiyah', 'sur', 'wusta', 'dhofar'
  ];

  function tourRegions() {
    const ordered = TOUR_ORDER.map(function (id) {
      return regions.find(function (r) { return r.id === id; });
    }).filter(Boolean);
    regions.forEach(function (region) {
      if (ordered.indexOf(region) === -1) ordered.push(region);
    });
    return ordered;
  }

  let tourList = [];

  function startTour() {
    if (!regions.length) return;
    tourList = tourRegions();
    const start = activeId
      ? Math.max(0, tourList.findIndex(function (r) { return r.id === activeId; }))
      : 0;
    document.body.classList.add('m2-touring');
    tourBar.hidden = false;
    goTour(start);
  }

  function goTour(index) {
    if (!tourList.length) tourList = tourRegions();
    tourIndex = (index + tourList.length) % tourList.length;
    const region = tourList[tourIndex];
    tourStep.textContent = (tourIndex + 1) + ' / ' + tourList.length;
    tourName.textContent = region.name;
    select(region.id, { noHistory: true, noFly: true });
    if (map) map.flyTo([region.lat, region.lng], 7, { duration: 1.1 });
    try {
      history.replaceState({ region: region.id }, '', '#' + encodeURIComponent(region.id));
    } catch (e) { /* ignore */ }
    if (window.innerWidth < 900) {
      mapEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function exitTour() {
    tourBar.hidden = true;
    document.body.classList.remove('m2-touring');
    tourIndex = -1;
    if (map && geoBounds) map.flyToBounds(geoBounds, { padding: [24, 24], duration: .9 });
  }

  /* ---------- الخريطة ---------- */

  function enableWheel() {
    if (!map) return;
    map.scrollWheelZoom.enable();
    if (hint) hint.hidden = true;
  }

  function addLabels() {
    regions.forEach(function (region) {
      const marker = L.marker([region.lat, region.lng], {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          className: 'm2-label',
          html: `<span class="m2-label-in">${escapeHtml(region.name)}</span>`,
          iconSize: null
        })
      }).addTo(map);
      labels[region.id] = marker;
    });
  }

  function fallbackMarkers() {
    const bounds = [];
    regions.forEach(function (region) {
      bounds.push([region.lat, region.lng]);
      const marker = L.circleMarker([region.lat, region.lng], {
        radius: 8,
        color: '#ffffff',
        weight: 2,
        fillColor: region.coverage === 'documented' ? ACCENT : MUTED_FILL,
        fillOpacity: .92
      }).addTo(map);
      marker.bindTooltip(iconHtml(region), { direction: 'top', offset: [0, -6], className: 'm2-tip' });
      marker.on('click', function () { select(region.id); });
      markers[region.id] = marker;
    });
    if (bounds.length) map.fitBounds(bounds, { padding: [30, 30] });
  }

  function initMap() {
    if (typeof window.L === 'undefined') {
      mapEl.innerHTML = '<div class="map-fallback">تعذر تحميل الخريطة التفاعلية. يمكنك اختيار المنطقة من القائمة.</div>';
      return;
    }

    const OMAN_BOUNDS = [[15.0, 51.0], [27.4, 61.0]];

    map = L.map(mapEl, {
      scrollWheelZoom: false,
      zoomControl: true,
      minZoom: 6,
      maxZoom: 10,
      maxBounds: OMAN_BOUNDS,
      maxBoundsViscosity: .9
    }).setView([20.8, 56.4], 6);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 10,
      noWrap: true,
      bounds: [[14.5, 50.5], [28.0, 61.5]],
      className: 'm2-tiles',
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    map.attributionControl.addAttribution('حدود المحافظات © GADM');

    map.on('zoomend', updateLabels);
    mapEl.addEventListener('click', enableWheel, { once: true });
    if (hint) hint.addEventListener('click', enableWheel);

    if (geo && geo.features && geo.features.length) {
      const layer = L.geoJSON(geo, {
        style: function (feature) { return styleFor(feature.properties.id, 'base'); },
        onEachFeature: function (feature, featureLayer) {
          const id = feature.properties.id;
          layers[id] = featureLayer;
          featureLayer.bindTooltip(iconHtml(regions.find(function (r) { return r.id === id; }) || feature.properties), {
            sticky: true,
            direction: 'top',
            className: 'm2-tip'
          });
          featureLayer.on('click', function () { select(id); });
          featureLayer.on('mouseover', function () {
            if (id !== activeId) featureLayer.setStyle(styleFor(id, 'hover'));
          });
          featureLayer.on('mouseout', function () {
            if (id !== activeId) featureLayer.setStyle(styleFor(id, 'base'));
          });
        }
      }).addTo(map);
      geoBounds = layer.getBounds();
      map.fitBounds(geoBounds, { padding: [24, 24] });
      addLabels();
      updateLabels();
    } else {
      fallbackMarkers();
    }

    setTimeout(function () { map.invalidateSize(); }, 250);
  }

  /* ---------- الإقلاع ---------- */

  function init() {
    showSkeletons();
    Promise.all([
      fetchJSON(url('data/regions.json')),
      fetchJSON(url('data/dialect.json')),
      fetchJSON(url('assets/geo/oman-governorates.geojson')).catch(function () { return null; })
    ]).then(function (data) {
      regions = data[0].regions || [];
      entries = data[1].entries || [];
      geo = data[2];
      maxCount = regions.reduce(function (max, region) {
        return Math.max(max, regionWords(region).length);
      }, 1);

      renderList();
      detail.innerHTML = detailHtml(null);
      const cta = detail.querySelector('.m2-cta-tour');
      if (cta) cta.addEventListener('click', function () { startTour(); });
      initMap();

      tourStart.addEventListener('click', startTour);
      tourPrev.addEventListener('click', function () { goTour(tourIndex - 1); });
      tourNext.addEventListener('click', function () { goTour(tourIndex + 1); });
      tourExit.addEventListener('click', exitTour);

      window.addEventListener('popstate', syncFromLocation);
      window.addEventListener('hashchange', syncFromLocation);
      document.addEventListener('keydown', function (event) {
        if (tourIndex < 0) return;
        if (event.key === 'Escape') exitTour();
        else if (event.key === 'ArrowLeft') goTour(tourIndex + 1);
        else if (event.key === 'ArrowRight') goTour(tourIndex - 1);
      });

      syncFromLocation();
    }).catch(function (error) {
      list.innerHTML = '';
      detail.innerHTML = '<div class="error-state">' + escapeHtml(error.message) + '</div>';
    });
  }

  init();
})();
