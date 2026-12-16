// Программа и резервные копии
const editingDays = new Set();
const openProgramDays = new Set();

function programSummary() {
  const count = state.program.length;
  const exercises = state.program.flatMap(d => d.exercises);
  const sets = exercises.reduce((sum,ex) => sum + plannedSets(ex),0);
  document.getElementById('programTitle').textContent = count ? state.program[0].planName||planDays(count) : 'Новый план';
  document.getElementById('programTotals').innerHTML = count
    ? `<span>${iosSymbol('barbell')}${exerciseCount(exercises.length)}</span>
       <span>${iosSymbol('layers')}${planQuantity(sets,['подход','подхода','подходов'])}</span>`
    : '<p>Добавь день или выбери готовую программу.</p>';
}

function programDaySummary(day) {
  const groups = new Map();
  let total = 0;
  for (const ex of day.exercises) {
    const muscle = getExerciseMuscle(ex);
    const count = plannedSets(ex);
    groups.set(muscle,(groups.get(muscle) || 0) + count);
    total += count;
  }
  const description = [day.kind==='light'&&day.title!=='Разгрузка'?'Разгрузка':'',day.title===day.muscles?'':day.muscles || [...groups.keys()].join(', ')].filter(Boolean).join(' · ');
  const info = total
    ? exerciseCount(day.exercises.length) + ' · ' + planQuantity(total,['подход','подхода','подходов'])
    : day.kind==='light'?'Свободная активность':'Добавь первое упражнение';
  const legend = [...groups].map(([m,n])=>m+' — '+n).join(', ');
  return `<span class="program-ring" aria-hidden="true" title="${escapeHtml(legend)}">
    <svg viewBox="0 0 80 80" fill="none" stroke-width="8">
      <circle cx="40" cy="40" r="35" stroke="var(--subpanel)"/>${muscleRingArcs(groups,total)}
    </svg>
    ${iosSymbol(total ? 'barbell' : 'plus')}
  </span>
  <span class="program-day-copy"><strong>${escapeHtml(isWeekPlan()?weekLabel(day):day.title)}</strong>
    ${description ? `<span>${escapeHtml(description)}</span>` : ''}
    <small>${info}</small>
  </span>${iosSymbol('down')}`;
}

function programExercise(ex, i, dayIndex, editing, locked) {
  const attr = `data-day-idx="${dayIndex}" data-ex-idx="${i}"`;
  const muscle = getExerciseMuscle(ex);
  const name = escapeHtml(ex.name);
  const swap = `<button type="button" class="day-swap" data-action="swap-program" ${attr}
    title="Заменить упражнение" aria-label="Заменить — ${name}" aria-haspopup="dialog">${iosSymbol('swap')}</button>`;
  if (!editing) {
    return `<div class="program-move" data-muscle="${escapeHtml(muscle)}">
      <span class="program-number">${String(i+1).padStart(2,'0')}</span>
      <span class="program-name"><strong>${name}</strong><small>${escapeHtml(muscle)}</small></span>
      <span class="program-sets">${planQuantity(plannedSets(ex),['подход','подхода','подходов'])}</span>
      ${locked ? '' : swap}
    </div>`;
  }
  return `<div class="program-field" data-muscle="${escapeHtml(muscle)}">
    <div class="program-field-head">
      <input aria-label="Название упражнения" data-prog-field="name" ${attr} value="${name}">
      ${swap}
      <button type="button" data-action="remove-program-exercise" ${attr} aria-label="Удалить — ${name}" title="Удалить упражнение">${iosSymbol('trash')}</button>
    </div>
    <div class="program-field-options">
      <label><span>Группа мышц</span>
        <select aria-label="Целевая мышца" data-prog-field="muscle" ${attr}>
          ${MUSCLE_GROUPS.map(m=>`<option ${muscle===m?'selected':''}>${escapeHtml(m)}</option>`).join('')}
        </select>
      </label>
      ${setCounter(ex,i,dayIndex)}
    </div>
  </div>`;
}

