// История тренировок и календарь по месяцам
let histFilterCtrl = null;
function renderHistoryScreen() {
  renderCalendar();

  const filterBar = document.getElementById('historyFilterBar');
  if (state.historyFilter !== 'all' && !state.program.some(d => String(d.day) === String(state.historyFilter))) {
    state.historyFilter = 'all';
  }

  filterBar.hidden = !state.program.length || !state.history.length;
  const filters = [
    { id: 'all', label: 'Все' },
    ...state.program.map(d => ({ id: String(d.day), label: isWeekPlan()?weekNames[d.slot]:d.title }))
  ];
  const filterSig = filters.map(f => `${f.id}:${f.label}`).join('\u001f');
  if (filterBar.dataset.filterSig === filterSig && histFilterCtrl) {
    filterBar.querySelectorAll('button[data-filter]').forEach(btn => {
      const active = String(btn.dataset.filter) === String(state.historyFilter);
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('font-extrabold', active);
      btn.classList.toggle('bg-primary', active);
      btn.classList.toggle('text-black', active);
      btn.classList.toggle('border-primary', active);
      btn.classList.toggle('font-bold', !active);
      btn.classList.toggle('bg-card', !active);
      btn.classList.toggle('text-zinc-400', !active);
      btn.classList.toggle('border-borderSubtle', !active);
    });
    histFilterCtrl.moveToActive(true);
  } else {
    histFilterCtrl?.destroy();
    histFilterCtrl = null;
    filterBar.dataset.filterSig = filterSig;
    filterBar.innerHTML = filters.map(f => {
      const active = String(state.historyFilter) === f.id;
      return `
        <button type="button" data-filter="${escapeHtml(f.id)}" aria-pressed="${active}"
          class="history-filter-btn px-3 py-1.5 rounded-xl text-xs border transition shrink-0 ${
            active
              ? 'font-extrabold bg-primary text-black border-primary'
              : 'font-bold bg-card text-zinc-400 border-borderSubtle hover:text-white'
          }">
          ${escapeHtml(f.label)}
        </button>
      `;
    }).join('');
    const activeBtn = filterBar.querySelector('[aria-pressed=true]');
    if(activeBtn && filterBar.scrollWidth > filterBar.clientWidth + 2){
      filterBar.scrollLeft = Math.max(0, activeBtn.offsetLeft - (filterBar.clientWidth - activeBtn.clientWidth) / 2);
    }
    histFilterCtrl = initSegmentSlider(filterBar, btn => {
      state.historyFilter = btn.dataset.filter;
      renderHistoryScreen();
    },{scrollable:true});
  }

  const index = HistoryData.index(state.history);
  const filtered = state.historyFilter==='all' ? index.newest :
    index.newest.filter(w=>String(w.day)===String(state.historyFilter));
  HistoryList.reset();
  const container = document.getElementById('historyList');
  document.getElementById('historyCount').textContent = filtered.length;
  if (!filtered.length) {
    const filteredOut = state.history.length > 0;
    container.innerHTML = `
      <div class="history-empty">
        ${iosSymbol('calendar')}
        <h3>${filteredOut ? 'За этот день пока нет записей' : 'Пока нет тренировок'}</h3>
        <p>${filteredOut ? 'Попробуй выбрать другой день программы.' : 'Сохрани первую тренировку, чтобы увидеть здесь упражнения и подходы.'}</p>
        <button type="button">${filteredOut ? 'Все тренировки' : 'К тренировке'}</button>
      </div>`;
    container.querySelector('button').onclick = () => {
      if (!filteredOut) return switchTab('workout');
      state.historyFilter = 'all';
      renderHistoryScreen();
      filterBar.querySelector('[aria-pressed=true]').focus({preventScroll:true});
    };
    return;
  }

  HistoryList.show(container,filtered,state.settings.gainsEnabled ? index.gains : null);
}

