import { switchTab } from '../navigation.js';
import { IRONLOG_RELEASE } from '../release.js';
import { updateProgressChartAndPRs } from './progress.js';
import { syncTrainingOptions } from './recovery.js';
import { renderVolumeScreen } from './volume.js';
import { STORAGE_KEYS, state } from '../state.js';
import { writeKey } from '../local-store.js';

function applySeason() {
  syncTrainingOptions();
  const side = state.settings.sideMenu === true;
  document.documentElement.classList.toggle('side-mode',side);
  document.getElementById('sideToggle').checked = side;
  const {theme,winterTheme} = state.settings;
  const choice = ['default','white','winter'].includes(theme) ? theme : winterTheme ? 'winter' : 'default';
  const root = document.documentElement;
  root.dataset.theme = choice;
  root.classList.toggle('winter',choice==='winter');
  root.classList.toggle('dark',choice !== 'white');
  document.querySelector('#themePicker input[value="'+choice+'"]').checked = true;
  document.querySelector('meta[name="theme-color"]').content =
    {white:'#f8f9f8',winter:'#081627',default:'#0c0d10'}[choice];
}

function initHelp() {
  applySeason();
  const picker = document.getElementById('themePicker');
  const choices = picker.querySelectorAll('input');
  let drag;
  picker.onpointerdown = e => {
    if (e.isPrimary && e.button===0) drag={id:e.pointerId,x:e.clientX};
  };
  picker.onpointermove = e => {
    if (drag?.id!==e.pointerId || (!drag.moving && Math.abs(e.clientX-drag.x)<6)) return;
    if (!drag.moving) picker.setPointerCapture(e.pointerId);
    drag.moving=true;
    const rect=picker.getBoundingClientRect();
    drag.index=Math.max(0,Math.min(2,Math.floor(3*(e.clientX-rect.left)/rect.width)));
    picker.style.setProperty('--position',drag.index);
  };
  function finishDrag(e) {
    if (drag?.id!==e.pointerId) return;
    const index=drag.index;
    drag=null;
    picker.style.removeProperty('--position');
    if (index!==undefined && e.type==='pointerup') choices[index].click();
  }
  picker.onpointercancel=picker.onpointerup=picker.onlostpointercapture=finishDrag;
  picker.onchange = e => {
    const theme = e.target.value;
    const next = {...state.settings,theme,winterTheme:theme==='winter'};
    if (writeKey(STORAGE_KEYS.SETTINGS,next)) state.settings = next;
    applySeason();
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

export { applySeason, initHelp, setupRelease };
