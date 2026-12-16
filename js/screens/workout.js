// =========================================================================
// ЭКРАН 1: ТРЕНИРОВКА
// =========================================================================

let setupSlider;
function renderEmptySetupTabs() {
  document.querySelectorAll('.empty-setup-tab').forEach(btn => {
    const active = btn.dataset.emptyTab === state.emptySetupTab;
    btn.setAttribute('aria-pressed',String(active));
    btn.parentElement.dataset.selected=state.emptySetupTab;
  });

  document.getElementById('emptyPanelCustom').classList.toggle('hidden', state.emptySetupTab !== 'custom');
  document.getElementById('emptyPanelTemplates').classList.toggle('hidden', state.emptySetupTab !== 'templates');

  setupSlider?.moveToActive();
  if (state.emptySetupTab==='custom')syncWeekRail(document.getElementById('emptyPanelCustom'));
  if (state.emptySetupTab === 'templates') {
    document.getElementById('emptyTemplatesList').innerHTML = buildTemplatesCardsHtml('home');
    initLibraryFilter();
  }
}

let focusedDay = null;

function enterSession() {
  const draft = getActiveDraft();
  if (state.editingWorkoutId || !draft?.exercises.length) return;
  if (!draft.startedAt) {
    draft.startedAt = Date.now();
    saveDrafts();
  }
  focusedDay = String(state.activeDay);
  renderWorkoutScreen();
  window.scrollTo(0,0);
}

function leaveSession() {
  flushDraftInput();
  focusedDay = null;
  renderWorkoutScreen();
  window.scrollTo(0,0);
}

// Дуга соответствует доле рабочих подходов группы мышц. После старта — выполненной части плана.
function dayRing(groups, total, completed, started, finished=false) {
  const ratio = total ? completed / total : 0;
  const label = finished?'Тренировка выполнена':started && total ? `Выполнено ${completed} из ${total} рабочих подходов`
    : [...groups].map(([name,n]) => name + ' — ' + n).join(', ') || 'Нет рабочих подходов';
  return `<div class="day-ring" role="img" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">
    <svg class="day-dial" viewBox="0 0 80 80" fill="none" stroke-width="7" aria-hidden="true">
      <circle cx="40" cy="40" r="35" stroke="var(--subpanel)"/>${muscleRingArcs(groups, total, started ? completed : null)}
    </svg>
    ${finished ? iosSymbol("check") : started && total ? `<b>${Math.round(ratio * 100)}<small>%</small></b>` : iosSymbol('barbell')}
  </div>`;
}

function completedWorkingSets(sets) {
  let completed = 0;
  for (const set of sets) {
    if (!set.isWarmup && set.done && !setError(set)) completed++;
  }
  return completed;
}

function dayPreview(draft,title) {
  const groups = new Map();
  let total = 0, completed = 0;
  const rows = draft.exercises.map((ex,i) => {
    const muscle = getExerciseMuscle(ex);
    const count = ex.sets.filter(s => !s.isWarmup).length;
    const done = completedWorkingSets(ex.sets);
    if (count) groups.set(muscle, (groups.get(muscle) || 0) + count);
    total += count;
    completed += done;
    const label = count ? planQuantity(count,['подход','подхода','подходов']) : 'Разминка';
    return `<li data-muscle="${escapeHtml(muscle)}">
      <span class="day-ordinal">${String(i+1).padStart(2,'0')}</span>
      <div class="day-exercise"><strong>${escapeHtml(ex.name)}</strong><small>${escapeHtml(muscle)}</small></div>
      <span class="day-count${done ? ' has-sets' : ''}">${done && done === count ? iosSymbol('check') : ''}${done ? done+' / '+count : label}</span>
    </li>`;
  }).join('');
  const started = !!draft.startedAt || completed > 0;
  const current=getDayById(state.activeDay);
  const done=!started&&isWeekPlan()&&weekDone(current,selectedDate||getTodayISO());
  const light=weekKind(current)==='light';
  const feature = planHero({
    ring: dayRing(groups,total,done?total:completed,started||done,done),
    kicker: iosSymbol(done?'check':light?'pulse':'flame') + (started ? 'В процессе' : done?'Выполнено':light?'Разгрузка':escapeHtml(current?.planName||'Твой план')) +
      (draft.startedAt ? '<span class="live-time" id="previewClock"></span>' : ''),
    title: escapeHtml(title),
    info: `<span>${exerciseCount(draft.exercises.length)}</span>
      <span>${!total ? 'Только разминка' : started ? completed+' из '+total+' подх.' : planQuantity(total,['подход','подхода','подходов'])}</span>`,
    actions: `<button type="button" class="main-action" data-action="begin-session">${iosSymbol('play')}${started?'Продолжить тренировку':done?'Повторить тренировку':'Начать тренировку'}</button>`
  });
  return `<article class="day-preview">${feature}
    <div class="catalog-head"><h3>${iosSymbol('layers')}Упражнения</h3>
      <button type="button" data-action="edit-once" aria-haspopup="dialog">${iosSymbol('pencil')}Изменить</button>
    </div>${draft.oneTime?'<div class="once-notice">Изменения только для этой тренировки</div>':''}<ol>${rows}</ol></article>`;
}

