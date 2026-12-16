function weightSuggestion(ex,recentHistory=null,date=getTodayISO()) {
  if (state.settings.weightHints !== true || state.editingWorkoutId) return '';
  const ids=exerciseIds(ex);
  const matches = [];
  for (const w of recentHistory || HistoryData.index(state.history).newest) {
    if (w.date>date) continue;
    const found = w.exercises.filter(x=>sameExercise(x,ex.name,ids));
    if (!found.length) continue;
    if (found.length!==1) return '';
    const sets=found[0].sets.filter(s=>!s.isWarmup);
    if(!sets.some(hasSetData)) continue;
    if(matches[0]?.date===w.date) return '';
    matches.push({date:w.date,sets});
    if (matches.length===2) break;
  }
  if (matches.length!==2 || matches[0].sets.length<2 || matches[0].sets.length!==matches[1].sets.length) return '';
  const sets = matches.flatMap(m=>m.sets);
  const number = x=>Number(String(x).trim().replace(',','.'));
  const weight = number(sets[0].weight), reps = number(sets[0].reps);
  if (!Number.isFinite(weight) || weight<=0 || !Number.isInteger(reps) || reps<5 || reps>12) return '';
  if (!sets.every(s=>s.done && number(s.weight)===weight && number(s.reps)===reps &&
    number(s.rir)>=3 && number(s.rir)<=5)) return '';
  const reserve = Math.min(...sets.map(s=>number(s.rir)));
  const target = Math.floor(weight*(reserve>=4?210:205)/100)/2;
  if (target<=weight || !Number.isFinite(target)) return '';
  return `<aside class="weight-tip"><strong>Можно попробовать ${target.toLocaleString('ru-RU')} кг × ${reps}</strong>
    <p>Два занятия по ${weight.toLocaleString('ru-RU')} кг · RIR от ${reserve}. Если техника стабильна, попробуй прибавить ${(target-weight).toLocaleString('ru-RU')} кг. Не округляй вверх.</p></aside>`;
}

