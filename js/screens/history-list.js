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
  function summary(w, totals, improvements, compact = false) {
    const rating = state.settings.ratingEnabled && workoutRating(w.recovery) !== null ? ratingLabel(w.recovery) : '';
    const badges = (rating ? `<span class="rating-chip">${rating}</span>` : '') +
      (improvements?.size ? `<span class="gain-chip">↗ Рост веса · ${improvements.size}</span>` : '');
    return `<span class="history-copy">
      <strong>${escapeHtml((w.dayKind==='light'?'Разгрузка · ':'')+(w.dayTitle || 'Тренировка'))}</strong>
      ${w.muscles && !compact ? `<span class="history-muscles">${escapeHtml(w.muscles)}</span>` : ''}
      <span class="history-meta">
        <span>${iosSymbol('layers')}${planQuantity(totals.sets, ['подход','подхода','подходов'])}</span>
        ${w.durationSec > 0 ? `<span>${iosSymbol('clock')}${formatDurationShort(w.durationSec)}</span>` : ''}
      </span>
      ${badges ? `<span class="history-badges">${badges}</span>` : ''}
    </span>
    <span class="history-load">${totals.tonnage.toLocaleString('ru-RU')} <small>кг</small></span>
    ${iosSymbol(compact ? 'next' : 'down')}`;
  }
  const shortMonth = new Intl.DateTimeFormat('ru-RU', {month:'short'});
  function card(w,improvements) {
    const date = parseISODateLocal(w.date);
    const month = shortMonth.format(date).replace(/\.$/, '');
    const year = date.getFullYear();
    const id = escapeHtml(w.id);
    return `
      <div class="hist-card">
        <button type="button" aria-expanded="false" aria-controls="hist-body-${id}" data-action="toggle-history" data-id="${id}" class="hist-toggle">
          <time datetime="${escapeHtml(w.date)}" aria-label="${formatDateRU(w.date)}">
            <b>${date.getDate()}</b>${month}${year !== new Date().getFullYear() ? `<small>${year}</small>` : ''}
          </time>
          ${summary(w,HistoryData.summary(w),improvements)}
        </button>
        <div id="hist-body-${id}" class="hist-body hidden space-y-3"></div>
      </div>`;
  }
  function details(w,improvements) {
    const onlyDone=usesChecks(w.exercises);
    const detailsHtml = w.exercises.map(ex => {
      const muscleName = getExerciseMuscle(ex);
      const filledSets = ex.sets
        .map(s => {
          if (!s.weight && !s.reps) return '';
          const warmupTag = s.isWarmup ? `<span class="text-warmupText font-black mr-1">Р</span>` : '';
          const rirTag = (s.rir !== '' && s.rir !== undefined) ? `<span class="hist-rir text-zinc-400 text-[10px] ml-1">RIR ${escapeHtml(s.rir)}</span>` : '';
          const borderClr = s.isWarmup ? 'hist-set-warmup border-warmup/35 bg-warmup/5' : 'border-borderSubtle bg-surfaceInput';
          const skipped = onlyDone && !s.done && !s.isWarmup;
          return `<span ${skipped ? 'title="Не отмечен, в статистику не входит"' : ''} class="${skipped ? 'opacity-40' : ''} hist-set inline-flex items-center px-2 py-1 rounded-lg border ${borderClr} text-xs font-semibold text-zinc-200 tabular-nums">${warmupTag}${s.weight ? escapeHtml(s.weight)+' × '+escapeHtml(s.reps || 0) : escapeHtml(s.reps || 0)+' повт.'}${rirTag}</span>`;
        })
        .filter(Boolean).join(' ');
      if (!filledSets && !ex.note) return '';
      return `
        <div data-muscle="${escapeHtml(muscleName)}" class="hist-ex pt-2.5 border-t border-borderSubtle/60 first:border-t-0 first:pt-0">
          <div class="hist-ex-heading">
            <strong>${escapeHtml(ex.name)}</strong>
            <span class="hist-muscle px-1.5 py-0.5 rounded bg-white/5 text-[10px] font-semibold text-zinc-400">${escapeHtml(muscleName)}</span>
            ${improvements?.has(ex)?`<span class="gain-chip">${improvements.get(ex)}</span>`:''}
            ${ex.swappedFrom ? `<span class="text-[10px] text-warmupText">вместо ${escapeHtml(ex.swappedFrom)}</span>` : ''}
          </div>
          <div class="flex flex-wrap gap-1.5">${filledSets || '<span class="text-xs text-zinc-500">Нет данных</span>'}</div>
          ${ex.note ? `<div class="hist-note">«${escapeHtml(ex.note)}»</div>` : ''}
        </div>
      `;
    }).join('');

    return `<div class="space-y-2.5">${detailsHtml}</div>
          <div class="hist-actions flex items-center justify-end gap-2 pt-3 border-t border-borderSubtle/70">
            <button type="button" data-action="edit-history" data-id="${escapeHtml(w.id)}" class="px-3.5 py-1.5 rounded-xl bg-surfaceInput hover:bg-white/10 border border-borderSubtle text-xs font-bold text-zinc-200 transition">Редактировать</button>
            <button type="button" data-action="delete-history" data-id="${escapeHtml(w.id)}" class="px-3.5 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-xs font-bold text-red-400 transition">Удалить</button>
          </div>`;
  }
  return Object.freeze({show,expand,reset,summary});
})();