const FMT_TODAY_HEADING = new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long'});
function updateTrainingHeading(){
  const time=document.getElementById('todayLabel');
  const todayISO=getTodayISO();
  if (time.dateTime!==todayISO) {
    time.dateTime=todayISO;
    time.textContent=FMT_TODAY_HEADING.format(new Date());
  }
  document.getElementById('planActions').hidden=!!state.program.length || !!state.editingWorkoutId;
}
let dayStripCtrl = null;
function initDayStrip(strip){
  return initSegmentSlider(strip, b=>b.click(), {
    nativeClick:true,scrollable:true,locked:()=>state.editingWorkoutId!=null
  });
}
function renderWorkoutScreen(passive=false) {
  updateTrainingHeading();
  TabSync.resume();
  ensureProgramIntegrity();

  if (state.editingWorkoutId || !state.program.length || focusedDay !== String(state.activeDay)) focusedDay = null;
  document.body.classList.toggle('training-now',focusedDay !== null);
  const emptySetupEl = document.getElementById('workoutEmptySetup');
  if (focusedDay===null && !state.editingWorkoutId) document.getElementById('undoSet').hidden=true;
  const activeAreaEl = document.getElementById('workoutActiveArea');
  const editBanner = document.getElementById('editModeBanner');
  const saveBtnText = document.getElementById('saveWorkoutBtnText');

  if (state.editingWorkoutId) {
    editBanner.classList.remove('hidden');
    saveBtnText.textContent = 'Обновить';
  } else {
    editBanner.classList.add('hidden');
    saveBtnText.textContent = 'Сохранить';
  }

  if ((state.program.length === 0 || builderMode) && !state.editingWorkoutId) {
    dayStripCtrl?.destroy();
    dayStripCtrl = null;
    emptySetupEl.classList.remove('hidden');
    activeAreaEl.classList.add('hidden');
    document.getElementById('planActions').hidden=builderMode==='edit';
    drawPlan();
    renderEmptySetupTabs();
    return;
  }

  emptySetupEl.classList.add('hidden');
  activeAreaEl.classList.remove('hidden');

  const days = document.getElementById('daySelector');
  const weekly=isWeekPlan();
  days.hidden=!!state.editingWorkoutId;
  if(weekly && !state.editingWorkoutId){
    dayStripCtrl?.destroy();dayStripCtrl=null;
    if(focusedDay===null && !renderLiveWeek())return;
  }else{
    days.classList.remove('wk-live');
    days.onclick=null;
    document.getElementById('exerciseList').classList.remove('wk-light');
  }
  const draft = passive===true && state.activeDay!=null
    ? state.drafts[state.activeDay] || {date:getTodayISO(),startedAt:null,exercises:getDayById(state.activeDay).exercises.map(makeDraftExercise)}
    : getActiveDraft();
  if (!draft) return;

  if(!weekly && !state.editingWorkoutId){
  const current = escapeHtml(String(state.activeDay));
  const daySig = state.program.map(d => `${d.day}:${d.title}`).join('\u001f');
  const existingStrip = days.querySelector('.day-strip');
  if (existingStrip && existingStrip.dataset.daySig === daySig && dayStripCtrl) {
    existingStrip.querySelectorAll('.day-choice').forEach(btn => {
      const active = String(btn.dataset.dayId) === String(state.activeDay);
      btn.setAttribute('aria-current', String(active));
      btn.setAttribute('aria-pressed', String(active));
    });
    const titleEl = days.querySelector('#selectedDayTitle');
    if (titleEl) titleEl.textContent = getDayById(state.activeDay)?.title || 'День';
    days.querySelectorAll('.day-sheet [data-day-id]').forEach(el => {
      el.dataset.dayId = String(state.activeDay);
    });
    dayStripCtrl.moveToActive(true);
  } else {
    dayStripCtrl?.destroy();
    dayStripCtrl = null;
    days.innerHTML = `<div class="day-strip" role="group" aria-label="Дни программы" data-day-sig="${escapeHtml(daySig)}">${state.program.map(d => {
      const isActive = String(d.day) === String(state.activeDay);
      return `<button type="button" class="day-choice" data-action="select-day" data-day-id="${escapeHtml(d.day)}"
        aria-current="${isActive}" aria-pressed="${isActive}" title="${escapeHtml(d.title)}">${escapeHtml(d.title)}</button>`;
    }).join('')}</div>
    <button type="button" data-action="add-day" aria-label="Добавить день" title="Добавить день">${iosSymbol('plus')}</button>
    <button type="button" data-action="day-options" aria-label="Действия с выбранным днём" aria-haspopup="dialog">${iosSymbol('more')}</button>
    <dialog class="ios-sheet day-sheet" aria-labelledby="selectedDayTitle">
      <h3 id="selectedDayTitle">${escapeHtml(getDayById(state.activeDay)?.title || 'День')}</h3>
      <button type="button" class="mobile-add" data-action="add-day">Добавить день</button>
      <button type="button" data-action="edit-day" data-day-id="${current}">Изменить день</button>
      <button type="button" data-action="delete-day" data-day-id="${current}">Удалить день</button>
      <button type="button" data-action="close-options" autofocus>Отмена</button>
    </dialog>`;
    const strip = days.querySelector('.day-strip');
    const choice = strip.querySelector('[aria-current=true]');
    if(choice) strip.scrollLeft = choice.offsetLeft - (strip.clientWidth-choice.clientWidth)/2;
    dayStripCtrl = initDayStrip(strip);
  }
  }
  document.getElementById('workoutDate').value = draft.date || getTodayISO();

  const listEl = document.getElementById('exerciseList');

  renderSessionRecovery(draft);
  const dayTitle = (state.editingWorkoutId?state.history.find(w=>w.id===state.editingWorkoutId)?.dayTitle:getDayById(state.activeDay)?.title) || 'Тренировка';
  activeAreaEl.classList.toggle('preview-mode',focusedDay === null && !state.editingWorkoutId);
  document.getElementById('sessionName').textContent = dayTitle;
  if (focusedDay === null && !state.editingWorkoutId && draft.exercises.length) {
    listEl.innerHTML = dayPreview(draft,dayTitle);
    updateSessionTimerUI();
    return;
  }

  if (draft.exercises.length === 0) {
    listEl.innerHTML = `
      <div class="empty-day bg-card rounded-2xl border border-borderSubtle p-8 text-center space-y-3">
        <img class="empty-art" src="./assets/lift-1.webp" alt="">
        <div class="text-sm font-bold text-white">В этом дне пока нет упражнений</div>
        <div class="text-xs text-zinc-400">Добавь первое упражнение прямо здесь или во вкладке «Программа».</div>
        <button type="button" data-action="edit-once" aria-haspopup="dialog"
          ${state.editingWorkoutId ? 'hidden' : ''}
          class="px-4 py-2.5 rounded-xl bg-primary hover:bg-primaryHover text-black text-xs font-extrabold transition">
          + Добавить упражнение
        </button>
      </div>
    `;
    updateWorkoutSummary(null,draft);
    updateSessionTimerUI();
    return;
  }

  const recentHistory=HistoryData.index(state.history).newest;
  const exercisesHtml=draft.exercises.map((_,i)=>exerciseCardHtml(draft,i,recentHistory)).join('');

  listEl.innerHTML = exercisesHtml;
  updateWorkoutSummary();
  updateSessionTimerUI();
}

