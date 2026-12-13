// =========================================================================
// ИНИЦИАЛИЗАЦИЯ И СОБЫТИЯ
// =========================================================================

function initApp() {
  initPWA();
  loadState();
  updateProfileUI();

  // Навигация
  document.querySelectorAll('.nav-btn, .nav-btn-mobile').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Пустой старт: переключение вкладок и создание первого дня
  document.querySelectorAll('.empty-setup-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      state.emptySetupTab = btn.dataset.emptyTab;
      renderEmptySetupTabs();
    });
  });

  document.getElementById('quickFirstDayForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const title = document.getElementById('quickDayTitle').value.trim();
    const muscles = document.getElementById('quickDayMuscles').value.trim();
    if (!title) return;
    const newId = Date.now();
    state.program.push({ day: newId, title, muscles, exercises: [] });
    state.activeDay = newId;
    saveProgram();
    document.getElementById('quickDayTitle').value = '';
    document.getElementById('quickDayMuscles').value = '';
    renderWorkoutScreen();
    showToast(`День «${title}» создан!`);
  });

  // Делегация кликов по карточкам шаблонов
  ['emptyTemplatesList', 'profileTemplatesList'].forEach(containerId => {
    document.getElementById(containerId).addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'toggle-tpl-preview') {
        const target = document.getElementById(btn.dataset.target);
        if (target) target.classList.toggle('hidden');
      } else if (btn.dataset.action === 'apply-template') {
        applyProgramTemplate(btn.dataset.tplId);
      }
    });
  });

  // Боковой профиль
  document.getElementById('openProfileBtn').addEventListener('click', () => openProfileDrawer('info'));
  document.getElementById('sideProfileTab').addEventListener('click', () => openProfileDrawer('info'));
  document.getElementById('closeProfileBtn').addEventListener('click', closeProfileDrawer);
  document.getElementById('profileBackdrop').addEventListener('click', closeProfileDrawer);

  document.querySelectorAll('.profile-drawer-tab').forEach(btn => {
    btn.addEventListener('click', () => switchProfileDrawerTab(btn.dataset.profileTab));
  });

  document.getElementById('profileForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const prevWeight = state.profile.weight;
    const newWeight = document.getElementById('profWeight').value.trim();
    state.profile = {
      name: document.getElementById('profName').value.trim(),
      height: document.getElementById('profHeight').value.trim(),
      weight: newWeight,
      age: document.getElementById('profAge').value.trim()
    };
    saveProfile();
    if (newWeight && newWeight !== prevWeight && parseWeight(newWeight) > 0) {
      addOrUpdateWeightEntry(getTodayISO(), newWeight, false);
    }
    updateProfileUI();
    renderWeightLogUI();
    showToast('Профиль сохранён!');
  });

  // Журнал собственного веса
  document.getElementById('weightLogDate').value = getTodayISO();
  document.getElementById('weightLogForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const dateVal = document.getElementById('weightLogDate').value || getTodayISO();
    const weightVal = document.getElementById('weightLogInput').value;
    if (!addOrUpdateWeightEntry(dateVal, weightVal, true)) {
      showToast('Введи корректный вес в кг', 'error');
      return;
    }
    document.getElementById('weightLogInput').value = '';
    updateProfileUI();
    renderWeightLogUI();
    showToast('Взвешивание записано ⚖️');
  });

  document.getElementById('weightLogList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="delete-weight-entry"]');
    if (!btn) return;
    const dateToDel = btn.dataset.date;
    state.weightLog = state.weightLog.filter(item => item.date !== dateToDel);
    saveWeightLog();
    if (state.weightLog.length > 0) {
      state.profile.weight = String(state.weightLog[state.weightLog.length - 1].weight);
      saveProfile();
    }
    updateProfileUI();
    renderWeightLogUI();
    showToast('Запись удалена', 'info');
  });

  // Таймер длительности тренировки
  document.getElementById('sessionTimerToggle').addEventListener('click', () => {
    if (state.editingWorkoutId) return;
    const draft = getOrCreateDraft(state.activeDay);
    if (draft && !draft.startedAt) {
      draft.startedAt = Date.now();
      saveDrafts();
      updateSessionTimerUI();
      showToast('Отсчёт тренировки запущен ⏱');
    }
  });

  document.getElementById('sessionTimerReset').addEventListener('click', () => {
    if (state.editingWorkoutId) return;
    const draft = getOrCreateDraft(state.activeDay);
    if (!draft) return;
    draft.startedAt = null;
    saveDrafts();
    updateSessionTimerUI();
    showToast('Время сессии сброшено', 'info');
  });

  sessionTimerInterval = setInterval(updateSessionTimerUI, 1000);

  // Экран 1: Переключатель дней
  document.getElementById('daySelector').addEventListener('click', (e) => {
    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    const dayId = actionEl.dataset.dayId;

    if (action === 'add-day') {
      if (state.editingWorkoutId) {
        showToast('Сначала завершите редактирование записи', 'info');
        return;
      }
      openDayModal('add');
    } else if (action === 'edit-day') {
      e.stopPropagation();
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
      }
    }
  });

  // Экран 1: Упражнения и подходы
  const exerciseListEl = document.getElementById('exerciseList');
  exerciseListEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const exIdx = parseInt(btn.dataset.exIdx, 10);
    const setIdx = parseInt(btn.dataset.setIdx, 10);

    if (action === 'add-set') addSet(exIdx);
    else if (action === 'remove-set') removeSet(exIdx);
    else if (action === 'toggle-done') toggleSetDone(exIdx, setIdx);
    else if (action === 'toggle-warmup') toggleWarmup(exIdx, setIdx);
    else if (action === 'move-ex-up') moveExerciseInDraft(exIdx, -1);
    else if (action === 'move-ex-down') moveExerciseInDraft(exIdx, 1);
    else if (action === 'swap-exercise') openSwapModal(exIdx);
    else if (action === 'open-add-exercise') openExerciseModal(btn.dataset.dayId);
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
      saveDrafts();
    } else if (field === 'weight' || field === 'reps' || field === 'rir') {
      const setIdx = parseInt(input.dataset.setIdx, 10);
      if (draft.exercises[exIdx].sets[setIdx]) {
        draft.exercises[exIdx].sets[setIdx][field] = input.value;
        saveDrafts();
        if (field !== 'rir') updateWorkoutSummary();
      }
    }
  });

  document.getElementById('workoutDate').addEventListener('change', (e) => {
    const draft = getActiveDraft();
    if (!draft) return;
    draft.date = e.target.value;
    draft.dateTouched = Boolean(e.target.value);
    saveDrafts();
  });

  document.getElementById('saveWorkoutBtn').addEventListener('click', saveCurrentWorkout);

  document.getElementById('cancelEditBtn').addEventListener('click', () => {
    stopEditing();
    renderWorkoutScreen();
    showToast('Редактирование отменено', 'info');
  });

  // Экран 2: Карта активности и История
  document.getElementById('heatmapGridWrapper').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="heatmap-day"]');
    if (!btn) return;
    const date = btn.dataset.date;
    state.selectedHeatmapDate = state.selectedHeatmapDate === date ? null : date;
    renderActivityHeatmap();
  });

  document.getElementById('historyFilterBar').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    state.historyFilter = btn.dataset.filter;
    renderHistoryScreen();
  });

  document.getElementById('historyList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;

    if (action === 'toggle-history') {
      const body = document.getElementById(`hist-body-${id}`);
      if (body) body.classList.toggle('hidden');
    } else if (action === 'edit-history') {
      const workout = state.history.find(w => w.id === id);
      if (!workout) return;
      if (!state.editingWorkoutId) state.editPrevDay = state.activeDay;
      state.editingWorkoutId = workout.id;
      state.activeDay = workout.day;
      state.editDraft = {
        date: workout.date,
        startedAt: null,
        exercises: sanitizeExercises(workout.exercises)
      };
      saveDrafts();
      switchTab('workout');
    } else if (action === 'delete-history') {
      showConfirmModal(
        'Удалить тренировку?',
        'Эта запись будет безвозвратно удалена из истории.',
        () => {
          if (state.editingWorkoutId === id) stopEditing();
          state.history = state.history.filter(w => w.id !== id);
          saveHistory();
          updateProfileUI();
          renderHistoryScreen();
          showToast('Запись удалена', 'info');
        }
      );
    }
  });

  // Экран 3: Прогресс
  document.getElementById('progressExerciseSelect').addEventListener('change', updateProgressChartAndPRs);
  document.querySelectorAll('.metric-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.progressMetric = btn.dataset.metric;
      renderProgressScreen();
    });
  });

  // Экран 4: Объём
  document.getElementById('volPrevWeekBtn').addEventListener('click', () => {
    state.volumeWeekOffset -= 1;
    renderVolumeScreen();
  });
  document.getElementById('volNextWeekBtn').addEventListener('click', () => {
    if (state.volumeWeekOffset < 0) {
      state.volumeWeekOffset += 1;
      renderVolumeScreen();
    }
  });
  document.getElementById('volumeMuscleGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="select-volume-muscle"]');
    if (!btn) return;
    const m = btn.dataset.muscle;
    state.volumeMuscle = state.volumeMuscle === m ? 'all' : m;
    renderVolumeScreen();
  });
  document.getElementById('volumeMuscleSelect').addEventListener('change', (e) => {
    state.volumeMuscle = e.target.value;
    renderVolumeScreen();
  });

  // Экран 5: Программа
  document.getElementById('programAddDayBtn').addEventListener('click', () => openDayModal('add'));
  document.getElementById('programOpenTemplatesBtn').addEventListener('click', () => openProfileDrawer('programs'));

  document.getElementById('clearProgramBtn').addEventListener('click', () => {
    if (state.program.length === 0) return;
    showConfirmModal(
      'Очистить программу?',
      'Все дни из программы будут удалены, и вернётся стартовый экран выбора шаблона. Незаконченные тренировки будут сброшены. История и журнал веса останутся.',
      () => {
        stopEditing();
        linkHistoryToProgram();
        state.program = [];
        state.activeDay = null;
        state.drafts = {};
        saveProgram();
        saveDrafts();
        renderActiveTab();
        showToast('Программа очищена', 'info');
      }
    );
  });

  const progEditor = document.getElementById('programEditorList');
  progEditor.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;

    if (action === 'edit-day') openDayModal('edit', btn.dataset.dayId);
    else if (action === 'delete-day') deleteDayById(btn.dataset.dayId);
    else if (action === 'open-add-exercise') openExerciseModal(btn.dataset.dayId);
    else if (action === 'prog-empty-add-day') openDayModal('add');
    else if (action === 'prog-empty-templates') openProfileDrawer('programs');
    else if (action === 'remove-program-exercise') {
      const dIdx = parseInt(btn.dataset.dayIdx, 10);
      const eIdx = parseInt(btn.dataset.exIdx, 10);
      if (!state.program[dIdx]) return;
      state.program[dIdx].exercises.splice(eIdx, 1);
      saveProgram();
      syncDraftWithProgram(state.program[dIdx].day);
      renderProgramScreen();
      showToast('Упражнение удалено', 'info');
    }
  });

  progEditor.addEventListener('change', (e) => {
    const el = e.target;
    const field = el.dataset.progField;
    if (!field) return;
    const dIdx = parseInt(el.dataset.dayIdx, 10);
    const eIdx = parseInt(el.dataset.exIdx, 10);
    if (!state.program[dIdx] || !state.program[dIdx].exercises[eIdx]) return;

    if (field === 'defaultSets') {
      const n = Math.max(1, Math.min(20, parseInt(el.value, 10) || 1));
      state.program[dIdx].exercises[eIdx].defaultSets = n;
      el.value = n;
    } else if (field === 'muscle') {
      state.program[dIdx].exercises[eIdx].muscle = el.value;
    } else if (field === 'name') {
      const target = state.program[dIdx].exercises[eIdx];
      const name = el.value.trim() || 'Упражнение';
      linkHistoryToProgram();
      // Одно и то же упражнение в других днях переименовывается вместе с ним
      state.program.forEach(d => d.exercises.forEach(item => {
        if (item.id === target.id) item.name = name;
      }));
    }
    saveProgram();
    state.program.forEach(d => syncDraftWithProgram(d.day));
    if (field === 'name') renderProgramScreen();
    showToast('Программа обновлена');
  });

  // Модалка Дня
  document.getElementById('dayModalCancel').addEventListener('click', closeDayModal);
  document.getElementById('dayModalForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const title = document.getElementById('dayModalTitle').value.trim();
    const muscles = document.getElementById('dayModalMuscles').value.trim();
    if (!title) return;

    if (dayModalContext.mode === 'edit' && dayModalContext.dayId !== null) {
      const d = getDayById(dayModalContext.dayId);
      if (d) { d.title = title; d.muscles = muscles; }
      showToast('День обновлён');
    } else {
      const newId = Date.now();
      state.program.push({ day: newId, title, muscles, exercises: [] });
      state.activeDay = newId;
      showToast(`День «${title}» добавлен!`);
    }

    saveProgram();
    closeDayModal();
    renderActiveTab();
  });

  // Модалка Упражнения
  document.getElementById('exModalCancel').addEventListener('click', closeExerciseModal);
  document.getElementById('exerciseModalForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('exModalName').value.trim();
    const muscle = document.getElementById('exModalMuscle').value;
    const defaultSets = Math.max(1, Math.min(20, parseInt(document.getElementById('exModalSets').value, 10) || 3));
    if (!name) return;

    const targetDay = getDayById(exerciseModalDayId);
    if (!targetDay) return;

    const id = findExerciseIdByName(name) || newId('ex');
    targetDay.exercises.push({ id, name, muscle, defaultSets });
    linkHistoryToProgram();
    saveProgram();
    syncDraftWithProgram(targetDay.day);
    closeExerciseModal();
    renderActiveTab();
    showToast(`Добавлено: ${name} (${muscle})`);
  });

  // Модалка Замены на ходу
  document.getElementById('swapQuickSelect').addEventListener('change', (e) => {
    const opt = e.target.selectedOptions[0];
    if (!opt || !opt.value) return;
    document.getElementById('swapModalName').value = opt.value;
    if (opt.dataset.muscle) document.getElementById('swapModalMuscle').value = opt.dataset.muscle;
  });

  document.getElementById('swapModalCancel').addEventListener('click', closeSwapModal);
  document.getElementById('swapModalForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (swapExerciseIdx === null) return;
    const name = document.getElementById('swapModalName').value.trim();
    const muscle = document.getElementById('swapModalMuscle').value;
    if (!name) return;

    const draft = getActiveDraft();
    const currentEx = draft?.exercises[swapExerciseIdx];
    if (!currentEx) return;

    const originalName = currentEx.swappedFrom || currentEx.name;
    const setCount = Math.max(1, currentEx.sets.length);

    draft.exercises[swapExerciseIdx] = {
      slotId: currentEx.slotId,
      exId: findExerciseIdByName(name) || newId('ex'),
      name,
      muscle,
      note: '',
      swappedFrom: originalName !== name ? originalName : null,
      sets: Array.from({ length: setCount }, () => ({
        weight: '', reps: '', rir: '', done: false, isWarmup: false
      }))
    };

    saveDrafts();
    closeSwapModal();
    renderWorkoutScreen();
    showToast(`Заменено на «${name}» (только сегодня)`);
  });

  // JSON экспорт / импорт
  document.getElementById('exportDataBtn').addEventListener('click', () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      profile: state.profile,
      weightLog: state.weightLog,
      program: state.program,
      history: state.history
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ironlog-backup-${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Файл резервной копии скачан');
  });

  document.getElementById('importDataInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (!Array.isArray(parsed.program) || !Array.isArray(parsed.history)) throw new Error();
        const program = sanitizeProgram(parsed.program);
        const history = sanitizeHistory(parsed.history);

        showConfirmModal(
          'Заменить все данные?',
          `В файле: тренировок ${history.length}, дней в программе ${program.length}. Сейчас на устройстве: тренировок ${state.history.length}. Текущие данные будут заменены.`,
          () => {
            writeKey('ironlog_backup_before_import', {
              profile: state.profile, weightLog: state.weightLog,
              program: state.program, history: state.history
            });
            stopEditing();
            state.program = program;
            state.history = history;
            if (isObject(parsed.profile)) state.profile = { ...state.profile, ...parsed.profile };
            if (Array.isArray(parsed.weightLog)) state.weightLog = parsed.weightLog;
            state.drafts = {};
            ensureProgramIntegrity();
            normalizeWeightLog();
            saveProgram();
            saveHistory();
            saveDrafts();
            saveProfile();
            saveWeightLog();
            updateProfileUI();
            renderActiveTab();
            showToast('Данные успешно импортированы!');
          }
        );
      } catch (_) {
        showToast('Ошибка импорта: неверный JSON-файл', 'error');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  });

  // Таймер отдыха
  const timerWidget = document.getElementById('timerWidget');
  document.getElementById('headerTimerBtn').addEventListener('click', () => timerWidget.classList.toggle('hidden'));
  document.getElementById('closeTimerWidget').addEventListener('click', () => timerWidget.classList.add('hidden'));
  document.querySelectorAll('.timer-preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const sec = parseInt(btn.dataset.preset, 10);
      state.settings.defaultRestSeconds = sec;
      saveSettings();
      startTimer(sec);
    });
  });
  document.getElementById('timerToggleBtn').addEventListener('click', () => {
    if (timerState.running) stopTimer(); else startTimer();
  });
  document.getElementById('timerPlus15').addEventListener('click', () => {
    timerState.secondsLeft += 15;
    if (timerState.running && timerState.endTime) timerState.endTime += 15000;
    updateTimerUI();
  });
  document.getElementById('timerMinus15').addEventListener('click', () => {
    timerState.secondsLeft = Math.max(0, timerState.secondsLeft - 15);
    if (timerState.running && timerState.endTime) {
      timerState.endTime = Date.now() + timerState.secondsLeft * 1000;
      if (timerState.secondsLeft <= 0) stopTimer();
    }
    updateTimerUI();
  });
  document.getElementById('timerResetBtn').addEventListener('click', () => {
    stopTimer();
    timerState.secondsLeft = timerState.defaultSeconds;
    updateTimerUI();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      syncTimerTick();
      updateSessionTimerUI();
      const draft = state.activeTab === 'workout' ? getActiveDraft() : null;
      if (draft) document.getElementById('workoutDate').value = draft.date;
    }
  });

  const autoTimerCb = document.getElementById('autoStartTimerCheckbox');
  autoTimerCb.checked = state.settings.autoStartTimer;
  autoTimerCb.addEventListener('change', (e) => {
    state.settings.autoStartTimer = e.target.checked;
    saveSettings();
  });

  timerState.defaultSeconds = state.settings.defaultRestSeconds || 90;
  timerState.secondsLeft = timerState.defaultSeconds;
  updateTimerUI();
  ['pointerdown', 'touchend', 'keydown'].forEach(type =>
    document.addEventListener(type, unlockAudio, { passive: true }));
  switchTab('workout');
  if (loadProblems.length) {
    showToast('Часть данных повреждена, копия сохранена', 'error');
  }
}

window.addEventListener('DOMContentLoaded', initApp);
