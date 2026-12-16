function experimentEnabled(key){
  return state.settings.sideMenu===true && state.settings[key+'Enabled']===true;
}
function tabAvailable(key){
  return key!=='recovery'||experimentEnabled(key);
}
function visibleTabs(bar){
  return [...bar.querySelectorAll('[data-tab]')].filter(b=>tabAvailable(b.dataset.tab));
}
function syncLabTabs(){
  document.querySelectorAll('.glass-tabs [data-tab],#menuTabs [data-route]').forEach(b=>b.hidden=!tabAvailable(b.dataset.tab||b.dataset.route));
  document.querySelectorAll('.glass-tabs').forEach(bar=>{
    const tabs=visibleTabs(bar);
    bar.style.setProperty('--count',tabs.length);
    bar.classList.toggle('many-tabs',tabs.length>6);
    const index=tabs.findIndex(t=>t.dataset.tab===mainRoute(state.activeTab));
    if(index>=0){
      bar.style.setProperty('--tab-index',index);
      mainSliders.get(bar)?.snap();
    }
  });
  if(!tabAvailable(state.activeTab))switchTab('workout');
}

const lifts=['squat','bench-press','deadlift'];
function interpolate(row,value){
  const pos=1+(value-row[0])/5;
  if(!Number.isFinite(pos)||pos<1||pos>row.length-1)return null;
  const i=Math.floor(pos);
  return row[i]+(pos-i)*((row[i+1]??row[i])-row[i]);
}
function referenceKg(slug,kg,sex,age){
  if(!Object.hasOwn(benchmarks,slug)||!['m','f'].includes(sex))return null;
  const i=sex==='m'?1:3, table=benchmarks[slug], ages=table[i+1];
  return interpolate(table[i],kg)*interpolate(ages,age)/interpolate(ages,30)||null;
}
const benchmarkAliases=new Map([
  ['жим лежа со штангой','bench-press'],['жим штанги на горизонтальной скамье','bench-press'],
  ['жим штанги лежа на горизонтальной скамье','bench-press'],
  ['тяга становая','deadlift'],['становая','deadlift'],
  ['становая тяга со штангой','deadlift'],['классическая становая тяга','deadlift'],['становая тяга классическая','deadlift'],
  ['приседания со штангой на спине','squat'],['присед','squat'],['присед со штангой','squat'],
  ['подтягивания на турнике','pull-ups'],['брусья','dips'],['отжимания','push-ups'],
  ['тяга верхнего блока','lat-pulldown'],['жим штанги стоя','shoulder-press'],
  ['подъем штанги на бицепс','barbell-curl'],['жим гантелей на наклонной скамье','incline-dumbbell-bench-press']
]);
let benchmarkByKey = null;
function benchmarkKey(name){
  if(!benchmarkByKey){
    benchmarkByKey = new Map();
    for(const id of Object.keys(benchmarks)) benchmarkByKey.set(moveKey(benchmarks[id][0]), id);
  }
  const key=moveKey(name.trim().replace(/[.!]+$/,''));
  return benchmarkAliases.get(key) || benchmarkByKey.get(key);
}
function strengthRecords(){
  const records=new Map(),byId=new Map();
  const id=name=>benchmarkKey(name)||'custom:'+moveKey(name);
  function include(name,group){
    const key=id(name);
    if(!records.has(key))records.set(key,{name,group,score:0,weight:0,reps:1});
  }
  state.program.forEach(d=>d.exercises.forEach(ex=>{
    include(ex.name,'В программе');
    if(ex.id) byId.set(ex.id,records.get(id(ex.name)));
  }));
  for(const key of [...lifts,'shoulder-press','bent-over-row','pull-ups','dips','push-ups','romanian-deadlift','sled-leg-press','lat-pulldown','barbell-curl']){
    include(benchmarks[key][0],'База и классика');
  }
  function add(record,score,weight=0,reps=1){
    if(score>record.score)Object.assign(record,{score,weight,reps});
  }
  for(const w of state.history){
    const checked=usesChecks(w.exercises);
    for(const ex of w.exercises){
      const record=byId.get(ex.exId)||records.get(id(ex.name));
      if(!record)continue;
      const bodyweight=Object.hasOwn(repStandards,benchmarkKey(record.name));
      for(const s of ex.sets)if(isCountedSet(s,checked)){
        if(bodyweight && !parseWeight(s.weight)) add(record,parseReps(s.reps));
        else if(!bodyweight && parseReps(s.reps)<=10)add(record,calcEpley1RM(s.weight,s.reps),parseWeight(s.weight),parseReps(s.reps));
      }
    }
  }
  return [...records.values()].sort((a,b)=>b.score-a.score);
}
const labNum=n=>formatNum1RU(n);
function renderStrength(preserve=false){
  const root=document.getElementById('tab-strength');
  const get=id=>root.querySelector('#'+id);
  const saved=preserve&&get('powerEx')&&['powerEx','powerValue','powerReps'].map(id=>get(id).value);
  const records=historyStats(strengthRecords);
  const kg=parseWeight(state.profile.weight),age=Number(state.profile.age),sex=state.profile.sex;
  const missing=[!['m','f'].includes(sex)&&'пол',!kg&&'вес',!age&&'возраст'].filter(Boolean);
  const profile=missing.length?'Заполнить профиль · '+missing.join(', '):
    [sex==='m'?'Мужской':'Женский',labNum(kg)+' кг',age+' лет'].join(' · ');
  root.innerHTML=`
    <button class="lab-profile" type="button">
      <svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 0 1 16 0"/></svg>
      <span>${profile}</span>
      <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" aria-hidden="true"><path d="M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4"/></svg>
    </button>
    <article class="progress-card"><label class="exercise-picker" for="powerEx"><span>Упражнение</span><strong id="powerName" aria-hidden="true"></strong><select id="powerEx">${['В программе','База и классика'].map(group=>{
      const items=records.filter(r=>r.group===group);
      return items.length?`<optgroup label="${group}">${items.map(r=>`<option value="${escapeHtml(moveKey(r.name))}">${escapeHtml(r.name)}</option>`).join('')}</optgroup>`:'';
    }).join('')}</select></label>
    <div class="compare-inputs"><label id="weightWrap"><span id="powerUnit"></span><input id="powerValue" inputmode="decimal" placeholder="60"></label>
    <label>Повторения<input id="powerReps" inputmode="numeric" placeholder="8"></label></div>
    <p id="powerHint"></p><div id="powerDiff" aria-live="polite"></div></article>
    <details><summary>Как считается сравнение?</summary>
    <p>За средний уровень взят Intermediate из Strength Level. Берём норматив для твоего пола и веса, затем умножаем его на отношение возрастного норматива к нормативу в 30 лет. Между значениями таблицы используем линейную интерполяцию.</p>
    <p>Это оценка по отдельным таблицам, а не среднее арифметическое результатов людей с теми же параметрами. Процент показывает разницу с ориентиром.</p>
    <p>Для 2–10 повторений делим максимум на одно повторение на (1 + повторы / 30) по формуле Эпли. Указывай вес, с которым выполняешь максимум повторов с хорошей техникой. Для упражнений без отягощения сравниваем повторы.</p></details>`;
  root.querySelector('.lab-profile').onclick=()=>openProfileDrawer('info');
  const ex=get('powerEx'),weight=get('powerValue'),reps=get('powerReps'),out=get('powerDiff');
  let key,body;
  function compare(){
    const table=benchmarks[key];
    const n=Number(reps.value),w=Number(weight.value.trim().replace(',','.'));
    if(!table){out.textContent='Для этого упражнения пока нет норматива.';return;}
    if(missing.length){out.textContent='Укажи в профиле '+missing.join(', ')+', чтобы увидеть сравнение.';return;}
    const ref=referenceKg(key,kg,sex,age);
    if(!ref){
      const i=sex==='m'?1:3,range=row=>row[0]+'–'+(row[0]+5*(row.length-2));
      out.textContent=`Данные доступны для веса ${range(table[i])} кг и возраста ${range(table[i+1])} лет.`;return;
    }
    if(!/^\d+$/.test(reps.value.trim())||!Number.isSafeInteger(n)||n<1||(!body&&n>10)){
      out.textContent=body?'Введи число повторений.':'Укажи от 1 до 10 повторений.';return;
    }
    if(!body&&(!/^\d+([.,]\d+)?$/.test(weight.value.trim())||!Number.isFinite(w)||w<=0)){
      out.textContent='Введи вес в килограммах.';return;
    }
    const target=body||n===1?ref:ref/(1+n/30),actual=body?n:w;
    const pct=Math.round((actual/target-1)*1000)/10;
    const unit=body?' повт.':' кг';
    const result=pct?`На ${labNum(Math.abs(pct))}% ${pct>0?'выше':'ниже'} среднего уровня`:'На среднем уровне';
    out.innerHTML=`<strong class="lab-result">${result}</strong>
      <p>${body?'Без дополнительного веса':'На '+n+' повт.'}</p>
      ${[['Твой результат',actual],['Средний уровень',target]].map(([label,v])=>
        `<div class="strength-line">${label}<b>${labNum(v)}${unit}</b></div><div class="strength-track"><div style="width:${100*(v/Math.max(actual,target))}%"></div></div>`).join('')}
      <a target="_blank" rel="noopener" href="https://strengthlevel.com/strength-standards/${key}/kg">Strength Level · Intermediate ↗</a>`;
  }
  ex.onchange=()=>{
    const r=records.find(item=>moveKey(item.name)===ex.value);
    if(!r) return;
    get('powerName').textContent=r.name;
    key=benchmarkKey(r.name);
    body=Object.hasOwn(repStandards,key);
    get('weightWrap').hidden=body;
    get('powerUnit').textContent=/dumbbell|hammer-curl|arnold-press/.test(key)?'Одна гантель, кг':'Вес, кг';
    weight.value=r.weight||'';
    reps.value=r.score?(body?r.score:r.reps):'';
    get('powerHint').textContent=(r.score?'Из истории · ':'')+(body?'Максимум без дополнительного веса':'От 1 до 10 повторений');
    compare();
  };
  weight.oninput=reps.oninput=()=>{
    get('powerHint').textContent=get('powerHint').textContent.replace('Из истории · ','');
    compare();
  };
  if(saved)ex.value=saved[0];
  if(ex.selectedIndex<0)ex.selectedIndex=0;
  ex.onchange();
  if(saved&&ex.value===saved[0]&&(weight.value!==saved[1]||reps.value!==saved[2])){
    weight.value=saved[1];reps.value=saved[2];weight.oninput();
  }
}

