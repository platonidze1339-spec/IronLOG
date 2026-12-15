function applySeason() {
  syncTrainingOptions();
  syncRestTimerSetting();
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
    {white:'#f2f2f7',winter:'#091425',default:'#0a0a0c'}[choice];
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
  const guide = document.getElementById('helpGuide');
  const tabs = document.querySelector('.help-tabs');
  const slider = initSegmentSlider(tabs, tab=>{
    for(const button of tabs.querySelectorAll('button')){
      button.setAttribute('aria-pressed',String(button===tab));
      document.getElementById(button.getAttribute('aria-controls')).hidden = button!==tab;
    }
    slider.moveToActive();
  });
  const normalize = s => s.trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ');
  const search = document.getElementById('helpSearch');
  const clear = document.getElementById('helpClear');
  const topics = document.getElementById('helpTopics');
  const list = document.getElementById('helpTopicsList');
  let selected = null;
  const sections = [...guide.querySelectorAll('section')].map((section, index)=>{
    const heading = section.querySelector('h3');
    const title = heading.textContent;
    const icon = iosSymbol(section.dataset.symbolName);
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = icon+'<span>'+title+'</span>';
    button.onclick = ()=>{
      selected = selected===index ? null : index;
      toggleList(false);
      filter();
      topics.focus({preventScroll:true});
    };
    list.append(button);
    heading.innerHTML = '<i>'+icon+'</i><span>'+title+'</span><b></b>';
    const entries = [...section.querySelectorAll('details')].map(item=>({
      item, words:normalize(title+' '+[...item.querySelectorAll('summary,p')].map(node=>node.textContent).join(' '))
    }));
    return {section,title,button,entries,counter:heading.querySelector('b')};
  });
  function toggleList(open){
    list.hidden=!open;
    topics.setAttribute('aria-expanded',String(open));
  }
  function filter(){
    const query = normalize(search.value);
    const words = query.split(' ');
    let total = 0;
    for(const [index,group] of sections.entries()){
      group.button.setAttribute('aria-pressed',String(selected===index));
      let count = 0;
      for(const entry of group.entries){
        entry.item.hidden = (selected!==null && selected!==index) || !words.every(word=>entry.words.includes(word));
        if(!entry.item.hidden) count++;
      }
      group.counter.textContent = count;
      group.section.hidden = !count;
      total += count;
    }
    topics.classList.toggle('selected',selected!==null);
    clear.hidden = !search.value;
    document.getElementById('helpResult').hidden = !query && selected===null;
    const prefix = selected===null ? '' : sections[selected].title+' · ';
    document.getElementById('helpTotal').textContent = prefix+planQuantity(total,['вопрос','вопроса','вопросов']);
    document.getElementById('helpEmpty').hidden = total>0;
  }
  topics.onclick = ()=>toggleList(list.hidden);
  search.oninput = filter;
  clear.onclick = ()=>{search.value='';filter();search.focus()};
  document.getElementById('helpReset').onclick = ()=>{
    search.value='';
    selected=null;
    toggleList(false);
    filter();
    topics.focus({preventScroll:true});
  };
  document.getElementById('helpTimerSettings').onclick = ()=>{
    openProfileDrawer('settings');
    const toggle=document.getElementById('restTimerEnabled');
    toggle.scrollIntoView({block:'nearest'});
    toggle.focus({preventScroll:true});
  };
  for (const node of guide.querySelectorAll('[data-symbol]')) node.innerHTML = iosSymbol(node.dataset.symbol);
  filter();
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
  if(!state.program.length && !state.history.length) {
    try { localStorage.setItem(key,release.build); } catch {}
    return;
  }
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
