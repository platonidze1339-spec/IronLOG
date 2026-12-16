// Номер слота 0–6 всегда относится к локальной неделе. day остаётся постоянным ID.
const weekNames = ['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'];
const weekShort = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const weekTypes = {train:'Тренировка',light:'Разгрузка',rest:'Отдых'};
const weekIcons = {train:'barbell',light:'pulse',rest:'moon'};
const weekPresets = [[],[0],[0,3],[0,2,4],[0,1,3,4],[0,1,2,4,5],[0,1,2,3,4,5],[0,1,2,3,4,5,6]];
const weekDay = (iso=getTodayISO()) => (parseISODateLocal(iso).getDay()+6)%7;
function weekShift(iso,n) {
  const d=parseISODateLocal(iso);
  d.setDate(d.getDate()+n);
  return formatISODate(d);
}
const weekStart = (iso=getTodayISO()) => weekShift(iso,-weekDay(iso));
const weekIso = (slot,iso=getTodayISO()) => weekShift(weekStart(iso),slot);
const weekSlot = (d,monday=weekStart()) => d.once?.week===monday ? d.once.slot : d.slot;
const weekKind = d => !d?'rest':d.kind==='light'?'light':'train';
const isWeekPlan = (days=state.program) => days.length>0 && days.every(d=>Number.isInteger(d.slot)&&weekNames[d.slot]);
const weekTitle = d => d?.title || weekTypes[weekKind(d)];
const weekLabel = (d,slot=d.slot) => weekNames[slot]+' · '+weekTitle(d);
const weekSort = (a,b)=>a.slot-b.slot;
function weekAt(slot,days=state.program,monday=weekStart()){
  return days.find(d=>weekSlot(d,monday)===slot);
}
// При записи истории массив заменяется. Перестраиваем индекс только после такой замены.
let workoutWeeks;
function weekLog(){
  if(workoutWeeks?.source!==state.history){
    const keys=new Set(),dates=new Map();
    for(const w of state.history){
      keys.add(weekStart(w.date)+'/'+w.day);
      if(!dates.has(w.date))dates.set(w.date,[]);
      dates.get(w.date).push(w);
    }
    workoutWeeks={source:state.history,keys,dates};
  }
  return workoutWeeks;
}
function weekDone(d,date){
  return !!d&&weekLog().keys.has(weekStart(date)+'/'+d.day);
}
function keepSlotHistory(previous,days){
  const today=getTodayISO();
  for(const d of days){
    const old=previous.find(x=>x.day===d.day);
    if(!old||!weekNames[old.slot]||!old.since)continue;
    if(d.slot!==old.slot || d.kind!==old.kind || d.once?.week!==old.once?.week || d.once?.slot!==old.once?.slot){
      if(old.since<today){
        const {slot,kind,title,since,once}=old;
        const past=Array.isArray(old.past)?old.past:[];
        d.past=[...past,{slot,kind,title,since,once,until:today,active:!!old.exercises.length}];
      }
      d.since=today;
    }
  }
}
function calendarPlan(date){
  if (!isWeekPlan()) return;
  const slot=weekDay(date),monday=weekStart(date);
  let d;
  for(const day of state.program){
    if(date>=day.since){
      if(weekSlot(day,monday)===slot){d=day;break;}
    }else if(Array.isArray(day.past)){
      const old=day.past.find(x=>x&&x.since<=date&&date<x.until&&x.active&&weekSlot(x,monday)===slot);
      if(old){d={...old,day:day.day};break;}
    }
  }
  if(!d || (date<getTodayISO() && !d.exercises?.length&&!d.active))return;
  if(weekDone(d,date) && !weekLog().dates.get(date)?.some(w=>w.day===d.day)) return;
  return d;
}
function weekCount(days){
  const n=days.filter(d=>weekKind(d)==='train').length;
  return `<div class="wk-counts">${[[n,'Тренировки','train'],[7-days.length,'Отдых','rest'],[days.length-n,'Разгрузка','light']].map(([value,label,kind])=>
    `<span data-kind="${kind}"><b>${value}</b>${label}</span>`).join('')}</div>`;
}
// Сохраняем ползунок между перерисовками. Координаты и жесты общие с навигацией.
const weekRails=new WeakMap();
function syncWeekRail(host,grid=host.querySelector('.wk-grid[data-mode="live"],.wk-grid[data-mode="exercises"]')){
  const current=weekRails.get(host);
  if(!grid){
    current?.slider.destroy();
    weekRails.delete(host);
    return;
  }
  if(current){
    const {node,slider}=current;
    if(node!==grid){
      [...grid.children].forEach((button,index)=>{
        const cell=node.children[index];
        for(const name of ['aria-current','aria-pressed','aria-label','data-status','data-kind']){
          if(button.hasAttribute(name))cell.setAttribute(name,button.getAttribute(name));
          else cell.removeAttribute(name);
        }
        if(cell.innerHTML!==button.innerHTML)cell.innerHTML=button.innerHTML;
      });
      if(node.parentNode!==host)grid.replaceWith(node);
    }
    slider.moveToActive();
    return;
  }
  const slider=initSegmentSlider(grid,b=>b.click(),{nativeClick:true,locked:()=>!!document.querySelector('dialog[open]')});
  weekRails.set(host,{node:grid,slider});
}
// Во время жеста оставляем ползунок и его кнопки в документе, включая момент pointerup.
function renderWeekSelector(host,gridHtml,info){
  const current=weekRails.get(host);
  if(current?.node.parentNode!==host){
    host.innerHTML=gridHtml+'<div class="wk-info"></div>';
    host.lastElementChild.innerHTML=info;
    syncWeekRail(host);
    return;
  }
  const template=document.createElement('template');
  template.innerHTML=gridHtml;
  host.lastElementChild.innerHTML=info;
  syncWeekRail(host,template.content.firstElementChild);
}
function weekGrid(days,mode,selected=-1,base=getTodayISO()){
  const live=mode==='live',monday=weekStart(base),today=getTodayISO();
  return `<div class="wk-grid" role="group" data-mode="${mode}" aria-label="Дни недели">${weekShort.map((short,i)=>{
    const date=weekShift(monday,i);
    const d=live?weekAt(i,days,monday):days.find(x=>x.slot===i);
    const kind=weekKind(d);
    const draft=live&&d&&state.drafts[d.day];
    const started=draft&&sessionInProgress(draft);
    const done=live&&!started&&weekLog().dates.has(date);
    const reason=live&&date<=today?dayReason(date):'';
    const missed=live&&!done&&!started&&(reason==='skip'||(!reason&&date<today&&!!calendarPlan(date)));
    const label=weekNames[i]+(live&&today===date?', сегодня':'')+', '+weekTypes[kind]+
      (done?', выполнено':started?', в процессе':missed?', пропущено':reason?', '+reasonNames[reason]:'');
    let symbol=iosSymbol(done?'check':missed?'skip':weekIcons[kind]);
    if(started){
      const sets=draft.exercises.flatMap(ex=>ex.sets).filter(s=>!s.isWarmup);
      symbol=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><circle cx="12" cy="12" r="9" opacity=".25"/><circle cx="12" cy="12" r="9" pathLength="100" stroke-dasharray="${Math.max(4,100*completedWorkingSets(sets)/(sets.length||1))} 100" transform="rotate(-90 12 12)"/></svg>`;
    }
    return `<button type="button" class="wk-cell" data-slot="${i}" data-kind="${kind}" aria-label="${label}"
      aria-pressed="${selected===i || (mode==='template'&&!!d)}" ${live&&date===today?'aria-current="date"':''}
      data-status="${done?'done':started?'active':missed?'missed':''}"><span>${short}</span><i aria-hidden="true">${symbol}</i></button>`;
  }).join('')}</div>`;
}

// Одна нижняя панель для выбора типа, быстрых действий и переноса.
function weekPanel(title,html,handle){
  const box=document.getElementById('weekSheet');
  const refreshing=box.open&&box.querySelector('h2')?.textContent===title;
  box.innerHTML=`<header><h2 id="weekSheetTitle">${escapeHtml(title)}</h2><button type="button" data-w="close" aria-label="Закрыть">${iosSymbol('close')}</button></header>${html}`;
  box.onclick=e=>{
    const button=e.target.closest('button');
    if(!button){
      const r=box.getBoundingClientRect();
      if(e.target===box&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))box.close();
      return;
    }
    if(button.dataset.w==='close') return box.close();
    handle(button.dataset.w,button,box);
  };
  if(refreshing)return;
  if(!box.open)box.showModal();
  box.scrollTop=0;
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    box.getAnimations().forEach(a=>a.cancel());
    box.animate([{opacity:.15,transform:'translateY(56px) scale(.97)'},{opacity:1,transform:'translateY(-3px) scale(1)',offset:.78},{transform:'none'}],{duration:320,easing:'cubic-bezier(.2,.72,.24,1)'});
    box.querySelectorAll('.wk-menu .wk-option,.wk-target').forEach((row,i)=>row.animate([
      {opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}
    ],{duration:240,delay:35*i+30,easing:'ease-out',fill:'backwards'}));
  }
}
function weekOption(action,text,icon='next',extra=''){
  return `<button type="button" class="wk-option" data-w="${action}" ${extra}>${iosSymbol(icon)}<span>${escapeHtml(text)}</span></button>`;
}
function chooseKind(i,current,apply){
  weekPanel(weekNames[i],Object.entries(weekTypes).map(([k,label])=>
    weekOption(k,label,weekIcons[k],`data-kind="${k}" aria-pressed="${current===k}"`)).join(''),
    (k,b,box)=>{box.close();if(k!==current)apply(k);});
}
function pickSlot(title,days,skip,apply,allowSwap=false,scope=''){
  const free=[],occupied=[];
  weekNames.forEach((name,i)=>{
    if(i===skip)return;
    const d=days.find(x=>x.slot===i);
    if(!allowSwap&&d)return;
    const kind=weekKind(d);
    (d?occupied:free).push(`<button type="button" class="wk-target" data-w="${i}" data-kind="${kind}">
      <b>${weekShort[i]}</b><span>${name}${d?'<small>'+escapeHtml(weekTitle(d))+'</small>':''}</span>${iosSymbol(d?'swap':'next')}</button>`);
  });
  const section=(label,items)=>items.length?`<h3 class="wk-caption">${label}</h3><div class="wk-dest">${items.join('')}</div>`:'';
  const badge=scope?`<span class="wk-scope">${escapeHtml(scope)}</span>`:'';
  weekPanel(title,`<div class="wk-origin">${iosSymbol('calendar')}${weekNames[skip]} · ${escapeHtml(weekTitle(days.find(d=>d.slot===skip)))}</div>${badge}`+
    section(allowSwap?'Свободные дни':'Куда скопировать',free)+section('Поменять местами',occupied),
    (v,b,box)=>{box.close();apply(Number(v));});
}
function resolveWeekConflicts(days){
  // Отменяем только разовые переносы, которые пересеклись с новым расписанием.
  let conflict;
  while((conflict=days.find(d=>weekSlot(d)!==d.slot&&days.some(other=>other!==d&&weekSlot(other)===weekSlot(d))))){
    delete conflict.once;
  }
}
function swapSlots(days,src,to){
  const target=days.find(x=>x.slot===to);
  if(target){target.slot=src.slot;delete target.once;}
  delete src.once;
  src.slot=to;
  resolveWeekConflicts(days);
  days.sort(weekSort);
}
function duplicateSlot(day,slot){
  return {...structuredClone(day),slot,day:newId('d'),since:getTodayISO(),once:undefined,past:undefined};
}
function weekSuggestButton(){
  return state.settings.weekSuggest?`<button type="button" class="wk-link" data-w="suggest">${iosSymbol('star')}Предложить расписание</button>`:'';
}
function weekDetails(days,actions=false){
  return `<div class="wk-list">${days.map(d=>`<button type="button" data-w="item" data-i="${d.slot}" data-kind="${weekKind(d)}" class="wk-line">
    ${iosSymbol(weekIcons[weekKind(d)])}<span>${weekNames[d.slot]}<small>${escapeHtml(weekTitle(d))}${d.exercises.length?' · '+exerciseCount(d.exercises.length):''}</small></span>${iosSymbol(actions?'swap':'next')}</button>`).join('')}</div>`;
}
let selectedDate=null;
function weekSelect(date){
  if(state.editingWorkoutId!=null)return;
  selectedDate=date;
  focusedDay=null;
  // Просмотр соседнего дня не должен записывать все черновики в хранилище.
  renderWorkoutScreen(true);
}
function renderLiveWeek(){
  const today=getTodayISO();
  selectedDate??=today;
  const i=weekDay(selectedDate),monday=weekStart(selectedDate);
  const d=weekAt(i,state.program,monday);
  state.activeDay=d?.day??null;
  const draft=d&&state.drafts[d.day];
  const sessions=weekLog().dates.get(selectedDate);
  const completed=sessions?.length&&!(draft&&(sessionInProgress(draft)||draft.oneTime));
  const active=state.program.find(x=>x!==d&&state.drafts[x.day]&&sessionInProgress(state.drafts[x.day]));
  const train=state.program.filter(x=>weekKind(x)==='train');
  const done=train.filter(x=>weekDone(x,selectedDate)).length;
  const progress=state.settings.weekProgress&&train.length?
    `<div class="wk-progress">Тренировки недели <b>${done} из ${train.length}</b><div><i style="width:${100*done/train.length}%"></i></div></div>`:'';
  const selector=document.getElementById('daySelector');
  selector.classList.add('wk-live');
  const start=active&&state.drafts[active.day].startedAt;
  const resume=active?`<button type="button" class="wk-resume" data-w="resume">
    ${iosSymbol('play')}<span>Продолжить · ${escapeHtml(weekTitle(active))}</span>
    ${start?`<b id="resumeClock" data-start="${Number(start)}"></b>`:''}</button>`:'';
  const info=`${progress}
    ${completed?'':`<div class="wk-head"><strong>${selectedDate===today?'Сегодня · ':monday>weekStart()?'Следующая неделя · ':''}${weekNames[i]}</strong>
    ${selectedDate!==today?'<button data-w="today">Сегодня</button>':''}
    <button data-w="options" aria-label="Действия с выбранным днём">${iosSymbol('more')}</button></div>`}
    ${resume}`.trim();
  renderWeekSelector(selector,weekGrid(state.program,'live',i,selectedDate),info);
  if(start)updateResumeClock();
  selector.onclick=e=>{
    const b=e.target.closest('button');
    if(!b||weekHeld)return;
    const action=b.dataset.w;
    if(action==='options')return quickDay(i);
    if(action==='today')return weekSelect(today);
    if(action==='resume'){
      selectedDate=weekIso(weekSlot(active));
      state.activeDay=active.day;
      enterSession();
      return;
    }
    if(b.dataset.slot!=null)weekSelect(weekShift(monday,+b.dataset.slot));
  };
  const list=document.getElementById('exerciseList');
  list.classList.toggle('wk-light',!completed&&weekKind(d)==='light');
  if(!completed&&(d?.exercises.length||draft?.exercises.length))return true;
  document.getElementById('workoutActiveArea').classList.add('preview-mode');
  const {next,nextDate}=nextSessionAfter(selectedDate);
  if(completed){
    showWeekResult(list,selectedDate,sessions,next,nextDate);
    return false;
  }
  const light=weekKind(d)==='light',empty=weekKind(d)==='train';
  const title=empty?weekTitle(d):light?'Разгрузка':'День отдыха';
  list.innerHTML=`<article class="wk-rest"><div class="wk-orbit">${iosSymbol(weekIcons[weekKind(d)])}</div>
    <h3>${escapeHtml(title)}</h3><p>${empty?'Добавь упражнения для этой тренировки.':light?'Лёгкая активность в своём темпе.':'Время восстановиться.'}</p>
    ${d?weekOption('addExercise','Добавить упражнение','plus'):''}
    ${next?`<div class="wk-next">Следующая тренировка<strong>${escapeHtml(weekLabel(next,weekDay(nextDate)))}</strong>${exerciseCount(next.exercises.length)} · ${planQuantity(next.exercises.reduce((a,x)=>a+plannedSets(x),0),['подход','подхода','подходов'])}</div>
    ${weekOption('next','Посмотреть тренировку','next')}`:''}
    ${!d&&state.settings.weekMove&&selectedDate===today&&state.program.some(x=>x.exercises.length)?weekOption('bring','Перенести тренировку на сегодня','swap'):''}
    ${weekOption('manage','Изменить расписание','calendar')}</article>`;
  list.querySelector('.wk-rest').onclick=e=>{
    const a=e.target.closest('button')?.dataset.w;
    if(a==='next')weekSelect(nextDate);
    if(a==='addExercise')openSessionEditor();
    if(a==='bring'){
      const choices=state.program.filter(x=>x.exercises.length).map(x=>({...x,slot:weekSlot(x)})).sort(weekSort);
      weekPanel('Перенести на сегодня',weekDetails(choices)+'<p>Только на этой неделе</p>',async(action,b,box)=>{
        const source=choices.find(x=>x.slot===+b.dataset.i);
        if(!await changeProgram(()=>{getDayById(source.day).once={week:monday,slot:i};}))return;
        box.close();renderWorkoutScreen();showToast('Перенесено на сегодня');
      });
    }
    if(a==='manage')openScheduleEditor();
  };
  return false;
}

let weekHeld=false;
function initWeekPress(){
  const root=document.getElementById('daySelector');
  let timer,x,y;
  function cancel(){
    clearTimeout(timer);
    root.querySelector('.wk-hold')?.classList.remove('wk-hold');
  }
  root.addEventListener('pointerdown',e=>{
    cancel();
    weekHeld=false;
    const b=e.target.closest('.wk-cell');
    if(!b||e.button!==0)return;
    x=e.clientX;y=e.clientY;
    b.classList.add('wk-hold');
    timer=setTimeout(()=>{
      if(!b.isConnected)return;
      weekHeld=true;
      quickDay(+b.dataset.slot);
      cancel();
    },475);
  });
  root.addEventListener('pointermove',e=>{if(root.querySelector('.dragging')||Math.hypot(x-e.clientX,y-e.clientY)>7)cancel();});
  for(const name of ['pointercancel','pointerup','blur'])window.addEventListener(name,()=>{
    cancel();
    setTimeout(()=>{weekHeld=false;},100);
  });
  root.addEventListener('contextmenu',e=>{
    const b=e.target.closest('.wk-cell');
    if(!b)return;
    e.preventDefault();cancel();
    if(!weekHeld)quickDay(+b.dataset.slot);
  });
}
function quickDay(i,permanent=false){
  if(state.editingWorkoutId!=null||programBusy)return;
  const base=permanent?getTodayISO():selectedDate||getTodayISO();
  const day=permanent?state.program.find(d=>d.slot===i):weekAt(i,state.program,weekStart(base));
  const slot=day?.slot??i;
  const occupied=state.program.find(d=>d.slot===slot);
  const old=weekKind(day);
  async function commit(mutate,focus,temporary=false){
    if(!await changeProgram(()=>{
      const src=day?getDayById(day.day):null;
      mutate(src);
      if(!temporary)resolveWeekConflicts(state.program);
      state.program.sort(weekSort);
    }))return;
    selectedDate=weekIso(focus);
    renderActiveTab();
    showToast(temporary?'Перенесено только на эту неделю':'Расписание обновлено');
  }
  function move(once){
    const days=state.program.map(d=>({...d,slot:once?weekSlot(d):d.slot}));
    const from=once?weekSlot(day):slot;
    pickSlot('Перенести тренировку',days,from,to=>{
      const target=days.find(x=>x.slot===to);
      const run=()=>commit(src=>{
        if(!once){
          return swapSlots(state.program,src,to);
        }
        const week=weekStart();
        src.once={week,slot:to};
        if(target)getDayById(target.day).once={week,slot:from};
      },to,once);
      if(target)showConfirmModal('Поменять занятия местами?',weekNames[from]+' ↔ '+weekNames[to]+(once?' · только на этой неделе':' · каждую неделю'),run);
      else run();
    },true,once?'Только на этой неделе':'Каждую неделю');
  }
  function changeType(kind){
    if(kind==='rest'){
      if(day.exercises.length){
        weekPanel('Убрать тренировку?',weekOption('move','Перенести на другой день','swap')+weekOption('delete','Удалить из программы','trash'),
          (action,b,box)=>{box.close();if(action==='move')move(false);else deleteDayById(day.day);});
      }else deleteDayById(day.day);
      return;
    }
    const id=day?.day||newId('d');
    commit(src=>{
      if(!src){
        src={day:id,title:weekTypes[kind],planName:state.program[0].planName,exercises:[],slot,since:getTodayISO()};
        state.program.push(src);
      }
      if(src.title===weekTypes[old])src.title=weekTypes[kind];
      src.kind=kind;
    },slot);
  }
  const sub=day?escapeHtml(weekTitle(day)):'День отдыха';
  weekPanel(weekNames[i],
    `<div class="wk-selected" data-kind="${old}">${iosSymbol(weekIcons[old])}<span>${sub}</span></div>`+
    '<div class="wk-menu">'+(day?weekOption('move','Перенести тренировку','swap'):'')+
    weekOption('kind','Изменить тип дня','pulse')+weekOption('schedule','Изменить расписание','calendar')+'</div>',
    (a,b,box)=>{
      box.close();
      if(a==='schedule')openScheduleEditor();
      if(a==='move'){
        if(!state.settings.weekMove||weekStart(base)!==weekStart())return move(false);
        weekPanel('Перенести тренировку','<div class="wk-menu">'+weekOption('once','Только на этой неделе','clock')+
          weekOption('always','Каждую неделю','calendar')+'</div>',(scope,btn,panel)=>{panel.close();move(scope==='once');});
      }
      if(a==='kind'){
        if(!day&&occupied)return openScheduleEditor();
        chooseKind(i,old,changeType);
      }
    });
}

function templateSchedule(tpl,legacy=false){
  const count=tpl.days.length;
  const name=legacy?'Моя программа':planTitles[PROGRAM_TEMPLATES.indexOf(tpl)];
  let slots=[],lights=[],order=tpl.days.map((_,i)=>i),swap=null;
  function draw(){
    slots.sort((a,b)=>a-b);
    const days=slots.map((slot,i)=>{
      const d=tpl.days[order[i]];
      const title=/^День\s/i.test(d.title)?(d.title.match(/\((.*?)\)/)?.[1]||d.muscles||name):d.title;
      return {...d,title,slot,kind:'train'};
    });
    const extra=lights.map(slot=>({...blankDay(),slot,kind:'light',title:'Разгрузка'}));
    const full=days.length===count;
    weekPanel('Когда будем тренироваться?',
      `<p>${escapeHtml(name)} · Выбрано ${slots.length} из ${count}</p>${weekGrid([...days,...extra],'template')}
       ${weekSuggestButton()}<p>${swap!=null?'Выбери вторую тренировку для обмена.':full?'Нажми на занятие для обмена. На свободный день можно добавить разгрузку.':'Отметь тренировочные дни по порядку недели.'}</p>
       ${weekDetails(days,true)}<button class="wk-primary" data-w="apply" ${full?'':'disabled'}>Применить программу</button>`,
      (a,b,box)=>{
        if(b.dataset.slot!=null){
          const n=+b.dataset.slot;
          if(slots.includes(n))slots=slots.filter(x=>x!==n);
          else if(lights.includes(n))lights=lights.filter(x=>x!==n);
          else if(!full)slots.push(n);
          else lights.push(n);
          swap=null;
        }else if(a==='suggest'){
          slots=[...weekPresets[count]];
          lights=lights.filter(v=>!slots.includes(v));
          swap=null;
        }else if(a==='item'){
          const idx=slots.indexOf(+b.dataset.i);
          if(swap==null)swap=idx;
          else{[order[swap],order[idx]]=[order[idx],order[swap]];swap=null;}
        }else if(a==='apply'&&full){
          box.close();
          return installWeek([...days,...extra].map(d=>({...structuredClone(d),day:legacy?d.day:newId('d')})),name,legacy);
        }
        draw();
      });
    if(swap!=null)document.querySelectorAll('#weekSheet .wk-line')[swap].setAttribute('aria-pressed','true');
  }
  draw();
}
async function installWeek(days,name,editing,confirmed=false){
  if(state.editingWorkoutId!=null||programBusy)return;
  const kept=new Set(days.map(d=>String(d.day)));
  const losing=Object.entries(state.drafts).some(([id,d])=>!kept.has(id)&&draftHasInput(d));
  if(!confirmed&&((state.program.length&&!editing)||losing)){
    return showConfirmModal('Сохранить новый план?',(losing?'Незавершённые тренировки заменяемых дней будут удалены. Чтобы сохранить их, отмени замену и скачай копию JSON в настройках. ':'Текущая программа будет заменена. ')+'История тренировок сохранится.',()=>installWeek(days,name,editing,true));
  }
  if(!await changeProgram(()=>{
    const ids=new Map();
    const next=structuredClone(days).sort(weekSort);
    for(const d of next){
      d.planName=name.trim()||'Моя программа';
      d.since||=getTodayISO();
      if(!editing)delete d.once;
      d.muscles=formatGroups(d);
      d.title=d.title.trim()||(weekKind(d)==='train'&&d.muscles?d.muscles:weekTypes[weekKind(d)]);
      for(const ex of d.exercises){
        const key=moveKey(ex.name);
        ex.id ||= ids.get(key)||findExerciseIdByName(ex.name)||newId('ex');
        ids.set(key,ex.id);
      }
    }
    resolveWeekConflicts(next);
    state.program=next;
    for(const key of Object.keys(state.drafts))if(!kept.has(key))delete state.drafts[key];
    for(const d of next){
      const draft=state.drafts[d.day];
      if(draft&&!draft.oneTime&&!draftHasInput(draft))draft.exercises=d.exercises.map(makeDraftExercise);
      else syncDraftWithProgram(d.day);
    }
    state.activeDay=null;
  }))return;
  editingDays.clear();openProgramDays.clear();
  focusedDay=null;selectedDate=null;
  clearWeekBuilder();
  closeProfileDrawer();
  switchTab('workout');
  window.scrollTo(0,0);
  showToast(editing?'Расписание обновлено':'Программа сохранена');
}

// Для итога важна фактическая дата записи, в том числе у занятий вне расписания.
function nextSessionAfter(date){
  const today=getTodayISO();
  for(let n=1;n<=14;n++){
    const nextDate=weekShift(date,n);
    if(nextDate<today)continue;
    const next=weekAt(weekDay(nextDate),state.program,weekStart(nextDate));
    if(next?.exercises.length&&!weekDone(next,nextDate))return {next,nextDate};
  }
  return {};
}
function showWeekResult(list,date,sessions,next,nextDate){
  const index=weekDay(date);
  let seconds=0, tonnage=0, sets=0, exercises=0;
  for(const w of sessions){
    const summary=HistoryData.summary(w);
    tonnage+=summary.tonnage;
    sets+=summary.sets;
    seconds+=Number(w.durationSec)||0;
    const checked=usesChecks(w.exercises);
    exercises+=w.exercises.filter(ex=>ex.sets.some(s=>isCountedSet(s,checked))).length;
  }
  const name=sessions[0].dayTitle||'Тренировка';
  const prefix=weekNames[index]+' · ';
  const title=sessions.length===1 ? (name.startsWith(prefix)?name.slice(prefix.length):name)
    : planQuantity(sessions.length,['тренировка','тренировки','тренировок']);
  const metrics=[
    ['Время',formatDurationShort(seconds)||'—'],['Тоннаж',sessionNumber.format(tonnage)+' кг'],
    ['Подходы',sets],['Упражнения',exercises]
  ];
  list.innerHTML=`<article class="day-preview week-done">
    <div class="week-result">
      <div class="week-result-title"><i>${iosSymbol('check')}</i>
        <div><div class="hero-kicker">Выполнено · ${weekNames[index]}</div><h3>${escapeHtml(title||'Тренировка')}</h3></div>
      </div>
      <dl>${metrics.map(([label,value])=>`<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>
    </div>
    ${next?`<button type="button" class="week-next" data-action="week-next">
      <i>${iosSymbol('calendar')}</i>
      <span><small>Следующая тренировка · ${weekNames[weekDay(nextDate)]}, ${FMT_WEEK_RANGE_RU.format(parseISODateLocal(nextDate))}</small>
      <strong>${escapeHtml(weekTitle(next))}</strong></span>${iosSymbol('next')}</button>`:''}
    <div class="week-tools">
      <button type="button" data-action="week-history">${iosSymbol('history')}В истории</button>
      <button type="button" data-action="week-extra" aria-haspopup="dialog">${iosSymbol('plus')}Ещё тренировка</button>
    </div>
  </article>`;
  list.querySelector('.week-done').onclick=e=>{
    const action=e.target.closest('button')?.dataset.action;
    if(action==='week-next')weekSelect(nextDate);
    if(action==='week-history'){
      calendarDate=date;
      state.historyFilter='all';
      switchTab('history');
    }
    if(action==='week-extra')pickExtraWorkout();
  };
}
function pickExtraWorkout(){
  const days=state.program.map(d=>({...d,slot:weekSlot(d)})).sort(weekSort);
  const rows=days.map(day=>{
    const draft=state.drafts[day.day];
    const count=(draft||day).exercises.length;
    const resume=draft&&sessionInProgress(draft);
    return `<button type="button" class="wk-target" data-w="start" data-i="${day.slot}" data-kind="${weekKind(day)}">
      <b>${weekShort[day.slot]}</b><span>${escapeHtml(weekTitle(day))}
      <small>${resume?'Продолжить · ':''}${count?exerciseCount(count):'Добавить упражнения'}</small></span>${iosSymbol(resume?'clock':count?'play':'plus')}</button>`;
  });
  weekPanel('Ещё тренировка','<p>Выбери занятие на сегодня. Расписание сохранится.</p><div class="wk-dest wk-extra">'+rows.join('')+'</div>',(action,b,sheet)=>{
    const day=weekAt(+b.dataset.i);
    if(!day||programBusy)return;
    sheet.close();
    weekSelect(weekIso(weekSlot(day)));
    if(getActiveDraft()?.exercises.length)enterSession();
    else openSessionEditor();
  });
}

function exchangeButton(){
  return `<button type="button" class="wk-exchange" data-w="exchange" aria-haspopup="dialog">${iosSymbol('swap')}Поменять дни местами</button>`;
}

// Одна форма для черновика и сохранённой программы. До подтверждения меняется лишь выбор.
function openWeekExchange(inBuilder,first){
  const days=inBuilder?plan:state.program;
  if(!isWeekPlan(days)||programBusy||state.editingWorkoutId!=null)return;
  const picked=Number.isInteger(first)?[first]:[];
  const bySlot=new Map(days.map(d=>[d.slot,d]));
  const sheet=document.getElementById('weekSheet');
  const label=d=>d?.title?.trim()||d?.exercises[0]?.name||weekTypes[weekKind(d)];
  const rows=weekNames.map((name,i)=>{
    const day=bySlot.get(i);
    const count=day?.exercises.length;
    return `<button type="button" class="wk-target" data-w="choose" data-i="${i}" data-kind="${weekKind(day)}" aria-pressed="false">
      <b>${iosSymbol(weekIcons[weekKind(day)])}</b>
      <span>${name}<small>${escapeHtml(label(day))}${count?' · '+exerciseCount(count):''}</small></span>
      <i aria-hidden="true"></i></button>`;
  }).join('');
  function sync(){
    const pair=picked.length===2;
    const valid=pair&&picked.some(slot=>bySlot.has(slot));
    sheet.querySelectorAll('[data-w=choose]').forEach((button,i)=>{
      const pos=picked.indexOf(i);
      button.setAttribute('aria-pressed',String(pos!==-1));
      button.querySelector('i').textContent=pos!==-1?pos+1:'';
    });
    const hint=sheet.querySelector('.wk-pair-hint');
    if(valid){
      hint.innerHTML=picked.map((slot,i)=>`<span><b>${weekShort[slot]}</b> — ${escapeHtml(label(bySlot.get(picked[1-i])))}</span>`).join('');
    }else{
      hint.textContent=!picked.length?'Выбери два дня. Обмен действует каждую неделю.':!pair?'Выбери второй день для обмена.':'Оба дня свободны. Выбери день с занятием.';
    }
    const apply=sheet.querySelector('[data-w=exchange-apply]');
    apply.disabled=!valid;
    apply.textContent=valid?'Поменять '+weekShort[picked[0]]+' и '+weekShort[picked[1]]:'Поменять местами';
  }
  weekPanel('Поменять дни местами',`<p class="wk-pair-hint" aria-live="polite"></p>
    <div class="wk-dest wk-pair">${rows}</div>
    <div class="wk-pair-footer"><button type="button" class="wk-primary" data-w="exchange-apply" disabled>Поменять местами</button></div>`,
    async(action,b,box)=>{
      if(action==='choose'){
        const i=+b.dataset.i;
        if(picked.includes(i))picked.splice(picked.indexOf(i),1);
        else {if(picked.length===2)picked.pop();picked.push(i);}
        sync();return;
      }
      if(action!=='exchange-apply'||picked.length!==2||programBusy)return;
      const [a,bSlot]=picked;
      const from=bySlot.has(a)?a:bSlot,to=from===a?bSlot:a;
      if(!bySlot.has(from))return;
      if(days!==(inBuilder?plan:state.program)){
        box.close();showToast('Расписание обновилось. Выбери дни заново','info');return;
      }
      function exchange(list){swapSlots(list,list.find(d=>d.slot===from),to);}
      if(inBuilder){
        const selected=plan[dayIndex];
        exchange(plan);
        dayIndex=plan.indexOf(selected);
        box.close();
        builderRefresh();
      }else{
        if(!await changeProgram(()=>exchange(state.program)))return;
        box.close();
        renderProgramScreen();
      }
      showToast(weekShort[a]+' ↔ '+weekShort[bSlot]+' · Дни поменялись местами');
    });
  sync();
}
