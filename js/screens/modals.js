// =========================================================================
// МОДАЛКИ: ДЕНЬ, УПРАЖНЕНИЕ, ЗАМЕНА НА ХОДУ
// =========================================================================

function openDayModal(mode = 'add', dayId = null) {
  dayModalContext = { mode, dayId };
  const heading = document.getElementById('dayModalHeading');
  const titleInput = document.getElementById('dayModalTitle');
  const musclesInput = document.getElementById('dayModalMuscles');

  if (mode === 'edit' && dayId !== null) {
    const d = getDayById(dayId);
    heading.textContent = 'Редактировать день';
    titleInput.value = d ? d.title : '';
    musclesInput.value = d ? (d.muscles || '') : '';
  } else {
    heading.textContent = 'Новый тренировочный день';
    titleInput.value = `День ${state.program.length + 1}`;
    musclesInput.value = '';
  }
  document.getElementById('dayModal').classList.remove('hidden');
  setTimeout(() => titleInput.focus(), 50);
}

function closeDayModal() {
  document.getElementById('dayModal').classList.add('hidden');
}

function deleteDayById(dayId) {
  const d = getDayById(dayId);
  if (!d) return;

  showConfirmModal(
    `Удалить «${d.title}»?`,
    'День будет убран из программы. Уже сохранённые тренировки в истории останутся.',
    () => {
      state.program = state.program.filter(item => String(item.day) !== String(dayId));
      delete state.drafts[String(dayId)];
      if (state.program.length === 0) {
        state.activeDay = null;
      } else if (String(state.activeDay) === String(dayId)) {
        state.activeDay = state.program[0].day;
      }
      saveProgram();
      saveDrafts();
      renderActiveTab();
      showToast('День удалён', 'info');
    }
  );
}

