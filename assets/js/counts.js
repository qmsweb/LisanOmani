/* عن المشروع — تحديث أعداد المفردات والمناطق الموثّقة من البيانات */

(function () {
  'use strict';

  const wordsCount = document.getElementById('about-words-count');
  const regionsCount = document.getElementById('about-regions-count');

  async function updateCounts() {
    try {
      if (!window.Lisan || !window.Lisan.fetchJSON) return;

      const data = await Promise.all([
        window.Lisan.fetchJSON('data/dialect.json'),
        window.Lisan.fetchJSON('data/regions.json')
      ]);

      const words = (data[0].entries || []).length;
      const documented = (data[1].regions || []).filter(function (region) {
        return region.coverage === 'documented';
      }).length;

      if (wordsCount) wordsCount.textContent = words + ' مفردة';
      if (regionsCount) {
        regionsCount.textContent = documented === 1
          ? 'منطقة موثّقة واحدة'
          : documented + ' مناطق موثّقة';
      }
    } catch (error) {
      /* نبقي الأعداد الثابتة في الصفحة إن تعذّر تحميل البيانات. */
    }
  }

  updateCounts();
})();
