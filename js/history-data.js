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
    const number=x=>Number(String(x).replace(',','.'));
    const fmt=x=>x.toLocaleString('ru-RU');
    for (const w of ordered) {
      const checked=usesChecks(w.exercises), best=new Map(), gains=new Map();
      for (const ex of w.exercises) {
        const key=normName(ex.name);
        for (const s of ex.sets) {
          if (s.isWarmup || (checked && !s.done)) continue;
          const kg=number(s.weight), reps=number(s.reps);
          if (!Number.isFinite(kg)||kg<=0||!Number.isInteger(reps)||reps<=0) continue;
          const top=best.get(key);
          if (!top || kg>top.kg || (kg===top.kg && reps>top.reps)) best.set(key,{kg,reps});
          const prev=previous.get(key);
          if (prev && kg>prev.kg && reps>=prev.reps && kg>(gains.get(ex)?.kg||0)) {
            gains.set(ex,{kg,label:`↗ +${fmt(kg-prev.kg)} кг · ${fmt(prev.kg)} × ${prev.reps} → ${fmt(kg)} × ${reps}`});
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
  const ids = idsForName(ex.name);
  if (ex.exId) ids.add(ex.exId);
  const sorted = recentHistory || HistoryData.index(state.history).newest;
  for (const workout of sorted) {
    if (excludeWorkoutId && workout.id === excludeWorkoutId) continue;
    if (workout.date>date || (editing && workout.date===date && workout.createdAt>=editing.createdAt)) continue;
    const onlyDone = usesChecks(workout.exercises);
    const found = workout.exercises.find(item => sameExercise(item, ex.name, ids));
    if (!found) continue;
    const sets = found.sets.filter(s => (!onlyDone || s.done) && (s.weight !== '' || s.reps !== ''));
    if (sets.length) return { ...found, sets };
  }
  return null;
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
    const key=JSON.stringify(state.program.map(day=>day.exercises.map(e=>[e.name,e.muscle])));
    let entry=cache.get(state.history);
    if(!entry || entry.key!==key){
      entry={key,values:new Map()};
      cache.set(state.history,entry);
    }
    if(!entry.values.has(compute)) entry.values.set(compute,compute(state.history));
    return entry.values.get(compute);
  };
})();
