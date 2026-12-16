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

const FMT_DATE_RU = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
const FMT_DATE_SHORT_RU = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit' });
const FMT_WEEK_RANGE_RU = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
const FMT_NUM_RU = new Intl.NumberFormat('ru-RU');
const FMT_NUM1_RU = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
const dateRuCache = new Map();
const dateShortRuCache = new Map();

function formatNumRU(n) { return FMT_NUM_RU.format(n); }
function formatNum1RU(n) { return FMT_NUM1_RU.format(n); }

function formatDateRU(isoDate) {
  if (!isoDate) return '';
  let cached = dateRuCache.get(isoDate);
  if (cached !== undefined) return cached;
  cached = FMT_DATE_RU.format(parseISODateLocal(isoDate));
  if (dateRuCache.size > 500) dateRuCache.clear();
  dateRuCache.set(isoDate, cached);
  return cached;
}

function formatDateShortRU(isoDate) {
  if (!isoDate) return '';
  let cached = dateShortRuCache.get(isoDate);
  if (cached !== undefined) return cached;
  cached = FMT_DATE_SHORT_RU.format(parseISODateLocal(isoDate));
  if (dateShortRuCache.size > 500) dateShortRuCache.clear();
  dateShortRuCache.set(isoDate, cached);
  return cached;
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
  return `${FMT_WEEK_RANGE_RU.format(mondayDate)} – ${FMT_WEEK_RANGE_RU.format(sun)}`;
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
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (val === '' || val === null || val === undefined) return 0;
  const s = String(val);
  const cleaned = s.indexOf(',') !== -1 || s.indexOf(' ') !== -1
    ? s.replace(',', '.').replace(/\s+/g, '')
    : s;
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
  return (exercises || []).some(ex => (ex.sets || []).some(s => s.done && !s.isWarmup && hasSetData(s)));
}

function hasSetData(s) {
  return Boolean(String(s.weight??'').trim() || String(s.reps??'').trim());
}

function isCountedSet(s, onlyDone) {
  return !s.isWarmup && (!onlyDone || Boolean(s.done)) && hasSetData(s);
}

function calcExerciseStats(sets, onlyDone = false) {
  let tonnage = 0, best1RM = 0, maxWeight = 0, maxReps = 0, workingCount = 0, countedSets = 0;
  const list = sets || [];
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (s.isWarmup) continue;
    workingCount++;
    if ((onlyDone && !s.done) || !hasSetData(s)) continue;
    countedSets++;
    const w = parseWeight(s.weight);
    const r = parseReps(s.reps);
    if (r > maxReps) maxReps = r;
    if (w > 0 && r > 0) {
      tonnage += w * r;
      if (w > maxWeight) maxWeight = w;
      const e1rm = r === 1 ? w : Math.round(w * (1 + r / 30) * 10) / 10;
      if (e1rm > best1RM) best1RM = e1rm;
    }
  }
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

function findExerciseIdByName(name,program=state.program,history=state.history) {
  const key = normName(name);
  const occupied=new Set(),matches=new Set();
  for(const d of program) for(const ex of d.exercises){
    if(!ex.id) continue;
    if(normName(ex.name)===key) matches.add(ex.id);
    else occupied.add(ex.id);
  }
  if(matches.size){
    const [id]=matches;
    return matches.size===1&&!occupied.has(id)?id:null;
  }
  const candidates=new Set();
  for(const w of history) for(const ex of w.exercises){
    if(ex.exId && !occupied.has(ex.exId) && normName(ex.name)===key) candidates.add(ex.exId);
    if(candidates.size>1) return null;
  }
  return candidates.values().next().value??null;
}

// Совпадение по id (переживает переименование) или по названию
function sameExercise(item, name, ids) {
  return item.exId && ids.size ? ids.has(item.exId) : normName(item.name)===normName(name);
}

function idsForName(name) {
  const ids = new Set();
  state.program.forEach(d => d.exercises.forEach(e => {
    if (e.id && normName(e.name) === normName(name)) ids.add(e.id);
  }));
  return ids;
}

function exerciseIds(ex){
  const id=ex.exId||ex.id;
  const ids=idsForName(ex.name);
  // Объединяем старые ID разных дней только внутри текущей программы.
  return id && !ids.has(id) ? new Set([id]) : ids;
}

function uniqueExerciseIds(exercises){
  const map=new Map();
  for(const ex of exercises){
    const id=ex.exId||ex.id,key=normName(ex.name);
    if(!id||!key) continue;
    map.set(key,map.has(key)&&map.get(key)!==id?null:id);
  }
  return map;
}

// Привязка старых записей до переименования. Не меняем оригиналы до commit.
function linkHistoryToProgram(history,program){
  const ids=uniqueExerciseIds(program.flatMap(d=>d.exercises));
  let linked=false;
  const list=history.map(w=>{
    let changed=false;
    const exercises=w.exercises.map(ex=>{
      if(ex.exId) return ex;
      const exId=ids.get(normName(ex.name));
      if(!exId) return ex;
      changed=linked=true;
      return {...ex,exId};
    });
    return changed?{...w,exercises}:w;
  });
  return linked?list:history;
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

const MUSCLE_SET = new Set(MUSCLE_GROUPS);

function getExerciseMuscle(ex) {
  if (ex.muscle && MUSCLE_SET.has(ex.muscle)) return ex.muscle;
  const lower = String(ex.name || '').trim().toLowerCase();
  for (const d of state.program) {
    const match = d.exercises.find(e => e.name.trim().toLowerCase() === lower && MUSCLE_SET.has(e.muscle));
    if (match) return match.muscle;
  }
  return inferMuscleForExercise(ex.name);
}

const HTML_ESCAPE_TEST = /[&<>"']/;
const HTML_ESCAPE_RE = /[&<>"']/g;
const HTML_ESCAPE_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function escapeHtml(str) {
  const s = String(str ?? '');
  return HTML_ESCAPE_TEST.test(s) ? s.replace(HTML_ESCAPE_RE, ch => HTML_ESCAPE_MAP[ch]) : s;
}

function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  const inner = document.getElementById('toastInner');
  inner.replaceChildren(message);
  if (type === 'workout') {
    inner.className = 'session-saved';
  } else if (type === 'error') {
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
    inner.querySelector('.finish-burst')?.remove();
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
