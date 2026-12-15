// История тренировок и календарь по месяцам
let histFilterCtrl = null;
function renderHistoryScreen() {
  renderCalendar();

  const filterBar = document.getElementById('historyFilterBar');
  if (state.historyFilter !== 'all' && !state.program.some(d => String(d.day) === String(state.historyFilter))) {
    state.historyFilter = 'all';
  }

  filterBar.hidden = !state.program.length || !state.history.length;
  const filters = [
    { id: 'all', label: 'Все' },
    ...state.program.map(d => ({ id: String(d.day), label: d.title }))
  ];
  const filterSig = filters.map(f => `${f.id}:${f.label}`).join('\u001f');
  if (filterBar.dataset.filterSig === filterSig && histFilterCtrl) {
    filterBar.querySelectorAll('button[data-filter]').forEach(btn => {
      const active = String(btn.dataset.filter) === String(state.historyFilter);
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('font-extrabold', active);
      btn.classList.toggle('bg-primary', active);
      btn.classList.toggle('text-black', active);
      btn.classList.toggle('border-primary', active);
      btn.classList.toggle('font-bold', !active);
      btn.classList.toggle('bg-card', !active);
      btn.classList.toggle('text-zinc-400', !active);
      btn.classList.toggle('border-borderSubtle', !active);
    });
    histFilterCtrl.moveToActive(true);
  } else {
    histFilterCtrl?.destroy();
    histFilterCtrl = null;
    filterBar.dataset.filterSig = filterSig;
    filterBar.innerHTML = filters.map(f => {
      const active = String(state.historyFilter) === f.id;
      return `
        <button type="button" data-filter="${escapeHtml(f.id)}" aria-pressed="${active}"
          class="history-filter-btn px-3 py-1.5 rounded-xl text-xs border transition shrink-0 ${
            active
              ? 'font-extrabold bg-primary text-black border-primary'
              : 'font-bold bg-card text-zinc-400 border-borderSubtle hover:text-white'
          }">
          ${escapeHtml(f.label)}
        </button>
      `;
    }).join('');
    const activeBtn = filterBar.querySelector('[aria-pressed=true]');
    if(activeBtn && filterBar.scrollWidth > filterBar.clientWidth + 2){
      filterBar.scrollLeft = Math.max(0, activeBtn.offsetLeft - (filterBar.clientWidth - activeBtn.clientWidth) / 2);
    }
    histFilterCtrl = initSegmentSlider(filterBar, btn => {
      state.historyFilter = btn.dataset.filter;
      renderHistoryScreen();
    });
  }

  const index = HistoryData.index(state.history);
  const filtered = state.historyFilter==='all' ? index.newest :
    index.newest.filter(w=>String(w.day)===String(state.historyFilter));
  HistoryList.reset();
  const container = document.getElementById('historyList');
  document.getElementById('historyCount').textContent = filtered.length;
  if (!filtered.length) {
    const filteredOut = state.history.length > 0;
    container.innerHTML = `
      <div class="history-empty">
        ${iosSymbol('calendar')}
        <h3>${filteredOut ? 'За этот день пока нет записей' : 'Пока нет тренировок'}</h3>
        <p>${filteredOut ? 'Попробуй выбрать другой день программы.' : 'Сохрани первую тренировку, чтобы увидеть здесь упражнения и подходы.'}</p>
        <button type="button">${filteredOut ? 'Все тренировки' : 'К тренировке'}</button>
      </div>`;
    container.querySelector('button').onclick = () => {
      if (!filteredOut) return switchTab('workout');
      state.historyFilter = 'all';
      renderHistoryScreen();
      filterBar.querySelector('[aria-pressed=true]').focus({preventScroll:true});
    };
    return;
  }

  HistoryList.show(container,filtered,state.settings.gainsEnabled ? index.gains : null);
}