function awardData(){
  const catalog=historyStats(exerciseCatalog);
  let count=0,sets=0,reps=0,kg=0,minutes=0,notes=0,logged=0;
  const moves=new Set(),weeks=new Set(),months=new Set();
  for(const w of state.history){
    const checked=usesChecks(w.exercises);
    const total=HistoryData.summary(w);
    if(!total.sets) continue;
    count++;sets+=total.sets;kg+=total.tonnage;minutes+=Math.max(0,Number(w.durationSec)||0)/60;
    weeks.add(getWeekKeyFromISO(w.date));months.add(w.date.slice(0,7));
    if(workoutRating(w.recovery)!==null)logged++;
    for(const ex of w.exercises){
      const work=ex.sets.filter(s=>isCountedSet(s,checked));
      if(!work.length)continue;
      moves.add(catalog.key(ex));if(ex.note?.trim())notes++;
      for(const s of work)reps+=Math.max(0,parseReps(s.reps)||0);
    }
  }
  const groups=[
    ['Тренировки',count,[1,5,20,50,100],'Первый старт|Разгон|В ритме|Полсотни|Клуб ста'],
    ['Рабочие подходы',sets,[10,50,250,500,1000],'Десятка|Рабочий темп|Крепкая база|Пять сотен|Тысяча подходов'],
    ['Повторения',reps,[50,250,1000,5000,10000],'Первые повторы|Точный счёт|Четыре цифры|Пять тысяч|Марафон повторов'],
    ['Тоннаж, кг',kg,[1000,5000,25000,100000,500000],'Первая тонна|Тяжёлый старт|Стальной запас|Сто тонн|Полмиллиона'],
    ['Время, мин',Math.floor(minutes),[30,120,600,1500,3000],'Полчаса|Два часа|Десять часов|Целые сутки с лишним|Пятьдесят часов'],
    ['Разные упражнения',moves.size,[3,6,12,20,35],'Три движения|Новые углы|Дюжина|Широкий арсенал|Исследователь'],
    ['Недели с тренировками',weeks.size,[2,4,8,16,52],'Снова в зале|Четыре недели|Привычка|Свой график|52 недели'],
    ['Месяцы с тренировками',months.size,[2,3,6,9,12],'Продолжение|Квартал|Полгода|Девять месяцев|Полный круг'],
    ['Заметки к упражнениям',notes,[1,5,15,30,60],'Первая мысль|Детали|Наблюдатель|Автор дневника|Летописец'],
    ['Полные оценки восстановления',logged,[1,3,10,25,50],'Проверка состояния|Три отметки|Слушаю себя|Баланс|Знаток своего ритма']
  ];
  return groups.flatMap(([label,value,goals,names],i)=>goals.map((goal,j)=>({label,value,goal,name:names.split('|')[j],level:j+1,group:i,done:value>=goal})));
}
const goalSymbols=[
  ['#b2fb49','M3 9v6m3-9v12m12-12v12m3-9v6M6 12h12'],
  ['#81ccff','M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4'],
  ['#ffa765','M4 10V6h16l-3-3m3 11v4H4l3 3'],
  ['#bba0ff','M9 8a3 3 0 1 1 6 0M6 8h12l3 12H3z'],
  ['#4bd9c1','M21 13a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 8v5l3 2M10 1h4'],
  ['#ff89a1','M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'],
  ['#83abff','M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 15l3 3 5-5'],
  ['#ffca69','M12 3l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z'],
  ['#89e7ff','M4 4h16v16H4zM8 9h8m-8 5h5'],
  ['#fe878c','M2 12h5l3-9 4 18 3-9h5']
];
function goalRow(a){
  const [color,path]=goalSymbols[a.group];
  return `<article class="goal-row ${a.done?'won':''}" style="--medal:${color}">
    <span class="goal-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg></span>
    <div><div class="goal-title"><h3>${a.name}</h3>
      <span>${a.done ? iosSymbol('check')+'Получено' : 'Ур. '+a.level}</span></div>
      <p>${a.label}</p>
      <div class="goal-track"><progress aria-label="${a.name}" value="${Math.min(a.value,a.goal)}" max="${a.goal}"></progress><b>${labNum(Math.min(a.value,a.goal))} / ${labNum(a.goal)}</b></div>
    </div>
  </article>`;
}

