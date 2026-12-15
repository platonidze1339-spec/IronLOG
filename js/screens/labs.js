import { HistoryData, exerciseCatalog, historyStats } from '../history-data.js';
import { glassMotion, switchTab } from '../navigation.js';
import { moveKey } from './builder.js';
import { openProfileDrawer } from './profile.js';
import { workoutRating } from './recovery.js';
import { benchmarks, repStandards } from '../standards.js';
import { state } from '../state.js';
import {
  calcEpley1RM,
  escapeHtml,
  getWeekKeyFromISO,
  isCountedSet,
  parseReps,
  parseWeight,
  usesChecks
} from '../utils.js';

function experimentEnabled(key){
  return state.settings.sideMenu===true && state.settings[key+'Enabled']===true;
}
function tabAvailable(key){
  return !['recovery','strength','awards'].includes(key)||experimentEnabled(key);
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
    const index=tabs.findIndex(t=>t.dataset.tab===state.activeTab);
    if(index>=0){
      bar.style.setProperty('--tab-index',index);
      glassMotion.get(bar)?.(index);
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
function benchmarkKey(name){
  const key=moveKey(name.trim().replace(/[.!]+$/,''));
  const aliases=new Map([
    ['жим лежа со штангой','bench-press'],['жим штанги на горизонтальной скамье','bench-press'],
    ['тяга становая','deadlift'],['становая','deadlift'],['приседания со штангой на спине','squat'],
    ['подтягивания на турнике','pull-ups'],['брусья','dips'],['отжимания','push-ups'],
    ['тяга верхнего блока','lat-pulldown'],['жим штанги стоя','shoulder-press'],
    ['подъем штанги на бицепс','barbell-curl'],['жим гантелей на наклонной скамье','incline-dumbbell-bench-press']
  ]);
  if(aliases.has(key))return aliases.get(key);
  if(['становая тяга со штангой','классическая становая тяга','становая тяга классическая'].includes(key))return 'deadlift';
  if(['присед','присед со штангой'].includes(key))return 'squat';
  if(key==='жим штанги лежа на горизонтальной скамье')return 'bench-press';
  return Object.keys(benchmarks).find(id=>moveKey(benchmarks[id][0])===key);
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
const labNum=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:1});
function renderStrength(preserve=false){
  const root=document.getElementById('tab-strength');
  const get=id=>root.querySelector('#'+id);
  const saved=preserve&&get('powerEx')&&['powerEx','powerValue','powerReps'].map(id=>get(id).value);
  const records=historyStats(strengthRecords);
  const kg=parseWeight(state.profile.weight),age=Number(state.profile.age),sex=state.profile.sex;
  const missing=[!['m','f'].includes(sex)&&'пол',!kg&&'вес',!age&&'возраст'].filter(Boolean);
  const profile=missing.length?'Заполнить профиль · '+missing.join(', '):
    [sex==='m'?'Мужской':'Женский',labNum(kg)+' кг',age+' лет'].join(' · ');
  root.innerHTML=`<h2>Сила</h2>
    <button class="lab-profile" type="button">${profile}　✎</button>
    <article><label>Упражнение<select id="powerEx">${['В программе','База и классика'].map(group=>{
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
function renderAwards(){
  const root=document.getElementById('tab-awards'),items=historyStats(awardData),got=items.filter(a=>a.done).length;
  root.innerHTML=`<h2>Достижения</h2><article><h3>Твоя коллекция</h3><b class="lab-value">${got} / ${items.length}</b><progress value="${got}" max="${items.length}"></progress><p>За всю сохранённую историю. Активные недели и месяцы не обязательно идут подряд.</p></article>
    <div class="cal-switch"><button data-filter-award="near">Ближайшие</button><button data-filter-award="won">Получены</button><button data-filter-award="all">Все</button></div><div class="award-list"></div>`;
  function show(filter){
    root.querySelectorAll('[data-filter-award]').forEach(b=>b.setAttribute('aria-pressed',String(filter===b.dataset.filterAward)));
    const list=filter==='all'?items:filter==='won'?items.filter(a=>a.done):items.filter((a,i)=>!a.done&&(a.level===1||items[i-1].done)).sort((a,b)=>b.value/b.goal-a.value/a.goal);
    root.querySelector('.award-list').innerHTML=list.map(a=>`<article class="${a.done?'won':''}"><small>${a.done?'★ Получено':'◇ Уровень '+a.level}</small><h3>${a.name}</h3><p>${a.label}</p><progress value="${Math.min(a.value,a.goal)}" max="${a.goal}"></progress><b>${labNum(a.value)} / ${labNum(a.goal)}</b></article>`).join('')||'<p>'+(got?'Все награды получены!':'Здесь появятся твои награды.')+'</p>';
  }
  root.querySelectorAll('[data-filter-award]').forEach(b=>b.onclick=()=>show(b.dataset.filterAward));
  show('all');
}

export {
  experimentEnabled,
  renderAwards,
  renderStrength,
  syncLabTabs,
  tabAvailable,
  visibleTabs
};
