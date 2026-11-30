(() => {
  const controls = document.querySelector('[data-catalog-controls]');
  if (!controls) return;

  const keyword = controls.querySelector('[data-catalog-keyword]');
  const year = controls.querySelector('[data-catalog-year]');
  const reset = controls.querySelector('[data-catalog-reset]');
  const count = document.querySelector('[data-catalog-count]');
  const empty = document.querySelector('[data-catalog-empty]');

  const normalize = (text) => text.normalize('NFKC').toLowerCase()
    .replace(/[\p{P}\p{Z}\s]+/gu, ' ').trim();

  const entries = [...document.querySelectorAll('[data-catalog-entry]')].map((element) => ({
    element,
    year: element.dataset.year,
    searchText: normalize(element.textContent),
  }));

  function update() {
    const terms = normalize(keyword.value).split(' ').filter(Boolean);
    const selectedYear = year?.value;
    let matches = 0;
    for (const entry of entries) {
      const visible = (!selectedYear || entry.year === selectedYear)
        && terms.every((term) => entry.searchText.includes(term));
      entry.element.hidden = !visible;
      if (visible) matches += 1;
    }
    const label = terms.length || selectedYear ? `显示 ${matches} 篇，共 ${entries.length} 篇` : `共 ${entries.length} 篇`;
    if (count.textContent !== label) count.textContent = label;
    empty.hidden = matches !== 0;
  }

  controls.addEventListener('submit', (event) => {
    event.preventDefault();
    update();
  });
  keyword.addEventListener('input', (event) => {
    if (!event.isComposing) update();
  });
  keyword.addEventListener('compositionend', update);
  year?.addEventListener('change', update);
  reset.addEventListener('click', () => {
    keyword.value = '';
    if (year) year.value = '';
    update();
    keyword.focus();
  });

  update();
  controls.hidden = false;
})();
