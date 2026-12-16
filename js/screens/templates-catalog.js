// Карточки используют исходные шаблоны, включая порядок упражнений и ID.
const planTitles=['Верх тела','Всё тело','Верх / Низ','Push / Pull / Legs','Сплит Арнольда','Бро-сплит','Низ / Верх','Всё тело для женщин','Низ / Верх · Баланс','Акцент на ягодицы','Старт в зале'];
const planTints=['#baff42','#4aa9ff','#ff823c','#a87cff','#ff4566','#39d9a1','#fa72ad','#4cbaff','#ffbb3c','#b48bff','#50dfd6'];
const iosIcons={
  moon:'<path d="M20.7 14.5A9 9 0 0 1 9.5 3.3a9 9 0 1 0 11.2 11.2Z"/>',
  skip:'<path d="m5 5 10 7-10 7zM19 5v14"/>',
  person:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 0 1 16 0"/>',
  height:'<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4M3 3h2m14 0h2M3 21h2m14 0h2"/>',
  scale:'<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M7 9q5-4 10 0m-5 3 2-3"/>',
  trend:'<path d="m3 17 6-7 4 4 8-9m-6 0h6v6"/>',
  star:'<path d="m12 2.8 3 6 6.5 1-4.8 4.7 1.2 6.5-5.9-3-5.9 3 1.2-6.5-4.8-4.7 6.5-1z"/>',
  sidebar:'<rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="M9 4v16"/>',
  pulse:'<path d="M2 12h5l3-9 4 18 3-9h5"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4.5 2.6C12 12.5 12 13 12 14m0 3h.01"/>',
  search:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  cup:'<path d="M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3q0 7 5 6m9-6h4q0 7-5 6M12 14v6m-5 1h10"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  pencil:'<path d="M15 5l4 4M4 20l5-1L21 7a2.8 2.8 0 0 0-4-4L5 15z"/>',
  tiles:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3m-10 0 1 13q.2 2 2 2h8q1.8 0 2-2l1-13M10 10v7m4-7v7"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  upload:'<path d="M12 15V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  archive:'<rect x="2.5" y="3" width="19" height="5" rx="1.5"/><path d="M4 8v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"/>',
  share:'<path d="M12 14V2M8 6l4-4 4 4M8 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2"/>',
  table:'<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18M3 14.5h18M10 9v11"/>',
  barbell:'<path transform="rotate(-38 12 12)" stroke-width="2.6" d="M2 9v6m4.5-9v12m11-12v12M22 9v6M7 12h10"/>',
  check:'<path stroke-width="2.6" d="M5 12l4 4L19 6"/>',
  history:'<path d="M3 11a9 9 0 1 1 2.5 7M3 5v6h6m3-4v5l3 2"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="4"/><path d="M7.5 3v4m9-4v4M3 10h18"/>',
  layers:'<path d="M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  more:'<path stroke-width="4" d="M5 12h.01M12 12h.01M19 12h.01"/>',
  swap:'<path d="M3 8h17l-5-5m6 13H4l5 5"/>',
  next:'<path d="M9 5l7 7-7 7"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',
  play:'<path fill="currentColor" d="M6 4a1 1 0 0 1 1.5-.85l13 8a1 1 0 0 1 0 1.7l-13 8A1 1 0 0 1 6 20z"/>',
  flame:'<path fill="currentColor" stroke="none" d="M11 1c1 6-7 8-7 14a8 8 0 1 0 16 0c0-4-1.6-6.2-3-7.5 0 2-1 3.2-2 3.5.8-4.8-2.2-8.5-4-10M9 18c0-2 2-3 3-5 0 2 3 3 3 5a3 3 0 0 1-6 0" fill-rule="evenodd"/>',
  down:'<path d="M6 9l6 6 6-6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
};
const iosSymbolCache = Object.create(null);
function iosSymbol(name){
  return iosSymbolCache[name] || (iosSymbolCache[name] = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+iosIcons[name]+'</svg>');
}
// Доли рабочих подходов в плане дня и в недельной сводке.
function muscleRingArcs(groups, total, completed = null) {
  if (!total) return '';
  let offset = 0;
  const circle = (part, at, muscle) =>
    `<circle cx="40" cy="40" r="35" pathLength="100" stroke-dasharray="${part} 100"
      stroke-dashoffset="${-at}" ${muscle ? `data-muscle="${escapeHtml(muscle)}"` : ''}/>`;
  const arcs = [];
  if (completed !== null) {
    if (completed) arcs.push(circle(completed / total * 100, 0));
  } else {
    for (const [muscle, count] of groups) {
      const part = 100 * count / total;
      const gap = groups.size > 1 ? Math.min(1.7, part / 5) : 0;
      arcs.push(circle(part - gap, offset + gap / 2, muscle));
      offset += part;
    }
  }
  return arcs.join('');
}
function quantityForm(n,forms){
  return forms[n%100>10&&n%100<15?2:n%10===1?0:n%10>1&&n%10<5?1:2];
}
function planQuantity(n,forms){return n+' '+quantityForm(n,forms)}
function exerciseCount(n){return planQuantity(n,['упражнение','упражнения','упражнений'])}
function planDays(n){return planQuantity(n,['день','дня','дней'])}
function planTotal(tpl){return tpl.days.reduce((n,d)=>n+d.exercises.length,0)}
function planArtwork(i){
  return '<span class="plan-art" style="--art:'+planTints[i]+'"><img alt="" src="./assets/lift-'+i+'.webp"></span>';
}
function buildSingleTemplateCardHtml(tpl) {
  const i=PROGRAM_TEMPLATES.indexOf(tpl);
  return `<button class="plan-row" type="button" data-action="toggle-tpl-preview" data-tpl-id="${tpl.id}" data-kind="${tpl.category}" data-days="${tpl.days.length}" aria-haspopup="dialog">
    ${planArtwork(i)}<span class="plan-copy"><strong>${planTitles[i]||escapeHtml(tpl.name)}</strong>
    <span><span>${planDays(tpl.days.length)}<span class="per-week"> в неделю</span></span><i></i>${exerciseCount(planTotal(tpl))}</span></span>${iosSymbol('next')}</button>`;
}
function planHero({kicker,title,info,actions,ring='',art=0}){
  return `<div class="plan-hero${ring?' in-plan':''}">
    ${ring ? '' : `<div class="hero-graphic" data-art="${art}" aria-hidden="true"><img src="./assets/lift-${art}.webp" fetchpriority="high" alt=""></div>`}
    <div class="hero-copy">${ring}<div class="hero-kicker">${kicker}</div>
    <h3>${title}</h3><div class="plan-meta">${info}</div>
    <div class="hero-actions">${actions}</div></div></div>`;
}
const planGroups = {all:'Все',general:'Мужские',women:'Женские'};
function planCatalogHeroHtml(filter){
  const plans=PROGRAM_TEMPLATES.filter(t=>filter==='all'||t.category===filter);
  const tpl=plans[0], i=PROGRAM_TEMPLATES.indexOf(tpl);
  return planHero({
    kicker:iosSymbol('flame')+'Выбор ZeriLl',
    art:i,title:planTitles[i],
    info:`<span>${iosSymbol('calendar')}${planDays(tpl.days.length)} в неделю</span><span>${iosSymbol('layers')}${exerciseCount(planTotal(tpl))}</span>`,
    actions:`<button class="main-action" type="button" data-action="apply-template" data-tpl-id="${tpl.id}">Выбрать программу</button>
    <button class="more-action" type="button" data-action="toggle-tpl-preview" aria-haspopup="dialog" data-tpl-id="${tpl.id}">Подробнее</button>`
  });
}
function planCatalogGroupsHtml(filter){
  const plans=PROGRAM_TEMPLATES.filter(t=>filter==='all'||t.category===filter);
  return ['general','women'].map(kind=>{
    const rows=plans.slice(1).filter(t=>t.category===kind);
    if(!rows.length) return '';
    return `<section class="plan-group">${filter==='all'?'<h4>'+planGroups[kind]+'</h4>':''}
      <div class="plan-grid">${rows.map(buildSingleTemplateCardHtml).join('')}</div></section>`;
  }).join('');
}
function planCatalog(filter){
  return `<div id="catalogHero">${planCatalogHeroHtml(filter)}</div>
    <div class="catalog-head"><h3>${iosSymbol('layers')}Готовые программы</h3></div>
    <div id="libraryFilter" role="group" aria-label="Фильтр программ">
      ${Object.entries(planGroups).map(([id,label])=>`<button type="button" data-kind="${id}" aria-pressed="${filter===id}">${label}</button>`).join('')}
    </div>
    <div id="catalogGroups">${planCatalogGroupsHtml(filter)}</div>`;
}
let librarySlider;
function initLibraryFilter(){
  librarySlider?.destroy();
  const bar=document.getElementById('libraryFilter');
  if (!bar) return;
  librarySlider=initSegmentSlider(bar,button=>{
    const kind=button.dataset.kind;
    for (const option of bar.children) option.setAttribute('aria-pressed',String(option===button));
    librarySlider.moveToActive();
    document.getElementById('catalogHero').innerHTML=planCatalogHeroHtml(kind);
    document.getElementById('catalogGroups').innerHTML=planCatalogGroupsHtml(kind);
  });
}
function buildTemplatesCardsHtml(prefix) {
  if(prefix==='home')return planCatalog('all');
  return '<div class="plan-grid">'+PROGRAM_TEMPLATES.map(buildSingleTemplateCardHtml).join('')+'</div>';
}
function showPlanSheet(tpl){
  const sheet=document.getElementById('planSheet'),i=PROGRAM_TEMPLATES.indexOf(tpl);
  const target=document.getElementById('sheetContents');
  target.innerHTML=`<header>${planArtwork(i)}<div><h2 id="planSheetTitle">${planTitles[i]}</h2><p>${planDays(tpl.days.length)} в неделю · ${exerciseCount(planTotal(tpl))}</p></div></header>
    <p>${escapeHtml(tpl.description)}</p><div class="sheet-days">${tpl.days.map((d,k)=>`
      <details ${k===0?'open':''}><summary><span>${escapeHtml(d.title)}<small>${escapeHtml(d.muscles)}</small></span>${iosSymbol('down')}</summary>
      ${d.exercises.map(ex=>`<div><span>${escapeHtml(ex.name)}</span><small>${planQuantity(ex.defaultSets,['подход','подхода','подходов'])}</small></div>`).join('')}</details>`).join('')}</div>
    <footer><button type="button" class="main-action" data-action="apply-template">Выбрать программу</button></footer>`;
  target.querySelector('[data-action="apply-template"]').onclick=()=>{sheet.close();applyProgramTemplate(tpl.id)};
  if(!sheet.open) sheet.showModal();
  sheet.scrollTop=0;
}

