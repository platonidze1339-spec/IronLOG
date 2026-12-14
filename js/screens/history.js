// =========================================================================
// ЭКРАН 2: ИСТОРИЯ + КАРТА АКТИВНОСТИ
// =========================================================================

function renderActivityHeatmap() {
  const WEEKS = 18;
  const today = new Date();
  const todayISO = formatISODate(today);
  const currentMonday = getWeekMonday(today);
  const startMonday = new Date(currentMonday.getFullYear(), currentMonday.getMonth(), currentMonday.getDate() - (WEEKS - 1) * 7);

  const byDate = {};
  state.history.forEach(w => {
    if (!w.date) return;
    if (!byDate[w.date]) byDate[w.date] = { workouts: [], totalSets: 0, totalTonnage: 0, totalDuration: 0 };
    byDate[w.date].workouts.push(w);
    const totals = workoutTotals(w);
    byDate[w.date].totalSets += totals.sets;
    byDate[w.date].totalTonnage += totals.tonnage;
    byDate[w.date].totalDuration += Number(w.durationSec) || 0;
  });

  const cutoff30 = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29);
  const cutoff30ISO = formatISODate(cutoff30);
  const startISO = formatISODate(startMonday);
  let count30 = 0, countPeriod = 0;
  state.history.forEach(w => {
    if (w.date >= cutoff30ISO && w.date <= todayISO) count30++;
    if (w.date >= startISO && w.date <= todayISO) countPeriod++;
  });

  document.getElementById('heatmapStatsLine').textContent =
    `За 30 дней: ${count30} трен. • За 18 нед.: ${countPeriod} трен.`;

  const monthNames = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
  let prevMonth = -1;
  const monthHeaders = [];
  for (let col = 0; col < WEEKS; col++) {
    const d = new Date(startMonday.getFullYear(), startMonday.getMonth(), startMonday.getDate() + col * 7);
    const m = d.getMonth();
    monthHeaders.push(m !== prevMonth ? monthNames[m] : '');
    prevMonth = m;
  }

  const dayLabels = ['Пн', '', 'Ср', '', 'Пт', '', 'Вс'];
  let colsHtml = '';
  for (let col = 0; col < WEEKS; col++) {
    let cells = '';
    for (let row = 0; row < 7; row++) {
      const cellDate = new Date(startMonday.getFullYear(), startMonday.getMonth(), startMonday.getDate() + col * 7 + row);
      const iso = formatISODate(cellDate);
      const isFuture = iso > todayISO;
      const info = byDate[iso];
      const isSelected = state.selectedHeatmapDate === iso;

      let colorClass = 'bg-[#0c0d10] border-borderSubtle/60';
      if (isFuture) {
        colorClass = 'bg-transparent border-transparent pointer-events-none';
      } else if (info) {
        if (info.totalSets >= 19 || info.workouts.length > 1) {
          colorClass = 'bg-[#b8ff3b] border-[#b8ff3b]';
        } else if (info.totalSets >= 11) {
          colorClass = 'bg-[#b8ff3b]/65 border-[#b8ff3b]/70';
        } else {
          colorClass = 'bg-[#b8ff3b]/30 border-[#b8ff3b]/40';
        }
      }

      const reason=!info && !isFuture && dayReason(iso);
      const ring = isSelected ? 'ring-2 ring-white ring-offset-1 ring-offset-card' : '';
      const todayMark = iso === todayISO && !isSelected ? 'ring-1 ring-[#ff6b2b]/80' : '';

      cells += `
        <button type="button" data-rest="${reason||0}" data-action="heatmap-day" data-date="${iso}" title="${formatDateRU(iso)} ${reasonNames[reason]||''}"
          class="w-3.5 h-3.5 rounded-[3px] border transition ${colorClass} ${ring} ${todayMark}"></button>
      `;
    }
    colsHtml += `
      <div class="flex flex-col gap-1">
        <div class="h-3.5 text-[9px] font-bold text-zinc-500 leading-none">${monthHeaders[col]}</div>
        ${cells}
      </div>
    `;
  }

  document.getElementById('heatmapGridWrapper').innerHTML = `
    <div class="flex items-start gap-1.5">
      <div class="flex flex-col gap-1 pr-1">
        <div class="h-3.5"></div>
        ${dayLabels.map(lbl => `<div class="h-3.5 text-[9px] font-semibold text-zinc-500 flex items-center">${lbl}</div>`).join('')}
      </div>
      <div class="flex gap-1">${colsHtml}</div>
    </div>
  `;

  const scroller = document.getElementById('heatmapScrollContainer');
  if (scroller && !state.selectedHeatmapDate) scroller.scrollLeft = scroller.scrollWidth;

  const detailEl = document.getElementById('heatmapDayDetail');
  const targetDate = state.selectedHeatmapDate || (byDate[todayISO] ? todayISO : null);
  if (!targetDate) {
    detailEl.innerHTML = `<span class="text-zinc-400">Нажми на любой квадрат, чтобы посмотреть сводку дня</span>`;
  } else {
    const info = byDate[targetDate];
    if (!info) {
      detailEl.innerHTML = `<span><strong class="text-white">${formatDateRU(targetDate)}</strong> — ${reasonNames[dayReason(targetDate)]||'нет записи'}</span>`;
    } else {
      const titles = info.workouts.map(w => w.dayTitle).join(', ');
      const durText = info.totalDuration > 0 ? ` • ⏱ ${formatDurationShort(info.totalDuration)}` : '';
      detailEl.innerHTML = `
        <span class="truncate"><strong class="text-[#b8ff3b]">${formatDateRU(targetDate)}</strong> — ${escapeHtml(titles)}</span>
        <span class="shrink-0 font-bold text-white tabular-nums">${info.totalSets} подх. • ${Math.round(info.totalTonnage).toLocaleString('ru-RU')} кг${durText}</span>
      `;
    }
  }
}

