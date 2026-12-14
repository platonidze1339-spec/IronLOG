// =========================================================================
// ХРАНИЛИЩЕ (LOCALSTORAGE)
// =========================================================================

function ensureProgramIntegrity() {
  if (!Array.isArray(state.program)) state.program = [];
  let programChanged = false;
  state.program.forEach((d, idx) => {
    if (d.day === undefined || d.day === null) d.day = idx + 1;
    if (!Array.isArray(d.exercises)) d.exercises = [];
    d.exercises.forEach(ex => {
      if (!ex.muscle || !MUSCLE_GROUPS.includes(ex.muscle)) {
        ex.muscle = inferMuscleForExercise(ex.name);
      }
      ex.defaultSets = Math.max(1, parseInt(ex.defaultSets, 10) || 3);
      if (!ex.id) {
        ex.id = findExerciseIdByName(ex.name) || newId('ex');
        programChanged = true;
      }
    });
  });
  if (programChanged) saveProgram();
  linkHistoryToProgram();

  if (state.editingWorkoutId) return;
  if (state.program.length === 0) {
    state.activeDay = null;
  } else if (!state.program.some(d => String(d.day) === String(state.activeDay))) {
    state.activeDay = state.program[0].day;
  }
}

function normalizeWeightLog() {
  if (!Array.isArray(state.weightLog)) state.weightLog = [];
  const byDate = new Map();
  state.weightLog.forEach(item => {
    const w = parseWeight(item?.weight);
    if (item?.date && w > 0) {
      byDate.set(String(item.date), { date: String(item.date), weight: Math.round(w * 10) / 10 });
    }
  });
  state.weightLog = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

const loadProblems = [];
const blockedKeys = new Set();

function isObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function preserveRaw(key, raw) {
  try {
    localStorage.setItem(`${key}_corrupt_${Date.now()}`, raw);
  } catch (_) {
    blockedKeys.add(key); // копию сделать не удалось, значит оригинал не перезаписываем
  }
}

// Каждый ключ читается отдельно: повреждение одного не обнуляет остальные
function readKey(key, fallback, isValid) {
  let raw = null;
  try {
    raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const value = JSON.parse(raw);
    if (!isValid(value)) throw new Error('bad shape');
    return value;
  } catch (_) {
    if (raw !== null) preserveRaw(key, raw);
    loadProblems.push(key);
    return fallback;
  }
}

// Память приложения обновляем только после успешной записи всех ключей.
function writeBatch(values) {
  const previous = [];
  try {
    for (const [key, value] of Object.entries(values)) {
      if (blockedKeys.has(key)) throw new Error('blocked');
      const raw = localStorage.getItem(key);
      const next = JSON.stringify(value);
      if (raw === next) continue;
      localStorage.setItem(key, next);
      previous.push([key, raw]);
    }
    return true;
  } catch (_) {
    let restored = true;
    for (const [key, raw] of previous.reverse()) {
      try {
        if (raw === null) localStorage.removeItem(key);
        else localStorage.setItem(key, raw);
      } catch (_) { restored = false; }
    }
    showToast(restored
      ? 'Запись не удалась. Проверьте свободное место и доступ к хранилищу.'
      : 'Не удалось отменить все изменения. Экспортируйте данные до перезагрузки.', 'error');
    return false;
  }
}

function writeKey(key, value) {
  return writeBatch({ [key]: value });
}

function commitHistory(history, drafts = state.drafts, finishEdit = false) {
  const changes = { [STORAGE_KEYS.HISTORY]: history };
  if (drafts !== state.drafts) changes[STORAGE_KEYS.DRAFT] = drafts;
  if (finishEdit) changes[STORAGE_KEYS.EDIT] = null;
  if (!writeBatch(changes)) return false;
  state.history = history;
  state.drafts = drafts;
  if (finishEdit) clearEditState();
  return true;
}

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

function restoreBackup(data) {
  if (!writeKey('ironlog_backup_before_import', backupSnapshot())) return false;
  const keys = STORAGE_KEYS;
  if (!writeBatch({
    [keys.PROGRAM]: data.program, [keys.HISTORY]: data.history,
    [keys.PROFILE]: isObject(data.profile) ? { ...state.profile, ...data.profile } : state.profile,
    [keys.WEIGHT_LOG]: Array.isArray(data.weightLog) ? data.weightLog : state.weightLog,
    [keys.SETTINGS]: data.full ? data.settings : state.settings,
    [keys.DRAFT]: data.drafts, [keys.EDIT]: data.edit
  })) return false;
  clearEditState();
  state.activeDay = data.activeDay ?? null;
  loadState();
  return true;
}

const str = v => (v === null || v === undefined) ? '' : String(v);

function sanitizeProgram(list) {
  return list.filter(isObject).map(d => ({
    ...d,
    day: typeof d.day === 'number' ? d.day : (d.day ? String(d.day) : null),
    title: str(d.title) || 'День',
    muscles: str(d.muscles),
    exercises: (Array.isArray(d.exercises) ? d.exercises : []).filter(isObject)
      .map(e => ({ ...e, name: str(e.name) || 'Упражнение' }))
  }));
}

function sanitizeExercises(list) {
  return (Array.isArray(list) ? list : []).filter(isObject).map(e => ({
    ...e,
    name: str(e.name) || 'Упражнение',
    note: str(e.note),
    sets: (Array.isArray(e.sets) ? e.sets : []).filter(isObject).map(s => ({
      weight: str(s.weight),
      reps: str(s.reps),
      rir: str(s.rir),
      done: Boolean(s.done),
      isWarmup: Boolean(s.isWarmup)
    }))
  }));
}

function sanitizeHistory(list) {
  return list.filter(isObject).map(w => ({
    ...w,
    id: str(w.id) || newId('w'),
    date: /^\d{4}-\d{2}-\d{2}$/.test(w.date) ? w.date : getTodayISO(),
    createdAt: Number(w.createdAt) || 0,
    durationSec: Number(w.durationSec) || 0,
    dayTitle: str(w.dayTitle) || 'Тренировка',
    muscles: str(w.muscles),
    exercises: sanitizeExercises(w.exercises)
  }));
}

function loadState() {
  state.program = sanitizeProgram(readKey(STORAGE_KEYS.PROGRAM, [], Array.isArray));
  state.history = sanitizeHistory(readKey(STORAGE_KEYS.HISTORY, [], Array.isArray));

  const drafts = readKey(STORAGE_KEYS.DRAFT, {}, isObject);
  state.drafts = {};
  Object.entries(drafts).forEach(([k, d]) => {
    if (isObject(d)) state.drafts[k] = { ...d, exercises: sanitizeExercises(d.exercises) };
  });

  state.settings = { ...state.settings, ...readKey(STORAGE_KEYS.SETTINGS, {}, isObject) };
  state.profile = { ...state.profile, ...readKey(STORAGE_KEYS.PROFILE, {}, isObject) };
  state.weightLog = readKey(STORAGE_KEYS.WEIGHT_LOG, [], Array.isArray);

  const edit = readKey(STORAGE_KEYS.EDIT, null, v => v === null || isObject(v));
  const workout = edit && state.history.find(w => w.id === edit.workoutId);
  if (workout && isObject(edit.draft)) {
    state.editingWorkoutId = workout.id;
    state.editDraft = { ...edit.draft, exercises: sanitizeExercises(edit.draft.exercises) };
    state.editPrevDay = edit.prevDay ?? null;
    state.activeDay = workout.day;
  }

  ensureProgramIntegrity();
  normalizeWeightLog();
}

function saveProgram() { writeKey(STORAGE_KEYS.PROGRAM, state.program); }
function saveHistory() { writeKey(STORAGE_KEYS.HISTORY, state.history); }
function saveSettings() { writeKey(STORAGE_KEYS.SETTINGS, state.settings); }
function saveProfile() { writeKey(STORAGE_KEYS.PROFILE, state.profile); }

function saveDrafts() {
  writeKey(STORAGE_KEYS.DRAFT, state.drafts);
  writeKey(STORAGE_KEYS.EDIT, state.editingWorkoutId
    ? { workoutId: state.editingWorkoutId, prevDay: state.editPrevDay, draft: state.editDraft }
    : null);
}

function stopEditing() {
  if (!state.editingWorkoutId) return;
  clearEditState();
  saveDrafts();
}

function clearEditState() {
  state.editingWorkoutId = null;
  state.editDraft = null;
  state.activeDay = state.editPrevDay;
  state.editPrevDay = null;
}

function saveWeightLog() {
  normalizeWeightLog();
  writeKey(STORAGE_KEYS.WEIGHT_LOG, state.weightLog);
}

function getDayById(dayId) {
  if (dayId === null || dayId === undefined || state.program.length === 0) return null;
  return state.program.find(d => String(d.day) === String(dayId)) || null;
}

function draftHasInput(d) {
  return Boolean(d.startedAt) || d.exercises.some(exerciseHasInput);
}

function exerciseHasInput(ex) {
  return Boolean(ex.note || ex.swappedFrom) ||
    ex.sets.some(s => s.weight !== '' || s.reps !== '' || (s.rir ?? '') !== '' || s.done);
}

function makeDraftExercise(ex) {
  return {
    slotId: ex.id,
    exId: ex.id,
    name: ex.name,
    muscle: getExerciseMuscle(ex),
    note: '',
    swappedFrom: null,
    sets: Array.from({ length: ex.defaultSets }, () => ({
      weight: '', reps: '', rir: '', done: false, isWarmup: false
    }))
  };
}

// Черновикам из прошлой версии приложения проставляем id по названию
function linkDraftToDay(draft, day) {
  if (!day) return;
  draft.exercises.forEach(ex => {
    if (ex.slotId) return;
    const match = day.exercises.find(e => normName(e.name) === normName(ex.swappedFrom || ex.name));
    if (!match) return;
    ex.slotId = match.id;
    if (!ex.swappedFrom) ex.exId = match.id;
  });
}

function getOrCreateDraft(dayId) {
  if (dayId === null || dayId === undefined) return null;
  const key = String(dayId);
  const existing = state.drafts[key];
  if (existing) {
    if (existing.startedAt === undefined) existing.startedAt = null;
    // Нетронутый черновик не должен хранить вчерашнюю дату
    if (!existing.dateTouched && !draftHasInput(existing) && existing.date !== getTodayISO()) {
      existing.date = getTodayISO();
      saveDrafts();
    }
    existing.exercises.forEach(ex => {
      if (!ex.muscle || !MUSCLE_GROUPS.includes(ex.muscle)) ex.muscle = getExerciseMuscle(ex);
    });
    linkDraftToDay(existing, getDayById(dayId));
    return existing;
  }

  const dayTemplate = getDayById(dayId);
  if (!dayTemplate) return null;

  state.drafts[key] = {
    date: getTodayISO(),
    startedAt: null,
    exercises: dayTemplate.exercises.map(makeDraftExercise)
  };
  saveDrafts();
  return state.drafts[key];
}

// Черновик на экране: редактируемая запись или обычный черновик дня
function getActiveDraft() {
  return state.editingWorkoutId ? state.editDraft : getOrCreateDraft(state.activeDay);
}

// Переносит правки программы в черновик, не теряя введённое и порядок
function syncDraftWithProgram(dayId) {
  const key = String(dayId);
  const draft = state.drafts[key];
  if (!draft) return;
  const day = getDayById(dayId);
  if (!day) return;

  linkDraftToDay(draft, day);
  const bySlot = new Map(day.exercises.map(e => [e.id, e]));
  const used = new Set();
  const result = [];

  draft.exercises.forEach(ex => {
    const tpl = bySlot.get(ex.slotId);
    const touched = exerciseHasInput(ex);
    if (!tpl) {
      if (touched) result.push(ex); // удалено из программы, но подходы уже записаны
      return;
    }
    used.add(tpl.id);
    if (!touched) result.push(makeDraftExercise(tpl));
    else if (ex.swappedFrom) result.push(ex);
    else result.push({ ...ex, exId: tpl.id, name: tpl.name, muscle: getExerciseMuscle(tpl) });
  });
  day.exercises.forEach(e => { if (!used.has(e.id)) result.push(makeDraftExercise(e)); });

  draft.exercises = result;
  saveDrafts();
}

function getLastExerciseHistory(ex, excludeWorkoutId = null) {
  const ids = idsForName(ex.name);
  if (ex.exId) ids.add(ex.exId);
  const sorted = [...state.history].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  for (const workout of sorted) {
    if (excludeWorkoutId && workout.id === excludeWorkoutId) continue;
    const onlyDone = usesChecks(workout.exercises);
    const found = workout.exercises.find(item => sameExercise(item, ex.name, ids));
    if (!found) continue;
    const sets = found.sets.filter(s => (!onlyDone || s.done) && (s.weight !== '' || s.reps !== ''));
    if (sets.length) return { ...found, sets };
  }
  return null;
}

function getMatchingPrevSet(lastEx, currentSets, setIdx) {
  if (!lastEx || !Array.isArray(lastEx.sets)) return null;
  const curr = currentSets[setIdx];
  if (!curr) return null;
  const isWarmup = Boolean(curr.isWarmup);
  let rank = 0;
  for (let i = 0; i < setIdx; i++) {
    if (Boolean(currentSets[i].isWarmup) === isWarmup) rank++;
  }
  const prevPool = lastEx.sets.filter(s => Boolean(s.isWarmup) === isWarmup);
  return prevPool[rank] || null;
}