let calendarDate = null;
function monthData(iso) {
  const d=parseISODateLocal(iso), y=d.getFullYear(), m=d.getMonth();
  const first=new Date(y,m,1), length=new Date(y,m+1,0).getDate();
  const prefix=formatISODate(first).slice(0,7);
  const days=new Map();
  let count=0, sets=0, kg=0, seconds=0;
  for (const w of HistoryData.index(state.history).month(prefix)) {
    const totals=HistoryData.summary(w);
    const day=days.get(w.date)||{sessions:[],sets:0};
    day.sessions.push({w,totals});
    day.sets+=totals.sets;
    days.set(w.date,day);
    count++; sets+=totals.sets; kg+=totals.tonnage; seconds+=Number(w.durationSec)||0;
  }
  return {first,length,prefix,days,count,sets,kg,seconds};
}
function lastCalendarMonth(){
  const today=getTodayISO();
  const newest=HistoryData.index(state.history).newest[0]?.date;
  const horizon=isWeekPlan()?weekShift(today,31):today;
  return (newest>horizon?newest:horizon).slice(0,7);
}
function selectCalendarMonth(prefix) {
  const today=getTodayISO();
  if (prefix>lastCalendarMonth()) return;
  const newest=HistoryData.index(state.history).month(prefix)[0];
  calendarDate=newest?.date || (prefix===today.slice(0,7) ? today : prefix+'-01');
  renderCalendar();
}
function moveMonth(delta) {
  const d=parseISODateLocal(calendarDate||getTodayISO());
  const target=new Date(d.getFullYear(),d.getMonth()+delta,1);
  if(target.getFullYear()>=1000) selectCalendarMonth(formatISODate(target).slice(0,7));
}
let calSliderCtrl = null;
function initCalendarSlider(grid) {
  return initSegmentSlider(grid, b=>b.click(), {selector:'button[data-iso]',grid:true,nativeClick:true});
}

let restSliderCtrl = null;
function initRestSlider(bar) {
  if (!bar) return null;
  return initSegmentSlider(bar, b=>applyDayReason(b.dataset.reason,false), {optional:true,nativeClick:true});
}
function applyDayReason(reason, allowToggle = true){
  const nextReason = allowToggle && dayReason(calendarDate) === reason ? '' : reason;
  const reasons = { ...state.settings.absences };
  if(nextReason) reasons[calendarDate] = nextReason;
  else delete reasons[calendarDate];
  const next = { ...state.settings, absences: reasons };
  if(!writeKey(STORAGE_KEYS.SETTINGS, next)){
    restSliderCtrl?.moveToActive();
    return;
  }
  state.settings = next;
  calendarView.absences = reasons;
  calendarView.detailSig = `${calendarDate}|${getTodayISO()}|${nextReason}|${state.settings.ratingEnabled}`;
  const panel = document.getElementById('monthPanel');
  const cell = panel.querySelector(`button[data-iso="${calendarDate}"]`);
  if (cell && cell.dataset.level==='0') {
    cell.dataset.rest = nextReason || '0';
    cell.setAttribute('aria-label', calendarDayLabel(calendarDate,null,nextReason));
  }
  panel.querySelectorAll('.rest-options button').forEach(btn => {
    btn.setAttribute('aria-pressed', String(btn.dataset.reason === nextReason));
  });
  restSliderCtrl?.moveToActive();
}

const calendarMonths=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const calendarLevels=['до 10','11–18','19+'];
function calendarDayLabel(date,info,reason) {
  const parts=[formatDateRU(date)];
  if (info) {
    parts.push(planQuantity(info.sessions.length,['тренировка','тренировки','тренировок']));
    parts.push(planQuantity(info.sets,['рабочий подход','рабочих подхода','рабочих подходов']));
  } else {
    parts.push(reasonNames[reason] || 'Нет тренировок');
  }
  return parts.join(', ');
}

// У даты и образца в легенде одна шкала. Каждая дуга занимает треть окружности.
function calendarRing(level) {
  const dash=['','34 86','34 6 34 46','34 6'][level];
  return `<svg class="cal-ring" aria-hidden="true" viewBox="0 0 42 42" fill="none" stroke="currentColor" stroke-linecap="round">
    <g transform="rotate(-81 21 21)">
      <circle cx="21" cy="21" r="18.5" pathLength="120" stroke-dasharray="34 6" opacity=".18"/>
      <circle cx="21" cy="21" r="18.5" pathLength="120" stroke-dasharray="${dash}"/>
    </g></svg>`;
}

