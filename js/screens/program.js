import { renderActiveTab, switchTab } from '../navigation.js';
import { formatGroups, moveKey, setCounter, showSetCount } from './builder.js';
import { deleteDayById, openDayModal, openExerciseModal, openSwapModal } from './modals.js';
import { openProfileDrawer } from './profile.js';
import { state } from '../state.js';
import { storeEvents } from '../store-events.js';
import { changeProgram, syncDraftWithProgram } from '../storage.js';
import { MUSCLE_GROUPS, PROGRAM_TEMPLATES } from '../templates.js';
import { escapeHtml, getExerciseMuscle, showConfirmModal, showToast } from '../utils.js';

// =========================================================================
// ЭКРАН 5: ПРОГРАММА И ДАННЫЕ
// =========================================================================

const editingDays = new Set();

function renderProgramScreen() {
  const locked=state.editingWorkoutId!=null;
  document.querySelector('#tab-program .program-tools').inert=locked;
  document.getElementById('programEditorList').inert=locked;
  document.getElementById('programLock').hidden=!locked;
  const edit = document.getElementById('programEditBtn');
  const any = state.program.some(d => editingDays.has(String(d.day)));
  edit.disabled = !state.program.length;
  edit.textContent = any ? 'Готово' : 'Редактировать';
  edit.setAttribute('aria-pressed', String(any));
  const container = document.getElementById('programEditorList');

  if (state.program.length === 0) {
    container.innerHTML = `
      <div class="bg-card rounded-2xl border border-borderSubtle p-8 text-center space-y-3">
        <div class="plan-symbol text-3xl" aria-hidden="true">📋</div>
        <div class="text-sm font-bold text-white">Программа пока не задана</div>
        <div class="text-xs text-zinc-400">Составь свой план или выбери один из ${PROGRAM_TEMPLATES.length} готовых шаблонов.</div>
        <div class="flex flex-wrap justify-center gap-2 pt-1">
          <button type="button" data-action="prog-empty-add-day" class="px-4 py-2 rounded-xl bg-primary text-black text-xs font-extrabold">Составить свою программу</button>
          <button type="button" data-action="prog-empty-templates" class="px-4 py-2 rounded-xl bg-surfaceInput border border-borderSubtle text-white text-xs font-bold">Готовые программы</button>
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = state.program.map((d,di) => {
    const editing = editingDays.has(String(d.day));
    const key = `data-day-id="${escapeHtml(d.day)}"`;
    const h = escapeHtml;
    return `<article class="program-day">
      <header><h3>${h(d.title)}</h3>
        <p>${h(d.muscles || formatGroups(d))}</p>
      </header>
      <div class="day-tools">
        <button data-action="toggle-edit" ${key} aria-pressed="${editing}">${editing?'Готово':'Редактировать'}</button>
        <button data-action="open-add-exercise" ${key}>+ Упражнение</button>
      </div>
      ${editing ? `<div class="day-options"><button data-action="edit-day" ${key}>Изменить день</button>
        <button data-action="delete-day" ${key}>Удалить день</button></div>` : ''}
      ${!d.exercises.length ? '<p>Здесь пока нет упражнений.</p>' : ''}
      ${d.exercises.map((ex,i)=>{
        const attr = `data-day-idx="${di}" data-ex-idx="${i}"`;
        const muscle = getExerciseMuscle(ex);
        const swap = `<button class="day-swap" data-action="swap-program" ${attr}>⇄ Заменить</button>`;
        return editing ? `<div class="day-item">
          <div class="ex-heading">
            <input aria-label="Название упражнения" data-prog-field="name" ${attr} value="${h(ex.name)}">
            <button type="button" data-action="remove-program-exercise" ${attr} aria-label="Удалить ${h(ex.name)}">×</button>
          </div>
          <div class="ex-controls">${setCounter(ex,i,di)}${swap}</div>
          <select aria-label="Целевая мышца" data-prog-field="muscle" ${attr}>
            ${MUSCLE_GROUPS.map(m=>`<option ${muscle===m?'selected':''}>${h(m)}</option>`).join('')}
          </select>
        </div>` : `<div class="day-item"><strong><span>${i+1}.</span> ${h(ex.name)}</strong>
          <div class="ex-controls"><p><span class="muscle-tag" data-muscle="${h(muscle)}">${h(muscle)}</span> · Подходы <b>${h(ex.defaultSets)}</b></p>${swap}</div></div>`;
      }).join('')}
    </article>`;
  }).join('');
}


function initProgramEvents() {
  storeEvents.addEventListener('program-rollback',renderProgramScreen);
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
      async () => {
        if(!await changeProgram(()=>{
          state.program=[];state.activeDay=null;state.drafts={};
        })) return;
        renderActiveTab();
        showToast('Программа очищена', 'info');
      }
    );
  });

  const progEditor = document.getElementById('programEditorList');
  progEditor.addEventListener('click', async (e) => {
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
      if(!await changeProgram(()=>{
        state.program[dIdx].exercises.splice(eIdx,1);
        syncDraftWithProgram(state.program[dIdx].day);
      })) return;
      renderProgramScreen();
      showToast('Упражнение удалено', 'info');
    }
  });

  progEditor.addEventListener('change', async (e) => {
    const el = e.target;
    const field = el.dataset.progField;
    if (!field) return;
    const dIdx = parseInt(el.dataset.dayIdx, 10);
    const eIdx = parseInt(el.dataset.exIdx, 10);
    if (!state.program[dIdx] || !state.program[dIdx].exercises[eIdx]) return;

    if(field==='name'){
      const target=state.program[dIdx].exercises[eIdx],name=el.value.trim();
      if(!name||state.program.some(d=>d.exercises.some(item=>item!==target &&
        (d===state.program[dIdx]||item.id!==target.id)&&moveKey(item.name)===moveKey(name)))){
        el.value=target.name;
        return showToast('Выбери уникальное название упражнения','error');
      }
    }
    if(!await changeProgram(()=>{
    if (field === 'defaultSets') {
      const n = Math.max(1, Math.min(20, parseInt(el.value, 10) || 1));
      state.program[dIdx].exercises[eIdx].defaultSets = n;
      showSetCount(el,n);
    } else if (field === 'muscle') {
      state.program[dIdx].exercises[eIdx].muscle = el.value;
    } else if (field === 'name') {
      const target = state.program[dIdx].exercises[eIdx];
      const name = el.value.trim() || 'Упражнение';
      // Одно и то же упражнение в других днях переименовывается вместе с ним
      state.program.forEach(d => d.exercises.forEach(item => {
        if (item.id === target.id) item.name = name;
      }));
    }
    state.program.forEach(d => syncDraftWithProgram(d.day));
    })) return;
    if (field === 'name') {
      progEditor.querySelectorAll('[data-prog-field="name"]').forEach(input => {
        input.value = state.program[input.dataset.dayIdx].exercises[input.dataset.exIdx].name;
      });
    }
    showToast('Программа обновлена');
  });
}

export { editingDays, initProgramEvents, renderProgramScreen };
