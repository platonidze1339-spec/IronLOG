// =========================================================================
// ЭКРАН 5: ПРОГРАММА И ДАННЫЕ
// =========================================================================

function renderProgramScreen() {
  const container = document.getElementById('programEditorList');

  if (state.program.length === 0) {
    container.innerHTML = `
      <div class="bg-card rounded-2xl border border-borderSubtle p-8 text-center space-y-3">
        <div class="text-3xl">📋</div>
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

  container.innerHTML = state.program.map((d, dIdx) => `
    <div class="bg-card rounded-2xl border border-borderSubtle p-4 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <h3 class="font-extrabold text-base text-white truncate">${escapeHtml(d.title)}</h3>
            <button type="button" data-action="edit-day" data-day-id="${escapeHtml(d.day)}" title="Переименовать день"
              class="px-2 py-0.5 rounded-lg bg-[#0c0d10] hover:bg-white/10 border border-borderSubtle text-zinc-400 hover:text-white text-xs transition">✎</button>
            <button type="button" data-action="delete-day" data-day-id="${escapeHtml(d.day)}" title="Удалить день"
              class="px-2 py-0.5 rounded-lg bg-[#0c0d10] hover:bg-red-500/15 border border-borderSubtle text-zinc-400 hover:text-red-400 text-xs transition">✕</button>
          </div>
          <p class="text-xs text-zinc-400">${escapeHtml(d.muscles || 'Без описания')}</p>
        </div>
        <button type="button" data-action="open-add-exercise" data-day-id="${escapeHtml(d.day)}"
          class="px-3 py-1.5 rounded-xl bg-[#b8ff3b]/10 hover:bg-[#b8ff3b]/20 border border-[#b8ff3b]/30 text-[#b8ff3b] text-xs font-extrabold transition">
          + Упражнение
        </button>
      </div>

      <div class="space-y-2">
        ${d.exercises.length === 0 ? `
          <div class="text-xs text-zinc-500 py-2">Пока нет упражнений. Нажми «+ Упражнение», чтобы добавить.</div>
        ` : d.exercises.map((ex, eIdx) => `
          <div class="grid grid-cols-12 gap-1.5 sm:gap-2 items-center">
            <input type="text" value="${escapeHtml(ex.name)}"
              data-prog-field="name" data-day-idx="${dIdx}" data-ex-idx="${eIdx}"
              class="col-span-12 sm:col-span-5 bg-[#0c0d10] border border-borderSubtle focus:border-[#b8ff3b] rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold text-white focus:outline-none" />
            <select data-prog-field="muscle" data-day-idx="${dIdx}" data-ex-idx="${eIdx}"
              class="col-span-6 sm:col-span-4 bg-[#0c0d10] border border-borderSubtle focus:border-[#b8ff3b] rounded-xl px-2.5 py-2 text-xs font-semibold text-zinc-200 focus:outline-none">
              ${MUSCLE_GROUPS.map(m => `<option value="${escapeHtml(m)}" ${getExerciseMuscle(ex) === m ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('')}
            </select>
            <input type="number" min="1" max="20" value="${ex.defaultSets}"
              data-prog-field="defaultSets" data-day-idx="${dIdx}" data-ex-idx="${eIdx}"
              title="Подходов по умолчанию"
              class="col-span-4 sm:col-span-2 bg-[#0c0d10] border border-borderSubtle focus:border-[#b8ff3b] rounded-xl px-2 py-2 text-center text-xs sm:text-sm font-bold text-[#b8ff3b] focus:outline-none" />
            <button type="button" data-action="remove-program-exercise" data-day-idx="${dIdx}" data-ex-idx="${eIdx}" title="Удалить упражнение"
              class="col-span-2 sm:col-span-1 py-2 rounded-xl bg-[#0c0d10] hover:bg-red-500/15 border border-borderSubtle text-zinc-400 hover:text-red-400 text-xs font-bold transition">
              ✕
            </button>
            <button type="button" class="bp-swap" data-action="swap-program" data-day-idx="${dIdx}" data-ex-idx="${eIdx}">⇄ Заменить · ${escapeHtml(getExerciseMuscle(ex))}</button>
          </div>
        `).join('')}
      </div>
    </div>
  `).join('');
}
