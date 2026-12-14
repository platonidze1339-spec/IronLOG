// =========================================================================
// ЭКРАН 5: ПРОГРАММА И ДАННЫЕ
// =========================================================================

const editingDays = new Set();

function renderProgramScreen() {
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
          <button type="button" data-action="prog-empty-add-day" class="px-4 py-2 rounded-xl bg-[#b8ff3b] text-black text-xs font-extrabold">Составить свою программу</button>
          <button type="button" data-action="prog-empty-templates" class="px-4 py-2 rounded-xl bg-[#0c0d10] border border-borderSubtle text-white text-xs font-bold">Готовые программы</button>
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
