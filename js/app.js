// =========================================================================
// ИНИЦИАЛИЗАЦИЯ И СОБЫТИЯ
// =========================================================================

function initApp() {
  initPWA();
  loadState();
  initHelp();
  initSideMenu();
  initTrainingOptions();
  initWinterBanner();
  document.getElementById('sessionBack').onclick = leaveSession;
  document.getElementById('sessionRest').onclick = () => document.getElementById('headerTimerBtn').click();
  updateProfileUI();

  // Навигация
  initCompactDock();
  document.querySelectorAll('.glass-tabs').forEach(bar => {
    initGlassMotion(bar);
    enableGlassDrag(bar);
  });
  document.getElementById('faqShortcut').onclick = () => {
    switchTab(state.activeTab === 'faq' ? lastMainTab : 'faq');
  };
  document.querySelectorAll('.nav-btn, .nav-btn-mobile').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.querySelectorAll('.empty-setup-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      state.emptySetupTab = btn.dataset.emptyTab;
      renderEmptySetupTabs();
    });
  });

  initBuilder();
  document.getElementById('exModalMuscle').onchange = refreshMoveSelect;
  document.getElementById('exPreset').onchange = e => {
    document.getElementById('exModalName').value = e.target.value;
  };
  document.getElementById('exModalName').oninput = () => document.getElementById('exPreset').value = '';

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
      sex: document.getElementById("profSex").value,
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
    if(state.activeTab==='strength') renderStrength(true);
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
    if(state.activeTab==='strength') renderStrength(true);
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
    if(state.activeTab==='strength') renderStrength(true);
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

    if (action === 'begin-session') enterSession();
    else if (action === 'add-set') addSet(exIdx);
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

  const saveButton = document.getElementById('saveWorkoutBtn');
  let feedbackTimeout;
  saveButton.addEventListener('click', () => {
    saveButton.classList.remove('saved');
    clearTimeout(feedbackTimeout);
    if (!saveCurrentWorkout() || state.settings.winterTheme !== true) return;
    saveButton.classList.add('saved');
    feedbackTimeout = setTimeout(() => saveButton.classList.remove('saved'), 1300);
  });

  document.getElementById('cancelEditBtn').addEventListener('click', () => {
    stopEditing();
    renderWorkoutScreen();
    showToast('Редактирование отменено', 'info');
  });

  initCalendar();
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
        recovery: workout.recovery,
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
          const history = state.history.filter(w => w.id !== id);
          if (!commitHistory(history, state.drafts, state.editingWorkoutId === id)) return;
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
  document.getElementById('programEditBtn').onclick = () => {
    const close = state.program.some(d=>editingDays.has(String(d.day)));
    editingDays.clear();
    if (!close) state.program.forEach(d=>editingDays.add(String(d.day)));
    renderProgramScreen();
  };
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

    if (action === 'toggle-edit') {
      const id = btn.dataset.dayId;
      if (editingDays.has(id)) editingDays.delete(id);
      else editingDays.add(id);
      renderProgramScreen();
      return;
    }
    if (action === 'more' || action === 'fewer') {
      const input = btn.parentElement.querySelector('input');
      input.value = Number(input.value) + (action === 'more' ? 1 : -1);
      input.dispatchEvent(new Event('change', { bubbles:true }));
      return;
    }
    if (action === 'edit-day') openDayModal('edit', btn.dataset.dayId);
    else if (action === 'delete-day') deleteDayById(btn.dataset.dayId);
    else if (action === 'open-add-exercise') openExerciseModal(btn.dataset.dayId);
    else if (action === 'prog-empty-add-day') { state.emptySetupTab='custom'; switchTab('workout'); }
    else if (action === 'swap-program') openSwapModal(Number(btn.dataset.exIdx),state.program[btn.dataset.dayIdx]);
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
      showSetCount(el,n);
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
    if (field === 'name') {
      progEditor.querySelectorAll('[data-prog-field="name"]').forEach(input => {
        input.value = state.program[input.dataset.dayIdx].exercises[input.dataset.exIdx].name;
      });
    }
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
    if (targetDay.exercises.some(ex=>moveKey(ex.name)===moveKey(name))) return showToast('Уже есть в этом дне','error');

    const id = findExerciseIdByName(name) || newId('ex');
    targetDay.exercises.push({ id, name, muscle, defaultSets });
    linkHistoryToProgram();
    saveProgram();
    syncDraftWithProgram(targetDay.day);
    closeExerciseModal();
    renderActiveTab();
    showToast(`Добавлено: ${name} (${muscle})`);
  });

  document.getElementById('swapModalCancel').addEventListener('click', closeSwapModal);
  document.getElementById('swapModalForm').addEventListener('submit', submitSwap);

  // JSON экспорт / импорт
  document.getElementById('exportDataBtn').addEventListener('click', () => {
    const payload = backupSnapshot();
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
        const data = prepareBackup(JSON.parse(ev.target.result));
        const warning = data.full
          ? 'Черновики и настройки будут заменены данными из файла.'
          : 'Старая копия без черновиков. Незавершённые тренировки и правки будут сброшены. Настройки сохранятся.';
        showConfirmModal(
          'Заменить все данные?',
          `В файле тренировок: ${data.history.length}, дней: ${data.program.length}. ${warning} Перед заменой сохраним локальную копию.`,
          () => {
            if (!restoreBackup(data)) return;
            applySeason();
            stopTimer();
            timerState.defaultSeconds = state.settings.defaultRestSeconds || 90;
            timerState.secondsLeft = timerState.defaultSeconds;
            document.getElementById('autoStartTimerCheckbox').checked = state.settings.autoStartTimer;
            updateTimerUI();
            updateProfileUI();
            renderActiveTab();
            showToast('Данные успешно импортированы!');
          }
        );
      } catch (_) {
        showToast('Файл повреждён или формат копии не поддерживается', 'error');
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
  setupRelease();
  if (loadProblems.length) {
    showToast('Часть данных повреждена, копия сохранена', 'error');
  }
}

window.addEventListener('DOMContentLoaded', initApp);