const recoveryMetrics = {
  sleep:['Сон','Сон','#b9acff','M20 15A10 10 0 0 1 9 3a9 9 0 1 0 11 12Z'],
  food:['Питание','Питание','#ffbe82','M12 8C1 1 1 23 10 21L12 20L14 21C23 23 23 1 12 8M12 8Q12 2 17 2'],
  mood:['До тренировки','Самочувствие до тренировки','#75e0bd','M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 10v1m6-1v1m-6 4q3 3 6 0'],
  stress:['Стресс','Стресс','#ff96ac','M2 12h5l3-8 4 16 3-8h5'],
  energy:['Заряд','Заряд энергии','#d1ed78','M14 2 4 14h7l-1 8 10-13h-7Z'],
  after:['После тренировки','Самочувствие после тренировки','#88cdff','M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6']
};
const recoveryFields = {...Object.fromEntries(Object.entries(recoveryMetrics).map(([k,v])=>[k,v[1]])),caffeine:'Кофеин перед тренировкой'};
function fivePoint(data) {
  if (!data || data.scale===5) return data || {};
  const result={...data,scale:5};
  for (const key of ['sleep','food','mood']) {
    const n=data[key];
    if (Number.isInteger(n) && n>=1 && n<=10) result[key]=Math.ceil(n/2);
  }
  return result;
}
function workoutRating(data) {
  const d=fivePoint(data);
  const keys=Object.keys(recoveryMetrics);
  if (!keys.every(k=>Number.isInteger(d[k]) && d[k]>=1 && d[k]<=5)) return null;
  const sum=keys.reduce((total,k)=>total+(k==='stress'?6-d[k]:d[k]),0);
  return Math.round((sum-keys.length)*125/keys.length)/100;
}
function ratingLabel(data) {
  const value=workoutRating(data);
  return value===null?'Заполни все 6 оценок для рейтинга':'★ '+value.toFixed(2).replace('.',',')+' / 5';
}
function recoveryCount(data){
  return Object.keys(recoveryMetrics).filter(k=>Number.isInteger(data[k])).length;
}
function recoveryForm(data,compact=false) {
  data=fivePoint(data);
  const score=state.settings.ratingEnabled ? `<output class="session-score" ${compact&&workoutRating(data)===null?'hidden':''}>${ratingLabel(data)}</output>` : '';
  const note=compact?'1 — плохо, 5 — отлично. Для стресса 5 — максимум.':'1 — очень плохо, 5 — отлично. Для стресса 1 — минимум, 5 — максимум.';
  return score+'<p class="rec-note">'+note+'</p>'+Object.entries(recoveryFields).map(([key,title])=>{
    const choices=key==='caffeine'?['Да','Нет']:[1,2,3,4,5];
    const label=compact?({mood:'До занятия',after:'После занятия',energy:'Энергия',caffeine:'Кофеин до занятия'}[key]||title):title;
    const [, ,color,path]=recoveryMetrics[key]||[null,null,'#dca575','M4 6h13v8a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5ZM17 8h2a3 3 0 0 1 0 6h-2M3 22h16'];
    const icon=compact?`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`:'';
    return `<fieldset style="--metric:${color}"><legend>${icon}${label}</legend><div class="rec-options">${choices.map(value=>
      `<button type="button" data-field="${key}" data-score="${value}" aria-label="${title}, ${value}" aria-pressed="${data[key]===value}">${value}</button>`).join('')}</div></fieldset>`;
  }).join('');
}
function bindRecovery(root, read, save) {
  root.onclick = e=>{
    const button=e.target.closest('button[data-field]');
    if(!button) return;
    const run=()=>root.contains(button) && applyScore(button);
    root.scorePending=(root.scorePending||Promise.resolve()).then(run,run);
    return root.scorePending;
  };
  async function applyScore(button){
    const {field,score} = button.dataset;
    const value = field==='caffeine'?score:Number(score);
    const next = {...fivePoint(read()),scale:5};
    if (read() && read().scale!==5) next.original10=read();
    if (next[field]===value) delete next[field];
    else next[field]=value;
    if (!await save(next)) return;
    const output=root.querySelector('.session-score');
    const count=root.querySelector('.rec-count');
    if(count) count.textContent=recoveryCount(next)+' / 6';
    if (output) {
      output.textContent=ratingLabel(next);
      output.hidden=!!count && workoutRating(next)===null;
    }
    button.parentElement.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button && next[field]===value)));
  };
}
function renderSessionRecovery(draft) {
  const box=document.getElementById('sessionRecovery');
  const enabled=state.settings.ratingEnabled && (focusedDay!==null || state.editingWorkoutId);
  const expanded=box.querySelector('details')?.open;
  box.innerHTML='';
  if (!enabled) return;
  box.innerHTML=`<details class="rec-box" ${expanded?'open':''}><summary><svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M2 12h5l3-9 4 18 3-9h5"/></svg>Оценка тренировки<span class="rec-count">${recoveryCount(fivePoint(draft.recovery))} / 6</span>${iosSymbol('down')}</summary>${recoveryForm(draft.recovery,true)}</details>`;
  bindRecovery(box,()=>draft.recovery,async next=>{
    if(draft!==getActiveDraft()) return false;
    const previous=draft.recovery;
    draft.recovery=next;
    const saved=await saveDrafts();
    if(!saved && draft.recovery===next) draft.recovery=previous;
    return saved;
  });
}
function renderRecoveryScreen() {
  drawRecoveryOverview();
  const root=document.getElementById('recoveryHistory');
  const list=HistoryData.index(state.history).newest;
  root.innerHTML=list.length?'<label>Тренировка<select id="recPick">'+list.map((w,i)=>
    `<option value="${i}">${escapeHtml(w.date)} · ${escapeHtml(w.dayTitle)} · №${list.length-i}</option>`).join('')+'</select></label><div id="recEdit"></div>':
    '<p class="rec-note">Здесь появятся сохранённые тренировки. Во время занятия открой «Восстановление» над упражнениями.</p>';
  if (list.length) {
    const pick=document.getElementById('recPick'), box=document.getElementById('recEdit');
    pick.onchange=()=>{
      const id=list[Number(pick.value)].id;
      const read=()=>state.history.find(w=>w.id===id)?.recovery;
      if (state.editingWorkoutId===id) {
        box.innerHTML='<p>Запись открыта для редактирования. Внеси оценки на экране тренировки.</p>';
        box.onclick=null;
        return;
      }
      box.innerHTML=recoveryForm(read())+'<p class="rec-note">Изменения сохраняются автоматически. Повторное нажатие снимает оценку.</p>';
      bindRecovery(box,read,next=>withHistoryLock(async ()=>{
        if (!await commitHistory(state.history.map(w=>w.id===id?{...w,recovery:next}:w))) return false;
        drawRecoveryOverview();
        return true;
      }));
    };
    pick.onchange();
  }
}
function syncTrainingOptions() {
  document.getElementById('sideOptions').hidden=state.settings.sideMenu!==true;
  for (const key of ['weekSuggest','weekProgress','weekMove','weightHints','recoveryEnabled','ratingEnabled','gainsEnabled']) document.getElementById(key).checked=state.settings[key]===true;
  const enabled=experimentEnabled('recovery');
  document.documentElement.classList.toggle('has-recovery',enabled);
  syncLabTabs();
}
function initTrainingOptions() {
  for (const key of ['weekSuggest','weekProgress','weekMove','weightHints','recoveryEnabled','ratingEnabled','gainsEnabled']) {
    document.getElementById(key).onchange=e=>{
      const next={...state.settings,[key]:e.target.checked};
      if (writeKey(STORAGE_KEYS.SETTINGS,next)) state.settings=next;
      syncTrainingOptions();
      if (state.activeTab==='history') renderHistoryScreen();
      if (state.activeTab==='recovery') renderRecoveryScreen();
      if (state.activeTab==='workout' && (key.startsWith('week') || state.editingWorkoutId || focusedDay!==null)) renderWorkoutScreen();
    };
  }
}

