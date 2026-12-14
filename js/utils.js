// =========================================================================
// УТИЛИТЫ, ДАТЫ И ФОРМАТИРОВАНИЕ
// =========================================================================

function formatISODate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseISODateLocal(isoDate) {
  if (!isoDate) return new Date();
  const parts = String(isoDate).split('-');
  if (parts.length !== 3) return new Date();
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

function getTodayISO() {
  return formatISODate(new Date());
}

function formatDateRU(isoDate) {
  if (!isoDate) return '';
  const d = parseISODateLocal(isoDate);
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatDateShortRU(isoDate) {
  if (!isoDate) return '';
  const d = parseISODateLocal(isoDate);
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
}

function getWeekMonday(dateObj) {
  const d = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
  const diff = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - diff);
  return d;
}

function getWeekKeyFromISO(isoDate) {
  return formatISODate(getWeekMonday(parseISODateLocal(isoDate)));
}

function formatWeekRangeShort(mondayDate) {
  const sun = new Date(mondayDate.getFullYear(), mondayDate.getMonth(), mondayDate.getDate() + 6);
  const pad = n => String(n).padStart(2, '0');
  return `${pad(mondayDate.getDate())}.${pad(mondayDate.getMonth() + 1)}–${pad(sun.getDate())}.${pad(sun.getMonth() + 1)}`;
}

function formatWeekRangeText(mondayDate) {
  const sun = new Date(mondayDate.getFullYear(), mondayDate.getMonth(), mondayDate.getDate() + 6);
  const opts = { day: 'numeric', month: 'short' };
  return `${mondayDate.toLocaleDateString('ru-RU', opts)} – ${sun.toLocaleDateString('ru-RU', opts)}`;
}

function formatDurationClock(totalSec) {
  const s = Math.max(0, Math.floor(totalSec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function formatDurationShort(totalSec) {
  const s = Math.max(0, Math.floor(totalSec || 0));
  if (s <= 0) return '';
  if (s < 60) return '<1 мин';
  const mins = Math.round(s / 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0) return m > 0 ? `${h}ч ${m}м` : `${h}ч`;
  return `${m} мин`;
}

function parseWeight(val) {
  if (val === '' || val === null || val === undefined) return 0;
  const cleaned = String(val).replace(',', '.').replace(/\s+/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function parseReps(val) {
  const num = parseInt(val, 10);
  return isNaN(num) || num < 0 ? 0 : num;
}

function calcEpley1RM(weight, reps) {
  const w = parseWeight(weight);
  const r = parseReps(reps);
  if (w <= 0 || r <= 0) return 0;
  if (r === 1) return w;
  return Math.round(w * (1 + r / 30) * 10) / 10;
}

// Если в тренировке есть хоть одна галочка, в статистику идут только отмеченные подходы.
// Если галочками не пользовались совсем (в т.ч. в старых записях), считаются заполненные.
function usesChecks(exercises) {
  return (exercises || []).some(ex => (ex.sets || []).some(s => s.done && !s.isWarmup));
}

function isCountedSet(s, onlyDone) {
  if (s.isWarmup) return false;
  if (onlyDone) return Boolean(s.done);
  return Boolean(s.done) || s.weight !== '' || s.reps !== '';
}

function calcExerciseStats(sets, onlyDone = false) {
  let tonnage = 0, best1RM = 0, maxWeight = 0, maxReps = 0, workingCount = 0, countedSets = 0;
  (sets || []).forEach(s => {
    if (s.isWarmup) return;
    workingCount++;
    if (!isCountedSet(s, onlyDone)) return;
    countedSets++;
    const w = parseWeight(s.weight);
    const r = parseReps(s.reps);
    if (r > maxReps) maxReps = r;
    if (w > 0 && r > 0) {
      tonnage += w * r;
      if (w > maxWeight) maxWeight = w;
      const e1rm = calcEpley1RM(w, r);
      if (e1rm > best1RM) best1RM = e1rm;
    }
  });
  return {
    tonnage: Math.round(tonnage * 10) / 10,
    best1RM: Math.round(best1RM * 10) / 10,
    maxWeight: Math.round(maxWeight * 10) / 10,
    maxReps,
    workingCount,
    countedSets
  };
}

function workoutTotals(w) {
  const onlyDone = usesChecks(w.exercises);
  let tonnage = 0, sets = 0;
  (w.exercises || []).forEach(ex => {
    const st = calcExerciseStats(ex.sets, onlyDone);
    tonnage += st.tonnage;
    sets += st.countedSets;
  });
  return { tonnage: Math.round(tonnage), sets };
}

// ---------- связь упражнений по id ----------
function newId(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function normName(name) {
  return String(name || '').trim().toLowerCase();
}

function findExerciseIdByName(name) {
  const key = normName(name);
  for (const d of state.program) {
    const found = d.exercises.find(e => e.id && normName(e.name) === key);
    if (found) return found.id;
  }
  for (const w of state.history) {
    const found = w.exercises.find(e => e.exId && normName(e.name) === key);
    if (found) return found.exId;
  }
  return null;
}

// Совпадение по id (переживает переименование) или по названию
function sameExercise(item, name, ids) {
  return Boolean(item.exId && ids.has(item.exId)) || normName(item.name) === normName(name);
}

function idsForName(name) {
  const ids = new Set();
  state.program.forEach(d => d.exercises.forEach(e => {
    if (e.id && normName(e.name) === normName(name)) ids.add(e.id);
  }));
  return ids;
}

function linkHistoryToProgram() {
  const changed = new Set();
  const byName = new Map();
  state.program.forEach(d => d.exercises.forEach(e => byName.set(normName(e.name), e.id)));
  state.history.forEach(w => w.exercises.forEach(ex => {
    const id = byName.get(normName(ex.name));
    if (!ex.exId && id) { ex.exId = id; changed.add(w); }
  }));
  if (changed.size) withHistoryLock(()=>HistoryDB.save(state.history,{},{changed}));
}

function inferMuscleForExercise(name) {
  const n = String(name || '').toLowerCase();
  if (n.includes('икр') || n.includes('голен') || n.includes('носк')) return 'Икры';
  if (n.includes('предплеч') || n.includes('кист') || n.includes('запяст') || n.includes('фермер')) return 'Предплечья';
  if (n.includes('присед') || n.includes('ног') || n.includes('выпад') || n.includes('квадр') || n.includes('румын') || n.includes('ягодич') || n.includes('мост') || n.includes('разведен') || n.includes('отведен') || n.includes('гоблет')) return 'Ноги';
  if (n.includes('бицепс') || n.includes('молот')) return 'Бицепс';
  if (n.includes('трицепс') || n.includes('из-за головы') || n.includes('из за головы') || n.includes('француз')) return 'Трицепс';
  if (n.includes('плеч') || n.includes('мах') || n.includes('дельт') || n.includes('армейск') || n.includes('подбородк')) return 'Плечи';
  if (n.includes('тяг') || n.includes('т-гриф') || n.includes('т гриф') || n.includes('подтяг') || n.includes('пуловер') || n.includes('спин')) return 'Спина';
  if (n.includes('жим') || n.includes('бабоч') || n.includes('хаммер') || n.includes('груд') || n.includes('брусь') || n.includes('отжим')) return 'Грудь';
  return 'Грудь';
}

function getExerciseMuscle(ex) {
  if (ex.muscle && MUSCLE_GROUPS.includes(ex.muscle)) return ex.muscle;
  const lower = String(ex.name || '').trim().toLowerCase();
  for (const d of state.program) {
    const match = d.exercises.find(e => e.name.trim().toLowerCase() === lower && MUSCLE_GROUPS.includes(e.muscle));
    if (match) return match.muscle;
  }
  return inferMuscleForExercise(ex.name);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  const inner = document.getElementById('toastInner');
  inner.textContent = message;
  if (type === 'error') {
    inner.className = 'px-4 py-2.5 rounded-xl bg-red-500 text-white font-extrabold text-xs sm:text-sm shadow-xl whitespace-nowrap';
  } else if (type === 'info') {
    inner.className = 'px-4 py-2.5 rounded-xl bg-warmup text-white font-extrabold text-xs sm:text-sm shadow-xl whitespace-nowrap';
  } else {
    inner.className = 'px-4 py-2.5 rounded-xl bg-primary text-black font-extrabold text-xs sm:text-sm shadow-xl whitespace-nowrap';
  }
  toast.classList.remove('opacity-0', 'translate-y-0');
  toast.classList.add('opacity-100', 'translate-y-2');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toast.classList.remove('opacity-100', 'translate-y-2');
    toast.classList.add('opacity-0');
  }, 2400);
}

function showConfirmModal(title, message, onConfirm) {
  const modal = document.getElementById('confirmModal');
  if(modal.open) return;
  document.getElementById('confirmModalTitle').textContent = title;
  document.getElementById('confirmModalMessage').textContent = message;
  modal.showModal();

  const okBtn = document.getElementById('confirmModalOk');
  const cancelBtn = document.getElementById('confirmModalCancel');

  const cleanup = () => {
    modal.oncancel=null;
    modal.close();
    okBtn.onclick = null;
    cancelBtn.onclick = null;
  };

  okBtn.onclick = () => { cleanup(); onConfirm(); };
  cancelBtn.onclick = cleanup;
  modal.oncancel = cleanup;
}

// Chart.js рисует на canvas, поэтому палитра задаётся при создании графика.
function chartAccent(alpha = 1, secondary = false) {
  const {theme} = document.documentElement.dataset;
  if (theme==='white') return secondary ? `rgba(187,79,16,${alpha})` : `rgba(76,132,5,${alpha})`;
  const winter = theme==='winter';
  const rgb = winter ? (secondary ? '255, 193, 139' : '142, 212, 236')
                     : (secondary ? '255, 107, 43' : '184, 255, 59');
  return `rgba(${rgb}, ${alpha})`;
}

function chartColor(original,light) {
  return document.documentElement.dataset.theme==='white'?light:original;
}
