const EXTRA_MOVES = {
  'Грудь': ['Жим лёжа в Смите','Сведение рук в кроссовере','Разводка гантелей лёжа','Отжимания от пола','Жим в тренажёре сидя'],
  'Спина': ['Становая тяга','Тяга гантелей с упором грудью','Подтягивания в гравитроне','Тяга одной рукой в блоке','Тяга верхнего блока обратным хватом'],
  'Ноги': ['Гакк-приседания','Зашагивания на платформу','Сведение ног в тренажёре','Фронтальные приседания'],
  'Плечи': ['Жим Арнольда','Тяга каната к лицу','Отведение руки в кроссовере','Разведение гантелей в наклоне'],
  'Бицепс': ['Сгибание рук на скамье Скотта','Концентрированные сгибания','Сгибание рук на нижнем блоке','Сгибания на наклонной скамье'],
  'Трицепс': ['Жим лёжа узким хватом','Разгибание рук с канатом','Разгибание руки в наклоне','Разгибание гантели из-за головы','Обратные отжимания от скамьи'],
  'Предплечья': ['Разгибания запястий','Удержание блинов пальцами','Сгибания рук обратным хватом','Вис на перекладине','Вращения кисти с гантелью'],
  'Икры': ['Жим носками в тренажёре','Подъём на носки в Смите','Подъём на носок одной ноги','Подъём на носки с гантелями','Подъём на носки на ступени','Подъём на носки в гакк-тренажёре']
};

const cleanMove = name => normName(name).replace(/ё/g,'е').replace(/\s+/g,' ');
// Синонимы используются только для выбора и сравнения, без миграции истории.
const moveAliases = new Map();
for (const [label, ...variants] of [
  ['Бабочка','Бабочка в тренажёре'],
  ['Жим гантелей лёжа','Жим гантелей'],
  ['Жим штанги лёжа','Жим лёжа'],
  ['Тяга горизонтального блока','Горизонтальная тяга','Горизонтальная тяга блока','Горизонтальная тяга к поясу'],
  ['Вертикальная тяга к груди','Вертикальная тяга','Тяга верхнего блока к груди'],
  ['Вертикальная тяга к спине','Тяга к спине'],
  ['Разгибания ног в тренажёре','Разгибания ног сидя','Разгибания ног'],
  ['Румынская тяга со штангой','Румынская тяга'],
  ['Махи гантелями в стороны','Махи','Махи в стороны'],
  ['Задняя дельта в тренажёре','Задняя дельта'],
  ['Бицепс со штангой','Бицепс с грифом'],
  ['Разгибание гантели из-за головы','Трицепс из-за головы','Сгибание из-за головы'],
  ['Разгибание трицепса на блоке','Сгибание трицепса'],
  ['Молотки с гантелями','Молотки','Молотковые сгибания']
]) {
  for (const variant of [label,...variants]) moveAliases.set(cleanMove(variant),label);
}
const moveKey = name => cleanMove(moveAliases.get(cleanMove(name)) || name);

function movesFor(group, excluded = []) {
  const seen = new Set(excluded.map(ex => moveKey(ex.name)));
  const result = [];
  function add(name) {
    const key = moveKey(name);
    if (!key || seen.has(key)) return;
    seen.add(key);
    result.push(name.trim());
  }
  function collect(day, builtin = false) {
    for (const ex of day.exercises) {
      const label = moveAliases.get(cleanMove(ex.name));
      const muscle = label === 'Молотки с гантелями' ? 'Бицепс' : getExerciseMuscle(ex);
      if (muscle === group) add(builtin === true && label ? label : ex.name);
    }
  }
  state.program.forEach(day => collect(day));
  state.history.forEach(day => collect(day));
  if (plan && (builderMode || !state.program.length)) plan.forEach(day => collect(day));
  PROGRAM_TEMPLATES.forEach(t => t.days.forEach(day => collect(day,true)));
  EXTRA_MOVES[group].forEach(add);
  return result.sort((a,b) => a.localeCompare(b,'ru'));
}