function calcAverageWorkingWeight(sets) {
  let doneSum = 0, doneCount = 0, anySum = 0, anyCount = 0;
  (sets || []).forEach(s => {
    if (s.isWarmup) return;
    const w = parseWeight(s.weight);
    if (w > 0) {
      anySum += w;
      anyCount++;
      if (s.done) {
        doneSum += w;
        doneCount++;
      }
    }
  });
  const count = doneCount > 0 ? doneCount : anyCount;
  const sum = doneCount > 0 ? doneSum : anySum;
  return count > 0 ? Math.round((sum / count) * 10) / 10 : 0;
}

function exerciseCardHtml(draft,exIdx,recentHistory) {
    const totalExercises=draft.exercises.length;
    const ex=draft.exercises[exIdx];
    const stats = calcExerciseStats(ex.sets,true);
    const avgWeight = calcAverageWorkingWeight(ex.sets);
    const lastEx = getLastExerciseHistory(ex, state.editingWorkoutId, draft.date || getTodayISO(),recentHistory);
    const muscleName = getExerciseMuscle(ex);

    let workingIdx = 0;
    const setsHtml = ex.sets.map((s, setIdx) => {
      const isWarmup = Boolean(s.isWarmup);
      if (!isWarmup) workingIdx++;
      const typeLabel = isWarmup ? 'Р' : workingIdx;

      const prevSet = getMatchingPrevSet(lastEx, ex.sets, setIdx);
      let prevLine = '';
      if (prevSet && (prevSet.weight || prevSet.reps)) {
        const rirPart = prevSet.rir !== '' && prevSet.rir !== undefined ? ` • RIR ${escapeHtml(prevSet.rir)}` : '';
        prevLine = `
          <div class="mt-1.5 flex items-center justify-between text-[11px] text-zinc-400 px-0.5">
            <span>${iosSymbol('history')}В прошлый раз <strong class="text-zinc-300 tabular-nums">${prevSet.weight ? escapeHtml(prevSet.weight)+' × '+escapeHtml(prevSet.reps || 0) : escapeHtml(prevSet.reps)+' повт.'}</strong>${rirPart}</span>
          </div>
        `;
      }

      return `
        <div class="set-entry p-2 rounded-xl border border-borderSubtle/70 bg-surfaceInput/80 transition-colors ${isWarmup ? 'set-row-warmup' : ''} ${s.done ? 'set-row-done' : ''}">
          <div class="flex items-center gap-1.5 sm:gap-2">
            <button type="button" data-action="toggle-warmup" data-ex-idx="${exIdx}" data-set-idx="${setIdx}"
              title="${isWarmup ? 'Разминочный (нажми для переключения на рабочий)' : 'Рабочий (нажми для переключения на разминочный)'}"
              class="${setLabelClasses(s)}">
              ${typeLabel}
            </button>

            <input type="text" inputmode="decimal" placeholder="кг"
              data-input="weight" aria-label="Вес, кг · ${escapeHtml(ex.name)}, подход ${setIdx+1}" data-ex-idx="${exIdx}" data-set-idx="${setIdx}"
              value="${escapeHtml(s.weight)}"
              class="flex-1 min-w-0 bg-card border border-borderSubtle focus:border-primary rounded-xl px-2 py-2.5 text-center text-sm font-bold text-white focus:outline-none tabular-nums transition" />

            <input type="text" inputmode="numeric" placeholder="повт"
              data-input="reps" aria-label="Повторы · ${escapeHtml(ex.name)}, подход ${setIdx+1}" data-ex-idx="${exIdx}" data-set-idx="${setIdx}"
              value="${escapeHtml(s.reps)}"
              class="flex-1 min-w-0 bg-card border border-borderSubtle focus:border-primary rounded-xl px-2 py-2.5 text-center text-sm font-bold text-white focus:outline-none tabular-nums transition" />

            <input type="text" inputmode="decimal" maxlength="3" placeholder="RIR"
              data-input="rir" aria-label="RIR — повторения в запасе" title="Сколько повторений осталось в запасе" data-ex-idx="${exIdx}" data-set-idx="${setIdx}"
              value="${escapeHtml(s.rir ?? '')}"
              class="w-12 sm:w-14 shrink-0 bg-card border border-borderSubtle rounded-xl px-1.5 py-2.5 text-center text-sm font-bold placeholder-zinc-500 focus:outline-none tabular-nums transition" />

            <button type="button" data-action="toggle-done" data-ex-idx="${exIdx}" data-set-idx="${setIdx}"
              aria-pressed="${!!s.done}" aria-label="Отметить подход ${setIdx+1} · ${escapeHtml(ex.name)}"
              class="${setCheckClasses(s)}">
              <svg class="w-5 h-5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"></path>
              </svg>
            </button>
          </div>
          ${prevLine}
        </div>
      `;
    }).join('');

    return `
      <div data-muscle="${escapeHtml(muscleName)}" class="exercise-card bg-card rounded-2xl border border-borderSubtle p-3.5 sm:p-4 space-y-3 shadow-lg">
        <div class="ex-head flex items-start justify-between gap-2">
          <span class="session-index">${String(exIdx+1).padStart(2,'0')}</span>
          <div class="min-w-0">
            <div class="ex-kicker flex flex-wrap items-center gap-1.5">
              <span class="muscle-tag">${escapeHtml(muscleName)}</span>
              ${ex.swappedFrom ? `<span class="ex-swap-badge">замена</span>` : ''}
            </div>
            <h3 class="font-extrabold text-base sm:text-lg text-white leading-snug">${escapeHtml(ex.name)}</h3>
            ${ex.swappedFrom ? `<div class="text-[11px] text-zinc-500 mt-0.5">Вместо: ${escapeHtml(ex.swappedFrom)}</div>` : ''}
          </div>

          <div class="exercise-actions flex items-center gap-1 shrink-0">
            <button type="button" data-action="move-ex-up" data-ex-idx="${exIdx}" title="Переместить выше"
              class="w-7 h-7 rounded-lg bg-surfaceInput border border-borderSubtle flex items-center justify-center text-[11px] font-bold transition ${exIdx === 0 ? 'opacity-30 text-zinc-600' : 'text-zinc-300 hover:text-white hover:border-zinc-500'}">${iosSymbol('down')}</button>
            <button type="button" data-action="move-ex-down" data-ex-idx="${exIdx}" title="Переместить ниже"
              class="w-7 h-7 rounded-lg bg-surfaceInput border border-borderSubtle flex items-center justify-center text-[11px] font-bold transition ${exIdx === totalExercises - 1 ? 'opacity-30 text-zinc-600' : 'text-zinc-300 hover:text-white hover:border-zinc-500'}">${iosSymbol('down')}</button>
            <button type="button" data-action="swap-exercise" data-ex-idx="${exIdx}" title="Заменить упражнение только на сегодня"
              class="h-7 px-2 rounded-lg bg-surfaceInput hover:bg-primary/15 border border-borderSubtle hover:border-primary/40 text-zinc-300 hover:text-highlight text-xs font-extrabold transition">${iosSymbol('swap')}</button>
          </div>
        </div>

        ${weightSuggestion(ex,recentHistory,draft.date || getTodayISO())}

        <div class="ex-kpi">
          <div><span>Раб. вес</span><strong class="tabular-nums" id="exWorkCount-${exIdx}">${avgWeight > 0 ? avgWeight + ' кг' : '—'}</strong></div>
          <div><span>Тоннаж</span><strong class="tabular-nums" id="exTonnage-${exIdx}">${sessionNumber.format(stats.tonnage)} кг</strong></div>
          <div><span>1ПМ</span><strong class="text-warmupText tabular-nums" id="ex1RM-${exIdx}">${stats.best1RM > 0 ? stats.best1RM + ' кг' : '—'}</strong></div>
        </div>

        <div class="ex-table">
          <div class="ex-cols flex items-center gap-1.5 sm:gap-2 px-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500 text-center">
            <div class="w-9 shrink-0">№</div>
            <div class="flex-1 min-w-0">Вес (кг)</div>
            <div class="flex-1 min-w-0">Повторы</div>
            <div class="rir-label w-12 sm:w-14 shrink-0" title="Повторы в запасе">RIR</div>
            <div class="w-9 shrink-0">✓</div>
          </div>

          <div class="ex-rows">${setsHtml}</div>
        </div>

        <div class="ex-footer">
          <input type="text" placeholder="Заметка..."
            data-input="note" data-ex-idx="${exIdx}"
            aria-label="Заметка к упражнению (техника, ощущения...)"
            value="${escapeHtml(ex.note || '')}"
            class="flex-1 min-w-0 bg-surfaceInput border border-borderSubtle focus:border-primary/60 rounded-xl px-3 py-2 text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none transition" />
          <div class="set-actions ex-set-bar flex items-center justify-end gap-1.5 shrink-0">
            <button type="button" data-action="remove-set" data-ex-idx="${exIdx}" title="Убрать последний подход" aria-label="Убрать последний подход"
              class="min-h-[30px] px-2.5 py-1 rounded-full border text-xs font-bold transition active:scale-95 ${
                ex.sets.length > 1
                  ? 'bg-red-500/10 hover:bg-red-500/20 border-red-500/30 text-red-400'
                  : 'bg-surfaceInput border-borderSubtle text-zinc-600'
              }">
              −
            </button>
            <button type="button" aria-label="Добавить подход" data-action="add-set" data-ex-idx="${exIdx}"
              class="min-h-[30px] px-2.5 py-1 rounded-full bg-primary/10 hover:bg-primary/20 border border-primary/30 text-highlight text-xs font-bold transition active:scale-95">
              + Подход
            </button>
          </div>
        </div>
      </div>
    `;
}

