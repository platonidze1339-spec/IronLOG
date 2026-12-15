import {
  historyConflict,
  isObject,
  readKey,
  sanitizeExercises,
  sanitizeProgram,
  setProgramVersion,
  storageWarning,
  validBodyWeight,
  validDateISO,
  writeKey
} from './local-store.js';
import { HistoryDB } from './history-db.js';
import { storeEvents } from './store-events.js';
import { STORAGE_KEYS, state } from './state.js';
import { MUSCLE_GROUPS } from './templates.js';
import {
  findExerciseIdByName,
  getExerciseMuscle,
  getTodayISO,
  inferMuscleForExercise,
  linkHistoryToProgram,
  newId,
  normName,
  parseWeight,
  showToast
} from './utils.js';
import { withHistoryLock } from './write-queue.js';

// =========================================================================
// ХРАНИЛИЩЕ (LOCALSTORAGE)
// =========================================================================

function completeProgram(program,history) {
  let programChanged = false;
  program.forEach((d, idx) => {
    if (d.day === undefined || d.day === null) d.day = idx + 1;
    if (!Array.isArray(d.exercises)) d.exercises = [];
    d.exercises.forEach(ex => {
      if (!ex.muscle || !MUSCLE_GROUPS.includes(ex.muscle)) {
        ex.muscle = inferMuscleForExercise(ex.name);
      }
      ex.defaultSets = Math.max(1, parseInt(ex.defaultSets, 10) || 3);
      if (!ex.id) {
        ex.id = findExerciseIdByName(ex.name,program,history) || newId('ex');
        programChanged = true;
      }
    });
  });
  return programChanged;
}

function ensureProgramIntegrity() {
  if (!Array.isArray(state.program)) state.program = [];
  if (completeProgram(state.program,state.history)) saveProgram();

  if (state.editingWorkoutId) return;
  if (state.program.length === 0) {
    state.activeDay = null;
  } else if (!state.program.some(d => String(d.day) === String(state.activeDay))) {
    state.activeDay = state.program[0].day;
  }
}