let calendarDate = null;
function monthData(iso) {
  const d=parseISODateLocal(iso), y=d.getFullYear(), m=d.getMonth();
  const first=new Date(y,m,1), length=new Date(y,m+1,0).getDate();
  const prefix=formatISODate(first).slice(0,7);
  const days=new Map();
  let count=0, sets=0, kg=0, seconds=0;
  for (const w of HistoryData.index(state.history).month(prefix)) {
    const totals=HistoryData.summary(w);
    const day=days.get(w.date)||{sessions:[],sets:0};
    day.sessions.push({w,totals});
    day.sets+=totals.sets;
    days.set(w.date,day);
    count++; sets+=totals.sets; kg+=totals.tonnage; seconds+=Number(w.durationSec)||0;
  }
  return {first,length,prefix,days,count,sets,kg,seconds};
}
function lastCalendarMonth(){
  const today=getTodayISO();
  const newest=HistoryData.index(state.history).newest[0]?.date;
  return (newest>today?newest:today).slice(0,7);
}
function moveMonth(delta) {
  const d=parseISODateLocal(calendarDate||getTodayISO());
  const target=formatISODate(new Date(d.getFullYear(),d.getMonth()+delta,1));
  if (delta>0 && target.slice(0,7)>lastCalendarMonth()) return;
  const dates=[...monthData(target).days.keys()].sort();
  calendarDate=dates.pop() || (target.slice(0,7)===getTodayISO().slice(0,7)?getTodayISO():target);
  renderCalendar();
}
let calSliderCtrl = null;
function initCalendarSlider(grid){
  if(!grid) return { moveToSelected(){}, snap(){}, destroy(){}, consumeSuppress(){ return false; } };
  const buttons = Array.from(grid.querySelectorAll('button[data-iso]:not(:disabled)'));
  if(!buttons.length){
    return { moveToSelected(){}, snap(){}, destroy(){}, consumeSuppress(){ return false; } };
  }
  grid.classList.add('has-slider');
  const abort = new AbortController();
  const { signal } = abort;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
  const bounds = btn => ({
    l: btn.offsetLeft, r: btn.offsetLeft + btn.offsetWidth,
    t: btn.offsetTop, b: btn.offsetTop + btn.offsetHeight
  });
  const l = { x:0, v:0 }, r = { x:0, v:0 }, t = { x:0, v:0 }, b = { x:0, v:0 };
  let targetL = 0, targetR = 0, targetT = 0, targetB = 0;
  let frame = 0, last = 0, dragging = false, gesture = null, suppressClick = false, sized = false;

  function paint(){
    const w = Math.max(0, r.x - l.x), h = Math.max(0, b.x - t.x);
    const baseW = Math.max(24, targetR - targetL), baseH = Math.max(24, targetB - targetT);
    const exX = clamp((w - baseW) / baseW, -.08, .35);
    const exY = clamp((h - baseH) / baseH, -.08, .35);
    const sx = 1 - clamp(exY * .22, -.05, .18);
    const sy = 1 - clamp(exX * .22, -.05, .18);
    grid.style.setProperty('--cal-x', l.x.toFixed(2) + 'px');
    grid.style.setProperty('--cal-y', t.x.toFixed(2) + 'px');
    grid.style.setProperty('--cal-w', w.toFixed(2) + 'px');
    grid.style.setProperty('--cal-h', h.toFixed(2) + 'px');
    grid.style.setProperty('--cal-sx', sx.toFixed(4));
    grid.style.setProperty('--cal-sy', sy.toFixed(4));
  }
  function snap(){
    cancelAnimationFrame(frame);
    frame = last = 0;
    const active = grid.querySelector('button[aria-pressed=true]:not(:disabled)') || grid.querySelector('button[aria-pressed=true]') || buttons[0];
    const box = bounds(active);
    l.x = targetL = box.l; r.x = targetR = box.r;
    t.x = targetT = box.t; b.x = targetB = box.b;
    l.v = r.v = t.v = b.v = 0;
    sized = grid.clientWidth > 0 && active.offsetWidth > 0;
    paint();
  }
  function step(now){
    frame = 0;
    if(reduced.matches || !grid.clientWidth) return snap();
    const dt = last ? Math.min((now - last) / 1000, .033) : 1 / 60;
    last = now;
    const forwardX = (targetL + targetR) >= (l.x + r.x);
    const forwardY = (targetT + targetB) >= (t.x + b.x);
    function advance(edge, dest, leading){
      const rate = dragging ? (leading ? 57 : 36) : (leading ? 26 : 20);
      const damping = dragging ? .92 : .74;
      const n = Math.max(1, Math.ceil(dt * 240));
      for(let i = 0; i < n; i++){
        edge.v += ((dest - edge.x) * rate * rate - 2 * damping * rate * edge.v) * dt / n;
        edge.x += edge.v * dt / n;
      }
    }
    advance(l, targetL, !forwardX);
    advance(r, targetR, forwardX);
    advance(t, targetT, !forwardY);
    advance(b, targetB, forwardY);
    if(
      Math.abs(l.x - targetL) < .4 && Math.abs(r.x - targetR) < .4 &&
      Math.abs(t.x - targetT) < .4 && Math.abs(b.x - targetB) < .4 &&
      Math.abs(l.v) < 4 && Math.abs(r.v) < 4 && Math.abs(t.v) < 4 && Math.abs(b.v) < 4
    ) return snap();
    paint();
    frame = requestAnimationFrame(step);
  }
  function moveToBounds(nl, nr, nt, nb, held = false){
    targetL = nl; targetR = nr; targetT = nt; targetB = nb;
    dragging = held;
    if(reduced.matches || !grid.clientWidth) return snap();
    if(!frame) frame = requestAnimationFrame(step);
  }
  function moveToSelected(animate = true){
    const active = grid.querySelector('button[aria-pressed=true]:not(:disabled)') || buttons[0];
    const box = bounds(active);
    if(animate && sized) moveToBounds(box.l, box.r, box.t, box.b, false);
    else snap();
  }
  function track(event){
    const g = gesture;
    if(Math.hypot(event.clientX - g.startX, event.clientY - g.startY) < 5 && !g.dragging) return;
    if(!g.dragging){
      g.dragging = true;
      grid.classList.add('dragging');
    }
    const rect = grid.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    let best = g.best, bestDist = Infinity;
    for(const btn of buttons){
      const cx = btn.offsetLeft + btn.offsetWidth / 2;
      const cy = btn.offsetTop + btn.offsetHeight / 2;
      const d = Math.hypot(cx - px, cy - py);
      if(d < bestDist){ bestDist = d; best = btn; }
    }
    g.best = best;
    buttons.forEach(btn => btn.classList.toggle('preview', btn === best));
    const rowBtns = buttons.filter(btn => Math.abs(btn.offsetTop - best.offsetTop) < 6);
    const rowMinL = rowBtns.length ? rowBtns[0].offsetLeft : best.offsetLeft;
    const rowMaxR = rowBtns.length ? rowBtns[rowBtns.length - 1].offsetLeft + rowBtns[rowBtns.length - 1].offsetWidth : best.offsetLeft + best.offsetWidth;
    const w = best.offsetWidth, h = best.offsetHeight;
    const clampedL = clamp(px - w / 2, rowMinL, Math.max(rowMinL, rowMaxR - w));
    const blendedT = best.offsetTop + clamp(py - (best.offsetTop + h / 2), -8, 8) * .28;
    moveToBounds(clampedL, clampedL + w, blendedT, blendedT + h, true);
  }
  function end(commit){
    const g = gesture;
    if(!g) return;
    gesture = null;
    if(g.dragging){
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 0);
      grid.classList.remove('dragging');
      buttons.forEach(btn => btn.classList.remove('preview'));
      if(commit && g.best?.dataset.iso && g.best.dataset.iso !== calendarDate){
        calendarDate = g.best.dataset.iso;
        renderCalendar();
      } else {
        moveToSelected(true);
      }
    }
    if(g.button.hasPointerCapture(g.id)) g.button.releasePointerCapture(g.id);
  }
  grid.addEventListener('pointerdown', event => {
    if(gesture || !event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    const button = event.target.closest('button[data-iso]:not(:disabled)');
    if(!button) return;
    gesture = {
      id: event.pointerId, button, best: button,
      startX: event.clientX, startY: event.clientY, dragging: false
    };
    button.setPointerCapture(event.pointerId);
  }, { signal });
  grid.addEventListener('pointermove', e => { if(gesture?.id === e.pointerId) track(e); }, { signal });
  grid.addEventListener('pointerup', e => {
    if(gesture?.id !== e.pointerId) return;
    track(e);
    end(true);
  }, { signal });
  for(const type of ['pointercancel', 'lostpointercapture']){
    grid.addEventListener(type, e => { if(gesture?.id === e.pointerId) end(false); }, { signal });
  }
  window.addEventListener('blur', () => end(false), { signal });
  window.addEventListener('resize', () => { end(false); snap(); }, { signal });
  const ro = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(() => { if(!frame && !gesture && grid.clientWidth) snap(); })
    : null;
  ro?.observe(grid);
  snap();
  return {
    moveToSelected, snap,
    destroy(){ abort.abort(); ro?.disconnect(); cancelAnimationFrame(frame); },
    consumeSuppress(){ if(!suppressClick) return false; suppressClick = false; return true; }
  };
}
let restSliderCtrl = null;
function initRestSlider(bar){
  const noop = { sync(){}, snap(){}, destroy(){}, consumeSuppress(){ return false; } };
  if(!bar) return noop;
  const buttons = Array.from(bar.querySelectorAll('button[data-reason]'));
  if(buttons.length < 2) return noop;
  bar.classList.add('has-slider');
  const DARK_STOPS = [[117, 195, 255], [255, 190, 103], [252, 136, 157]];
  const LIGHT_STOPS = [[26, 99, 154], [148, 76, 5], [167, 43, 69]];
  const abort = new AbortController();
  const { signal } = abort;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
  const bounds = btn => ({ l: btn.offsetLeft, r: btn.offsetLeft + btn.offsetWidth });
  const mixStops = (stops, t) => {
    const max = stops.length - 1, u = clamp(t, 0, max), i = Math.min(max - 1, Math.floor(u)), f = u - i, a = stops[i], b = stops[i + 1];
    return [0, 1, 2].map(k => Math.round(a[k] + (b[k] - a[k]) * f)).join(',');
  };
  const left = { x:0, v:0 }, right = { x:0, v:0 };
  let targetL = 0, targetR = 0, frame = 0, last = 0, dragging = false, gesture = null, suppressClick = false, sized = false;

  function paint(){
    const w = Math.max(0, right.x - left.x);
    const baseW = Math.max(24, targetR - targetL);
    const extra = clamp((w - baseW) / baseW, -.08, .35);
    const sy = 1 - clamp(extra * .34, -.06, .28);
    bar.style.setProperty('--rest-x', left.x.toFixed(2) + 'px');
    bar.style.setProperty('--rest-w', w.toFixed(2) + 'px');
    bar.style.setProperty('--rest-sy', sy.toFixed(4));
    const c0 = buttons[0].offsetLeft + buttons[0].offsetWidth / 2;
    const cLast = buttons[buttons.length - 1].offsetLeft + buttons[buttons.length - 1].offsetWidth / 2;
    const span = Math.max(1, cLast - c0);
    const thumbCenter = (left.x + right.x) / 2;
    const t = ((thumbCenter - c0) / span) * (buttons.length - 1);
    bar.style.setProperty('--rest-rgb', mixStops(DARK_STOPS, t));
    bar.style.setProperty('--rest-rgb-light', mixStops(LIGHT_STOPS, t));
    const strength = Math.min(1, Math.abs(left.v + right.v) / 900 + Math.abs(extra));
    buttons.forEach(btn => {
      const distance = (btn.offsetLeft + btn.offsetWidth / 2 - thumbCenter) / baseW;
      const push = Math.sign(distance) * Math.max(0, 1 - Math.abs(Math.abs(distance) - .68)) * strength;
      btn.style.setProperty('--nudge', (push * 2.2).toFixed(2) + 'px');
    });
  }
  function snap(targetBtn){
    cancelAnimationFrame(frame);
    frame = last = 0;
    const active = targetBtn || bar.querySelector('button[aria-pressed=true]') || buttons[0];
    const b = bounds(active);
    left.x = targetL = b.l;
    right.x = targetR = b.r;
    left.v = right.v = 0;
    sized = bar.clientWidth > 0 && active.offsetWidth > 0;
    paint();
    buttons.forEach(btn => btn.style.setProperty('--nudge', '0px'));
  }
  function step(now){
    frame = 0;
    if(reduced.matches || !bar.clientWidth) return snap();
    const dt = last ? Math.min((now - last) / 1000, .033) : 1 / 60;
    last = now;
    const forward = (targetL + targetR) >= (left.x + right.x);
    function advance(edge, dest, leading){
      const rate = dragging ? (leading ? 57 : 36) : (leading ? 26 : 20);
      const damping = dragging ? .92 : .74;
      const n = Math.max(1, Math.ceil(dt * 240));
      for(let i = 0; i < n; i++){
        edge.v += ((dest - edge.x) * rate * rate - 2 * damping * rate * edge.v) * dt / n;
        edge.x += edge.v * dt / n;
      }
    }
    advance(left, targetL, !forward);
    advance(right, targetR, forward);
    if(Math.abs(left.x - targetL) < .4 && Math.abs(right.x - targetR) < .4 && Math.abs(left.v) < 4 && Math.abs(right.v) < 4) return snap();
    paint();
    frame = requestAnimationFrame(step);
  }
  function moveToBounds(l, r, held = false){
    targetL = l; targetR = r; dragging = held;
    if(reduced.matches || !bar.clientWidth) return snap();
    if(!frame) frame = requestAnimationFrame(step);
  }
  function sync(animate = true){
    const active = bar.querySelector('button[aria-pressed=true]');
    const wasActive = bar.classList.contains('has-active');
    if(!active){
      bar.classList.remove('has-active');
      cancelAnimationFrame(frame);
      frame = last = 0;
      return;
    }
    if(!wasActive || !animate || !sized || reduced.matches){
      snap(active);
      if(!wasActive) void bar.offsetWidth;
      bar.classList.add('has-active');
      return;
    }
    bar.classList.add('has-active');
    const b = bounds(active);
    moveToBounds(b.l, b.r, false);
  }
  function track(event){
    const g = gesture;
    if(Math.abs(event.clientX - g.start) < 5 && !g.dragging) return;
    if(!g.dragging){
      g.dragging = true;
      if(!bar.classList.contains('has-active')) snap(g.button);
      bar.classList.add('dragging');
    }
    const px = event.clientX - bar.getBoundingClientRect().left;
    let bestIdx = 0, bestDist = Infinity;
    buttons.forEach((btn, i) => {
      const dist = Math.abs(btn.offsetLeft + btn.offsetWidth / 2 - px);
      if(dist < bestDist){ bestDist = dist; bestIdx = i; }
    });
    g.index = bestIdx;
    buttons.forEach((btn, i) => btn.classList.toggle('preview', i === bestIdx));
    const w = buttons[bestIdx].offsetWidth;
    const minL = buttons[0].offsetLeft;
    const maxR = buttons[buttons.length - 1].offsetLeft + buttons[buttons.length - 1].offsetWidth;
    const clampedL = clamp(px - w / 2, minL, Math.max(minL, maxR - w));
    moveToBounds(clampedL, clampedL + w, true);
  }
  function end(commit){
    const g = gesture;
    if(!g) return;
    gesture = null;
    if(g.dragging){
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 0);
      bar.classList.remove('dragging');
      buttons.forEach(btn => btn.classList.remove('preview'));
      const nextReason = buttons[g.index]?.dataset.reason;
      if(commit && nextReason) applyDayReason(nextReason, false);
      else sync(true);
    }
    if(g.button.hasPointerCapture(g.id)) g.button.releasePointerCapture(g.id);
  }
  bar.addEventListener('pointerdown', event => {
    if(gesture || !event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    const button = event.target.closest('button[data-reason]');
    if(!button) return;
    gesture = {
      id: event.pointerId, button, index: buttons.indexOf(button),
      start: event.clientX, dragging: false
    };
    button.setPointerCapture(event.pointerId);
  }, { signal });
  bar.addEventListener('pointermove', e => { if(gesture?.id === e.pointerId) track(e); }, { signal });
  bar.addEventListener('pointerup', e => {
    if(gesture?.id !== e.pointerId) return;
    track(e);
    end(true);
  }, { signal });
  for(const type of ['pointercancel', 'lostpointercapture']){
    bar.addEventListener(type, e => { if(gesture?.id === e.pointerId) end(false); }, { signal });
  }
  window.addEventListener('blur', () => end(false), { signal });
  window.addEventListener('resize', () => { end(false); snap(); }, { signal });
  const ro = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(() => { if(!frame && !gesture && bar.clientWidth) snap(); })
    : null;
  ro?.observe(bar);
  bar.classList.toggle('has-active', Boolean(bar.querySelector('button[aria-pressed=true]')));
  snap();
  return {
    sync, snap,
    destroy(){ abort.abort(); ro?.disconnect(); cancelAnimationFrame(frame); },
    consumeSuppress(){ if(!suppressClick) return false; suppressClick = false; return true; }
  };
}
function applyDayReason(reason, allowToggle = true){
  const nextReason = allowToggle && dayReason(calendarDate) === reason ? '' : reason;
  const reasons = { ...state.settings.absences };
  if(nextReason) reasons[calendarDate] = nextReason;
  else delete reasons[calendarDate];
  const next = { ...state.settings, absences: reasons };
  if(!writeKey(STORAGE_KEYS.SETTINGS, next)){
    restSliderCtrl?.sync(true);
    return;
  }
  state.settings = next;
  const panel = document.getElementById('monthPanel');
  const grid = panel?.querySelector('.cal-grid');
  const cell = grid?.querySelector(`button[data-iso="${calendarDate}"]`);
  if(cell && cell.dataset.level === '0'){
    cell.dataset.rest = nextReason || '0';
    const dot = cell.querySelector('i');
    if(dot) dot.textContent = nextReason ? '•' : '';
    cell.setAttribute('aria-label', `${formatDateRU(calendarDate)}, тренировок: 0 ${reasonNames[nextReason] || ''}`);
  }
  const prefix = calendarDate.slice(0, 7);
  const absenceSig = Object.entries(reasons).filter(([d]) => d.startsWith(prefix + '-')).sort().map(([d, r]) => d + ':' + r).join(',');
  if(grid && grid.dataset.monthSig){
    const parts = grid.dataset.monthSig.split('|');
    parts[6] = absenceSig;
    grid.dataset.monthSig = parts.join('|');
  }
  panel?.querySelectorAll('.rest-options button[data-reason]').forEach(btn => {
    btn.setAttribute('aria-pressed', String(btn.dataset.reason === nextReason));
  });
  restSliderCtrl?.sync(true);
}
function renderCalendar() {
  const today=getTodayISO();
  if (!calendarDate) calendarDate=HistoryData.index(state.history).month(today.slice(0,7)).find(w=>w.date<=today)?.date||today;
  const {first,length,prefix,days,count,sets,kg,seconds}=monthData(calendarDate);
  const month=first.toLocaleDateString('ru-RU',{month:'long'});
  const offset=(first.getDay()+6)%7;
  const cells=Array.from({length:Math.ceil((offset+length)/7)*7},(_,i)=>{
    const n=i-offset+1;
    if(n<1||n>length) return '<span></span>';
    const date=prefix+'-'+String(n).padStart(2,'0');
    const info=days.get(date), amount=info?.sessions.length||0;
    const level=!info?0:info.sets>=19?3:info.sets>=11?2:1;
    const reason=!amount && date<=today && dayReason(date);
    return `<button data-rest="${reason||0}" data-iso="${date}" data-level="${level}" aria-label="${formatDateRU(date)}, тренировок: ${amount} ${reasonNames[reason]||''}" aria-pressed="${date===calendarDate}" ${date===today?'aria-current="date"':''} ${date>today&&!amount?'disabled':''}>${n}<i>${amount>1?'••':amount?'•':reason?'•':''}</i></button>`;
  }).join('');
  const sessions=days.get(calendarDate)?.sessions||[];
  const items=sessions.map(({w,totals})=>
    `<button type="button" class="cal-event" data-session="${escapeHtml(w.id)}">${HistoryList.summary(w,totals,null,true)}</button>`
  ).join('');
  const selected = parseISODateLocal(calendarDate);
  const dayLabel = calendarDate===today ? 'Сегодня' : selected.toLocaleDateString('ru-RU',{weekday:'long'});
  const dateLabel = selected.toLocaleDateString('ru-RU',{day:'numeric', month:'long'});
  const detailHtml=`<h4>${iosSymbol('calendar')}${dayLabel[0].toUpperCase()+dayLabel.slice(1)}, ${dateLabel}</h4>
    ${items||(calendarDate<=today?absenceControls(calendarDate):'')}`;
  const absenceSig=Object.entries(state.settings.absences||{}).filter(([d])=>d.startsWith(prefix+'-')).sort().map(([d,r])=>d+':'+r).join(',');
  const monthSig=[prefix,today,count,sets,kg,seconds,absenceSig].join('|');
  const panel=document.getElementById('monthPanel');
  const existingGrid=panel.querySelector('.cal-grid');
  if (existingGrid && existingGrid.dataset.monthSig===monthSig && calSliderCtrl) {
    existingGrid.querySelectorAll('button[data-iso]').forEach(btn=>{
      btn.setAttribute('aria-pressed', String(btn.dataset.iso===calendarDate));
    });
    const detail=panel.querySelector('.cal-detail');
    if (detail) detail.innerHTML=detailHtml;
    restSliderCtrl?.destroy();
    restSliderCtrl=initRestSlider(panel.querySelector('.rest-options'));
    calSliderCtrl.moveToSelected(true);
    return;
  }
  calSliderCtrl?.destroy();
  calSliderCtrl=null;
  restSliderCtrl?.destroy();
  restSliderCtrl=null;
  panel.innerHTML=`
    <div class="cal-toolbar"><h3 aria-live="polite">${month[0].toUpperCase()+month.slice(1)} <span>${first.getFullYear()}</span></h3>
      <button data-move="today">Сегодня</button><button data-move="-1" aria-label="Предыдущий месяц">${iosSymbol('next')}</button><button data-move="1" aria-label="Следующий месяц" ${prefix>=lastCalendarMonth()?'disabled':''}>${iosSymbol('next')}</button></div>
    <div class="cal-stats"><div>Тренировки<b>${count}</b></div><div>Тоннаж<b>${kg.toLocaleString('ru-RU')} <small>кг</small></b></div><div>Время<b>${seconds?formatDurationShort(seconds):'—'}</b></div></div>
    <div class="cal-layout"><div><div class="cal-grid" data-month-sig="${escapeHtml(monthSig)}">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=>'<small>'+d+'</small>').join('')}${cells}</div>
    <div class="cal-key">Подходы <i></i>до 10 <i></i>11–18 <i></i>19+</div></div>
    <div class="cal-detail" aria-live="polite">${detailHtml}</div></div>`;
  calSliderCtrl = initCalendarSlider(panel.querySelector('.cal-grid'));
  restSliderCtrl = initRestSlider(panel.querySelector('.rest-options'));
}
function initCalendar() {
  const root=document.getElementById('activityCalendar'), panel=document.getElementById('monthPanel');
  root.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b) return;
    const {move,iso,session}=b.dataset;
    if (b.dataset.reason) {
      if(e.detail!==0 && restSliderCtrl?.consumeSuppress()) return;
      applyDayReason(b.dataset.reason, true);
      return;
    }
    if(move||iso){
      if(iso && e.detail!==0 && calSliderCtrl?.consumeSuppress()) return;
      if(move && move!=='today') moveMonth(Number(move));
      else { calendarDate=iso||getTodayISO(); renderCalendar(); }
      panel.querySelector(iso?'[aria-pressed=true]':'[data-move="'+move+'"]')?.focus({preventScroll:true});
    } else if(session){
      const w=state.history.find(x=>x.id===session);
      if(!w) return;
      if(state.historyFilter!=='all' && String(w.day)!==String(state.historyFilter)){
        state.historyFilter='all';renderHistoryScreen();
      }
      const detail=HistoryList.expand(session);
      if(!detail) return;
      detail.previousElementSibling.focus({preventScroll:true});
      detail.parentElement.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
  });
  let start;
  panel.addEventListener('touchstart',e=>{start=e.touches.length===1&&!e.target.closest('.cal-grid,.rest-options')?e.touches[0]:null},{passive:true});
  panel.addEventListener('touchend',e=>{
    if(!start) return;
    const t=e.changedTouches[0], dx=t.clientX-start.clientX, dy=t.clientY-start.clientY;
    start=null;
    if(Math.abs(dx)>55 && Math.abs(dx)>Math.abs(dy)*2) moveMonth(dx<0?1:-1);
  },{passive:true});
}

