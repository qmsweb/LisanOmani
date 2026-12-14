/* أعداد الأقسام والمصادر — تُقرأ من ملفات البيانات لا من الصفحة */

(function () {
  'use strict';

  const wordsCount = document.getElementById('about-words-count');
  const regionsCount = document.getElementById('about-regions-count');
  const loanCount = document.getElementById('sources-loan-count');
  const classicalCount = document.getElementById('sources-classical-count');
  const dhofarCount = document.getElementById('sources-dhofar-count');

  async function updateCounts() {
    try {
      if (!window.Lisan || !window.Lisan.fetchJSON) return;

      const data = await Promise.all([
        window.Lisan.fetchJSON(window.Lisan.url('data/dialect.json')),
        window.Lisan.fetchJSON(window.Lisan.url('data/regions.json'))
      ]);

      const entries = data[0].entries || [];
      const words = entries.length;
      const documented = (data[1].regions || []).filter(function (region) {
        return region.coverage === 'documented';
      }).length;

      if (loanCount) {
        const loan = entries.filter(function (entry) { return entry.type === 'دخيل'; }).length;
        loanCount.textContent = loan + ' مفردة';
      }
      if (classicalCount) {
        const classical = entries.filter(function (entry) { return entry.type === 'فصيح'; }).length;
        classicalCount.textContent = classical + ' مفردة';
      }
      if (dhofarCount) {
        const dhofar = entries.filter(function (entry) { return entry.region === 'ظفار'; }).length;
        dhofarCount.textContent = dhofar + ' مفردة';
      }

      if (wordsCount) wordsCount.textContent = words + ' مفردة';
      if (regionsCount) {
        regionsCount.textContent = documented === 1
          ? 'منطقة موثّقة واحدة'
          : (documented === 2 ? 'منطقتان موثّقتان' : documented + ' مناطق موثّقة');
      }
    } catch (error) {
      /* نبقي الأعداد الثابتة في الصفحة إن تعذّر تحميل البيانات. */
    }
  }

  updateCounts();
})();