function applyProgramTemplate(templateId) {
  const tpl = PROGRAM_TEMPLATES.find(t => t.id === templateId);
  if (!tpl) return;

  if(state.editingWorkoutId!=null) return showToast('Сначала заверши редактирование тренировки','info');
  const doApply = async () => {
    if(!await changeProgram(()=>{
    const previous=state.program;
    state.program = JSON.parse(JSON.stringify(tpl.days));
    const stamp = newId('d');
    state.program.forEach((d, i) => { d.day = `${stamp}_${i}`; });
    for(const d of state.program) for(const ex of d.exercises)
      if(!ex.id) ex.id=findExerciseIdByName(ex.name,state.program,[]) ||
        findExerciseIdByName(ex.name,previous,state.history) || newId('ex');
    state.activeDay = state.program[0] ? state.program[0].day : null;
    state.drafts = {};
    })) return;
    editingDays.clear();
    openProgramDays.clear();
    closeProfileDrawer();
    switchTab('workout');
    showToast(`Выбрана программа «${planTitles[PROGRAM_TEMPLATES.indexOf(tpl)]}»`);
  };

  if (state.program.length > 0) {
    showConfirmModal(
      `Установить «${tpl.name}»?`,
      'Текущий список дней и упражнений будет заменён выбранным шаблоном. Незаконченные тренировки будут сброшены. Сохранённая история останется на месте.',
      doApply
    );
  } else {
    doApply();
  }
}


function initTemplateEvents() {
  document.querySelectorAll('.empty-setup-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      state.emptySetupTab = btn.dataset.emptyTab;
      renderEmptySetupTabs();
    });
  });

  initBuilder();
  document.getElementById('editPlan').onclick=()=>switchTab('program');
  const sheet=document.getElementById('planSheet');
  sheet.querySelector('.sheet-close').onclick=()=>sheet.close();
  sheet.onclick=e=>{
    if(e.target!==sheet) return;
    const r=sheet.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) sheet.close();
  };
  // Делегация кликов по карточкам шаблонов
  ['emptyTemplatesList', 'profileTemplatesList'].forEach(containerId => {
    document.getElementById(containerId).addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'toggle-tpl-preview') {
        const tpl=PROGRAM_TEMPLATES.find(t=>t.id===btn.dataset.tplId);
        if(tpl) showPlanSheet(tpl);
      } else if (btn.dataset.action === 'apply-template') {
        applyProgramTemplate(btn.dataset.tplId);
      }
    });
  });
}
