import { renderActiveTab } from '../navigation.js';
import { formatGroups, moveKey, movesFor } from './builder.js';
import { renderProgramScreen } from './program.js';
import { renderWorkoutScreen } from './workout.js';
import { STORAGE_KEYS, state } from '../state.js';
import {
  changeProgram,
  exerciseHasInput,
  getActiveDraft,
  getDayById,
  linkDraftToDay,
  makeDraftExercise,
  persistSession,
  syncDraftWithProgram
} from '../storage.js';
import { MUSCLE_GROUPS } from '../templates.js';
import {
  escapeHtml,
  findExerciseIdByName,
  getExerciseMuscle,
  newId,
  showConfirmModal,
  showToast
} from '../utils.js';

let dayModalContext = { mode: 'add', dayId: null };
let exerciseModalDayId = null;
let swapExerciseIdx = null;

// =========================================================================
// МОДАЛКИ: ДЕНЬ, УПРАЖНЕНИЕ, ЗАМЕНА НА ХОДУ
// =========================================================================

function openDayModal(mode = 'add', dayId = null) {
  const dialog=document.getElementById('dayModal');
  if(dialog.open) return;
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
  dialog.showModal();
}

function closeDayModal() {
  document.getElementById('dayModal').close();
}

function deleteDayById(dayId) {
  const d = getDayById(dayId);
  if (!d) return;

  showConfirmModal(
    `Удалить «${d.title}»?`,
    'День будет убран из программы. Уже сохранённые тренировки в истории останутся.',
    async () => {
      if(!await changeProgram(()=>{
      state.program = state.program.filter(item => String(item.day) !== String(dayId));
      delete state.drafts[String(dayId)];
      if (state.program.length === 0) {
        state.activeDay = null;
      } else if (String(state.activeDay) === String(dayId)) {
        state.activeDay = state.program[0].day;
      }
      })) return;
      renderActiveTab();
      showToast('День удалён', 'info');
    }
  );
}