function renderHistoryScreen() {
  renderCalendar();
  renderActivityHeatmap();

  const filterBar = document.getElementById('historyFilterBar');
  if (state.historyFilter !== 'all' && !state.program.some(d => String(d.day) === String(state.historyFilter))) {
    state.historyFilter = 'all';
  }

  const filters = [
    { id: 'all', label: 'Все' },
    ...state.program.map(d => ({ id: String(d.day), label: d.title }))
  ];

  filterBar.innerHTML = filters.map(f => {
    const active = String(state.historyFilter) === f.id;
    return `
      <button type="button" data-filter="${escapeHtml(f.id)}"
        class="history-filter-btn px-3 py-1.5 rounded-xl text-xs border transition shrink-0 ${
          active
            ? 'font-extrabold bg-[#b8ff3b] text-black border-[#b8ff3b]'
            : 'font-bold bg-card text-zinc-400 border-borderSubtle hover:text-white'
        }">
        ${escapeHtml(f.label)}
      </button>
    `;
  }).join('');

  const filtered = state.history
    .filter(w => state.historyFilter === 'all' || String(w.day) === String(state.historyFilter))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

  const container = document.getElementById('historyList');
  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="bg-card rounded-2xl border border-borderSubtle p-10 text-center space-y-2">
        <div class="text-3xl">🏋️‍♂️</div>
        <div class="text-sm font-bold text-white">Пока нет сохранённых тренировок</div>
        <div class="text-xs text-zinc-400">Запиши свою первую тренировку на вкладке «Тренировка».</div>
      </div>
    `;
    return;
  }

  const gains = state.settings.gainsEnabled ? historyGains(state.history) : new Map();
  container.innerHTML = filtered.map(w => {
    const improvements=gains.get(w);
    const totals = workoutTotals(w);
    const onlyDone = usesChecks(w.exercises);
    const durBadge = w.durationSec > 0
      ? `<span class="px-1.5 py-0.5 rounded-md bg-white/5 text-zinc-300 text-[10px] font-bold tabular-nums">⏱ ${formatDurationShort(w.durationSec)}</span>`
      : '';

    const detailsHtml = w.exercises.map(ex => {
      const filledSets = ex.sets
        .map(s => {
          if (!s.weight && !s.reps) return '';
          const warmupTag = s.isWarmup ? `<span class="text-[#ff6b2b] font-black mr-1">Р</span>` : '';
          const rirTag = (s.rir !== '' && s.rir !== undefined) ? `<span class="text-zinc-400 text-[10px] ml-1">RIR ${escapeHtml(s.rir)}</span>` : '';
          const borderClr = s.isWarmup ? 'border-[#ff6b2b]/35 bg-[#ff6b2b]/5' : 'border-borderSubtle bg-[#0c0d10]';
          const skipped = onlyDone && !s.done && !s.isWarmup;
          return `<span ${skipped ? 'title="Не отмечен, в статистику не входит"' : ''} class="${skipped ? 'opacity-40' : ''} inline-flex items-center px-2 py-1 rounded-lg border ${borderClr} text-xs font-semibold text-zinc-200 tabular-nums">${warmupTag}${escapeHtml(s.weight || 0)}×${escapeHtml(s.reps || 0)}${rirTag}</span>`;
        })
        .filter(Boolean).join(' ');
      if (!filledSets && !ex.note) return '';
      return `
        <div class="pt-2.5 border-t border-borderSubtle/60 first:border-t-0 first:pt-0">
          <div class="flex flex-wrap items-center gap-2 mb-1.5">
            <span class="text-xs font-bold text-white">${escapeHtml(ex.name)}</span>
            <span class="px-1.5 py-0.5 rounded bg-white/5 text-[10px] font-semibold text-zinc-400">${escapeHtml(getExerciseMuscle(ex))}</span>
            ${improvements?.has(ex)?`<span class="gain-chip">${improvements.get(ex)}</span>`:''}
            ${ex.swappedFrom ? `<span class="text-[10px] text-[#ff6b2b]">вместо ${escapeHtml(ex.swappedFrom)}</span>` : ''}
          </div>
          <div class="flex flex-wrap gap-1.5">${filledSets || '<span class="text-xs text-zinc-500">Нет данных</span>'}</div>
          ${ex.note ? `<div class="mt-1.5 text-[11px] text-zinc-400 italic">«${escapeHtml(ex.note)}»</div>` : ''}
        </div>
      `;
    }).join('');

    return `
      <div class="bg-card rounded-2xl border border-borderSubtle overflow-hidden transition">
        <button type="button" data-action="toggle-history" data-id="${escapeHtml(w.id)}" class="w-full p-4 text-left flex items-center justify-between gap-3 hover:bg-cardHover/50 transition">
          <div class="space-y-1 min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2 py-0.5 rounded-md bg-[#b8ff3b]/15 text-[#b8ff3b] text-[11px] font-extrabold">${escapeHtml(w.dayTitle)}</span>
              <span class="text-xs font-semibold text-zinc-400">${formatDateRU(w.date)}</span>
              ${durBadge}
              ${experimentEnabled('rating') && workoutRating(w.recovery)!==null?`<span class="rating-chip">${ratingLabel(w.recovery)}</span>`:''}
              ${improvements?.size?`<span class="gain-chip">↗ Рост веса · ${improvements.size}</span>`:''}
            </div>
            <div class="text-sm font-bold text-white truncate">${escapeHtml(w.muscles || '')}</div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-sm font-black text-white tabular-nums">${totals.tonnage.toLocaleString('ru-RU')} <span class="text-xs font-medium text-zinc-400">кг</span></div>
            <div class="text-[11px] font-semibold text-zinc-400">${totals.sets} раб. подх.</div>
          </div>
        </button>
        <div id="hist-body-${escapeHtml(w.id)}" class="hidden px-4 pb-4 space-y-3 border-t border-borderSubtle/70 pt-3">
          <div class="space-y-2.5">${detailsHtml}</div>
          <div class="flex items-center justify-end gap-2 pt-3 border-t border-borderSubtle/70">
            <button type="button" data-action="edit-history" data-id="${escapeHtml(w.id)}" class="px-3.5 py-1.5 rounded-xl bg-[#0c0d10] hover:bg-white/10 border border-borderSubtle text-xs font-bold text-zinc-200 transition">Редактировать</button>
            <button type="button" data-action="delete-history" data-id="${escapeHtml(w.id)}" class="px-3.5 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-xs font-bold text-red-400 transition">Удалить</button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function historyGains(history) {
  const previous=new Map(), results=new Map();
  const number=x=>Number(String(x).replace(',','.'));
  const fmt=x=>x.toLocaleString('ru-RU');
  for (const w of [...history].sort((a,b)=>a.date.localeCompare(b.date)||a.createdAt-b.createdAt)) {
    const checked=usesChecks(w.exercises), best=new Map(), gains=new Map();
    for (const ex of w.exercises) {
      const key=normName(ex.name);
      for (const s of ex.sets) {
        if (s.isWarmup || (checked && !s.done)) continue;
        const kg=number(s.weight), reps=number(s.reps);
        if (!Number.isFinite(kg)||kg<=0||!Number.isInteger(reps)||reps<=0) continue;
        const top=best.get(key);
        if (!top || kg>top.kg || (kg===top.kg && reps>top.reps)) best.set(key,{kg,reps});
        const prev=previous.get(key);
        if (prev && kg>prev.kg && reps>=prev.reps && kg>(gains.get(ex)?.kg||0)) {
          gains.set(ex,{kg,label:`↗ +${fmt(kg-prev.kg)} кг · ${fmt(prev.kg)} × ${prev.reps} → ${fmt(kg)} × ${reps}`});
        }
      }
    }
    for (const [k,v] of best) previous.set(k,v);
    if (gains.size) results.set(w,new Map([...gains].map(([ex,v])=>[ex,v.label])));
  }
  return results;
}

let calendarDate = null;
function monthData(iso) {
  const d=parseISODateLocal(iso), y=d.getFullYear(), m=d.getMonth();
  const first=new Date(y,m,1), length=new Date(y,m+1,0).getDate();
  const prefix=formatISODate(first).slice(0,7);
  const days=new Map();
  let count=0, sets=0, kg=0, seconds=0;
  for (const w of state.history) {
    if (!w.date.startsWith(prefix+'-')) continue;
    const totals=workoutTotals(w);
    const day=days.get(w.date)||{sessions:[],sets:0};
    day.sessions.push({w,totals});
    day.sets+=totals.sets;
    days.set(w.date,day);
    count++; sets+=totals.sets; kg+=totals.tonnage; seconds+=Number(w.durationSec)||0;
  }
  return {first,length,prefix,days,count,sets,kg,seconds};
}
function moveMonth(delta) {
  const d=parseISODateLocal(calendarDate||getTodayISO());
  const target=formatISODate(new Date(d.getFullYear(),d.getMonth()+delta,1));
  if (target>getTodayISO()) return;
  const dates=[...monthData(target).days.keys()].sort();
  calendarDate=dates.pop() || (target.slice(0,7)===getTodayISO().slice(0,7)?getTodayISO():target);
  renderCalendar();
}
function renderCalendar() {
  const today=getTodayISO();
  if (!calendarDate) calendarDate=state.history.map(w=>w.date).filter(d=>d<=today && d.slice(0,7)===today.slice(0,7)).sort().pop()||today;
  const {first,length,prefix,days,count,sets,kg,seconds}=monthData(calendarDate);
  const month=first.toLocaleDateString('ru-RU',{month:'long'});
  const offset=(first.getDay()+6)%7;
  const cells=Array.from({length:Math.ceil((offset+length)/7)*7},(_,i)=>{
    const n=i-offset+1;
    if(n<1||n>length) return '<span></span>';
    const date=prefix+'-'+String(n).padStart(2,'0');
    const info=days.get(date), amount=info?.sessions.length||0;
    const level=!info?0:info.sets>=19?3:info.sets>=11?2:1;
    const reason=!amount && date<=today && dayReason(date);
    return `<button data-rest="${reason||0}" data-iso="${date}" data-level="${level}" aria-label="${formatDateRU(date)}, тренировок: ${amount} ${reasonNames[reason]||''}" aria-pressed="${date===calendarDate}" ${date===today?'aria-current="date"':''} ${date>today&&!amount?'disabled':''}>${n}<i>${amount>1?'••':amount?'•':reason?'•':''}</i></button>`;
  }).join('');
  const absenceCounts=Object.entries(reasonNames).map(([key,title])=>{
    const n=Object.keys(state.settings.absences||{}).filter(date=>date.startsWith(prefix+'-')&&!days.has(date)&&dayReason(date)===key).length;
    return `<span data-rest="${key}">${title} · ${n}</span>`;
  }).join('');
  const sessions=days.get(calendarDate)?.sessions||[];
  const items=sessions.map(({w,totals},i)=>{
    const rating=experimentEnabled('rating')&&workoutRating(w.recovery)!==null?ratingLabel(w.recovery):'';
    return `<button class="cal-event" data-session="${escapeHtml(w.id)}"><strong>${escapeHtml(w.dayTitle)} ${rating?`<em>${rating}</em>`:''}</strong>
    <small>${totals.sets} подх. · ${totals.tonnage.toLocaleString('ru-RU')} кг${w.durationSec?' · '+formatDurationShort(w.durationSec):''}</small></button>`;
  }).join('');
  document.getElementById('monthPanel').innerHTML=`
    <div class="cal-toolbar"><h3 aria-live="polite">${month[0].toUpperCase()+month.slice(1)} <span>${first.getFullYear()}</span></h3>
      <button data-move="today">Сегодня</button><button data-move="-1" aria-label="Предыдущий месяц">‹</button><button data-move="1" aria-label="Следующий месяц" ${prefix>=today.slice(0,7)?'disabled':''}>›</button></div>
    <div class="cal-stats"><div>Тренировки<b>${count}</b></div><div>Подходы<b>${sets}</b></div><div>Тоннаж, кг<b>${kg.toLocaleString('ru-RU')}</b></div><div>Время<b>${seconds?formatDurationShort(seconds):'—'}</b></div></div>
    <div class="cal-absences">${absenceCounts}</div>
    <div class="cal-layout"><div><div class="cal-grid">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=>'<small>'+d+'</small>').join('')}${cells}</div>
    <div class="cal-key">Подходы <i></i>до 10 <i></i>11–18 <i></i>19+</div></div>
    <div class="cal-detail" aria-live="polite"><h4>${calendarDate===today?'Сегодня · ':''}${formatDateRU(calendarDate)}</h4>
    ${items||absenceControls(calendarDate)}</div></div>`;
}
function initCalendar() {
  const root=document.getElementById('activityCalendar'), panel=document.getElementById('monthPanel');
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b) return;
    const {view,move,iso,session}=b.dataset;
    if (b.dataset.reason) {
      const reasons={...state.settings.absences};
      if(dayReason(calendarDate)===b.dataset.reason) delete reasons[calendarDate];
      else reasons[calendarDate]=b.dataset.reason;
      const next={...state.settings,absences:reasons};
      if(writeKey(STORAGE_KEYS.SETTINGS,next)){state.settings=next;renderCalendar();renderActivityHeatmap();}
      return;
    }
    if(view){
      root.querySelectorAll('[data-view]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
      panel.hidden=view!=='month';
      document.getElementById('mapPanel').hidden=view!=='map';
      if(view==='map') renderActivityHeatmap();
    } else if(move||iso){
      if(move && move!=='today') moveMonth(Number(move));
      else { calendarDate=iso||getTodayISO(); renderCalendar(); }
      panel.querySelector(iso?'[aria-pressed=true]':'[data-move="'+move+'"]')?.focus({preventScroll:true});
    } else if(session){
      const w=state.history.find(x=>x.id===session);
      if(!w) return;
      if(state.historyFilter!=='all' && String(w.day)!==String(state.historyFilter)){
        state.historyFilter='all';renderHistoryScreen();
      }
      const detail=document.getElementById('hist-body-'+session);
      if(!detail) return;
      detail.classList.remove('hidden');
      detail.previousElementSibling.focus({preventScroll:true});
      detail.parentElement.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
  });
  let start;
  panel.addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null},{passive:true});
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
  return '<p>Причина отсутствия</p><div class="rest-options">'+Object.entries(reasonNames).map(([key,title])=>
    `<button data-rest="${key}" data-reason="${key}" aria-pressed="${dayReason(date)===key}">${title}</button>`).join('')+'</div>';
}
