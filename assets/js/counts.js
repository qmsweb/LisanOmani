/* عن المشروع — تحديث أعداد المفردات والأمثال والمناطق من البيانات */

(function () {
  'use strict';

  const wordsCount = document.getElementById('about-words-count');
  const proverbsCount = document.getElementById('about-proverbs-count');
  const regionsCount = document.getElementById('about-regions-count');

  async function updateCounts() {
    try {
      if (!window.Lisan || !window.Lisan.fetchJSON) return;

      const data = await Promise.all([
        window.Lisan.fetchJSON('data/dialect.json'),
        window.Lisan.fetchJSON('data/proverbs.json'),
        window.Lisan.fetchJSON('data/regions.json')
      ]);

      const words = (data[0].entries || []).length;
      const proverbs = (data[1].entries || []).length;
      const regions = (data[2].regions || []).length;

      if (wordsCount) wordsCount.textContent = words + ' مفردة';
      if (proverbsCount) proverbsCount.textContent = proverbs + ' مثل';
      if (regionsCount) regionsCount.textContent = regions + ' منطقة';
    } catch (error) {
      /* نبقي الأعداد الثابتة في الصفحة إن تعذّر تحميل البيانات. */
    }
  }

  updateCounts();
})();
