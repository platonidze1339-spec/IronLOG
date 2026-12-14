// =========================================================================
// ЭКРАН 1: ТРЕНИРОВКА
// =========================================================================

function renderEmptySetupTabs() {
  document.querySelectorAll('.empty-setup-tab').forEach(btn => {
    const active = btn.dataset.emptyTab === state.emptySetupTab;
    btn.className = active
      ? 'empty-setup-tab py-2.5 px-2 rounded-lg text-xs sm:text-sm font-extrabold bg-[#b8ff3b] text-black transition'
      : 'empty-setup-tab py-2.5 px-2 rounded-lg text-xs sm:text-sm font-bold text-zinc-400 hover:text-white transition';
  });

  document.getElementById('emptyPanelCustom').classList.toggle('hidden', state.emptySetupTab !== 'custom');
  document.getElementById('emptyPanelTemplates').classList.toggle('hidden', state.emptySetupTab !== 'templates');

  if (state.emptySetupTab === 'templates') {
    document.getElementById('emptyTemplatesList').innerHTML = buildTemplatesCardsHtml('home');
  }
}

let focusedDay = null;

function enterSession() {
  const draft = getActiveDraft();
  if (state.editingWorkoutId || !draft?.exercises.length) return;
  if (!draft.startedAt) {
    draft.startedAt = Date.now();
    if (!writeKey(STORAGE_KEYS.DRAFT,state.drafts)) {
      draft.startedAt = null;
      return;
    }
  }
  focusedDay = String(state.activeDay);
  renderWorkoutScreen();
  window.scrollTo(0,0);
}

function leaveSession() {
  focusedDay = null;
  renderWorkoutScreen();
  window.scrollTo(0,0);
}

function dayPreview(draft,title) {
  const rows = draft.exercises.map((ex,i)=>{
    const group = escapeHtml(getExerciseMuscle(ex));
    return `<li data-muscle="${group}"><span>${String(i+1).padStart(2,'0')}</span><strong>${escapeHtml(ex.name)}</strong><small class="muscle-tag">${group}</small></li>`;
  }).join('');
  return `<article class="day-preview bg-card rounded-2xl border border-borderSubtle">
    <header><h2>${escapeHtml(title)}</h2><small>Упражнений · ${draft.exercises.length}</small></header>
    <ol>${rows}</ol>
    ${draft.startedAt?'<p>Таймер идёт · <span id="previewClock"></span></p>':''}
    <button type="button" data-action="begin-session">▶　${draft.startedAt?'Продолжить тренировку':'Начать тренировку'}</button>
    <button type="button" data-action="open-add-exercise" data-day-id="${escapeHtml(state.activeDay)}">+ Добавить упражнение</button>
  </article>`;
}

