import { switchTab } from '../navigation.js';
import { initBuilder } from './builder.js';
import { closeProfileDrawer } from './profile.js';
import { renderEmptySetupTabs } from './workout.js';
import { state } from '../state.js';
import { changeProgram } from '../storage.js';
import { PROGRAM_TEMPLATES } from '../templates.js';
import { escapeHtml, findExerciseIdByName, newId, showConfirmModal, showToast } from '../utils.js';

// =========================================================================
// КАТАЛОГ ГОТОВЫХ ПРОГРАММ (ОБЩИЕ + ОТДЕЛЬНЫЙ БЛОК «ДЛЯ ЖЕНЩИН» ВНИЗУ)
// =========================================================================

function buildSingleTemplateCardHtml(tpl, prefix) {
  const isWomen = tpl.category === 'women';
  const badgeClass = isWomen
    ? 'bg-pink-500/15 text-pink-300 border border-pink-500/30'
    : 'bg-primary/15 text-highlight';
  const dayTitleClass = isWomen ? 'text-pink-300' : 'text-highlight';
  const totalEx = tpl.days.reduce((sum, d) => sum + d.exercises.length, 0);

  const daysPreviewHtml = tpl.days.map(d => `
    <div class="pt-2 border-t border-borderSubtle/60 first:border-t-0 first:pt-0">
      <div class="flex items-center justify-between gap-2 mb-1">
        <span class="text-xs font-extrabold ${dayTitleClass}">${escapeHtml(d.title)}</span>
        <span class="text-[10px] text-zinc-400 truncate">${escapeHtml(d.muscles)}</span>
      </div>
      <div class="space-y-0.5">
        ${d.exercises.map(ex => `
          <div class="flex items-center justify-between gap-2 text-[11px]">
            <span class="text-zinc-200 truncate">${escapeHtml(ex.name)}</span>
            <span class="text-zinc-400 shrink-0 tabular-nums">${ex.defaultSets} подх. • ${escapeHtml(ex.muscle)}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `).join('');

  return `
    <div class="bg-surfaceInput rounded-2xl border ${isWomen ? 'border-pink-500/25' : 'border-borderSubtle'} overflow-hidden">
      <div class="p-3.5 space-y-2">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <h4 class="text-sm font-extrabold text-white">${escapeHtml(tpl.name)}</h4>
              <span class="px-2 py-0.5 rounded-md ${badgeClass} text-[10px] font-extrabold">${escapeHtml(tpl.badge)}</span>
            </div>
            <p class="text-[11px] text-zinc-400 mt-1 leading-relaxed">${escapeHtml(tpl.description)}</p>
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 pt-1">
          <button type="button" data-action="toggle-tpl-preview" data-target="${prefix}-preview-${tpl.id}"
            class="px-3 py-1.5 rounded-xl bg-card hover:bg-cardHover border border-borderSubtle text-[11px] font-bold text-zinc-300 hover:text-white transition">
            Состав (${totalEx} упр.) ▾
          </button>
          <button type="button" data-action="apply-template" data-tpl-id="${tpl.id}"
            class="px-3.5 py-1.5 rounded-xl bg-primary hover:bg-primaryHover active:scale-95 text-black text-xs font-extrabold transition">
            Выбрать
          </button>
        </div>
      </div>

      <div id="${prefix}-preview-${tpl.id}" class="hidden px-3.5 pb-3.5 pt-2.5 border-t border-borderSubtle/70 bg-card/40 space-y-2.5">
        ${daysPreviewHtml}
      </div>
    </div>
  `;
}

function buildTemplatesCardsHtml(prefix) {
  const generalTemplates = PROGRAM_TEMPLATES.filter(t => t.category !== 'women');
  const womenTemplates = PROGRAM_TEMPLATES.filter(t => t.category === 'women');

  const generalHtml = generalTemplates.map(tpl => buildSingleTemplateCardHtml(tpl, prefix)).join('');
  const womenHtml = womenTemplates.length > 0 ? `
    <div class="pt-3 mt-2 border-t border-borderSubtle/80 space-y-3">
      <div class="flex items-center justify-between px-0.5">
        <span class="text-xs font-extrabold uppercase tracking-wider text-pink-300">Для женщин</span>
        <span class="text-[11px] text-zinc-500 font-semibold">${womenTemplates.length} программ</span>
      </div>
      ${womenTemplates.map(tpl => buildSingleTemplateCardHtml(tpl, prefix)).join('')}
    </div>
  ` : '';

  return generalHtml + womenHtml;
}

function applyProgramTemplate(templateId) {
  const tpl = PROGRAM_TEMPLATES.find(t => t.id === templateId);
  if (!tpl) return;

  if(state.editingWorkoutId!=null) return showToast('Сначала заверши редактирование тренировки','info');
  const doApply = async () => {
    if(!await changeProgram(()=>{
    const previous=state.program;
    state.program = JSON.parse(JSON.stringify(tpl.days));
    const stamp = newId('d');
    state.program.forEach((d, i) => { d.day = `${stamp}_${i}`; });
    for(const d of state.program) for(const ex of d.exercises)
      if(!ex.id) ex.id=findExerciseIdByName(ex.name,state.program,[]) ||
        findExerciseIdByName(ex.name,previous,state.history) || newId('ex');
    state.activeDay = state.program[0] ? state.program[0].day : null;
    state.drafts = {};
    })) return;
    closeProfileDrawer();
    switchTab('workout');
    showToast(`Программа «${tpl.name}» установлена! 🔥`);
  };

  if (state.program.length > 0) {
    showConfirmModal(
      `Установить «${tpl.name}»?`,
      'Текущий список дней и упражнений будет заменён выбранным шаблоном. Незаконченные тренировки будут сброшены. Сохранённая история останется на месте.',
      doApply
    );
  } else {
    doApply();
  }
}


function initTemplateEvents() {
  document.querySelectorAll('.empty-setup-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      state.emptySetupTab = btn.dataset.emptyTab;
      renderEmptySetupTabs();
    });
  });

  initBuilder();
  // Делегация кликов по карточкам шаблонов
  ['emptyTemplatesList', 'profileTemplatesList'].forEach(containerId => {
    document.getElementById(containerId).addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'toggle-tpl-preview') {
        const target = document.getElementById(btn.dataset.target);
        if (target) target.classList.toggle('hidden');
      } else if (btn.dataset.action === 'apply-template') {
        applyProgramTemplate(btn.dataset.tplId);
      }
    });
  });
}

export { buildTemplatesCardsHtml, initTemplateEvents };
