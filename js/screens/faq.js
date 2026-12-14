function applySeason() {
  const active = state.settings.winterTheme !== false;
  document.documentElement.classList.toggle('winter',active);
  document.getElementById('winterToggle').checked = active;
  document.querySelector('meta[name="theme-color"]').content = active ? '#081627' : '#0c0d10';
}

function initHelp() {
  applySeason();
  document.getElementById('winterToggle').onchange = e => {
    const next = {...state.settings,winterTheme:e.target.checked};
    if (writeKey(STORAGE_KEYS.SETTINGS,next)) state.settings = next;
    applySeason();
    if (state.profileTab === 'info') renderWeightLogUI();
    if (state.activeTab === 'progress') updateProgressChartAndPRs();
    if (state.activeTab === 'volume') renderVolumeScreen();
  };
  const tabs = document.querySelectorAll('.help-tabs button');
  for (const tab of tabs) tab.onclick = () => {
    for (const button of tabs) {
      button.setAttribute('aria-pressed',String(button===tab));
      document.getElementById(button.getAttribute('aria-controls')).hidden = button!==tab;
    }
  };
  const normalize = s => s.trim().toLowerCase().replace(/ё/g,'е');
  document.getElementById('helpSearch').oninput = e => {
    const words = normalize(e.target.value).split(/\s+/);
    let total = 0;
    for (const section of document.querySelectorAll('#helpGuide section')) {
      let count = 0;
      for (const item of section.querySelectorAll('details')) {
        const text = normalize(item.textContent);
        item.hidden = !words.every(word => text.includes(word));
        if (!item.hidden) count++;
      }
      section.hidden = !count;
      total += count;
    }
    document.getElementById('helpEmpty').hidden = total>0;
  };
}

// Одна сводка для FAQ и первого запуска новой сборки.
function setupRelease(release = IRONLOG_RELEASE) {
  const article = document.getElementById('latestRelease');
  document.getElementById('faqVersion').textContent = 'IronLog · ' + release.version;
  article.querySelector('b').textContent = release.version;
  article.querySelector('h4').textContent = release.title;
  const makeItems = () => release.changes.map(text => {
    const item = document.createElement('li');
    item.textContent = text;
    return item;
  });
  article.querySelector('ul').replaceChildren(...makeItems());

  const key = 'ironlog_seen_release';
  try {
    if (localStorage.getItem(key) === release.build) return;
  } catch (_) {
    // Без доступа к хранилищу оставляем сводку в FAQ.
    return;
  }
  const dialog = document.getElementById('releaseDialog');
  if (dialog.open || typeof dialog.showModal !== 'function') return;
  document.getElementById('releaseVersion').textContent = 'IronLog · ' + release.version;
  document.getElementById('releaseTitle').textContent = release.title;
  document.getElementById('releaseChanges').replaceChildren(...makeItems());
  document.getElementById('releaseHistory').onclick = () => {
    dialog.close();
    switchTab('faq');
    document.querySelector('[aria-controls="helpNews"]').click();
  };
  dialog.showModal();
  try { localStorage.setItem(key, release.build); } catch (_) {
    // При переполненном хранилище не мешаем работе дневника.
  }
}