const builderKey = 'ironlog_builder_v20';
let plan = null;
let dayIndex = 0;
let group = MUSCLE_GROUPS[0];
let restSlot=null,moveQuery='';
function blankDay() {
  return { day: newId('d'), title: '', exercises: [] };
}
let builderStep=1, builderName='', builderMode=null;
function savePlan(){
  writeKey(builderKey,{days:plan,step:builderStep,name:builderName,index:dayIndex,mode:builderMode,base:programVersion});
}
function clearWeekBuilder(){
  restSlot=null;moveQuery='';
  plan=null;builderMode=null;builderStep=1;dayIndex=0;builderName='';
  writeKey(builderKey,null);
}
function formatGroups(day) {
  return [...new Set(day.exercises.map(ex => ex.muscle))].join(', ');
}
function plannedSets(ex) {
  return Math.max(1,Math.min(20,Number(ex.defaultSets) || 1));
}

function setCounter(ex,i,day = null) {
  const count = plannedSets(ex);
  const attr = day === null ? `data-i="${i}"` : `data-day-idx="${day}" data-ex-idx="${i}"`;
  const control = day === null ? 'data-op' : 'data-action';
  const field = day === null ? `data-sets="${i}"` : 'data-prog-field="defaultSets"';
  return `<div class="ex-count"><span>Подходы</span>
    <div class="ex-step">
      <button type="button" ${control}="fewer" ${attr} aria-label="Убрать подход" ${count<=1?'disabled':''}>−</button>
      <input ${field} ${attr} aria-label="Количество подходов" type="number" inputmode="numeric" min="1" max="20" value="${count}">
      <button type="button" ${control}="more" ${attr} aria-label="Добавить подход" ${count>=20?'disabled':''}>+</button>
    </div></div>`;
}

function showSetCount(input, count) {
  input.value = count;
  input.previousElementSibling.disabled = count <= 1;
  input.nextElementSibling.disabled = count >= 20;
}