function refreshExerciseCard(exIdx) {
  const draft=getActiveDraft();
  const card=document.getElementById('exerciseList').children[exIdx];
  if (!card?.classList.contains('exercise-card') || !draft?.exercises[exIdx]) return renderWorkoutScreen();
  const active=document.activeElement;
  const action=card.contains(active) && active?.dataset?.action;
  const row=active?.dataset?.setIdx;
  const template=document.createElement('template');
  template.innerHTML=exerciseCardHtml(draft,exIdx,HistoryData.index(state.history).newest);
  const next=template.content.firstElementChild;
  card.replaceWith(next);
  if(action) {
    const button=[...next.querySelectorAll('button')].find(b=>b.dataset.action===action && b.dataset.setIdx===row);
    button?.focus({preventScroll:true});
  }
  updateWorkoutSummary(exIdx);
}

// Полный рендер пересчитывает все упражнения. При вводе обновляется только одно.
const workoutStatsCache=new WeakMap();
const sessionNumber=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
function updateWorkoutSummary(changedIndex=null, draft=getActiveDraft()) {
  if (!draft) return;

  let doneWorking = 0, totalWorking = 0, totalTonnage = 0;


  draft.exercises.forEach((ex, exIdx) => {
    let stats=workoutStatsCache.get(ex);
    if(!stats || changedIndex===null || changedIndex===exIdx){
      stats=calcExerciseStats(ex.sets,true);
      stats.completed=completedWorkingSets(ex.sets);
      workoutStatsCache.set(ex,stats);
    }
    doneWorking+=stats.completed;
    totalWorking+=stats.workingCount;
    totalTonnage += stats.tonnage;
    if (changedIndex!==null && changedIndex!==exIdx) return;

    const avgWeight = calcAverageWorkingWeight(ex.sets);
    const wcEl = document.getElementById(`exWorkCount-${exIdx}`);
    const tonEl = document.getElementById(`exTonnage-${exIdx}`);
    const rmEl = document.getElementById(`ex1RM-${exIdx}`);
    if (wcEl) wcEl.textContent = avgWeight > 0 ? `${avgWeight} кг` : '—';
    if (tonEl) tonEl.textContent = `${sessionNumber.format(stats.tonnage)} кг`;
    if (rmEl) rmEl.textContent = stats.best1RM > 0 ? `${stats.best1RM} кг` : '—';
  });

  const doneEl = document.getElementById('statSetsDone');
  const totalEl = document.getElementById('statSetsTotal');
  const tonEl = document.getElementById('statTonnage');
  const barEl = document.getElementById('workoutProgressBar');
  const doneStr = String(doneWorking);
  const totalStr = String(totalWorking);
  const tonStr = sessionNumber.format(totalTonnage);
  const pctWidth = (totalWorking > 0 ? Math.round((doneWorking / totalWorking) * 100) : 0) + '%';
  if (doneEl.textContent !== doneStr) doneEl.textContent = doneStr;
  if (totalEl.textContent !== totalStr) totalEl.textContent = totalStr;
  if (tonEl.textContent !== tonStr) tonEl.textContent = tonStr;
  const percentage=parseInt(pctWidth,10);
  barEl.style.strokeDashoffset=String(100-percentage);
  barEl.closest('.session-dial').setAttribute('aria-valuenow',String(percentage));
  document.getElementById('sessionPercent').textContent=pctWidth;
}

