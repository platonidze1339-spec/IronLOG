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
  setTimeout(() => document.getElementById('exModalName').focus(), 50);
}

function closeExerciseModal() {
  document.getElementById('exerciseModal').classList.add('hidden');
}

function openSwapModal(exIdx) {
  const draft = getActiveDraft();
  const ex = draft?.exercises[exIdx];
  if (!ex) return;

  swapExerciseIdx = exIdx;
  document.getElementById('swapModalSubtitle').textContent = `Вместо «${ex.name}» (шаблон программы не изменится)`;

  const catalog = new Map();
  state.program.forEach(d => d.exercises.forEach(item => {
    const key = item.name.trim().toLowerCase();
    if (!catalog.has(key)) catalog.set(key, { name: item.name.trim(), muscle: getExerciseMuscle(item) });
  }));
  state.history.forEach(w => w.exercises.forEach(item => {
    const key = item.name.trim().toLowerCase();
    if (!catalog.has(key)) catalog.set(key, { name: item.name.trim(), muscle: getExerciseMuscle(item) });
  }));

  const quickSelect = document.getElementById('swapQuickSelect');
  const sortedList = Array.from(catalog.values()).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  quickSelect.innerHTML = [
    `<option value="">— Выбрать из списка —</option>`,
    ...sortedList.map(item => `<option value="${escapeHtml(item.name)}" data-muscle="${escapeHtml(item.muscle)}">${escapeHtml(item.name)} (${escapeHtml(item.muscle)})</option>`)
  ].join('');

  const muscleSelect = document.getElementById('swapModalMuscle');
  muscleSelect.innerHTML = MUSCLE_GROUPS.map(m => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
  muscleSelect.value = getExerciseMuscle(ex);

  document.getElementById('swapModalName').value = '';
  document.getElementById('swapModal').classList.remove('hidden');
  setTimeout(() => document.getElementById('swapModalName').focus(), 50);
}

function closeSwapModal() {
  swapExerciseIdx = null;
  document.getElementById('swapModal').classList.add('hidden');
}
