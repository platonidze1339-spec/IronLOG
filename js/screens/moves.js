// Общий каталог для конструктора и правок одного занятия.
let catalogCache;
function exerciseMatches(query){
  const words=cleanMove(query).split(' ').filter(Boolean);
  if(!words.length)return [];
  if(!catalogCache||catalogCache.program!==state.program||catalogCache.history!==state.history||catalogCache.plan!==plan){
    const records=MUSCLE_GROUPS.flatMap(muscle=>movesFor(muscle).map(name=>({
      name,muscle,keywords:cleanMove(name+' '+moveKey(name)+' '+muscle)
    })));
    catalogCache={program:state.program,history:state.history,plan,records};
  }
  return catalogCache.records.filter(r=>words.every(w=>r.keywords.includes(w)));
}
function moveResults(items,muscle,query){
  const selected=new Set(items.map(ex=>moveKey(ex.name)));
  const found=query.trim()?exerciseMatches(query):movesFor(muscle).map(name=>({name,muscle}));
  if(!found.length)return '<p class="moves-empty">Ничего не найдено. Можно добавить своё упражнение.</p>';
  return found.map(item=>{
    const checked=selected.has(moveKey(item.name));
    return `<button type="button" data-op="add" data-name="${escapeHtml(item.name)}" data-muscle="${escapeHtml(item.muscle)}" ${checked?'disabled':''}>
      <strong>${escapeHtml(item.name)}${query.trim()?'<small>'+escapeHtml(item.muscle)+'</small>':''}</strong>
      <span>${iosSymbol(checked?'check':'plus')}</span></button>`;
  }).join('');
}
function movePicker(list,muscle,query){
  return `<section class="move-picker">
    <h3>${iosSymbol('barbell')}Добавить упражнение</h3>
    <label class="move-field">${iosSymbol('search')}<input type="search" class="move-search" aria-label="Поиск по всем упражнениям" placeholder="Поиск по всем упражнениям" value="${escapeHtml(query)}" autocomplete="off"></label>
    <div class="move-groups" role="group" aria-label="Группа мышц">${MUSCLE_GROUPS.map(m=>`<button type="button" data-op="group" data-group="${m}" aria-pressed="${m===muscle}">${m}</button>`).join('')}</div>
    <div class="bp-list">${moveResults(list,muscle,query)}</div>
    <form class="move-custom"><input required maxlength="90" placeholder="Своё упражнение · ${muscle}" aria-label="Своё упражнение"><button aria-label="Добавить своё упражнение">${iosSymbol('plus')}</button></form>
  </section>`;
}
function moveRows(items,once=false){
  if(!items.length)return '';
  const count=items.reduce((sum,e)=>sum+(once?e.sets.length:plannedSets(e)),0);
  return `<div class="move-totals">${iosSymbol('layers')}${exerciseCount(items.length)} <span>${planQuantity(count,['подход','подхода','подходов'])}</span></div>
    <div class="move-stack">${items.map((ex,i)=>{
      const name=escapeHtml(ex.name),muscle=escapeHtml(getExerciseMuscle(ex));
      function btn(op,icon,label,disabled=false){
        return `<button type="button" data-op="${op}" data-i="${i}" aria-label="${label} · ${name}" ${disabled?'disabled':''}>${iosSymbol(icon)}</button>`;
      }
      const counter=once?`<div class="move-counter"><button type="button" data-op="fewer" data-i="${i}" aria-label="Убрать подход" ${ex.sets.length<=1?'disabled':''}>−</button><b>${ex.sets.length}</b><button type="button" data-op="more" data-i="${i}" aria-label="Добавить подход" ${ex.sets.length>=20?'disabled':''}>+</button></div>`:setCounter(ex,i);
      return `<article class="move-row" data-muscle="${muscle}">
        <div class="move-heading"><b>${String(i+1).padStart(2,'0')}</b><div><small>${muscle}</small><strong>${name}</strong></div>
        ${once?btn('replace','swap','Заменить'):''}${btn('remove','trash','Убрать')}</div>
        <div class="move-controls"><span>Подходы</span>${counter}
          <div class="move-order">${btn('up','down','Выше',!i)}${btn('down','down','Ниже',i===items.length-1)}</div>
        </div></article>`;
    }).join('')}</div>`;
}
function refreshMoveTotals(panel,list){
  const label=panel.querySelector('.move-totals span');
  if(label)label.textContent=planQuantity(list.reduce((sum,e)=>sum+plannedSets(e),0),['подход','подхода','подходов']);
}

function initMoveSearch(){
  function connect(prefix,exercises,selectId,refresh){
    const input=document.getElementById(prefix+'Search');
    const results=document.getElementById(prefix+'Matches');
    const select=document.getElementById(selectId);
    function choose(b){
      document.getElementById(prefix+'ModalMuscle').value=b.dataset.muscle;
      refresh();
      select.value=b.dataset.name;
      select.dispatchEvent(new Event('change'));
      input.value='';results.hidden=true;
      (prefix==='ex'?document.getElementById('exModalSets'):select).focus();
    }
    input.oninput=()=>{
      results.hidden=!input.value.trim();
      results.innerHTML=results.hidden?'':moveResults(exercises(),'',input.value);
      results.scrollTop=0;
    };
    input.onkeydown=e=>{
      if(e.key!=='Enter'||e.isComposing)return;
      e.preventDefault();
      const first=results.querySelector('button:enabled');
      if(!results.hidden&&first)choose(first);
    };
    results.onclick=e=>{
      const b=e.target.closest('button[data-name]:enabled');
      if(b)choose(b);
    };
  }
  connect('ex',()=>getDayById(exerciseModalDayId)?.exercises||[],'exPreset',refreshMoveSelect);
  connect('swap',()=>(swapDay||getActiveDraft()).exercises,'swapQuickSelect',refreshSwapOptions);
}