const initialProfile={...state.profile};
const initialSettings={...state.settings};
function normalizeWeightLog() {
  if (!Array.isArray(state.weightLog)) state.weightLog = [];
  const byDate = new Map();
  state.weightLog.forEach(item => {
    const w = parseWeight(item?.weight);
    if (validDateISO(item?.date) && validBodyWeight(item.weight)) {
      byDate.set(String(item.date), { date: String(item.date), weight: Math.round(w * 10) / 10 });
    }
  });
  state.weightLog = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

// Снимок прочитанной версии нужен и для старых браузеров без Web Locks.

async function commitHistory(history, drafts = state.drafts, finishEdit = false, append = false) {
  const changes = {};
  if (drafts!==state.drafts) changes[STORAGE_KEYS.DRAFT]=drafts;
  if (finishEdit) changes[STORAGE_KEYS.EDIT]=null;
  if (!await HistoryDB.save(history,changes,{append})) return false;
  state.drafts = drafts;
  if (finishEdit) clearEditState();
  return true;
}

async function appendWorkout(workout,drafts) {
  await HistoryDB.read(true);
  return commitHistory([workout,...state.history],drafts,false,true);
}

function loadState() {
  try {setProgramVersion(localStorage.getItem(STORAGE_KEYS.PROGRAM));} catch {}
  const session=HistoryDB.session();
  state.program = sanitizeProgram(readKey(STORAGE_KEYS.PROGRAM, [], Array.isArray));

  const drafts = session[STORAGE_KEYS.DRAFT];
  state.drafts = {};
  Object.entries(drafts).forEach(([k, d]) => {
    if (isObject(d)) state.drafts[k] = { ...d, exercises: sanitizeExercises(d.exercises) };
  });

  state.settings = { ...initialSettings, ...readKey(STORAGE_KEYS.SETTINGS, {}, isObject) };
  state.profile = { ...initialProfile, ...readKey(STORAGE_KEYS.PROFILE, {}, isObject) };
  state.weightLog = readKey(STORAGE_KEYS.WEIGHT_LOG, [], Array.isArray);

  const edit = session[STORAGE_KEYS.EDIT];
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

function saveProgram() {
  if(writeKey(STORAGE_KEYS.PROGRAM,state.program)) setProgramVersion(JSON.stringify(state.program));
}

let programBusy=false;
async function changeProgram(mutate){
  if(programBusy || state.editingWorkoutId!=null) return false;
  programBusy=true;
  const pendingInput=inputDelay!==null;
  cancelDraftInput();
  const before={program:state.program,drafts:state.drafts,activeDay:state.activeDay};
  const form=document.querySelector('dialog[open]');
  const area=form||document.getElementById('tab-program');
  area.inert=true;
  try {
    let next;
    try {
      Object.assign(state,structuredClone(before));
      mutate();
      next={program:state.program,drafts:state.drafts,activeDay:state.activeDay};
    } finally { Object.assign(state,before); }
    const values={[STORAGE_KEYS.PROGRAM]:next.program,[STORAGE_KEYS.DRAFT]:next.drafts};
    const original=state.history;
    const history=linkHistoryToProgram(original,before.program);
    const ok=history===original ? await persistSession(values)
      : await withHistoryLock(()=>original===state.history?HistoryDB.save(history,values):historyConflict());
    if(!ok){
      if(state.activeTab==='program') storeEvents.dispatchEvent(new Event('program-rollback'));
      return false;
    }
    Object.assign(state,next);
    return true;
  } finally {
    area.inert=false;
    programBusy=false;
    storeEvents.dispatchEvent(new Event('input-idle'));
    if(pendingInput && state.program===before.program) scheduleDraftInput('note');
  }
}
function saveSettings() { writeKey(STORAGE_KEYS.SETTINGS, state.settings); }
function saveProfile() { writeKey(STORAGE_KEYS.PROFILE, state.profile); }

function persistSession(values){
  return HistoryDB.persist(values).catch(error=>{
    console.error('IronLog: draft',error);
    storageWarning('Черновик не сохранён. Проверь место и скачай JSON до перезагрузки.');
    return false;
  });
}

// Сгруппировать только ввод с клавиатуры. Любое явное сохранение
// уже включает текущий ввод, поэтому повторная запись не нужна.
let inputDelay=null, inputDeadline=null;
function cancelDraftInput(){
  clearTimeout(inputDelay);
  clearTimeout(inputDeadline);
  inputDelay=inputDeadline=null;
  storeEvents.dispatchEvent(new Event('input-idle'));
}
function scheduleDraftInput(field){
  clearTimeout(inputDelay);
  inputDelay=setTimeout(flushDraftInput,field==='note'?300:200);
  inputDeadline??=setTimeout(flushDraftInput,1000);
}
function flushDraftInput(){
  if(inputDelay!==null) return saveDrafts();
  return true;
}
function saveDrafts(){
  cancelDraftInput();
  return persistSession(state.editingWorkoutId
    ? {[STORAGE_KEYS.EDIT]:{workoutId:state.editingWorkoutId,prevDay:state.editPrevDay,draft:state.editDraft}}
    : {[STORAGE_KEYS.DRAFT]:state.drafts});
}

function stopEditing(){
  cancelDraftInput();
  if(!state.editingWorkoutId) return;
  persistSession({[STORAGE_KEYS.EDIT]:null});
  clearEditState();
}

function clearEditState() {
  state.editingWorkoutId = null;
  storeEvents.dispatchEvent(new Event('input-idle'));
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
}

export {
  appendWorkout,
  changeProgram,
  clearEditState,
  commitHistory,
  completeProgram,
  ensureProgramIntegrity,
  exerciseHasInput,
  flushDraftInput,
  getActiveDraft,
  getDayById,
  getOrCreateDraft,
  initialProfile,
  initialSettings,
  inputDelay,
  linkDraftToDay,
  loadState,
  makeDraftExercise,
  normalizeWeightLog,
  persistSession,
  programBusy,
  saveDrafts,
  saveProfile,
  saveSettings,
  saveWeightLog,
  scheduleDraftInput,
  stopEditing,
  syncDraftWithProgram
};