function nextGoalText(goal) {
  if(!goal) return 'У тебя вся коллекция!';
  const rest = Math.max(0.1,Math.round((goal.goal-goal.value)*10)/10);
  const forms = [
    ['тренировка','тренировки','тренировок'],['подход','подхода','подходов'],
    ['повторение','повторения','повторений'],'кг','мин',
    ['упражнение','упражнения','упражнений'],['активная неделя','активные недели','активных недель'],
    ['активный месяц','активных месяца','активных месяцев'],['заметка','заметки','заметок'],
    ['оценка','оценки','оценок']
  ][goal.group];
  return `До «${goal.name}» — ещё <b>${labNum(rest)} ${Array.isArray(forms)?quantityForm(rest,forms):forms}</b>`;
}

function trophyIcon(){
  return `<svg viewBox="0 0 140 140" aria-hidden="true">
    <defs>
      <linearGradient id="goldCup" x2="1" y2=".24">
        <stop stop-color="#b35b0e"/><stop offset=".18" stop-color="#ffc444"/><stop offset=".32" stop-color="#fff3a7"/>
        <stop offset=".47" stop-color="#ffce54"/><stop offset=".75" stop-color="#eb8716"/><stop offset=".92" stop-color="#ffcd56"/><stop offset="1" stop-color="#fff6bb"/>
      </linearGradient>
      <linearGradient id="goldRim" x2=".12" y2="1">
        <stop stop-color="#fff9ce"/><stop offset=".56" stop-color="#ffc244"/><stop offset="1" stop-color="#af4f04"/>
      </linearGradient>
    </defs>
    <g transform="rotate(10 70 70)">
      <path d="M37 33H16Q18 71 52 72M103 33h21q-2 38-36 39" fill="none" stroke="url(#goldRim)" stroke-linejoin="round" stroke-width="8"/>
      <g fill="url(#goldCup)">
        <path d="M62 78h16v16q0 10 16 11v9H46v-9q16-1 16-11z"/>
        <path d="M34 22h72q-1 59-36 62Q35 81 34 22"/>
        <rect x="42" y="106" width="56" height="15" rx="4"/>
      </g>
      <path d="M37 26h65c-3 36-32 48-57 37q12 22 27 21 29-8 32-58" fill="#ad4a08" opacity=".21"/>
      <rect x="30" y="15" width="80" height="12" rx="6" fill="url(#goldRim)"/>
      <ellipse cx="70" cy="17" rx="37" ry="3" fill="#ffa31a" stroke="#fff1a0" stroke-width="2"/>
      <rect x="58" y="81" width="24" height="7" rx="3" fill="url(#goldRim)"/>
      <rect x="37" y="117" width="66" height="9" rx="4" fill="url(#goldRim)"/>
      <path d="m70 33 5 11 13 2-9 9 2 13-11-6-11 6 2-13-9-9 13-2z" stroke="#ffe199" stroke-width="1.5" fill="#b46012"/>
      <path fill="#fff" opacity=".56" d="M40 29h5l4 24q-7-8-9-24"/>
    </g>
    <g fill="#fff7c0">
      <path class="spark" style="--lag:.33s" d="M18 80l3 9 9 3-9 3-3 9-3-9-9-3 9-3z"/>
      <path class="spark" style="--lag:.48s" d="M104 9l2 8 8 2-8 2-2 8-2-8-8-2 8-2z"/>
      <path class="spark" style="--lag:.62s" d="M113 83l1 5 5 1-5 1-1 5-1-5-5-1 5-1z"/>
    </g>
  </svg>`;
}

