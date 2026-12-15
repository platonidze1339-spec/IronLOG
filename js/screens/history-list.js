import { HistoryData } from '../history-data.js';
import { experimentEnabled } from './labs.js';
import { ratingLabel, workoutRating } from './recovery.js';
import { escapeHtml, formatDateRU, formatDurationShort, getExerciseMuscle, usesChecks } from '../utils.js';

// Список не создаёт скрытые подходы. Переход из календаря доступен и до прокрутки.
const HistoryList = (() => {
  const batchSize = 20;
  let observer, list, items, gains, count;
  function reset() {
    observer?.disconnect();
    observer = list = items = gains = null;
    count=0;
  }
  function show(container,filtered,improvements) {
    list=container;
    items=filtered;
    gains=improvements;
    list.replaceChildren();
    if ('IntersectionObserver' in window) {
      observer=new IntersectionObserver((entries,source)=>{
        if (source===observer && entries.some(e=>e.isIntersecting && e.target===list.lastElementChild)) append();
      },{rootMargin:'500px 0px'});
    }
    append(observer ? batchSize : items.length);
  }
  function append(end=count+batchSize) {
    if (count>=items.length) return;
    observer?.disconnect();
    const next=Math.min(items.length,end);
    list.insertAdjacentHTML('beforeend',items.slice(count,next).map(w=>card(w,gains?.get(w))).join(''));
    count=next;
    if (count<items.length) observer?.observe(list.lastElementChild);
  }
  function expand(id,toggle=false) {
    if (!items) return null;
    const index=items.findIndex(w=>w.id===id);
    if (index<0) return null;
    if (index>=count) append(index+batchSize);
    const body=list.children[index].lastElementChild;
    const open=!toggle || body.classList.contains('hidden');
    if (open && !body.childElementCount) body.innerHTML=details(items[index],gains?.get(items[index]));
    body.classList.toggle('hidden',!open);
    body.previousElementSibling.setAttribute('aria-expanded',String(open));
    if (!open) body.replaceChildren();
    return body;
  }
  function card(w,improvements) {
    const totals=HistoryData.summary(w);
    const durBadge = w.durationSec > 0
      ? `<span class="px-1.5 py-0.5 rounded-md bg-white/5 text-zinc-300 text-[10px] font-bold tabular-nums">⏱ ${formatDurationShort(w.durationSec)}</span>`
      : '';

    return `
      <div class="bg-card rounded-2xl border border-borderSubtle overflow-hidden transition">
        <button type="button" aria-expanded="false" aria-controls="hist-body-${escapeHtml(w.id)}" data-action="toggle-history" data-id="${escapeHtml(w.id)}" class="w-full p-4 text-left flex items-center justify-between gap-3 hover:bg-cardHover/50 transition">
          <div class="space-y-1 min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2 py-0.5 rounded-md bg-primary/15 text-highlight text-[11px] font-extrabold">${escapeHtml(w.dayTitle)}</span>
              <span class="text-xs font-semibold text-zinc-400">${formatDateRU(w.date)}</span>
              ${durBadge}
              ${experimentEnabled('rating') && workoutRating(w.recovery)!==null?`<span class="rating-chip">${ratingLabel(w.recovery)}</span>`:''}
              ${improvements?.size?`<span class="gain-chip">↗ Рост веса · ${improvements.size}</span>`:''}
            </div>
            <div class="text-sm font-bold text-white truncate">${escapeHtml(w.muscles || '')}</div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-sm font-black text-white tabular-nums">${totals.tonnage.toLocaleString('ru-RU')} <span class="text-xs font-medium text-zinc-400">кг</span></div>
            <div class="text-[11px] font-semibold text-zinc-400">${totals.sets} раб. подх.</div>
          </div>
        </button>
        <div id="hist-body-${escapeHtml(w.id)}" class="hidden px-4 pb-4 space-y-3 border-t border-borderSubtle/70 pt-3"></div>
      </div>`;
  }
  function details(w,improvements) {
    const onlyDone=usesChecks(w.exercises);
    const detailsHtml = w.exercises.map(ex => {
      const filledSets = ex.sets
        .map(s => {
          if (!s.weight && !s.reps) return '';
          const warmupTag = s.isWarmup ? `<span class="text-warmupText font-black mr-1">Р</span>` : '';
          const rirTag = (s.rir !== '' && s.rir !== undefined) ? `<span class="text-zinc-400 text-[10px] ml-1">RIR ${escapeHtml(s.rir)}</span>` : '';
          const borderClr = s.isWarmup ? 'border-warmup/35 bg-warmup/5' : 'border-borderSubtle bg-surfaceInput';
          const skipped = onlyDone && !s.done && !s.isWarmup;
          return `<span ${skipped ? 'title="Не отмечен, в статистику не входит"' : ''} class="${skipped ? 'opacity-40' : ''} inline-flex items-center px-2 py-1 rounded-lg border ${borderClr} text-xs font-semibold text-zinc-200 tabular-nums">${warmupTag}${escapeHtml(s.weight || 0)}×${escapeHtml(s.reps || 0)}${rirTag}</span>`;
        })
        .filter(Boolean).join(' ');
      if (!filledSets && !ex.note) return '';
      return `
        <div class="pt-2.5 border-t border-borderSubtle/60 first:border-t-0 first:pt-0">
          <div class="flex flex-wrap items-center gap-2 mb-1.5">
            <span class="text-xs font-bold text-white">${escapeHtml(ex.name)}</span>
            <span class="px-1.5 py-0.5 rounded bg-white/5 text-[10px] font-semibold text-zinc-400">${escapeHtml(getExerciseMuscle(ex))}</span>
            ${improvements?.has(ex)?`<span class="gain-chip">${improvements.get(ex)}</span>`:''}
            ${ex.swappedFrom ? `<span class="text-[10px] text-warmupText">вместо ${escapeHtml(ex.swappedFrom)}</span>` : ''}
          </div>
          <div class="flex flex-wrap gap-1.5">${filledSets || '<span class="text-xs text-zinc-500">Нет данных</span>'}</div>
          ${ex.note ? `<div class="mt-1.5 text-[11px] text-zinc-400 italic">«${escapeHtml(ex.note)}»</div>` : ''}
        </div>
      `;
    }).join('');

    return `<div class="space-y-2.5">${detailsHtml}</div>
          <div class="flex items-center justify-end gap-2 pt-3 border-t border-borderSubtle/70">
            <button type="button" data-action="edit-history" data-id="${escapeHtml(w.id)}" class="px-3.5 py-1.5 rounded-xl bg-surfaceInput hover:bg-white/10 border border-borderSubtle text-xs font-bold text-zinc-200 transition">Редактировать</button>
            <button type="button" data-action="delete-history" data-id="${escapeHtml(w.id)}" class="px-3.5 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-xs font-bold text-red-400 transition">Удалить</button>
          </div>`;
  }
  return Object.freeze({show,expand,reset});
})();

export { HistoryList };