function programDayCard(day, index, locked) {
  const id = String(day.day);
  const key = `data-day-id="${escapeHtml(id)}"`;
  const editing = !locked && editingDays.has(id);
  const open = locked || editing || openProgramDays.has(id);
  const actions = `<div class="program-buttons">
    <button type="button" data-action="toggle-edit" ${key} aria-pressed="${editing}">
      ${editing ? iosSymbol('check')+'Готово' : iosSymbol('pencil')+'Изменить'}
    </button>
    <button type="button" data-action="open-add-exercise" ${key} aria-haspopup="dialog">${iosSymbol('plus')}Упражнение</button>
    ${day.exercises.length>1?`<button type="button" data-action="order-exercises" ${key} aria-haspopup="dialog">${iosSymbol('order')}Порядок упражнений</button>`:''}
  </div>`;
  return `<article class="program-day" id="program-day-${index}">
    <h4><button type="button" class="program-toggle" data-action="toggle-day" ${key}
      aria-expanded="${open}" aria-controls="program-body-${index}">${programDaySummary(day)}</button></h4>
    <div class="program-body" id="program-body-${index}" ${open ? '' : 'hidden'}>
      ${open ? `${locked ? '' : actions}
        ${day.exercises.map((ex,i)=>programExercise(ex,i,index,editing,locked)).join('')}
        ${editing ? `<div class="program-options">
          ${isWeekPlan()?`<button type="button" class="wk-exchange" data-action="exchange-days" ${key} aria-haspopup="dialog">${iosSymbol('swap')}Поменять дни местами</button>`:''}
          <button type="button" data-action="edit-day" ${key} aria-haspopup="dialog">${iosSymbol('calendar')}Изменить день</button>
          <button type="button" data-action="delete-day" ${key} aria-haspopup="dialog">${iosSymbol('trash')}Удалить день</button>
        </div>` : ''}` : ''}
    </div>
  </article>`;
}

function renderProgramScreen() {
  const locked = state.editingWorkoutId != null;
  const empty = !state.program.length;
  const valid = new Set(state.program.map(day => String(day.day)));
  for (const group of [editingDays, openProgramDays]) {
    for (const id of group) if (!valid.has(id)) group.delete(id);
  }
  if (locked) editingDays.clear();
  const editing = editingDays.size > 0;
  const allOpen = state.program.every(d => openProgramDays.has(String(d.day)) || editingDays.has(String(d.day)));
  const edit = document.getElementById('programEditBtn');
  const expand = document.getElementById('programExpand');
  const clear = document.getElementById('clearProgramBtn');
  const container = document.getElementById('programEditorList');
  document.querySelector('#tab-program .program-tools').inert = locked;
  container.inert = locked;
  document.getElementById('programLock').hidden = !locked;
  document.getElementById('programDaysHead').hidden = empty;
  edit.hidden = clear.hidden = locked || empty;
  edit.innerHTML = editing ? iosSymbol('check')+'Готово' : iosSymbol('pencil')+'Изменить';
  edit.setAttribute('aria-pressed',String(editing));
  expand.hidden = locked || state.program.length < 2;
  expand.textContent = allOpen ? 'Свернуть все' : 'Раскрыть все';
  expand.setAttribute('aria-expanded',String(allOpen));
  programSummary();
  const bar=document.getElementById('programWeek');
  bar.inert=locked;
  document.getElementById('wkNew').hidden=empty;
  bar.innerHTML=isWeekPlan()?weekGrid(state.program,'program')+weekCount(state.program)+(locked?'':exchangeButton()):
    !empty&&state.program.length<=7?weekOption('assign','Распределить по дням недели','calendar'):'';
  bar.onclick=e=>{
    if(e.target.closest('[data-w=exchange]'))return openWeekExchange(false);
    if(e.target.closest('[data-w=assign]'))return templateSchedule({days:state.program},true);
    const b=e.target.closest('[data-slot]');
    if(b)quickDay(+b.dataset.slot,true);
  };
  document.getElementById('programAddDayBtn').innerHTML=iosSymbol('calendar')+(empty?'Создать свою':isWeekPlan()?'Расписание':'Добавить день');
  container.innerHTML = empty
    ? `<button type="button" data-action="prog-empty-add-day">
        ${iosSymbol('layers')}<span>Конструктор программы<small>Выбери дни, упражнения и подходы</small></span>${iosSymbol('next')}
       </button>`
    : state.program.map((d,i)=>programDayCard(d,i,locked)).join('');
}

