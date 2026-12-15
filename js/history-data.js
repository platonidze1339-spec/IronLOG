import { state } from './state.js';
import {
  exerciseIds,
  getTodayISO,
  hasSetData,
  isCountedSet,
  normName,
  sameExercise,
  uniqueExerciseIds,
  usesChecks,
  workoutTotals
} from './utils.js';

// Сохранённые тренировки заменяются целиком при правке. Черновики в кэш не попадают.
const HistoryData = (() => {
  const versions = new WeakMap();
  const totals = new WeakMap();

  function summary(workout) {
    if (!totals.has(workout)) totals.set(workout, workoutTotals(workout));
    return totals.get(workout);
  }

  function index(history) {
    if (versions.has(history)) return versions.get(history);
    const newest = [...history].sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt-a.createdAt);
    const months = new Map();
    for (const w of newest) {
      const month = w.date.slice(0,7);
      if (!months.has(month)) months.set(month,[]);
      months.get(month).push(w);
    }
    let gains, oldest;
    const result = {
      newest,
      month: key=>months.get(key)||[],
      get oldest() { return oldest ??= [...newest].reverse(); },
      get gains() { return gains ??= calculateGains(this.oldest); }
    };
    versions.set(history,result);
    return result;
  }

  function calculateGains(ordered) {
    const previous=new Map(), results=new Map();
    const ids=uniqueExerciseIds(ordered.flatMap(w=>w.exercises));
    const number=x=>Number(String(x).replace(',','.'));
    const fmt=x=>x.toLocaleString('ru-RU');
    for (const w of ordered) {
      const checked=usesChecks(w.exercises), best=new Map(), gains=new Map();
      for (const ex of w.exercises) {
        const name=normName(ex.name),id=ex.exId||ids.get(name);
        const key=id?'id:'+id:'name:'+name;
        for (const s of ex.sets) {
          if (!isCountedSet(s,checked)) continue;
          const kg=number(s.weight), reps=number(s.reps);
          if (!Number.isFinite(kg)||kg<=0||!Number.isInteger(reps)||reps<=0) continue;
          const top=best.get(key);
          if (!top || kg>top.kg || (kg===top.kg && reps>top.reps)) best.set(key,{kg,reps});
          const prev=previous.get(key);
          const gain=gains.get(ex);
          if (prev && kg>prev.kg && reps>=prev.reps &&
              (!gain || kg>gain.kg || (kg===gain.kg && reps>gain.reps))) {
            gains.set(ex,{kg,reps,label:`↗ +${fmt(kg-prev.kg)} кг · ${fmt(prev.kg)} × ${prev.reps} → ${fmt(kg)} × ${reps}`});
          }
        }
      }
      for (const [k,v] of best) previous.set(k,v);
      if (gains.size) results.set(w,new Map([...gains].map(([ex,v])=>[ex,v.label])));
    }
    return results;
  }
  
  return Object.freeze({index,summary});
})();

function getLastExerciseHistory(ex, excludeWorkoutId = null, date = getTodayISO(), recentHistory=null) {
  const editing=excludeWorkoutId && state.history.find(w=>w.id===excludeWorkoutId);
  const ids=exerciseIds(ex);
  const sorted = recentHistory || HistoryData.index(state.history).newest;
  let warmup=null;
  for (const workout of sorted) {
    if (excludeWorkoutId && workout.id === excludeWorkoutId) continue;
    if (workout.date>date || (editing && workout.date===date && workout.createdAt>=editing.createdAt)) continue;
    const onlyDone = usesChecks(workout.exercises);
    const found = workout.exercises.find(item => sameExercise(item, ex.name, ids));
    if (!found) continue;
    const sets=found.sets.filter(s=>s.isWarmup ? hasSetData(s) : isCountedSet(s,onlyDone));
    if(sets.some(s=>!s.isWarmup)){
      if(warmup) return {...found,sets:[...warmup.sets,...sets.filter(s=>!s.isWarmup)]};
      return {...found,sets};
    }
    if(!warmup && sets.length) warmup={...found,sets};
  }
  return warmup;
}

function getMatchingPrevSet(lastEx, currentSets, setIdx) {
  if (!lastEx || !Array.isArray(lastEx.sets)) return null;
  const curr = currentSets[setIdx];
  if (!curr) return null;
  const isWarmup = Boolean(curr.isWarmup);
  let rank = 0;
  for (let i = 0; i < setIdx; i++) {
    if (Boolean(currentSets[i].isWarmup) === isWarmup) rank++;
  }
  const prevPool = lastEx.sets.filter(s => Boolean(s.isWarmup) === isWarmup);
  return prevPool[rank] || null;
}

// Группы мышц для старых упражнений могут зависеть от текущей программы.
const historyStats = (() => {
  const cache=new WeakMap();
  return function cached(compute) {
    const key=JSON.stringify(state.program.map(day=>day.exercises.map(e=>[e.id,e.name,e.muscle])));
    let entry=cache.get(state.history);
    if(!entry || entry.key!==key){
      entry={key,values:new Map()};
      cache.set(state.history,entry);
    }
    if(!entry.values.has(compute)) entry.values.set(compute,compute(state.history));
    return entry.values.get(compute);
  };
})();

// Одна идентификация для CSV и достижений. Сами записи не переименовываем.
function exerciseCatalog(history){
  const active=new Map(),canonical=new Map(),aliases=new Map(),names=new Map();
  function remember(name,key){
    const normalized=normName(name);
    if(!aliases.has(normalized)) aliases.set(normalized,key);
    else if(aliases.get(normalized)!==key) aliases.set(normalized,null);
  }
  for(const day of state.program) for(const ex of day.exercises){
    if(!ex.id) continue;
    const name=normName(ex.name);
    if(!active.has(name)) active.set(name,ex.id);
    const id=active.get(name);
    canonical.set(ex.id,id);
    remember(ex.name,'id:'+id);
  }
  const byId=id=>'id:'+(canonical.get(id)??id);
  for(const w of history) for(const ex of w.exercises){
    if(ex.exId) remember(ex.name,byId(ex.exId));
  }
  function key(ex){
    if(ex.exId) return byId(ex.exId);
    return aliases.get(normName(ex.name)) || 'name:'+normName(ex.name);
  }
  for(const w of HistoryData.index(history).newest){
    const checked=usesChecks(w.exercises);
    for(const ex of w.exercises){
      const id=key(ex);
      if(!names.has(id)&&ex.sets.some(s=>s.isWarmup?hasSetData(s):isCountedSet(s,checked))) names.set(id,ex.name);
    }
  }
  for(const day of state.program) for(const ex of day.exercises){
    if(ex.id && names.has(byId(ex.id))) names.set(byId(ex.id),ex.name);
  }
  // Разные ID могут иметь одинаковую подпись после повторного использования имени.
  const seen=new Map();
  for(const [id,name] of names){
    const normalized=normName(name);
    const number=(seen.get(normalized)||0)+1;
    seen.set(normalized,number);
    if(number>1) names.set(id,name+' ('+number+')');
  }
  return {key,names};
}

export {
  HistoryData,
  exerciseCatalog,
  getLastExerciseHistory,
  getMatchingPrevSet,
  historyStats
};
