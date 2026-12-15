import { getTodayISO, newId, showToast } from './utils.js';

// Проверки и локальная запись не зависят от подключения IndexedDB и экранов.
function validBodyWeight(value){
  const n=Number(String(value).trim().replace(',','.'));
  return /^\d+(?:[.,]\d+)?$/.test(String(value).trim()) && Math.round(n*10)>0 && n<=400;
}
function validDateISO(date){
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
  const time=Date.parse(date+'T00:00:00Z');
  return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===date;
}

function historyConflict() {
  const box=document.getElementById('historyConflict');
  if (!box.open) box.showModal();
  return false;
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
function writeBatch(values,restoring=false) {
  const previous = [];
  try {
    for (const [key, value] of Object.entries(values)) {
      if (!restoring && blockedKeys.has(key)) throw new Error('blocked');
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

const str = v => String(v ?? '');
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
    date: validDateISO(w.date) ? w.date : getTodayISO(),
    createdAt: Number(w.createdAt) || 0,
    durationSec: Number(w.durationSec) || 0,
    dayTitle: str(w.dayTitle) || 'Тренировка',
    muscles: str(w.muscles),
    exercises: sanitizeExercises(w.exercises)
  }));
}

let programVersion=null;
function setProgramVersion(raw){
  programVersion=raw;
}

function storageWarning(message){
  const alert=document.getElementById('storageWarning');
  alert.hidden=false;
  alert.textContent=message;
}

export {
  blockedKeys,
  historyConflict,
  isObject,
  loadProblems,
  programVersion,
  readKey,
  sanitizeExercises,
  sanitizeHistory,
  sanitizeProgram,
  setProgramVersion,
  storageWarning,
  validBodyWeight,
  validDateISO,
  writeBatch,
  writeKey
};