function addSet(exIdx) {
  const draft = getActiveDraft();
  if (!draft?.exercises[exIdx]) return;
  const sets = draft.exercises[exIdx].sets;
  const last = sets[sets.length - 1];
  sets.push({
    weight: last ? last.weight : '',
    reps: last ? last.reps : '',
    rir: last ? (last.rir ?? '') : '',
    done: false,
    isWarmup: false
  });
  saveDrafts();
  refreshExerciseCard(exIdx);
}

function removeSet(exIdx) {
  const draft = getActiveDraft();
  if (!draft?.exercises[exIdx]) return;
  if (draft.exercises[exIdx].sets.length <= 1) {
    showToast('В упражнении должен остаться минимум 1 подход', 'info');
    return;
  }
  const ex=draft.exercises[exIdx], index=ex.sets.length-1;
  const removed=ex.sets.pop();
  saveDrafts();
  refreshExerciseCard(exIdx);
  if (removed.done || removed.weight || removed.reps || removed.rir || removed.isWarmup) {
    const undo=document.getElementById('undoSet');
    undo.hidden=false;
    undo.querySelector('span').textContent=ex.name+' · подход удалён';
    undo.querySelector('button').onclick=()=>{
      undo.hidden=true;
      if (draft!==getActiveDraft() || !draft.exercises.includes(ex)) return;
      ex.sets.splice(index,0,removed);
      saveDrafts();
      refreshExerciseCard(draft.exercises.indexOf(ex));
    };
  }
}