function drawExercises() {
  const panel=document.getElementById('emptyPanelCustom');
  const day=plan[dayIndex];
  const rail=builderHeader()+weekGrid(plan,'exercises',restSlot??day.slot);
  if(restSlot!=null){
    panel.innerHTML=rail+`<div class="wk-rest"><div class="wk-orbit">${iosSymbol('moon')}</div>
      <h3>${weekNames[restSlot]}</h3><p>Сейчас здесь день отдыха.</p>
      <button class="wk-primary" data-w="train-here">${iosSymbol('plus')} Добавить тренировку</button>
      <button class="wk-link" data-w="light-here">Назначить разгрузку</button></div>`;
    syncWeekRail(panel);
    return;
  }
  panel.innerHTML=rail+`
    <div class="wk-head"><strong>${weekNames[day.slot]}</strong>${plan.some(d=>d!==day&&d.exercises.length)?`<button data-op="copy">${iosSymbol("layers")} Копировать из…</button>`:""}</div>
    <input id="bpTitle" value="${escapeHtml(day.title)}" maxlength="70" aria-label="Название тренировки" placeholder="${day.kind==='light'?'Разгрузка':'Название, например «Верх тела»'}">
    <div class="move-plan">${moveRows(day.exercises)}</div>
    ${movePicker(day.exercises,group,moveQuery)}
    <button class="wk-primary" data-op="next">${dayIndex<plan.length-1?"Далее · "+weekNames[plan[dayIndex+1].slot]:"Проверить программу"}</button>`;
  syncWeekRail(panel);
}
function initBuilder() {
  const panel = document.getElementById('emptyPanelCustom');
  function addMove(name,muscle=group) {
    const list = plan[dayIndex].exercises;
    if (!name || list.some(e => moveKey(e.name) === moveKey(name))) return showToast('Выбери другое упражнение','error');
    list.push({ name, muscle, defaultSets: 3 });
    catalogCache=null;
    savePlan();
    const picker=panel.querySelector('.move-picker');
    const before=picker.getBoundingClientRect().top;
    panel.querySelector('.move-plan').innerHTML=moveRows(list);
    const results=picker.querySelector('.bp-list'),scroll=results.scrollTop;
    results.innerHTML=moveResults(list,group,moveQuery);
    results.scrollTop=scroll;
    picker.querySelector('form').reset();
    if(before<innerHeight*.55)window.scrollBy(0,picker.getBoundingClientRect().top-before);
  }
  panel.onsubmit = e => { e.preventDefault(); addMove(e.target.querySelector('input').value.trim()); };
  panel.oninput = e => {
    const el = e.target;
    if(el.matches('.move-search')){
      moveQuery=el.value;
      panel.querySelector('.bp-list').innerHTML=moveResults(plan[dayIndex].exercises,group,moveQuery);
      panel.querySelector('.bp-list').scrollTop=0;
      return;
    }
    if(el.id==='wkName') builderName=el.value;
    else if (el.id === 'bpTitle') plan[dayIndex].title = el.value;
    else if (el.hasAttribute('data-sets')) plan[dayIndex].exercises[el.dataset.sets].defaultSets =
      Math.min(20, Math.max(1, parseInt(el.value,10)||1));
    else return;
    if(el.hasAttribute('data-sets'))refreshMoveTotals(panel,plan[dayIndex].exercises);
    savePlan();
  };
  panel.onchange = e => {
    if (e.target.hasAttribute('data-sets')) showSetCount(e.target, plan[dayIndex].exercises[e.target.dataset.sets].defaultSets);
  };
  panel.onclick = e => {
    const control=e.target.closest('[data-w],[data-slot]');
    if(control)return builderAction(control);
    const btn = e.target.closest('[data-op]');
    if (!btn) return;
    const {op,i,name} = btn.dataset;
    const list = plan[dayIndex].exercises;
    const index = Number(i);
    if (op === 'fewer' || op === 'more') {
      const ex = list[index];
      ex.defaultSets = Math.max(1, Math.min(20, Number(ex.defaultSets) + (op === 'more' ? 1 : -1)));
      showSetCount(btn.parentElement.querySelector('input'), ex.defaultSets);
      refreshMoveTotals(panel,list);
      savePlan();
      return;
    }
    if (op==='add')return addMove(name,btn.dataset.muscle);
    if (op==='group'){
      group=btn.dataset.group;moveQuery='';
      panel.querySelector('.move-picker').outerHTML=movePicker(list,group,moveQuery);
      return;
    }
    if (op==='copy')return builderCopy();
    if (op==='next'){
      if(plan[dayIndex].kind!=='light'&&!list.length)return showToast('Добавь хотя бы одно упражнение','info');
      moveQuery='';
      if(dayIndex+1<plan.length)dayIndex++;
      else builderStep=3;
      return builderRefresh(true);
    }
    if (op === 'remove') {list.splice(index,1);catalogCache=null;}
    if (op === 'up' || op === 'down') list.splice(index+(op==='up'?-1:1),0,list.splice(index,1)[0]);
    savePlan();
    drawPlan();
  };
}