function revealProgramDay(dayId) {
  openProgramDays.add(String(dayId));
  if (editingDays.size) editingDays.add(String(dayId));
  renderProgramScreen();
  const index = state.program.findIndex(d=>String(d.day)===String(dayId));
  const card = document.getElementById('program-day-'+index);
  card?.querySelector('[data-action="open-add-exercise"]')?.focus({preventScroll:true});
  card?.scrollIntoView({block:'center'});
}

function initProgramEvents() {
  document.getElementById('wkNew').onclick=()=>openScheduleEditor(false);
  document.querySelectorAll('#tab-program [data-plan-icon]').forEach(icon => {
    icon.innerHTML = iosSymbol(icon.dataset.planIcon);
  });
  document.getElementById('programImport').onclick = () => document.getElementById('importDataInput').click();
  document.getElementById('programExpand').onclick = e => {
    const close = e.currentTarget.getAttribute('aria-expanded') === 'true';
    if (close) {
      editingDays.clear();
      openProgramDays.clear();
    } else state.program.forEach(day => openProgramDays.add(String(day.day)));
    renderProgramScreen();
  };
  document.getElementById('programEditBtn').onclick = () => {
    const close = state.program.some(d=>editingDays.has(String(d.day)));
    editingDays.clear();
    if (!close) state.program.forEach(d=>editingDays.add(String(d.day)));
    renderProgramScreen();
  };
  document.getElementById('programAddDayBtn').addEventListener('click', () => state.program.length&&!isWeekPlan()?openDayModal('add'):openScheduleEditor());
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
        clearWeekBuilder();state.emptySetupTab='templates';selectedDate=null;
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

    if (action === 'toggle-edit' || action === 'toggle-day') {
      const id = btn.dataset.dayId;
      const index = state.program.findIndex(d=>String(d.day)===id);
      if (index < 0) return;
      if (action === 'toggle-edit') {
        openProgramDays.add(id);
        if (editingDays.has(id)) editingDays.delete(id);
        else editingDays.add(id);
      } else if (editingDays.has(id) || openProgramDays.has(id)) {
        openProgramDays.delete(id);
        editingDays.delete(id);
      } else openProgramDays.add(id);
      renderProgramScreen();
      const card = document.getElementById('program-day-'+index);
      card.querySelector(`[data-action="${action}"]`).focus({preventScroll:true});
      if (action === 'toggle-day' && openProgramDays.has(id)) {
        card.classList.add('just-opened');
        if (card.getBoundingClientRect().top > innerHeight * .42) {
          card.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
        }
      }
      return;
    }
    if (action === 'more' || action === 'fewer') {
      const input = btn.parentElement.querySelector('input');
      input.value = Number(input.value) + (action === 'more' ? 1 : -1);
      input.dispatchEvent(new Event('change', { bubbles:true }));
      return;
    }
    if(action==='order-exercises')return openExerciseOrder(btn.dataset.dayId);
    if(action==='exchange-days')return openWeekExchange(false,getDayById(btn.dataset.dayId)?.slot);
    if (action === 'edit-day') openDayModal('edit', btn.dataset.dayId);
    else if (action === 'delete-day') deleteDayById(btn.dataset.dayId);
    else if (action === 'open-add-exercise') openExerciseModal(btn.dataset.dayId);
    else if (action === 'prog-empty-add-day') { state.emptySetupTab='custom'; switchTab('workout'); }
    else if (action === 'swap-program') openSwapModal(Number(btn.dataset.exIdx),state.program[btn.dataset.dayIdx]);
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
        const name = state.program[input.dataset.dayIdx].exercises[input.dataset.exIdx].name;
        input.value = name;
        input.parentElement.querySelector('.day-swap').setAttribute('aria-label','Заменить — '+name);
        input.parentElement.querySelector('[data-action=remove-program-exercise]').setAttribute('aria-label','Удалить — '+name);
      });
    }
    programSummary();
    const card = document.getElementById('program-day-'+dIdx);
    if (card) card.querySelector('.program-toggle').innerHTML = programDaySummary(state.program[dIdx]);
    if (field === 'muscle') el.closest('.program-field').dataset.muscle = el.value;
    showToast('Программа обновлена');
  });
}