function toggleWarmup(exIdx, setIdx) {
  const draft = getActiveDraft();
  const setObj = draft?.exercises[exIdx]?.sets[setIdx];
  if (!setObj) return;
  setObj.isWarmup = !setObj.isWarmup;
  saveDrafts();
  refreshExerciseCard(exIdx);
}

function highlightSet(exIdx,setIdx,field) {
  const el=document.querySelector(`[data-input="${field}"][data-ex-idx="${exIdx}"][data-set-idx="${setIdx}"]`);
  if (el) {
    el.setAttribute('aria-invalid','true');
    el.focus({preventScroll:true});
    el.scrollIntoView({block:'center'});
  }
  showToast(field==='reps'?'Укажи целое число повторений от 1':'Проверь вес в килограммах','error');
  return false;
}

function toggleSetDone(exIdx, setIdx) {
  const draft = getActiveDraft();
  const current = draft?.exercises[exIdx]?.sets[setIdx];
  if (!current) return;
  const error=setError(current);
  if (!current.done && error) return highlightSet(exIdx,setIdx,error);
  current.done = !current.done;

  if (current.done && !draft.startedAt && !state.editingWorkoutId) {
    draft.startedAt = Date.now();
  }

  saveDrafts();
  const checkButton = refreshSetButton(exIdx,setIdx,current);
  updateWorkoutSummary(exIdx);
  ZeriMotion.check(checkButton,current);

  if (current.done && !state.editingWorkoutId && isRestTimerEnabled() && state.settings.autoStartTimer === true) {
    document.getElementById('timerWidget').classList.remove('hidden');
    startTimer(state.settings.defaultRestSeconds);
  }
}

function moveExerciseInDraft(exIdx, delta) {
  const draft = getActiveDraft();
  if (!draft) return;
  const targetIdx = exIdx + delta;
  if (targetIdx < 0 || targetIdx >= draft.exercises.length) return;
  const temp = draft.exercises[exIdx];
  draft.exercises[exIdx] = draft.exercises[targetIdx];
  draft.exercises[targetIdx] = temp;
  saveDrafts();
  renderWorkoutScreen();
}

function setLabelClasses(set) {
  return `w-9 h-10 shrink-0 rounded-xl border font-black text-xs transition active:scale-90 flex items-center justify-center ${
                set.isWarmup
                  ? 'bg-warmup/20 border-warmup/50 text-warmupText'
                  : (set.done ? 'bg-primary/20 border-primary/50 text-highlight' : 'bg-card border-borderSubtle text-zinc-300 hover:border-zinc-500')
              }`;
}
function setCheckClasses(set) {
  return `w-10 h-10 shrink-0 rounded-xl flex items-center justify-center border transition-colors active:scale-90 ${
                set.done
                  ? (set.isWarmup ? 'bg-warmup border-warmup text-white' : 'bg-primary border-primary text-black shadow-glow-set')
                  : 'bg-card border-borderSubtle text-zinc-500 hover:border-zinc-500'
              }`;
}

function refreshSetButton(exIdx,setIdx,set) {
  const button=document.querySelector(`[data-action="toggle-done"][data-ex-idx="${exIdx}"][data-set-idx="${setIdx}"]`);
  if (!button) return;
  const row=button.closest('.set-entry');
  row.classList.toggle('set-row-done',set.done);
  button.setAttribute('aria-pressed',String(set.done));
  button.className=setCheckClasses(set);
  row.querySelector('[data-action="toggle-warmup"]').className=setLabelClasses(set);
  return button;
}

function chooseSets(count,done) {
  const modal=document.getElementById('chooseSets');
  if(modal.open) return Promise.resolve('cancel');
  modal.querySelector('p').textContent=`Отмечено рабочих подходов — ${done}. Заполнено без галочки — ${count}. Зачесть их тоже?`;
  modal.querySelector('[value=marked]').hidden=!done;
  modal.returnValue='cancel';
  return new Promise(resolve=>{
    modal.addEventListener('close',()=>resolve(modal.returnValue),{once:true});
    modal.showModal();
  });
}

