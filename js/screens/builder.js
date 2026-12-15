import { renderWorkoutScreen } from './workout.js';
import { STORAGE_KEYS, state } from '../state.js';
import { readKey, setProgramVersion, writeBatch, writeKey } from '../local-store.js';
import { MUSCLE_GROUPS, PROGRAM_TEMPLATES } from '../templates.js';
import {
  escapeHtml,
  findExerciseIdByName,
  getExerciseMuscle,
  newId,
  normName,
  showConfirmModal,
  showToast
} from '../utils.js';

const EXTRA_MOVES = {
  'Грудь': ['Жим лёжа в Смите','Сведение рук в кроссовере','Разводка гантелей лёжа','Отжимания от пола','Жим в тренажёре сидя'],
  'Спина': ['Становая тяга','Тяга гантелей с упором грудью','Подтягивания в гравитроне','Тяга одной рукой в блоке','Тяга верхнего блока обратным хватом'],
  'Ноги': ['Гакк-приседания','Зашагивания на платформу','Сведение ног в тренажёре','Фронтальные приседания'],
  'Плечи': ['Жим Арнольда','Тяга каната к лицу','Отведение руки в кроссовере','Разведение гантелей в наклоне'],
  'Бицепс': ['Сгибание рук на скамье Скотта','Концентрированные сгибания','Сгибание рук на нижнем блоке','Сгибания на наклонной скамье'],
  'Трицепс': ['Жим лёжа узким хватом','Разгибание рук с канатом','Разгибание руки в наклоне','Разгибание гантели из-за головы','Обратные отжимания от скамьи'],
  'Предплечья': ['Разгибания запястий','Удержание блинов пальцами','Сгибания рук обратным хватом','Вис на перекладине','Вращения кисти с гантелью'],
  'Икры': ['Жим носками в тренажёре','Подъём на носки в Смите','Подъём на носок одной ноги','Подъём на носки с гантелями','Подъём на носки на ступени','Подъём на носки в гакк-тренажёре']
};

const cleanMove = name => normName(name).replace(/ё/g,'е').replace(/\s+/g,' ');
// Синонимы используются только для выбора и сравнения, без миграции истории.
const moveAliases = new Map();
for (const [label, ...variants] of [
  ['Бабочка','Бабочка в тренажёре'],
  ['Жим гантелей лёжа','Жим гантелей'],
  ['Жим штанги лёжа','Жим лёжа'],
  ['Тяга горизонтального блока','Горизонтальная тяга','Горизонтальная тяга блока','Горизонтальная тяга к поясу'],
  ['Вертикальная тяга к груди','Вертикальная тяга','Тяга верхнего блока к груди'],
  ['Вертикальная тяга к спине','Тяга к спине'],
  ['Разгибания ног в тренажёре','Разгибания ног сидя','Разгибания ног'],
  ['Румынская тяга со штангой','Румынская тяга'],
  ['Махи гантелями в стороны','Махи','Махи в стороны'],
  ['Задняя дельта в тренажёре','Задняя дельта'],
  ['Бицепс со штангой','Бицепс с грифом'],
  ['Разгибание гантели из-за головы','Трицепс из-за головы','Сгибание из-за головы'],
  ['Разгибание трицепса на блоке','Сгибание трицепса'],
  ['Молотки с гантелями','Молотки','Молотковые сгибания']
]) {
  for (const variant of [label,...variants]) moveAliases.set(cleanMove(variant),label);
}
const moveKey = name => cleanMove(moveAliases.get(cleanMove(name)) || name);

function movesFor(group, excluded = []) {
  const seen = new Set(excluded.map(ex => moveKey(ex.name)));
  const result = [];
  function add(name) {
    const key = moveKey(name);
    if (!key || seen.has(key)) return;
    seen.add(key);
    result.push(name.trim());
  }
  function collect(day, builtin = false) {
    for (const ex of day.exercises) {
      const label = moveAliases.get(cleanMove(ex.name));
      const muscle = label === 'Молотки с гантелями' ? 'Бицепс' : getExerciseMuscle(ex);
      if (muscle === group) add(builtin === true && label ? label : ex.name);
    }
  }
  state.program.forEach(day => collect(day));
  state.history.forEach(day => collect(day));
  if (plan && !state.program.length) plan.forEach(day => collect(day));
  PROGRAM_TEMPLATES.forEach(t => t.days.forEach(day => collect(day,true)));
  EXTRA_MOVES[group].forEach(add);
  return result.sort((a,b) => a.localeCompare(b,'ru'));
}