function calendarDays({first,length,prefix,days},today) {
  const offset=(first.getDay()+6)%7;
  const cells=Array.from({length},(_,i)=>{
    const date=prefix+'-'+String(i+1).padStart(2,'0');
    const info=days.get(date);
    const level=!info?0:info.sets>=19?3:info.sets>=11?2:1;
    const reason=!info && date<=today ? dayReason(date) : '';
    const planned=calendarPlan(date);
    const status=info?(info.sessions.some(s=>s.w.dayKind==='light')?'light':''):!planned?'':date<today?'missed':weekKind(planned);
    return `<button type="button" class="cal-day" data-plan="${status}" data-rest="${reason||0}" data-iso="${date}" data-level="${level}" style="--day-index:${i}"
      aria-label="${calendarDayLabel(date,info,reason)}${planned?", "+weekTypes[weekKind(planned)]:""}" aria-pressed="${date===calendarDate}"
      ${date===today?'aria-current="date"':''} ${date>today&&!info&&!planned?'disabled':''}>
      ${level?calendarRing(level):''}${!info&&planned&&date>=today?`<svg class="planned-orbit" aria-hidden="true" viewBox="0 0 42 42" fill="none"><circle cx="21" cy="21" r="17.5" pathLength="100" stroke-dasharray="6.5 3.5"/></svg>`:''}<span>${i+1}</span>${info?.sessions.length>1?'<i aria-hidden="true"></i>':''}</button>`;
  }).join('');
  return `<div class="cal-grid" role="group" aria-label="Дни месяца">
    ${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=>'<small aria-hidden="true">'+d+'</small>').join('')}
    ${'<span aria-hidden="true"></span>'.repeat(offset)}${cells}</div>
    ${isWeekPlan()?'<div class="wk-cal-key"><span>Тренировка</span><span>Разгрузка</span><span>Пропуск</span></div>':''}
    <div class="cal-key">Подходы${calendarLevels.map((name,i)=>`<span>${calendarRing(i+1)}${name}</span>`).join('')}</div>`;
}

function calendarStats({count,kg,seconds}) {
  return `<div class="cal-stats" role="group" aria-label="Итоги месяца">
    <div><span>${iosSymbol('barbell')}Тренировки</span><b>${count}</b></div>
    <div><span>${iosSymbol('layers')}Тоннаж</span><b>${kg.toLocaleString('ru-RU')} <small>кг</small></b></div>
    <div><span>${iosSymbol('clock')}Время</span><b>${seconds?formatDurationShort(seconds):'—'}</b></div>
  </div>`;
}

const FMT_CAL_WEEKDAY = new Intl.DateTimeFormat('ru-RU', { weekday: 'long' });
const FMT_CAL_MONTH_DAY = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });
function calendarDetail(date,today,day) {
  const selected=parseISODateLocal(date);
  const weekday=date===today?'Сегодня':FMT_CAL_WEEKDAY.format(selected);
  const label=weekday[0].toUpperCase()+weekday.slice(1)+', '+FMT_CAL_MONTH_DAY.format(selected);
  const planned=calendarPlan(date);
  const sessions=day?.sessions||[];
  const items=sessions.map(({w,totals})=>
    `<button type="button" class="cal-event" data-session="${escapeHtml(w.id)}">${HistoryList.summary(w,totals,null,true)}</button>`
  ).join('');
  return `<h4>${iosSymbol('calendar')}<time datetime="${date}">${label}</time>
    ${sessions.length>1?`<span>${planQuantity(day.sets,['подход','подхода','подходов'])}</span>`:''}</h4>
    ${!items&&planned?'<p class="wk-calendar-note">'+(date<today?'Пропущено · ':planned.title===weekTypes[weekKind(planned)]?'':weekTypes[weekKind(planned)]+' · ')+escapeHtml(planned.title)+'</p>':''}
    ${items||(date<=today?absenceControls(date):'')}`;
}

// Переход к любому месяцу без пролистывания всей истории.
function toggleMonthPicker(year) {
  const panel=document.getElementById('monthPanel');
  const toggle=panel.querySelector('.cal-title');
  const picker=panel.querySelector('.cal-picker');
  const open=year!=null;
  toggle.setAttribute('aria-expanded',String(open));
  panel.querySelector('.cal-board').hidden=open;
  picker.hidden=!open;
  if(!open){
    calSliderCtrl?.snap();
    return;
  }
  const last=lastCalendarMonth();
  const index=HistoryData.index(state.history);
  const months=calendarMonths.map((month,i)=>{
    const prefix=year+'-'+String(i+1).padStart(2,'0');
    const count=index.month(prefix).length;
    return `<button type="button" data-month="${prefix}" aria-pressed="${prefix===calendarDate.slice(0,7)}"
      ${prefix>last?'disabled':''}>${month}<small>${count?planQuantity(count,['тренировка','тренировки','тренировок']):'—'}</small></button>`;
  });
  picker.innerHTML=`<div class="cal-years">
    <button type="button" data-year="${year-1}" aria-label="Предыдущий год" ${year<=1000?'disabled':''}>${iosSymbol('next')}</button>
    <strong aria-live="polite">${year}</strong>
    <button type="button" data-year="${year+1}" aria-label="Следующий год" ${year>=Number(last.slice(0,4))?'disabled':''}>${iosSymbol('next')}</button>
    </div><div class="cal-months">${months.join('')}</div>`;
}