// Изменения готовятся в копии черновика. Ключ программы не записывается.
function openSessionEditor(){
  const id=state.activeDay,day=getDayById(id);
  if(!day||state.editingWorkoutId!=null||programBusy)return;
  const draft=getActiveDraft();
  const dialog=document.getElementById('onceEditor');
  if(!draft||dialog.open)return;
  let items=structuredClone(draft.exercises),muscle=getExerciseMuscle(items[0]||day.exercises[0]||{name:''})||MUSCLE_GROUPS[0];
  let query='',replace=null,saving=false,restoring=false;
  if(!MUSCLE_GROUPS.includes(muscle))muscle=MUSCLE_GROUPS[0];
  dialog.innerHTML=`<header><div><small>Только на один раз</small><h2 id="onceHeading">Изменить тренировку</h2></div>
    <button type="button" data-op="cancel" aria-label="Закрыть">${iosSymbol('close')}</button></header>
    <div class="once-body"><div class="move-plan"></div><div class="once-picker"></div></div>
    <footer><button type="button" data-op="reset">Вернуть план</button><button type="button" data-op="apply">Применить</button></footer>`;
  const body=dialog.querySelector('.once-body');
  function rows(){
    body.querySelector('.move-plan').innerHTML=moveRows(items,true);
    dialog.querySelector('[data-op=apply]').disabled=(!items.length&&!restoring)||replace!==null;
  }
  function picker(){
    const target=body.querySelector('.once-picker');
    target.innerHTML=(replace===null?'':`<button type="button" class="once-replacing" data-op="stop">Вместо «${escapeHtml(items[replace].name)}» ${iosSymbol('close')}</button>`)+movePicker(items,muscle,query);
    if(replace!==null)target.querySelector('h3').innerHTML=iosSymbol('swap')+'Выбери замену';
  }
  function redraw(){rows();picker();}
  function protectedChange(touched,action){
    if(touched)showConfirmModal('Убрать введённые данные?','При применении правок заполненные подходы или заметки этого упражнения будут удалены из текущей тренировки.',action);
    else action();
  }
  function add(name,m){
    if(!name||items.some(ex=>moveKey(ex.name)===moveKey(name)))return;
    const old=items[replace];
    protectedChange(old&&exerciseHasEntries(old),()=>{
      const next=makeDraftExercise({id:findExerciseIdByName(name)||newId('ex'),name,muscle:m,defaultSets:old?.sets.length||3});
      if(old){
        next.slotId=old.slotId;
        const original=old.swappedFrom||old.name;
        next.swappedFrom=moveKey(original)===moveKey(name)?null:original;
        items[replace]=next;
      }else items.push(next);
      replace=null;query='';restoring=false;redraw();
      body.querySelectorAll('.move-row')[items.indexOf(next)]?.scrollIntoView({block:'center'});
    });
  }
  async function apply(){
    if((!items.length&&!restoring)||replace!==null||saving||state.activeDay!==id||getActiveDraft()!==draft)return;
    const updated={...draft,exercises:items,oneTime:!restoring};
    const drafts={...state.drafts,[id]:updated};
    saving=true;
    dialog.inert=true;
    try{
      if(!await persistSession({[STORAGE_KEYS.DRAFT]:drafts}))return;
      state.drafts=drafts;
      dialog.close();
      renderWorkoutScreen();
      showToast(restoring?'План восстановлен':'Изменено только это занятие');
    }finally{dialog.inert=false;saving=false;}
  }
  dialog.oncancel=e=>{if(saving)e.preventDefault();};
  dialog.onsubmit=e=>{e.preventDefault();add(e.target.querySelector('input').value.trim(),muscle);};
  dialog.oninput=e=>{
    if(!e.target.matches('.move-search'))return;
    query=e.target.value;
    const list=body.querySelector('.bp-list');
    list.innerHTML=moveResults(items,muscle,query);list.scrollTop=0;
  };
  dialog.onclick=e=>{
    const b=e.target.closest('button[data-op]');
    if(!b||saving)return;
    const {op,name}=b.dataset,i=Number(b.dataset.i),ex=items[i];
    if(op==='cancel')return dialog.close();
    if(op==='apply')return apply();
    if(op==='reset')return protectedChange(items.some(exerciseHasEntries),()=>{
      items=day.exercises.map(makeDraftExercise);replace=null;query='';restoring=true;redraw();body.scrollTop=0;
    });
    if(op==='group'){muscle=b.dataset.group;query='';return picker();}
    if(op==='add')return add(name,b.dataset.muscle);
    if(op==='stop'){replace=null;query='';return redraw();}
    if(op==='replace'){
      replace=i;muscle=getExerciseMuscle(ex);query='';redraw();
      body.querySelector('.once-picker').scrollIntoView({block:'start'});return;
    }
    if(!ex)return;
    function updateRows(){replace=null;restoring=false;redraw();}
    if(op==='remove')return protectedChange(exerciseHasEntries(ex),()=>{items.splice(i,1);updateRows();});
    if(op==='fewer'&&ex.sets.length>1)return protectedChange(exerciseHasEntries({sets:ex.sets.slice(-1)}),()=>{ex.sets.pop();updateRows();});
    if(op==='more'&&ex.sets.length<20)ex.sets.push({weight:'',reps:'',rir:'',isWarmup:false,done:false});
    if(op==='up'||op==='down')items.splice(i+(op==='up'?-1:1),0,items.splice(i,1)[0]);
    updateRows();
  };
  redraw();
  dialog.showModal();
  body.scrollTop=0;
}