const reasonNames={rest:'Отдых',skip:'Пропуск',ill:'Болезнь'};
function dayReason(date){
  const key=state.settings.absences?.[date];
  return Object.hasOwn(reasonNames,key)?key:'';
}
function absenceControls(date){
  return '<p>Отметка за день</p><div class="rest-options">'+Object.entries(reasonNames).map(([key,title])=>
    `<button data-rest="${key}" data-reason="${key}" aria-pressed="${dayReason(date)===key}">${title}</button>`).join('')+'</div>';
}


function initHistoryEvents() {
  initCalendar();

  document.getElementById('historyList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;

    if (action === 'toggle-history') {
      HistoryList.expand(id,true);
    } else if (action === 'edit-history') {
      if(HistoryDB.remoteEditId() && !state.editingWorkoutId)
        return showToast('В другой вкладке есть незавершённая правка. Заверши её или обнови страницу для продолжения.','info');
      const workout = state.history.find(w => w.id === id);
      if (!workout) return;
      if (!state.editingWorkoutId) state.editPrevDay = state.activeDay;
      state.editingWorkoutId = workout.id;
      state.activeDay = workout.day;
      state.editDraft = {
        baseRevision:workoutRevision(workout),
        date: workout.date,
        recovery: workout.recovery,
        startedAt: null,
        exercises: sanitizeExercises(workout.exercises)
      };
      if (!usesChecks(state.editDraft.exercises)) {
        for (const ex of state.editDraft.exercises) for (const set of ex.sets) {
          if (!set.isWarmup && !setError(set)) set.done=true;
        }
      }
      saveDrafts();
      switchTab('workout');
    } else if (action === 'delete-history') {
      showConfirmModal(
        'Удалить тренировку?',
        'Эта запись будет безвозвратно удалена из истории.',
        async () => {
          if (!await withHistoryLock(()=>commitHistory(state.history.filter(w => w.id !== id), state.drafts, state.editingWorkoutId === id))) return;
          updateProfileUI();
          renderHistoryScreen();
          showToast('Запись удалена', 'info');
        }
      );
    }
  });
}