function openExerciseModal(dayId) {
  const dialog=document.getElementById('exerciseModal');
  if(dialog.open) return;
  exerciseModalDayId = dayId;
  document.getElementById('exModalMuscle').innerHTML = MUSCLE_GROUPS
    .map(m => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
  document.getElementById('exModalName').value = '';
  document.getElementById('exModalSets').value = '3';
  dialog.showModal();
  refreshMoveSelect();
}

function closeExerciseModal() {
  document.getElementById('exerciseModal').close();
}

let swapDay = null;
function refreshSwapOptions() {
  const target = swapDay || getActiveDraft();
  const muscle = document.getElementById('swapModalMuscle').value;
  const names = movesFor(muscle, target.exercises);
  const select = document.getElementById('swapQuickSelect');
  select.replaceChildren(new Option(names.length ? 'Выбери упражнение' : 'Нет свободных вариантов', ''),
    ...names.map(n => new Option(n,n)));
  select.value = '';
  select.disabled = !names.length;
  document.getElementById('swapModalName').setCustomValidity('');
}

function openSwapModal(exIdx, day = null) {
  const dialog=document.getElementById('swapModal');
  if(dialog.open) return;
  const target = day || getActiveDraft();
  const ex = target?.exercises[exIdx];
  if (!ex) return;
  swapDay = day;
  swapExerciseIdx = exIdx;
  document.querySelector('#swapModal h3').textContent = day ? 'Замена в программе' : 'Замена в тренировке';
  document.getElementById('swapModalSubtitle').textContent = 'Вместо «' + ex.name + '». ' +
    (day ? 'Заполненные подходы останутся в текущей тренировке.' : 'Программа не изменится.');
  const muscle = document.getElementById('swapModalMuscle');
  const manual = document.getElementById('swapModalName');
  const select = document.getElementById('swapQuickSelect');
  muscle.replaceChildren(...MUSCLE_GROUPS.map(m => new Option(m,m)));
  muscle.value = getExerciseMuscle(ex);
  manual.value = '';
  muscle.onchange = refreshSwapOptions;
  manual.oninput = () => {
    manual.setCustomValidity('');
    if (manual.value.trim()) select.value = '';
  };
  select.onchange = () => {
    manual.setCustomValidity('');
    if (select.value) manual.value = '';
  };
  refreshSwapOptions();
  dialog.showModal();
  muscle.focus();
}
function closeSwapModal() {
  swapDay = null;
  swapExerciseIdx = null;
  document.getElementById('swapModal').close();
}

async function submitSwap(event) {
  event.preventDefault();
  const form=event.currentTarget;
  if(form.inert) return;
  form.inert=true;
  try { await prepareSwap(form); }
  finally { form.inert=false; }
}

async function prepareSwap(form) {
  const day = swapDay;
  const target = day || getActiveDraft();
  const index = swapExerciseIdx;
  const old = target?.exercises[index];
  const muscle = document.getElementById('swapModalMuscle').value;
  const manual = document.getElementById('swapModalName');
  const name = manual.value.trim() || document.getElementById('swapQuickSelect').value;
  if (!old || !MUSCLE_GROUPS.includes(muscle)) return;
  if (!name || target.exercises.some(ex => moveKey(ex.name) === moveKey(name))) {
    manual.setCustomValidity(name ? 'Это упражнение уже есть в этом дне.' : 'Выбери упражнение или введи название.');
    manual.reportValidity();
    return;
  }
  if (!manual.value.trim() && !movesFor(muscle, target.exercises).includes(name)) return;
  const id = findExerciseIdByName(name) || newId('ex');
  if (day) {
    const replacement = { ...old, name, id, muscle };
    const exercises = day.exercises.slice();
    exercises[index] = replacement;
    const muscles = day.muscles === formatGroups(day) ? formatGroups({exercises}) : day.muscles;
    const program = state.program.map(d=>d===day ? {...day, exercises, muscles} : d);
    const draft = structuredClone(state.drafts[day.day]);
    if(draft) linkDraftToDay(draft,day);
    const drafts = {...state.drafts};
    if (draft) {
      const items = draft.exercises.slice();
      const slot = items.findIndex(e=>e.slotId===old.id);
      if (slot !== -1) {
        const current = items[slot];
        items[slot] = exerciseHasInput(current) || current.sets.some(s=>s.isWarmup)
          ? {...current,slotId:id,swappedFrom:current.exId===id ? null : name}
          : makeDraftExercise(replacement);
        drafts[day.day] = {...draft,exercises:items};
      }
    }
    if(state.editingWorkoutId!=null) return showToast('Сначала заверши редактирование записи','info');
    if(!await changeProgram(()=>{
      state.program=program;
      state.drafts=drafts;
    })) return;
    closeSwapModal();
    renderProgramScreen();
    showToast('Программа обновлена');
    return;
  }
  const apply = async () => {
    const original = old.swappedFrom || old.name;
    const next = makeDraftExercise({id,name,muscle,defaultSets:Math.max(1,old.sets.length)});
    next.slotId = old.slotId;
    next.swappedFrom = moveKey(name) === moveKey(original) ? null : original;
    const exercises = target.exercises.slice();
    exercises[index] = next;
    const updated = {...target,exercises};
    form.inert=true;
    try {
    const ok = state.editingWorkoutId
      ? await persistSession({[STORAGE_KEYS.EDIT]:{workoutId:state.editingWorkoutId,prevDay:state.editPrevDay,draft:updated}})
      : await persistSession({[STORAGE_KEYS.DRAFT]:{...state.drafts,[state.activeDay]:updated}});
    if (!ok) return;
    target.exercises = exercises;
    closeSwapModal();
    renderWorkoutScreen();
    showToast('Замена только в этой тренировке');
    } finally {form.inert=false;}
  };
  if (exerciseHasInput({...old,swappedFrom:null}) || old.sets.some(s=>s.isWarmup))
    return showConfirmModal('Заменить упражнение?', 'Введённые подходы и заметка для «'+old.name+'» будут сброшены.', apply);
  return apply();
}

function refreshMoveSelect() {
  const muscle = document.getElementById('exModalMuscle').value;
  const names = movesFor(muscle,getDayById(exerciseModalDayId)?.exercises || []);
  document.getElementById('exPreset').replaceChildren(new Option('Своё упражнение',''),...names.map(n=>new Option(n,n)));
  document.getElementById('exModalName').value = '';
}


function initModalEvents() {
  document.getElementById('exModalMuscle').onchange = refreshMoveSelect;
  document.getElementById('exPreset').onchange = e => {
    document.getElementById('exModalName').value = e.target.value;
  };
  document.getElementById('exModalName').oninput = () => document.getElementById('exPreset').value = '';

  // Модалка Дня
  document.getElementById('dayModalCancel').addEventListener('click', closeDayModal);
  document.getElementById('dayModalForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('dayModalTitle').value.trim();
    const muscles = document.getElementById('dayModalMuscles').value.trim();
    if (!title) return;

    if(!await changeProgram(()=>{
    if (dayModalContext.mode === 'edit' && dayModalContext.dayId !== null) {
      const d = getDayById(dayModalContext.dayId);
      if (d) { d.title = title; d.muscles = muscles; }

    } else {
      const dayId = newId("d");
      state.program.push({ day: dayId, title, muscles, exercises: [] });
      state.activeDay = dayId;

    }

    })) return;
    showToast('День сохранён');
    closeDayModal();
    renderActiveTab();
  });

  // Модалка Упражнения
  document.getElementById('exModalCancel').addEventListener('click', closeExerciseModal);
  document.getElementById('exerciseModalForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('exModalName').value.trim();
    const muscle = document.getElementById('exModalMuscle').value;
    const defaultSets = Math.max(1, Math.min(20, parseInt(document.getElementById('exModalSets').value, 10) || 3));
    if (!name) return;

    const targetDay = getDayById(exerciseModalDayId);
    if (!targetDay) return;
    if (targetDay.exercises.some(ex=>moveKey(ex.name)===moveKey(name))) return showToast('Уже есть в этом дне','error');

    const id = findExerciseIdByName(name) || newId('ex');
    if(!await changeProgram(()=>{
      getDayById(targetDay.day).exercises.push({id,name,muscle,defaultSets});
      syncDraftWithProgram(targetDay.day);
    })) return;
    closeExerciseModal();
    renderActiveTab();
    showToast(`Добавлено: ${name} (${muscle})`);
  });

  document.getElementById('swapModalCancel').addEventListener('click', closeSwapModal);
  document.getElementById('swapModalForm').addEventListener('submit', submitSwap);
  document.getElementById('swapModal').oncancel=closeSwapModal;
}

export {
  deleteDayById,
  initModalEvents,
  openDayModal,
  openExerciseModal,
  openSwapModal
};