async function saveCurrentWorkout() {
  const draft=getActiveDraft();
  if (!draft || (focusedDay===null && !state.editingWorkoutId)) return false;
  let marked=0, pending=0;
  for (const [i,ex] of draft.exercises.entries()) {
    for (const [j,set] of ex.sets.entries()) {
      if (!set.done && !String(set.weight??'').trim() && !String(set.reps??'').trim() && !String(set.rir??'').trim()) continue;
      const error=setError(set);
      if (error) return highlightSet(i,j,error);
      if (!set.isWarmup) set.done?marked++:pending++;
    }
  }
  if (!marked && !pending) return showToast('Заполни хотя бы один рабочий подход','error');
  const choice=pending ? await chooseSets(pending,marked) : 'marked';
  if (!['all','marked'].includes(choice) || draft!==getActiveDraft()) return false;
  const area=document.getElementById('workoutActiveArea');
  if(area.inert) return false;
  area.inert=true;
  try {
    await document.getElementById('sessionRecovery').scorePending;
    if(draft!==getActiveDraft() || !await saveDrafts()) return false;
    return await withHistoryLock(()=>draft===getActiveDraft() && persistWorkout(draft,choice==='all'));
  } finally { area.inert=false; }
}

async function persistWorkout(draft,includeFilled) {
  if (draft!==getActiveDraft()) return false;
  const dayTemplate = getDayById(state.activeDay);

  const exercisesCopy = snapshotExercises(draft,includeFilled,getExerciseMuscle);
  const totals = workoutTotals({ exercises: exercisesCopy });

  if (state.editingWorkoutId) {
    const idx = state.history.findIndex(w => w.id === state.editingWorkoutId);
    if (idx === -1) return showToast('Запись не найдена', 'error');
    if (draft.baseRevision && draft.baseRevision!==workoutRevision(state.history[idx])) return historyConflict();
    const history = state.history.slice();
    // day, dayTitle и muscles не трогаем: запись остаётся за своим днём
    history[idx] = {
      ...state.history[idx],
      recovery: draft.recovery ?? state.history[idx].recovery,
      date: draft.date || state.history[idx].date,
      totalTonnage: totals.tonnage,
      totalSets: totals.sets,
      exercises: exercisesCopy
    };
    if (!await commitHistory(history, state.drafts, true)) return false;
    updateProfileUI();
    showToast('Тренировка обновлена!');
    renderWorkoutScreen();
  } else {
    const durationSec = draft.startedAt
      ? Math.max(1, Math.round((Date.now() - draft.startedAt) / 1000))
      : 0;

    const workout = {
      id: newId('w'),
      createdAt: Date.now(),
      date: draft.date || getTodayISO(),
      day: state.activeDay,
      dayTitle: dayTemplate ? (isWeekPlan()?weekLabel(dayTemplate,weekDay(draft.date||getTodayISO())):dayTemplate.title) : 'Тренировка',
      dayKind: weekKind(dayTemplate),
      muscles: draft.oneTime || draft.exercises.some(ex=>ex.swappedFrom)
        ? formatGroups({exercises:exercisesCopy}) : dayTemplate?.muscles || '',
      totalTonnage: totals.tonnage,
      totalSets: totals.sets,
      durationSec,
      recovery: draft.recovery,
      exercises: exercisesCopy
    };
    const drafts = { ...state.drafts };
    delete drafts[String(state.activeDay)];
    if (!await appendWorkout(workout,drafts)) return false;
    stopTimer();
    timerState.secondsLeft=timerState.defaultSeconds;
    updateTimerUI();
    document.getElementById('timerWidget').classList.add('hidden');
    if (focusedDay !== null) window.scrollTo(0,0);
    focusedDay = null;
    if(isWeekPlan())selectedDate=weekStart(workout.date)===weekStart()?workout.date:getTodayISO();
    updateProfileUI();
    renderWorkoutScreen();
    ZeriMotion.saved(totals,durationSec);
  }
  document.getElementById('undoSet').hidden=true;
  return true;
}

function winterBannerFor(date) {
  const month = date.getMonth();
  const festive = month === 11 || (month === 0 && date.getDate() <= 7);
  const year = date.getFullYear() + (month === 11 ? 1 : 0);
  return {
    festive,
    kicker: festive ? 'ZeriLl　✦　' + year : 'ZeriLl',
    title: !festive ? 'Зимний сезон' : month === 11 ? 'С наступающим!' : 'С Новым годом!'
  };
}

function initDayRefresh() {
  let previous=getTodayISO();
  let midnight;
  function refresh() {
    const now = new Date();
    const today=formatISODate(now);
    if(previous!==today){
      updateTrainingHeading();
      if(calendarDate===previous) calendarDate=today;
      previous=today;
      if(focusedDay===null&&!state.editingWorkoutId&&!builderMode&&isWeekPlan()){
        selectedDate=today;
        if(state.activeTab==='workout')renderWorkoutScreen();
      }
      refreshWeightDate();
      if(state.activeTab==='history'){
        renderCalendar();
      }
      if(state.activeTab==='volume') renderVolumeScreen();
      if(state.activeTab==='workout' && !state.editingWorkoutId && focusedDay===null && state.drafts[state.activeDay]){
        const draft=getActiveDraft();
        if(draft) document.getElementById('workoutDate').value=draft.date;
      }
    }
    const scene = winterBannerFor(now);
    document.documentElement.classList.toggle('festive',scene.festive);
    document.getElementById('seasonTitle').title = scene.kicker;
    document.getElementById('seasonTitle').textContent = scene.title;
    clearTimeout(midnight);
    const next = new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
    midnight = setTimeout(refresh,next-now+100);
  }
  refresh();
  window.addEventListener('pageshow',refresh);
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) refresh(); });
}


