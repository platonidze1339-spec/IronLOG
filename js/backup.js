// Формат JSON v2 и совместимость со старыми файлами.
function backupSnapshot() {
  return {
    version: 2, exportedAt: new Date().toISOString(),
    program: state.program, history: state.history, profile: state.profile,
    weightLog: state.weightLog, settings: state.settings, drafts: state.drafts,
    activeDay: state.activeDay,
    edit: state.editingWorkoutId
      ? { workoutId: state.editingWorkoutId, draft: state.editDraft, prevDay: state.editPrevDay }
      : null
  };
}

function prepareBackup(data) {
  const validList = list => Array.isArray(list) && list.every(isObject);
  const validDraft = d => isObject(d) && validList(d.exercises) &&
    d.exercises.every(ex => validList(ex.sets));
  if (!isObject(data) || !validList(data.program) || !validList(data.history) ||
      !data.program.every(d => validList(d.exercises)) || !data.history.every(validDraft) ||
      (data.version !== undefined && data.version !== 2)) throw new Error('Invalid backup');
  const full = data.version === 2;
  const history = sanitizeHistory(data.history);
  const edit = full ? data.edit : null;
  if (full && (!isObject(data.profile) || !validList(data.weightLog) ||
      !isObject(data.settings) || !isObject(data.drafts) ||
      !Object.values(data.drafts).every(validDraft) ||
      (edit !== null && (!isObject(edit) || !validDraft(edit.draft) ||
        !history.some(w => w.id === edit.workoutId))))) throw new Error('Incomplete backup');
  return {
    full, history, program: sanitizeProgram(data.program),
    profile: data.profile, weightLog: data.weightLog, settings: data.settings,
    drafts: full ? data.drafts : {}, edit, activeDay: data.activeDay
  };
}

async function restoreBackup(data) {
  const keys = STORAGE_KEYS;
  if (!await HistoryDB.save(data.history,{
    [keys.PROGRAM]: data.program,
    [keys.PROFILE]: isObject(data.profile) ? { ...state.profile, ...data.profile } : state.profile,
    [keys.WEIGHT_LOG]: Array.isArray(data.weightLog) ? data.weightLog : state.weightLog,
    [keys.SETTINGS]: data.full ? data.settings : state.settings,
    [keys.DRAFT]: data.drafts, [keys.EDIT]: data.edit
  },{backup:backupSnapshot()})) return false;
  clearEditState();
  state.activeDay = data.activeDay ?? null;
  loadState();
  return true;
}



function initBackupEvents() {
  document.getElementById('conflictExport').onclick=()=>document.getElementById('exportDataBtn').click();
  document.getElementById('conflictRefresh').onclick=()=>location.reload();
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
          async () => {
            if (!await withHistoryLock(()=>restoreBackup(data))) return;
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
}