function openExerciseModal(dayId) {
  exerciseModalDayId = dayId;
  document.getElementById('exModalMuscle').innerHTML = MUSCLE_GROUPS
    .map(m => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
  document.getElementById('exModalName').value = '';
  document.getElementById('exModalSets').value = '3';
  document.getElementById('exerciseModal').classList.remove('hidden');
  refreshMoveSelect();
}

function closeExerciseModal() {
  document.getElementById('exerciseModal').classList.add('hidden');
}

let swapDay = null;
function refreshSwapOptions() {
  const target = swapDay || getActiveDraft();
  const muscle = document.getElementById('swapModalMuscle').value;
  const names = movesFor(muscle, target.exercises);
  const select = document.getElementById('swapQuickSelect');
  select.replaceChildren(new Option(names.length ? 'Выбери упражнение' : 'Нет свободных вариантов', ''),
    ...names.map(n => new Option(n,n)));
  select.value = '';
  select.disabled = !names.length;
  document.getElementById('swapModalName').setCustomValidity('');
}

function openSwapModal(exIdx, day = null) {
  const target = day || getActiveDraft();
  const ex = target?.exercises[exIdx];
  if (!ex) return;
  swapDay = day;
  swapExerciseIdx = exIdx;
  document.querySelector('#swapModal h3').textContent = day ? 'Замена в программе' : 'Замена в тренировке';
  document.getElementById('swapModalSubtitle').textContent = 'Вместо «' + ex.name + '». ' +
    (day ? 'Заполненные подходы останутся в текущей тренировке.' : 'Программа не изменится.');
  const muscle = document.getElementById('swapModalMuscle');
  const manual = document.getElementById('swapModalName');
  const select = document.getElementById('swapQuickSelect');
  muscle.replaceChildren(...MUSCLE_GROUPS.map(m => new Option(m,m)));
  muscle.value = getExerciseMuscle(ex);
  manual.value = '';
  muscle.onchange = refreshSwapOptions;
  manual.oninput = () => {
    manual.setCustomValidity('');
    if (manual.value.trim()) select.value = '';
  };
  select.onchange = () => {
    manual.setCustomValidity('');
    if (select.value) manual.value = '';
  };
  refreshSwapOptions();
  document.getElementById('swapModal').classList.remove('hidden');
  muscle.focus();
}
function closeSwapModal() {
  swapDay = null;
  swapExerciseIdx = null;
  document.getElementById('swapModal').classList.add('hidden');
}

function submitSwap(event) {
  event.preventDefault();
  const day = swapDay;
  const target = day || getActiveDraft();
  const index = swapExerciseIdx;
  const old = target?.exercises[index];
  const muscle = document.getElementById('swapModalMuscle').value;
  const manual = document.getElementById('swapModalName');
  const name = manual.value.trim() || document.getElementById('swapQuickSelect').value;
  if (!old || !MUSCLE_GROUPS.includes(muscle)) return;
  if (!name || target.exercises.some(ex => moveKey(ex.name) === moveKey(name))) {
    manual.setCustomValidity(name ? 'Это упражнение уже есть в этом дне.' : 'Выбери упражнение или введи название.');
    manual.reportValidity();
    return;
  }
  if (!manual.value.trim() && !movesFor(muscle, target.exercises).includes(name)) return;
  const id = findExerciseIdByName(name) || newId('ex');
  if (day) {
    const replacement = { ...old, name, id, muscle };
    const exercises = day.exercises.slice();
    exercises[index] = replacement;
    const muscles = day.muscles === formatGroups(day) ? formatGroups({exercises}) : day.muscles;
    const program = state.program.map(d=>d===day ? {...day, exercises, muscles} : d);
    const draft = state.drafts[day.day];
    const drafts = {...state.drafts};
    if (draft) {
      const items = draft.exercises.slice();
      const slot = items.findIndex(e=>e.slotId===old.id);
      if (slot !== -1) {
        const current = items[slot];
        items[slot] = exerciseHasInput(current) || current.sets.some(s=>s.isWarmup)
          ? {...current,slotId:id,swappedFrom:current.exId===id ? null : name}
          : makeDraftExercise(replacement);
        drafts[day.day] = {...draft,exercises:items};
      }
    }
    if (!writeBatch({[STORAGE_KEYS.PROGRAM]:program,[STORAGE_KEYS.DRAFT]:drafts})) return;
    state.program = program;
    state.drafts = drafts;
    closeSwapModal();
    renderProgramScreen();
    showToast('Программа обновлена');
    return;
  }
  const apply = () => {
    const original = old.swappedFrom || old.name;
    const next = makeDraftExercise({id,name,muscle,defaultSets:Math.max(1,old.sets.length)});
    next.slotId = old.slotId;
    next.swappedFrom = name === original ? null : original;
    const exercises = target.exercises.slice();
    exercises[index] = next;
    const updated = {...target,exercises};
    const ok = state.editingWorkoutId
      ? writeKey(STORAGE_KEYS.EDIT,{workoutId:state.editingWorkoutId,prevDay:state.editPrevDay,draft:updated})
      : writeKey(STORAGE_KEYS.DRAFT,{...state.drafts,[state.activeDay]:updated});
    if (!ok) return;
    target.exercises = exercises;
    closeSwapModal();
    renderWorkoutScreen();
    showToast('Замена только в этой тренировке');
  };
  if (exerciseHasInput({...old,swappedFrom:null}) || old.sets.some(s=>s.isWarmup))
    return showConfirmModal('Заменить упражнение?', 'Введённые подходы и заметка для «'+old.name+'» будут сброшены.', apply);
  apply();
}

function refreshMoveSelect() {
  const muscle = document.getElementById('exModalMuscle').value;
  const names = movesFor(muscle,getDayById(exerciseModalDayId)?.exercises || []);
  document.getElementById('exPreset').replaceChildren(new Option('Своё упражнение',''),...names.map(n=>new Option(n,n)));
  document.getElementById('exModalName').value = '';
}