let calendarView=null;
function renderCalendar() {
  const today=getTodayISO();
  const histIdx=HistoryData.index(state.history);
  if(!calendarDate) calendarDate=histIdx.month(today.slice(0,7)).find(w=>w.date<=today)?.date||today;
  if(!isWeekPlan() && calendarDate>today && !histIdx.month(calendarDate.slice(0,7)).some(w=>w.date===calendarDate)) calendarDate=today;
  const panel=document.getElementById('monthPanel');
  const prefix=calendarDate.slice(0,7);
  const last=lastCalendarMonth();
  const absences=state.settings.absences;
  const detailSig=`${calendarDate}|${today}|${dayReason(calendarDate)}|${state.settings.ratingEnabled}`;
  let monthChanged=false;

  // При выборе даты сохраняем сетку и положение ползунка. Перенос записи между
  // днями должен обновить кольца даже при одинаковых суммах за весь месяц.
  if (!calendarView || calendarView.data.prefix!==prefix || calendarView.today!==today ||
      calendarView.program!==state.program || calendarView.history!==state.history || calendarView.absences!==absences) {
    monthChanged=true;
    calSliderCtrl?.destroy();
    const previousMonth=calendarView?.data.prefix;
    const data=monthData(calendarDate);
    calendarView={data,today,program:state.program,history:state.history,absences,detailSig:''};
    const year=data.first.getFullYear();
    const month=calendarMonths[data.first.getMonth()];
    panel.innerHTML=`
      <div class="cal-toolbar">
        <h3 aria-live="polite"><button type="button" class="cal-title" aria-expanded="false" aria-controls="calendarPicker">
          <span>${month} <small>${year}</small></span>${iosSymbol('down')}</button></h3>
        <button type="button" data-move="today">Сегодня</button>
        <button type="button" data-move="-1" aria-label="Предыдущий месяц" ${prefix<='1000-01'?'disabled':''}>${iosSymbol('next')}</button>
        <button type="button" data-move="1" aria-label="Следующий месяц" ${prefix>=last?'disabled':''}>${iosSymbol('next')}</button>
      </div>
      ${calendarStats(data)}
      <div class="cal-board">${calendarDays(data,today)}</div>
      <div id="calendarPicker" class="cal-picker" role="group" aria-label="Выбор месяца" hidden></div>
      <div class="cal-detail" aria-live="polite"></div>`;
    calSliderCtrl=initCalendarSlider(panel.querySelector('.cal-grid'));
    if (previousMonth && prefix!==previousMonth) {
      ZeriMotion.change(panel.querySelector('.cal-title span'),prefix>previousMonth ? 1 : -1);
    }
  } else {
    if(!panel.querySelector('.cal-picker').hidden) toggleMonthPicker(null);
    panel.querySelectorAll('.cal-day').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.iso===calendarDate)));
    calSliderCtrl.moveToActive();
  }
  if (monthChanged || calendarView.detailSig!==detailSig) {
    restSliderCtrl?.destroy();
    calendarView.detailSig=detailSig;
    panel.querySelector('.cal-detail').innerHTML=calendarDetail(calendarDate,today,calendarView.data.days.get(calendarDate));
    restSliderCtrl=initRestSlider(panel.querySelector('.rest-options'));
  }
}
function initCalendar() {
  const root=document.getElementById('activityCalendar'), panel=document.getElementById('monthPanel');
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b) return;
    const {move,iso,session,year,month}=b.dataset;
    if (b.matches('.cal-title')) {
      const open=b.getAttribute('aria-expanded')==='true';
      toggleMonthPicker(open ? null : Number(calendarDate.slice(0,4)));
      if(!open) panel.querySelector('[data-month][aria-pressed=true]')?.focus({preventScroll:true});
      return;
    }
    if (year) {
      const index=b===b.parentElement.firstElementChild ? 0 : 1;
      toggleMonthPicker(Number(year));
      const buttons=panel.querySelectorAll('[data-year]');
      buttons[buttons[index].disabled ? 1-index : index].focus({preventScroll:true});
      return;
    }
    if (month) {
      selectCalendarMonth(month);
      panel.querySelector('.cal-title').focus({preventScroll:true});
      return;
    }
    if (b.dataset.reason) {
      applyDayReason(b.dataset.reason, true);
      return;
    }
    if(move||iso){
      if(move && move!=='today') moveMonth(Number(move));
      else { calendarDate=iso||getTodayISO(); renderCalendar(); }
      panel.querySelector(iso?'.cal-day[aria-pressed=true]':'[data-move="'+move+'"]')?.focus({preventScroll:true});
    } else if(session){
      const w=state.history.find(x=>x.id===session);
      if(!w) return;
      if(state.historyFilter!=='all' && String(w.day)!==String(state.historyFilter)){
        state.historyFilter='all';renderHistoryScreen();
      }
      const detail=HistoryList.expand(session);
      if(!detail) return;
      detail.previousElementSibling.focus({preventScroll:true});
      detail.parentElement.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
  });
  panel.addEventListener('keydown',e=>{
    if(e.key==='Escape' && !panel.querySelector('.cal-picker').hidden){
      e.preventDefault();
      toggleMonthPicker(null);
      panel.querySelector('.cal-title').focus({preventScroll:true});
      return;
    }
    const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
    if(!step || !e.target.matches('.cal-day') || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const date=parseISODateLocal(e.target.dataset.iso);
    date.setDate(date.getDate()+step);
    const target=panel.querySelector(`.cal-day[data-iso="${formatISODate(date)}"]:enabled`);
    if(target) target.click();
  });
  let start;
  panel.addEventListener('touchstart',e=>{start=e.touches.length===1&&!e.target.closest('.cal-grid,.rest-options,.cal-picker')?e.touches[0]:null},{passive:true});
  panel.addEventListener('touchend',e=>{
    if(!start) return;
    const t=e.changedTouches[0], dx=t.clientX-start.clientX, dy=t.clientY-start.clientY;
    start=null;
    if(Math.abs(dx)>55 && Math.abs(dx)>Math.abs(dy)*2) moveMonth(dx<0?1:-1);
  },{passive:true});
}