function openScheduleEditor(editing=true){
  restSlot=null;moveQuery='';
  if(state.editingWorkoutId!=null)return;
  if(editing&&!isWeekPlan())editing=false;
  builderMode=editing?'edit':'new';
  plan=editing?structuredClone(state.program):[];
  builderName=editing?(plan[0].planName||''):'';
  builderStep=1;dayIndex=0;
  state.emptySetupTab='custom';
  focusedDay=null;
  savePlan();
  switchTab('workout');
  window.scrollTo(0,0);
}
function restoreBuilder(){
  const data=readKey(builderKey,null,v=>v===null||(Array.isArray(v.days)&&v.days.length<=7&&
    v.days.every(d=>d&&weekNames[d.slot]&&Array.isArray(d.exercises)&&d.exercises.every(ex=>typeof ex?.name==='string'))));
  if(!data || (!data.days.length&&!data.mode&&!data.name) || data.base!==programVersion || (data.mode==='edit'&&!state.program.length))return;
  if(![1,2,3].includes(data.step)||![null,'edit','new'].includes(data.mode))return;
  plan=data.days;builderStep=plan.length?data.step:1;
  dayIndex=plan[data.index]?data.index:0;
  builderName=String(data.name||'');builderMode=data.mode;
  state.emptySetupTab='custom';
}
function builderHeader(){
  const back=builderStep>1?'Назад':state.program.length?'Отмена':'';
  return `<div class="wk-step"><span>Шаг ${builderStep} из 3</span>
    <div>${[1,2,3].map(n=>`<i class="${builderStep>=n?'filled':''}"></i>`).join('')}</div>
    ${back?`<button data-w="back">${back}</button>`:''}</div>`;
}
function builderRefresh(top=false){
  savePlan();drawPlan();
  if(top)window.scrollTo(0,0);
}
function drawPlan(){
  plan??=[];
  if(builderStep===2&&plan.length)return drawExercises();
  const panel=document.getElementById('emptyPanelCustom');
  const review=builderStep===3;
  weekRails.get(panel)?.slider.destroy();weekRails.delete(panel);
  const ex=plan.flatMap(d=>d.exercises),groups=new Map();
  let total=0;
  for(const item of ex){
    const m=getExerciseMuscle(item);
    groups.set(m,(groups.get(m)||0)+plannedSets(item));
    total+=plannedSets(item);
  }
  const editing=builderMode==='edit';
  panel.innerHTML=`${builderHeader()}
    <section class="wk-card">
      <div class="wk-intro"><div><h3>${review?escapeHtml(builderName.trim()||'Моя программа'):'Твоя неделя'}</h3>
      <p>${review?exerciseCount(ex.length)+' · '+planQuantity(total,['подход','подхода','подходов']):'Нажми на день и выбери тип занятия.'}</p></div>
      ${review?dayRing(groups,total,0,false):'<div class="wk-emblem">'+iosSymbol('calendar')+'</div>'}</div>
      ${weekGrid(plan,review?'review':'builder')}
      ${weekCount(plan)}
      ${!review?weekSuggestButton():''}
      ${!review&&editing&&plan.length?exchangeButton():''}
    </section>
    ${review?'':`<label class="wk-name">Название программы<input id="wkName" maxlength="60" placeholder="Моя программа" value="${escapeHtml(builderName)}"></label>`}
    ${review?weekDetails(plan)+exchangeButton():''}
    ${plan.length?'':`<div class="wk-guide">${Object.entries(weekTypes).map(([k,t],i)=>`<div data-kind="${k}">${iosSymbol(weekIcons[k])}<span>${t}<small>${['Упражнения и подходы','Лёгкое занятие или свободная активность','День без тренировки'][i]}</small></span></div>`).join('')}</div>`}
    <button class="wk-primary" data-w="${review?'finish':'continue'}" ${plan.length?'':'disabled'}>${review?(editing?'Сохранить изменения':'Создать программу'):'Продолжить'}</button>
    ${!review&&plan.length?weekDetails(plan):''}`;
}
function builderCopy(){
  const choices=plan.filter(d=>d!==plan[dayIndex]&&d.exercises.length);
  if(!choices.length)return showToast('Сначала заполни другой день','info');
  weekPanel('Скопировать упражнения',weekDetails(choices),(a,b,box)=>{
    const from=choices.find(d=>d.slot===+b.dataset.i);
    box.close();
    const copy=()=>{
      plan[dayIndex].exercises=structuredClone(from.exercises);
      if(!plan[dayIndex].title)plan[dayIndex].title=from.title;
      builderRefresh();
    };
    if(plan[dayIndex].exercises.length)showConfirmModal('Заменить упражнения?','Текущий список будет заменён копией.',copy);
    else copy();
  });
}
function builderAction(btn){
  const a=btn.dataset.w;
  const i=Number(btn.dataset.slot??btn.dataset.i);
  const day=plan.find(d=>d.slot===i);
  function openDay(){restSlot=null;moveQuery='';dayIndex=plan.indexOf(day);builderStep=2;builderRefresh();}
  function move(){
    pickSlot('Перенести или обменять',plan,i,to=>{swapSlots(plan,day,to);builderRefresh();},true);
  }
  function changeKind(){
    chooseKind(i,weekKind(day),kind=>{
      const update=()=>{
        if(kind==='rest')plan.splice(plan.indexOf(day),1);
        else if(day){
          if(day.title===weekTypes[weekKind(day)])day.title='';
          day.kind=kind;
        }else plan.push({...blankDay(),slot:i,kind});
        plan.sort(weekSort);
        dayIndex=0;builderRefresh();
      };
      if(kind==='rest'&&day?.exercises.length){
        weekPanel('Убрать занятие?',weekOption('move','Перенести на другой день','swap')+weekOption('delete','Удалить упражнения этого дня','trash'),(v,b,p)=>{
          p.close();if(v==='move')move();else showConfirmModal('Удалить занятие?',weekNames[i]+' станет днём отдыха.',update);
        });
      }else update();
    });
  }
  if(a==='exchange')return openWeekExchange(true);
  if(a==='suggest'){
    const n=plan.filter(d=>d.kind!=='light').length||3;
    weekPanel('Сколько тренировок в неделю?',`<div class="wk-freq">${weekNames.map((_,j)=>`<button data-w="${j+1}" aria-pressed="${j+1===n}">${j+1}</button>`).join('')}</div>`,
      (v,b,box)=>{
        const train=plan.filter(d=>d.kind!=='light'),light=plan.filter(d=>d.kind==='light');
        box.close();
        if(train.length>+v||+v+light.length>7)return showToast('Сначала освободи дни в расписании','info');
        const slots=weekPresets[+v];
        const available=weekShort.map((_,j)=>j).filter(j=>!slots.includes(j));
        plan=slots.map((slot,j)=>({...train[j]||blankDay(),slot,kind:'train'}));
        for(const d of light){
          const k=Math.max(0,available.indexOf(d.slot));
          plan.push({...d,slot:available.splice(k,1)[0]});
        }
        plan.sort(weekSort);builderRefresh();
      });
    return;
  }
  if(a==='train-here'||a==='light-here'){
    const entry={...blankDay(),slot:restSlot,kind:a==='train-here'?'train':'light'};
    plan.push(entry);plan.sort(weekSort);dayIndex=plan.indexOf(entry);
    restSlot=null;moveQuery='';return builderRefresh();
  }
  if(a==='back'){
    restSlot=null;moveQuery='';
    if(builderStep===1){clearWeekBuilder();switchTab('program');return;}
    builderStep--;return builderRefresh(true);
  }
  if(a==='continue'){builderStep=2;dayIndex=0;return builderRefresh(true);}
  if(a==='finish'){
    const idx=plan.findIndex(d=>d.kind!=='light'&&!d.exercises.length);
    if(idx!==-1){
      builderStep=2;dayIndex=idx;builderRefresh(true);
      return showToast('Добавь упражнение · '+weekNames[plan[idx].slot],'info');
    }
    return installWeek(plan,builderName,builderMode==='edit');
  }
  if(builderStep!==1){
    if(builderStep===2){
      const offset=btn.closest('.wk-grid').previousElementSibling.getBoundingClientRect().bottom+14-
        document.querySelector('.app-header').getBoundingClientRect().bottom;
      if(offset<0)window.scrollBy(0,offset);
    }
    if(day)return openDay();
    restSlot=i;builderStep=2;return builderRefresh();
  }
  if(!day)return changeKind();
  if(a==='item')return openDay();
  weekPanel(weekNames[i],weekOption('kind','Изменить тип дня','pulse')+weekOption('edit','Упражнения','barbell')+
    weekOption('move','Перенести или обменять','swap')+(plan.length<7?weekOption('copy','Скопировать день','layers'):''),
    (v,b,box)=>{
      box.close();
      if(v==='kind')changeKind();
      if(v==='edit')openDay();
      if(v==='move')move();
      if(v==='copy')pickSlot('Куда скопировать?',plan,i,to=>{plan.push(duplicateSlot(day,to));plan.sort(weekSort);builderRefresh();});
    });
}