const builderKey = 'ironlog_builder_v1';
let plan = null;
let dayIndex = 0;
let group = MUSCLE_GROUPS[0];
function blankDay() {
  return { day: newId('d'), title: '', exercises: [] };
}
function savePlan() {
  writeKey(builderKey, plan);
}
function formatGroups(day) {
  return [...new Set(day.exercises.map(ex => ex.muscle))].join(', ');
}
function setCounter(ex,i,day = null) {
  const count = Math.max(1,Math.min(20,Number(ex.defaultSets)||1));
  const attr = day === null ? `data-i="${i}"` : `data-day-idx="${day}" data-ex-idx="${i}"`;
  const control = day === null ? 'data-op' : 'data-action';
  const field = day === null ? `data-sets="${i}"` : 'data-prog-field="defaultSets"';
  return `<div class="ex-count"><span>Подходы</span>
    <div class="ex-step">
      <button type="button" ${control}="fewer" ${attr} aria-label="Убрать подход" ${count<=1?'disabled':''}>−</button>
      <input ${field} ${attr} aria-label="Количество подходов" type="number" inputmode="numeric" min="1" max="20" value="${count}">
      <button type="button" ${control}="more" ${attr} aria-label="Добавить подход" ${count>=20?'disabled':''}>+</button>
    </div></div>`;
}

function showSetCount(input, count) {
  input.value = count;
  input.previousElementSibling.disabled = count <= 1;
  input.nextElementSibling.disabled = count >= 20;
}

function drawPlan() {
  if (!plan) plan = readKey(builderKey, [blankDay()], v => Array.isArray(v) && v.length &&
    v.every(d => d && Array.isArray(d.exercises) && d.exercises.every(e => e && typeof e.name === 'string')));
  const day = plan[dayIndex];
  const names = movesFor(group);
  const picked = new Set(day.exercises.map(e => moveKey(e.name)));
  const h = escapeHtml;
  const panel = document.getElementById('emptyPanelCustom');
  panel.innerHTML = `
    <div class="bp-line"><strong>Тренировочных дней</strong>
      <button data-op="minus" aria-label="Убрать последний день" ${plan.length===1?'disabled':''}>−</button>
      <b>${plan.length}</b><button data-op="plus" aria-label="Добавить день">+</button>
    </div>
    <div class="bp-wrap bp-days">${plan.map((d,i)=>`<button data-op="day" data-i="${i}" aria-pressed="${dayIndex===i}">День ${i+1} · ${d.exercises.length}</button>`).join('')}</div>
    <input id="bpTitle" value="${h(day.title)}" maxlength="70" aria-label="Название дня" placeholder="День ${dayIndex+1} — например, Верх тела">
    <div class="bp-label">${h(formatGroups(day)) || 'Выбери группу мышц и добавь упражнения'}</div>
    <div>${day.exercises.map((ex,i)=>`<div class="bp-row">
      <div class="ex-heading"><strong><span>${i+1}.</span> ${h(ex.name)}</strong>
        <button data-op="remove" data-i="${i}" aria-label="Удалить ${h(ex.name)}">×</button></div>
      <div class="ex-controls">
        ${setCounter(ex,i)}
        <div class="ex-arrows">
          <button data-op="up" data-i="${i}" aria-label="Выше" ${i?'':'disabled'}>↑</button>
          <button data-op="down" data-i="${i}" aria-label="Ниже" ${i===day.exercises.length-1?'disabled':''}>↓</button>
        </div>
      </div></div>`).join('')}</div>
    <div class="bp-wrap">${MUSCLE_GROUPS.map(m=>`<button data-op="group" data-group="${m}" aria-pressed="${m===group}">${m}</button>`).join('')}</div>
    <div class="bp-list">${names.map(name=>`<button data-op="add" data-name="${h(name)}" ${picked.has(moveKey(name))?'disabled':''}>${h(name)}<span>${picked.has(moveKey(name))?'✓':'＋'}</span></button>`).join('')}</div>
    <form class="bp-line"><input required maxlength="90" placeholder="Своё упражнение · ${group}" aria-label="Своё упражнение"><button aria-label="Добавить своё упражнение">+</button></form>
    <button class="bp-save" data-op="save">Создать программу · ${plan.filter(d=>d.exercises.length).length} из ${plan.length} дн.</button>`;
}