const reasonNames={rest:'Отдых',skip:'Пропуск',ill:'Болезнь'};
function dayReason(date){
  const key=state.settings.absences?.[date];
  return Object.hasOwn(reasonNames,key)?key:'';
}
function absenceControls(date){
  const icons={rest:'moon',skip:'skip',ill:'pulse'};
  return '<div class="rest-options" role="group" aria-label="Отметка за день">'+Object.entries(reasonNames).map(([key,title])=>
    `<button type="button" data-rest="${key}" data-reason="${key}" aria-pressed="${dayReason(date)===key}">${iosSymbol(icons[key])}${title}</button>`).join('')+'</div>';
}

function initHistoryEvents() {
  initCalendar();

  document.getElementById('historyList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;

    if (action === 'toggle-history') {
      HistoryList.expand(id,true);
    } else if (action === 'edit-history') {
      if(HistoryDB.remoteEditId() && !state.editingWorkoutId)
        return showToast('В другой вкладке есть незавершённая правка. Заверши её или обнови страницу для продолжения.','info');
      const workout = state.history.find(w => w.id === id);
      if (!workout) return;
      if (!state.editingWorkoutId) state.editPrevDay = state.activeDay;
      state.editingWorkoutId = workout.id;
      state.activeDay = workout.day;
      state.editDraft = {
        baseRevision:workoutRevision(workout),
        date: workout.date,
        recovery: workout.recovery,
        startedAt: null,
        exercises: sanitizeExercises(workout.exercises)
      };
      if (!usesChecks(state.editDraft.exercises)) {
        for (const ex of state.editDraft.exercises) for (const set of ex.sets) {
          if (!set.isWarmup && !setError(set)) set.done=true;
        }
      }
      saveDrafts();
      switchTab('workout');
    } else if (action === 'delete-history') {
      showConfirmModal(
        'Удалить тренировку?',
        'Эта запись будет безвозвратно удалена из истории.',
        async () => {
          if (!await withHistoryLock(()=>commitHistory(state.history.filter(w => w.id !== id), state.drafts, state.editingWorkoutId === id))) return;
          updateProfileUI();
          renderHistoryScreen();
          showToast('Запись удалена', 'info');
        }
      );
    }
  });
}