function renderWorkoutScreen() {
  ensureProgramIntegrity();

  if (state.editingWorkoutId || !state.program.length || focusedDay !== String(state.activeDay)) focusedDay = null;
  document.body.classList.toggle('training-now',focusedDay !== null);
  const emptySetupEl = document.getElementById('workoutEmptySetup');
  const activeAreaEl = document.getElementById('workoutActiveArea');
  const editBanner = document.getElementById('editModeBanner');
  const saveBtnText = document.getElementById('saveWorkoutBtnText');

  if (state.editingWorkoutId) {
    editBanner.classList.remove('hidden');
    saveBtnText.textContent = 'Обновить запись';
  } else {
    editBanner.classList.add('hidden');
    saveBtnText.textContent = 'Сохранить тренировку';
  }

  if (state.program.length === 0 && !state.editingWorkoutId) {
    emptySetupEl.classList.remove('hidden');
    activeAreaEl.classList.add('hidden');
    drawPlan();
    renderEmptySetupTabs();
    return;
  }

  emptySetupEl.classList.add('hidden');
  activeAreaEl.classList.remove('hidden');

  const draft = getActiveDraft();
  if (!draft) return;

  const dayCardsHtml = state.program.map(d => {
    const isActive = String(d.day) === String(state.activeDay);
    return `
      <div data-action="select-day" aria-current="${isActive}" data-day-id="${escapeHtml(d.day)}"
        class="group relative cursor-pointer text-left p-3 rounded-2xl border transition-all active:scale-[0.98] ${
          isActive
            ? 'bg-[#b8ff3b] text-black border-[#b8ff3b] shadow-[0_0_24px_rgba(184,255,59,0.22)]'
            : 'bg-card text-white border-borderSubtle hover:border-zinc-600'
        }">
        <div class="flex items-start justify-between gap-1">
          <div class="font-black text-sm leading-tight truncate pr-1">${escapeHtml(d.title)}</div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" data-action="edit-day" data-day-id="${escapeHtml(d.day)}" title="Переименовать день"
              class="w-6 h-6 rounded-lg flex items-center justify-center text-xs transition ${
                isActive ? 'bg-black/15 hover:bg-black/25 text-black' : 'bg-white/5 hover:bg-white/15 text-zinc-400 hover:text-white'
              }">✎</button>
            <button type="button" data-action="delete-day" data-day-id="${escapeHtml(d.day)}" title="Удалить день"
              class="w-6 h-6 rounded-lg flex items-center justify-center text-xs transition ${
                isActive ? 'bg-black/15 hover:bg-red-600 hover:text-white text-black' : 'bg-white/5 hover:bg-red-500/25 text-zinc-400 hover:text-red-400'
              }">✕</button>
          </div>
        </div>
        <div class="text-[11px] mt-1 line-clamp-1 ${isActive ? 'text-black/75 font-semibold' : 'text-zinc-400'}">
          ${escapeHtml(d.muscles || `${d.exercises.length} упр.`)}
        </div>
      </div>
    `;
  }).join('');

  const addDayCardHtml = `
    <button type="button" data-action="add-day"
      class="min-h-[64px] p-3 rounded-2xl border border-dashed border-borderSubtle hover:border-[#b8ff3b]/60 bg-card/40 hover:bg-card text-zinc-400 hover:text-[#b8ff3b] flex items-center justify-center gap-1.5 text-xs font-extrabold transition active:scale-[0.98]">
      <span class="text-base leading-none">+</span>
      <span>Добавить день</span>
    </button>
  `;

  document.getElementById('daySelector').innerHTML = dayCardsHtml + addDayCardHtml;
  document.getElementById('workoutDate').value = draft.date || getTodayISO();

  const listEl = document.getElementById('exerciseList');

  renderSessionRecovery(draft);
  const dayTitle = getDayById(state.activeDay)?.title || 'Тренировка';
  activeAreaEl.classList.toggle('preview-mode',focusedDay === null && !state.editingWorkoutId);
  document.getElementById('sessionName').textContent = dayTitle;
  if (focusedDay === null && !state.editingWorkoutId && draft.exercises.length) {
    listEl.innerHTML = dayPreview(draft,dayTitle);
    updateSessionTimerUI();
    return;
  }

  if (draft.exercises.length === 0) {
    listEl.innerHTML = `
      <div class="bg-card rounded-2xl border border-borderSubtle p-8 text-center space-y-3">
        <div class="text-3xl">💪</div>
        <div class="text-sm font-bold text-white">В этом дне пока нет упражнений</div>
        <div class="text-xs text-zinc-400">Добавь первое упражнение прямо здесь или во вкладке «Программа».</div>
        <button type="button" data-action="open-add-exercise" data-day-id="${escapeHtml(state.activeDay)}"
          ${state.editingWorkoutId ? 'hidden' : ''}
          class="px-4 py-2.5 rounded-xl bg-[#b8ff3b] hover:bg-[#c8ff66] text-black text-xs font-extrabold transition">
          + Добавить упражнение
        </button>
      </div>
    `;
    updateWorkoutSummary();
    updateSessionTimerUI();
    return;
  }

  const totalExercises = draft.exercises.length;
  const onlyDone = usesChecks(draft.exercises);
  const exercisesHtml = draft.exercises.map((ex, exIdx) => {
    const stats = calcExerciseStats(ex.sets, onlyDone);
    const lastEx = getLastExerciseHistory(ex, state.editingWorkoutId);
    const muscleName = getExerciseMuscle(ex);

    let workingIdx = 0;
    const setsHtml = ex.sets.map((s, setIdx) => {
      const isWarmup = Boolean(s.isWarmup);
      if (!isWarmup) workingIdx++;
      const typeLabel = isWarmup ? 'Р' : `W${workingIdx}`;

      const prevSet = getMatchingPrevSet(lastEx, ex.sets, setIdx);
      let prevLine = '';
      if (prevSet && (prevSet.weight || prevSet.reps)) {
        const rirPart = prevSet.rir !== '' && prevSet.rir !== undefined ? ` • RIR ${escapeHtml(prevSet.rir)}` : '';
        prevLine = `
          <div class="mt-1.5 flex items-center justify-between text-[11px] text-zinc-400 px-0.5">
            <span>Прошлый (${isWarmup ? 'разм.' : 'раб.'}): <strong class="text-zinc-300 tabular-nums">${escapeHtml(prevSet.weight || 0)}×${escapeHtml(prevSet.reps || 0)}</strong>${rirPart}</span>
          </div>
        `;
      }

      return `
        <div class="set-entry p-2 rounded-xl border border-borderSubtle/70 bg-[#0c0d10]/80 transition-all ${isWarmup ? 'set-row-warmup' : ''} ${s.done ? 'set-row-done' : ''}">
          <div class="flex items-center gap-1.5 sm:gap-2">
            <button type="button" data-action="toggle-warmup" data-ex-idx="${exIdx}" data-set-idx="${setIdx}"
              title="${isWarmup ? 'Разминочный (нажми для переключения на рабочий)' : 'Рабочий (нажми для переключения на разминочный)'}"
              class="w-9 h-10 shrink-0 rounded-xl border font-black text-xs transition active:scale-90 flex items-center justify-center ${
                isWarmup
                  ? 'bg-[#ff6b2b]/20 border-[#ff6b2b]/50 text-[#ff6b2b]'
                  : (s.done ? 'bg-[#b8ff3b]/20 border-[#b8ff3b]/50 text-[#b8ff3b]' : 'bg-card border-borderSubtle text-zinc-300 hover:border-zinc-500')
              }">
              ${typeLabel}
            </button>

            <input type="text" inputmode="decimal" placeholder="кг"
              data-input="weight" data-ex-idx="${exIdx}" data-set-idx="${setIdx}"
              value="${escapeHtml(s.weight)}"
              class="flex-1 min-w-0 bg-card border border-borderSubtle focus:border-[#b8ff3b] rounded-xl px-2 py-2.5 text-center text-sm font-bold text-white focus:outline-none tabular-nums transition" />

            <input type="text" inputmode="numeric" placeholder="повт"
              data-input="reps" data-ex-idx="${exIdx}" data-set-idx="${setIdx}"
              value="${escapeHtml(s.reps)}"
              class="flex-1 min-w-0 bg-card border border-borderSubtle focus:border-[#b8ff3b] rounded-xl px-2 py-2.5 text-center text-sm font-bold text-white focus:outline-none tabular-nums transition" />

            <input type="text" inputmode="decimal" maxlength="3" placeholder="RIR"
              data-input="rir" aria-label="RIR — повторения в запасе" title="Сколько повторений осталось в запасе" data-ex-idx="${exIdx}" data-set-idx="${setIdx}"
              value="${escapeHtml(s.rir ?? '')}"
              class="w-12 sm:w-14 shrink-0 bg-card border border-borderSubtle rounded-xl px-1.5 py-2.5 text-center text-sm font-bold placeholder-zinc-500 focus:outline-none tabular-nums transition" />

            <button type="button" data-action="toggle-done" data-ex-idx="${exIdx}" data-set-idx="${setIdx}"
              aria-label="Отметить подход"
              class="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center border transition-all active:scale-90 ${
                s.done
                  ? (isWarmup ? 'bg-[#ff6b2b] border-[#ff6b2b] text-white' : 'bg-[#b8ff3b] border-[#b8ff3b] text-black shadow-[0_0_12px_rgba(184,255,59,0.35)]')
                  : 'bg-card border-borderSubtle text-zinc-500 hover:border-zinc-500'
              }">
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
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <h3 class="font-extrabold text-base sm:text-lg text-white leading-snug">${escapeHtml(ex.name)}</h3>
              <span class="muscle-tag px-2 py-0.5 rounded-md bg-white/5 border border-borderSubtle text-[10px] font-bold text-zinc-300">${escapeHtml(muscleName)}</span>
              ${ex.swappedFrom ? `<span class="px-2 py-0.5 rounded-md bg-[#ff6b2b]/15 border border-[#ff6b2b]/30 text-[10px] font-bold text-[#ff6b2b]">замена</span>` : ''}
            </div>
            ${ex.swappedFrom ? `<div class="text-[11px] text-zinc-500 mt-0.5">Вместо: ${escapeHtml(ex.swappedFrom)}</div>` : ''}
          </div>

          <div class="exercise-actions flex items-center gap-1 shrink-0">
            <button type="button" data-action="move-ex-up" data-ex-idx="${exIdx}" title="Переместить выше"
              class="w-7 h-7 rounded-lg bg-[#0c0d10] border border-borderSubtle flex items-center justify-center text-[11px] font-bold transition ${exIdx === 0 ? 'opacity-30 text-zinc-600' : 'text-zinc-300 hover:text-white hover:border-zinc-500'}">▲</button>
            <button type="button" data-action="move-ex-down" data-ex-idx="${exIdx}" title="Переместить ниже"
              class="w-7 h-7 rounded-lg bg-[#0c0d10] border border-borderSubtle flex items-center justify-center text-[11px] font-bold transition ${exIdx === totalExercises - 1 ? 'opacity-30 text-zinc-600' : 'text-zinc-300 hover:text-white hover:border-zinc-500'}">▼</button>
            <button type="button" data-action="swap-exercise" data-ex-idx="${exIdx}" title="Заменить упражнение только на сегодня"
              class="h-7 px-2 rounded-lg bg-[#0c0d10] hover:bg-[#b8ff3b]/15 border border-borderSubtle hover:border-[#b8ff3b]/40 text-zinc-300 hover:text-[#b8ff3b] text-xs font-extrabold transition">⇄</button>
          </div>
        </div>

        ${weightSuggestion(ex)}
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-zinc-400">
            <span>Раб: <strong class="text-zinc-200" id="exWorkCount-${exIdx}">${stats.workingCount}</strong></span>
            <span>Тоннаж: <strong class="text-zinc-200 tabular-nums" id="exTonnage-${exIdx}">${stats.tonnage} кг</strong></span>
            <span>1ПМ: <strong class="text-[#ff6b2b] tabular-nums" id="ex1RM-${exIdx}">${stats.best1RM > 0 ? stats.best1RM + ' кг' : '—'}</strong></span>
          </div>
          <div class="set-actions flex items-center gap-1.5 shrink-0">
            <button type="button" data-action="remove-set" data-ex-idx="${exIdx}" title="Убрать последний подход"
              class="min-h-[32px] px-2.5 py-1 rounded-xl border text-xs font-extrabold transition active:scale-95 ${
                ex.sets.length > 1
                  ? 'bg-red-500/10 hover:bg-red-500/20 border-red-500/30 text-red-400'
                  : 'bg-[#0c0d10] border-borderSubtle text-zinc-600'
              }">
              − подход
            </button>
            <button type="button" data-action="add-set" data-ex-idx="${exIdx}"
              class="min-h-[32px] px-2.5 py-1 rounded-xl bg-[#b8ff3b]/10 hover:bg-[#b8ff3b]/20 border border-[#b8ff3b]/30 text-[#b8ff3b] text-xs font-extrabold transition active:scale-95">
              + подход
            </button>
          </div>
        </div>

        <div class="flex items-center gap-1.5 sm:gap-2 px-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500 text-center">
          <div class="w-9 shrink-0">W/Р</div>
          <div class="flex-1 min-w-0">Вес (кг)</div>
          <div class="flex-1 min-w-0">Повт.</div>
          <div class="rir-label w-12 sm:w-14 shrink-0">RIR<small>В запасе</small></div>
          <div class="w-10 shrink-0">✓</div>
        </div>

        <div class="space-y-2">${setsHtml}</div>

        <input type="text" placeholder="Заметка к упражнению (техника, ощущения...)"
          data-input="note" data-ex-idx="${exIdx}"
          value="${escapeHtml(ex.note || '')}"
          class="w-full bg-[#0c0d10] border border-borderSubtle focus:border-[#b8ff3b]/60 rounded-xl px-3 py-2 text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none transition" />
      </div>
    `;
  }).join('');

  const addExFooterBtn = !state.editingWorkoutId ? `
    <button type="button" data-action="open-add-exercise" data-day-id="${escapeHtml(state.activeDay)}"
      class="w-full py-3 rounded-2xl border border-dashed border-borderSubtle hover:border-[#b8ff3b]/60 bg-card/40 hover:bg-card text-zinc-400 hover:text-[#b8ff3b] text-xs font-extrabold transition">
      + Добавить упражнение в этот день
    </button>
  ` : '';

  listEl.innerHTML = exercisesHtml + (focusedDay === null ? addExFooterBtn : '');
  updateWorkoutSummary();
  updateSessionTimerUI();
}

function updateWorkoutSummary() {
  const draft = getActiveDraft();
  if (!draft) return;

  let doneWorking = 0, totalWorking = 0, totalTonnage = 0;

  const onlyDone = usesChecks(draft.exercises);
  draft.exercises.forEach((ex, exIdx) => {
    ex.sets.forEach(s => {
      if (s.isWarmup) return;
      totalWorking++;
      if (s.done) doneWorking++;
    });
    const stats = calcExerciseStats(ex.sets, onlyDone);
    totalTonnage += stats.tonnage;

    const wcEl = document.getElementById(`exWorkCount-${exIdx}`);
    const tonEl = document.getElementById(`exTonnage-${exIdx}`);
    const rmEl = document.getElementById(`ex1RM-${exIdx}`);
    if (wcEl) wcEl.textContent = stats.workingCount;
    if (tonEl) tonEl.textContent = `${stats.tonnage} кг`;
    if (rmEl) rmEl.textContent = stats.best1RM > 0 ? `${stats.best1RM} кг` : '—';
  });

  document.getElementById('statSetsDone').textContent = doneWorking;
  document.getElementById('statSetsTotal').textContent = totalWorking;
  document.getElementById('statTonnage').textContent = Math.round(totalTonnage).toLocaleString('ru-RU');
  const pct = totalWorking > 0 ? Math.round((doneWorking / totalWorking) * 100) : 0;
  document.getElementById('workoutProgressBar').style.width = `${pct}%`;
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
  renderWorkoutScreen();
}

function removeSet(exIdx) {
  const draft = getActiveDraft();
  if (!draft?.exercises[exIdx]) return;
  if (draft.exercises[exIdx].sets.length <= 1) {
    showToast('В упражнении должен остаться минимум 1 подход', 'info');
    return;
  }
  draft.exercises[exIdx].sets.pop();
  saveDrafts();
  renderWorkoutScreen();
}

function toggleWarmup(exIdx, setIdx) {
  const draft = getActiveDraft();
  const setObj = draft?.exercises[exIdx]?.sets[setIdx];
  if (!setObj) return;
  setObj.isWarmup = !setObj.isWarmup;
  saveDrafts();
  renderWorkoutScreen();
}

function toggleSetDone(exIdx, setIdx) {
  const draft = getActiveDraft();
  const current = draft?.exercises[exIdx]?.sets[setIdx];
  if (!current) return;
  current.done = !current.done;

  if (current.done && !draft.startedAt && !state.editingWorkoutId) {
    draft.startedAt = Date.now();
  }

  saveDrafts();
  renderWorkoutScreen();

  if (current.done && state.settings.autoStartTimer) {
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

function saveCurrentWorkout() {
  const draft = getActiveDraft();
  if (!draft) return;

  const hasAnyData = draft.exercises.some(ex =>
    ex.sets.some(s => s.weight !== '' || s.reps !== '' || s.done)
  );

  if (!hasAnyData) {
    showToast('Заполни хотя бы один подход перед сохранением', 'error');
    return;
  }

  const dayTemplate = getDayById(state.activeDay);

  const exercisesCopy = draft.exercises.map(ex => ({
    exId: ex.exId || null,
    name: ex.name,
    muscle: getExerciseMuscle(ex),
    note: ex.note || '',
    swappedFrom: ex.swappedFrom || null,
    sets: ex.sets.map(s => ({
      weight: s.weight,
      reps: s.reps,
      rir: s.rir ?? '',
      done: Boolean(s.done),
      isWarmup: Boolean(s.isWarmup)
    }))
  }));
  const totals = workoutTotals({ exercises: exercisesCopy });

  if (state.editingWorkoutId) {
    const idx = state.history.findIndex(w => w.id === state.editingWorkoutId);
    if (idx === -1) return showToast('Запись не найдена', 'error');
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
    if (!commitHistory(history, state.drafts, true)) return;
    updateProfileUI();
    showToast('Тренировка обновлена!');
    renderWorkoutScreen();
  } else {
    const durationSec = draft.startedAt
      ? Math.max(1, Math.round((Date.now() - draft.startedAt) / 1000))
      : 0;

    const workout = {
      id: 'w_' + Date.now(),
      createdAt: Date.now(),
      date: draft.date || getTodayISO(),
      day: state.activeDay,
      dayTitle: dayTemplate ? dayTemplate.title : 'Тренировка',
      muscles: dayTemplate ? dayTemplate.muscles : '',
      totalTonnage: totals.tonnage,
      totalSets: totals.sets,
      durationSec,
      recovery: draft.recovery,
      exercises: exercisesCopy
    };
    const drafts = { ...state.drafts };
    delete drafts[String(state.activeDay)];
    if (!commitHistory([workout, ...state.history], drafts)) return;
    if (focusedDay !== null) window.scrollTo(0,0);
    focusedDay = null;
    updateProfileUI();
    showToast(durationSec > 0 ? `Сохранено (${formatDurationShort(durationSec)}) 🔥` : 'Тренировка сохранена! 🔥');
    renderWorkoutScreen();
  }
  return true;
}

function winterBannerFor(date) {
  const month = date.getMonth();
  const festive = month === 11 || (month === 0 && date.getDate() <= 7);
  const year = date.getFullYear() + (month === 11 ? 1 : 0);
  return {
    festive,
    kicker: festive ? 'IRON LOG　✦　' + year : 'IRON LOG',
    title: !festive ? 'Зимний сезон' : month === 11 ? 'С наступающим!' : 'С Новым годом!'
  };
}

function initWinterBanner() {
  let midnight;
  function refresh() {
    const now = new Date();
    const scene = winterBannerFor(now);
    document.documentElement.classList.toggle('festive',scene.festive);
    document.getElementById('seasonKicker').textContent = scene.kicker;
    document.getElementById('seasonTitle').textContent = scene.title;
    clearTimeout(midnight);
    const next = new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
    midnight = setTimeout(refresh,next-now+100);
  }
  refresh();
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) refresh(); });
}