function createPlan() {
  if(state.editingWorkoutId!=null) return;
  if (state.program.length) return;
  const empty = plan.findIndex(d => !d.exercises.length);
  if (empty !== -1) {
    dayIndex = empty;
    drawPlan();
    return showToast('Добавь упражнение в день ' + (empty+1), 'error');
  }
  const ids = new Map();
  const program = plan.map((day,i) => ({
    ...day, title: day.title.trim() || 'День ' + (i+1), muscles: formatGroups(day),
    exercises: day.exercises.map(ex => {
      const key = moveKey(ex.name);
      if (!ids.has(key)) ids.set(key, findExerciseIdByName(ex.name) || newId('ex'));
      return { ...ex, id: ids.get(key) };
    })
  }));
  if (!writeBatch({[STORAGE_KEYS.PROGRAM]:program, [builderKey]:[blankDay()]})) return;
  setProgramVersion(JSON.stringify(program));
  state.program = program;
  state.activeDay = program[0].day;
  plan = null;
  dayIndex = 0;
  renderWorkoutScreen();
  showToast('Программа создана');
}

function initBuilder() {
  const panel = document.getElementById('emptyPanelCustom');
  function addMove(name) {
    const list = plan[dayIndex].exercises;
    if (!name || list.some(e => moveKey(e.name) === moveKey(name))) return showToast('Выбери другое упражнение','error');
    list.push({ name, muscle: group, defaultSets: 3 });
    savePlan();
    const scroll = panel.querySelector('.bp-list').scrollTop;
    drawPlan();
    panel.querySelector('.bp-list').scrollTop = scroll;
  }
  panel.onsubmit = e => { e.preventDefault(); addMove(e.target.querySelector('input').value.trim()); };
  panel.oninput = e => {
    const el = e.target;
    if (el.id === 'bpTitle') plan[dayIndex].title = el.value;
    else if (el.hasAttribute('data-sets')) plan[dayIndex].exercises[el.dataset.sets].defaultSets =
      Math.min(20, Math.max(1, parseInt(el.value,10)||1));
    else return;
    savePlan();
  };
  panel.onchange = e => {
    if (e.target.hasAttribute('data-sets')) showSetCount(e.target, plan[dayIndex].exercises[e.target.dataset.sets].defaultSets);
  };
  panel.onclick = e => {
    const btn = e.target.closest('[data-op]');
    if (!btn) return;
    const {op,i,name} = btn.dataset;
    const list = plan[dayIndex].exercises;
    const index = Number(i);
    if (op === 'fewer' || op === 'more') {
      const ex = list[index];
      ex.defaultSets = Math.max(1, Math.min(20, Number(ex.defaultSets) + (op === 'more' ? 1 : -1)));
      showSetCount(btn.parentElement.querySelector('input'), ex.defaultSets);
      savePlan();
      return;
    }
    if (op === 'save') return createPlan();
    if (op === 'add') return addMove(name);
    if (op === 'day') dayIndex = index;
    if (op === 'group') group = btn.dataset.group;
    if (op === 'plus') { plan.push(blankDay()); dayIndex = plan.length-1; }
    if (op === 'minus' && plan.length>1) {
      const last = plan[plan.length-1];
      const remove = () => { plan.pop(); dayIndex = Math.min(dayIndex,plan.length-1); savePlan(); drawPlan(); };
      if (last.title || last.exercises.length) return showConfirmModal('Убрать день '+plan.length+'?', 'Упражнения последнего дня будут удалены из плана.', remove);
      return remove();
    }
    if (op === 'remove') list.splice(index,1);
    if (op === 'up' || op === 'down') list.splice(index+(op==='up'?-1:1),0,list.splice(index,1)[0]);
    savePlan();
    drawPlan();
  };
}

export {
  drawPlan,
  formatGroups,
  initBuilder,
  moveKey,
  movesFor,
  setCounter,
  showSetCount
};