function initWorkoutEvents() {
  document.getElementById('sessionBack').onclick = leaveSession;
  document.getElementById('sessionRest').onclick = () => document.getElementById('headerTimerBtn').click();
  // Экран 1: Переключатель дней
  document.getElementById('daySelector').addEventListener('click', (e) => {
    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    const dayId = actionEl.dataset.dayId;

    const options = e.currentTarget.querySelector('.day-sheet');
    if (action === 'day-options') {
      if (!options.open) options.showModal();
      return;
    }
    if (options?.open) options.close();
    if (action === 'add-day') {
      if (state.editingWorkoutId) {
        showToast('Сначала завершите редактирование записи', 'info');
        return;
      }
      openDayModal('add');
    } else if (action === 'edit-day') {
      e.stopPropagation();
      if(state.editingWorkoutId!=null) return showToast('Сначала заверши редактирование записи','info');
      openDayModal('edit', dayId);
    } else if (action === 'delete-day') {
      e.stopPropagation();
      if (state.editingWorkoutId) {
        showToast('Сначала завершите редактирование записи', 'info');
        return;
      }
      deleteDayById(dayId);
    } else if (action === 'select-day') {
      if (state.editingWorkoutId) {
        showToast('Сначала завершите или отмените редактирование записи', 'info');
        return;
      }
      const targetDay = getDayById(dayId);
      if (targetDay) {
        state.activeDay = targetDay.day;
        renderWorkoutScreen();
        if (e.detail===0) document.querySelector('#daySelector .day-choice[aria-current=true]')?.focus({preventScroll:true});
      }
    }
  });

  // Экран 1: Упражнения и подходы
  const exerciseListEl = document.getElementById('exerciseList');
  // При нажатии галочки saveDrafts запишет ввод и отметку вместе.
  // Если клик отменён, остаются таймер ввода, pagehide и visibilitychange.
  let pressingDone=false;
  exerciseListEl.addEventListener('pointerdown',e=>{
    pressingDone=!!e.target.closest('[data-action="toggle-done"]');
  },{passive:true});
  const clearPress=()=>{pressingDone=false;};
  window.addEventListener('pointerup',clearPress,{capture:true,passive:true});
  window.addEventListener('pointercancel',clearPress,{capture:true,passive:true});
  window.addEventListener('blur',clearPress);
  exerciseListEl.addEventListener('focusout',e=>{
    if(!pressingDone && !e.relatedTarget?.closest?.('[data-action="toggle-done"]')) flushDraftInput();
  });
  window.addEventListener('pagehide',flushDraftInput);
  document.addEventListener('visibilitychange',()=>{if(document.hidden) flushDraftInput();});
  exerciseListEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const exIdx = parseInt(btn.dataset.exIdx, 10);
    const setIdx = parseInt(btn.dataset.setIdx, 10);

    if (action === 'begin-session') enterSession();
    else if(action==='edit-once')openSessionEditor();
    else if (action === 'add-set') addSet(exIdx);
    else if (action === 'remove-set') removeSet(exIdx);
    else if (action === 'toggle-done') toggleSetDone(exIdx, setIdx);
    else if (action === 'toggle-warmup') toggleWarmup(exIdx, setIdx);
    else if (action === 'move-ex-up') moveExerciseInDraft(exIdx, -1);
    else if (action === 'move-ex-down') moveExerciseInDraft(exIdx, 1);
    else if (action === 'swap-exercise') openSwapModal(exIdx);
  });

  exerciseListEl.addEventListener('input', (e) => {
    const input = e.target;
    const field = input.dataset.input;
    if (!field) return;
    const exIdx = parseInt(input.dataset.exIdx, 10);
    const draft = getActiveDraft();
    if (!draft?.exercises[exIdx]) return;

    if (field === 'note') {
      draft.exercises[exIdx].note = input.value;
      scheduleDraftInput(field);
    } else if (field === 'weight' || field === 'reps' || field === 'rir') {
      const setIdx = parseInt(input.dataset.setIdx, 10);
      if (draft.exercises[exIdx].sets[setIdx]) {
        const set=draft.exercises[exIdx].sets[setIdx];
        set[field]=input.value;
        input.removeAttribute('aria-invalid');
        if (set.done && setError(set)) {
          set.done=false;
          refreshSetButton(exIdx,setIdx,set);
        }
        scheduleDraftInput(field);
        if (field !== 'rir') updateWorkoutSummary(exIdx);
      }
    }
  });

  document.getElementById('workoutDate').addEventListener('change', (e) => {
    const draft = getActiveDraft();
    if (!draft) return;
    draft.date = e.target.value;
    draft.dateTouched = Boolean(e.target.value);
    saveDrafts();
    renderWorkoutScreen();
  });

  const saveButton = document.getElementById('saveWorkoutBtn');
  saveButton.addEventListener('click', async () => {
    saveButton.disabled=true;
    try {
      await saveCurrentWorkout();
    } finally { saveButton.disabled=false; }
  });

  document.getElementById('cancelEditBtn').addEventListener('click', () => {
    stopEditing();
    renderWorkoutScreen();
    showToast('Редактирование отменено', 'info');
  });
}