let awardSlider;
function renderAwards(){
  const root=document.getElementById('tab-awards');
  const items=historyStats(awardData);
  const won=items.filter(a=>a.done);
  const near=items.filter((a,i)=>!a.done&&(a.level===1||items[i-1].done))
    .sort((a,b)=>b.value/b.goal-a.value/a.goal);
  const previous=root.querySelector('[data-filter-award][aria-pressed=true]')?.dataset.filterAward;
  awardSlider?.destroy();
  root.innerHTML=`<h2>Достижения</h2>
    <div class="goals-cover">
      <div class="goal-score"><span>Получено наград</span>
        <strong>${won.length} <small>из ${items.length}</small></strong>
        <div><progress value="${won.length}" max="${items.length}" aria-label="Получено наград"></progress>
        <b>${Math.round(won.length/items.length*100)}%</b></div>
      </div>
      ${trophyIcon()}
      <div class="goal-next">${iosSymbol('star')}<span>${nextGoalText(near[0])}</span></div>
    </div>
    <div class="goal-filter progress-switch" role="group" aria-label="Достижения">
      <button data-filter-award="near">Ближайшие</button>
      <button data-filter-award="won">Получены</button>
      <button data-filter-award="all">Все</button>
    </div>
    <div class="award-list"></div>`;
  function show(filter){
    root.querySelectorAll('[data-filter-award]').forEach(b=>b.setAttribute('aria-pressed',String(filter===b.dataset.filterAward)));
    const list=filter==='all'?items:filter==='won'?won:near;
    root.querySelector('.award-list').innerHTML=list.map(a=>{
      let heading='';
      if(filter==='all' && a.level===1){
        const group=items.filter(item=>item.group===a.group);
        heading=`<div class="goal-group"><h3>${a.label}</h3><span>${group.filter(item=>item.done).length} / ${group.length}</span></div>`;
      }
      return heading+goalRow(a);
    }).join('') || `<div class="goal-empty">${iosSymbol('cup')}<strong>${won.length?'Все награды получены!':'Здесь появятся твои награды'}</strong>
      <p>${won.length?'Открой «Все», чтобы посмотреть коллекцию.':'Сохрани тренировку с рабочим подходом, чтобы получить первую награду.'}</p></div>`;
  }
  show(previous||'near');
  awardSlider=initSegmentSlider(root.querySelector('.goal-filter'),button=>{
    show(button.dataset.filterAward);
    awardSlider.moveToActive();
  });
}