let recoveryMetric='sleep';
function drawRecoveryOverview() {
  const box=document.getElementById('recOverview');
  if (!state.settings.ratingEnabled && recoveryMetric==='all') recoveryMetric='sleep';
  const all=recoveryMetric==='all';
  const recent=HistoryData.index(state.history).newest.slice(0,7).reverse();
  const values=key=>recent.map(w=>fivePoint(w.recovery)[key]).filter(v=>Number.isInteger(v)&&v>=1&&v<=5);
  const caffeine=recent.map(w=>w.recovery?.caffeine).filter(x=>x==='Да'||x==='Нет');
  const cards=Object.keys(recoveryMetrics).map(key=>{
    const [label,title,color,path]=recoveryMetrics[key];
    const scores=values(key);
    const mean=scores.length?(scores.reduce((a,b)=>a+b,0)/scores.length).toFixed(1).replace('.',','):'—';
    return `<button style="--accent:${color}" aria-label="${title} · ${mean}" data-trend="${key}" aria-pressed="${key===recoveryMetric}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg><span>${label}</span><b>${mean}</b></button>`;
  }).join('');
  const columns=recent.map((w,index)=>{
    const score=all?workoutRating(w.recovery):fivePoint(w.recovery)[recoveryMetric];
    const valid=Number.isFinite(score)&&score>=0&&score<=5;
    const text=valid?(all?score.toFixed(2).replace('.',','):score):'—';
    return `<button data-entry="${recent.length-1-index}" aria-label="${escapeHtml(w.dayTitle)} · ${escapeHtml(w.date)} · ${valid?score:'нет оценки'}"><b>${text}</b><i style="height:${valid?Math.max(2,score*16):0}px"></i>${escapeHtml(w.date.slice(5).split('-').reverse().join('.'))}</button>`;
  }).join('');
  box.style.setProperty('--tone',all?'#ffcf78':recoveryMetrics[recoveryMetric][2]);
  box.innerHTML=`<article class="rec-box"><h3>Средние оценки · из 5</h3><p class="rec-note">Последние 7 тренировок · пропуски не учитываются</p>
    <div class="trend-tabs">${cards}</div>
    ${state.settings.ratingEnabled?`<button class="all-score" data-trend="all" aria-pressed="${all}">★　Все показатели · Рейтинг</button>`:''}
    <h4>${all?'Рейтинг тренировки':recoveryFields[recoveryMetric]}${recoveryMetric==="stress"?" · 5 — максимум":""}</h4>
    <div class="trend-bars">${columns||'<p class="rec-note">Сохрани тренировку, чтобы увидеть динамику.</p>'}</div>
    <p class="rec-note">${recent.length?'Нажми на дату, чтобы открыть запись. ':''}Кофеин · ${caffeine.length?caffeine.filter(x=>x==='Да').length+' из '+caffeine.length+' ответов «Да»':'нет ответов'}</p></article>`;
  box.onclick=e=>{
    const btn=e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.trend) {
      recoveryMetric=btn.dataset.trend;
      drawRecoveryOverview();
      box.querySelector('[aria-pressed=true]').focus({preventScroll:true});
    } else {
      const pick=document.getElementById('recPick');
      pick.value=btn.dataset.entry;
      pick.onchange();
      pick.scrollIntoView({block:'center'});
    }
  };
}