// Меняем порядок целых упражнений. У черновика замена может иметь другой exId,
// но slotId по-прежнему указывает на соответствующее упражнение программы.
function reorderProgramExercises(dayId,order){
  const day=getDayById(dayId);
  const draft=state.drafts[dayId];
  const next=order.map(i=>day.exercises[i]);
  if(draft&&!draft.oneTime){
    linkDraftToDay(draft,day);
    const rank=new Map(next.map((ex,i)=>[ex.id,i]));
    const linked=ex=>rank.has(ex.slotId);
    const sorted=draft.exercises.filter(linked).sort((a,b)=>rank.get(a.slotId)-rank.get(b.slotId));
    let i=0;
    draft.exercises=draft.exercises.map(ex=>linked(ex)?sorted[i++]:ex);
  }
  day.exercises=next;
}

function openExerciseOrder(dayId){
  const day=getDayById(dayId);
  if(!day||day.exercises.length<2||state.editingWorkoutId!=null||programBusy)return;
  const sheet=document.getElementById('weekSheet');
  const label=isWeekPlan()?weekLabel(day):day.title;
  const content=day.exercises.map((ex,i)=>`
    <li class="order-row" data-muscle="${escapeHtml(getExerciseMuscle(ex))}" data-original="${i}">
      <button type="button" data-w="pick-exercise" aria-pressed="false">
        <b class="program-number">${String(i+1).padStart(2,'0')}</b>
        <span class="program-name"><strong>${escapeHtml(ex.name)}</strong>
          <small>${escapeHtml(getExerciseMuscle(ex))} · ${planQuantity(plannedSets(ex),['подход','подхода','подходов'])}</small>
        </span>
      </button>
      <span class="order-grip" aria-hidden="true">${iosSymbol('grip')}</span>
    </li>`).join('');
  weekPanel('Порядок упражнений',`
    <div class="order-label">${escapeHtml(label)}</div>
    <p class="order-tip" aria-live="polite"></p>
    <ol class="order-list" aria-label="Упражнения">${content}</ol>
    <button type="button" class="wk-primary" data-w="save-order" disabled>Сохранить порядок</button>`,handle);
  const list=sheet.querySelector('.order-list');
  const save=sheet.querySelector('[data-w=save-order]');
  const tip=sheet.querySelector('.order-tip');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const rows=()=>Array.from(list.children);
  const indices=()=>rows().map(row=>Number(row.dataset.original));
  let selected=null,drag=null,frame=0;

  function update(){
    rows().forEach((row,i)=>{
      row.querySelector('b').textContent=String(i+1).padStart(2,'0');
      row.querySelector('button').setAttribute('aria-pressed',String(row===selected));
    });
    save.disabled=!!selected||!!drag||indices().every((n,i)=>n===i);
    tip.textContent=selected?'Выбери второе упражнение для обмена. Повторное нажатие отменит выбор.':
      'Выбери два упражнения для обмена или перетащи строку за три полоски.';
  }
  function arrange(items){
    const before=new Map(items.map(row=>[row,row.offsetTop]));
    const scrollTop=list.scrollTop;
    list.replaceChildren(...items);
    list.scrollTop=scrollTop;
    update();
    if(reduced.matches)return;
    for(const row of items){
      if(row===drag?.row)continue;
      const delta=before.get(row)-row.offsetTop;
      if(!delta)continue;
      row.getAnimations().forEach(a=>a.cancel());
      row.animate([{transform:`translateY(${delta}px)`},{transform:'none'}],{duration:215,easing:'ease-out'});
    }
  }
  async function handle(action,button){
    if(drag||programBusy)return;
    if(action==='pick-exercise'){
      const row=button.closest('.order-row');
      if(selected&&selected!==row){
        const items=rows(),a=items.indexOf(selected),b=items.indexOf(row);
        [items[a],items[b]]=[items[b],items[a]];
        selected=null;
        arrange(items);
        button.focus({preventScroll:true});
      }else{
        selected=selected===row?null:row;
        update();
      }
    }
    if(action!=='save-order'||save.disabled)return;
    if(getDayById(dayId)!==day){
      sheet.close();
      showToast('Программа обновилась. Открой список заново','info');
      return;
    }
    const order=indices();
    if(!await changeProgram(()=>reorderProgramExercises(dayId,order)))return;
    sheet.close();
    renderProgramScreen();
    const card=document.getElementById('program-day-'+state.program.indexOf(getDayById(dayId)));
    card?.querySelector('[data-action=order-exercises]')?.focus({preventScroll:true});
    showToast('Порядок упражнений сохранён');
  }

  // Захват на списке сохраняется, даже когда строка меняет позицию в DOM.
  function move(){
    const {row,y,grab}=drag;
    const rect=list.getBoundingClientRect();
    const last=list.lastElementChild;
    const maxTop=last.offsetTop+last.offsetHeight-row.offsetHeight;
    const top=Math.max(0,Math.min(maxTop,y-rect.top+list.scrollTop-grab));
    // Сравниваем верх строки с серединами остальных без пустого места под ней.
    const items=rows().filter(item=>item!==row);
    const index=items.filter(item=>{
      const gap=item.offsetTop>row.offsetTop?row.offsetHeight:0;
      return item.offsetTop-gap+item.offsetHeight/2<top;
    }).length;
    if(list.children[index]!==row){
      items.splice(index,0,row);
      arrange(items);
    }
    row.style.transform=`translateY(${top-row.offsetTop}px)`;
  }
  function scroll(){
    frame=0;
    if(!drag||!drag.moved)return;
    const {top,bottom}=list.getBoundingClientRect();
    const speed=Math.min(12,Math.max(0,drag.y-bottom+36)/3)-Math.min(12,Math.max(0,top+36-drag.y)/3);
    const start=list.scrollTop;
    list.scrollTop+=speed;
    if(list.scrollTop!==start){move();frame=requestAnimationFrame(scroll);}
  }
  list.onpointerdown=e=>{
    const grip=e.target.closest('.order-grip');
    if(!grip||drag||e.button!==0||!e.isPrimary)return;
    const row=grip.closest('.order-row');
    list.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,row,start:e.clientY,y:e.clientY,grab:e.clientY-row.getBoundingClientRect().top,original:rows()};
  };
  list.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    drag.y=e.clientY;
    if(!drag.moved){
      if(Math.abs(drag.start-drag.y)<4)return;
      drag.moved=true;
      selected=null;
      drag.row.getAnimations().forEach(a=>a.cancel());
      drag.row.classList.add('lifting');
      update();
    }
    move();
    if(!frame)frame=requestAnimationFrame(scroll);
  };
  function finish(e){
    if(!drag||e.pointerId!==drag.id)return;
    cancelAnimationFrame(frame);frame=0;
    const {row,original}=drag;
    drag=null;
    row.classList.remove('lifting');
    row.style.transform='';
    if(e.type==='pointerup')update();
    else arrange(original);
  }
  list.onpointerup=list.onpointercancel=list.onlostpointercapture=finish;
  sheet.addEventListener('close',()=>cancelAnimationFrame(frame),{once:true});
  update();
}
