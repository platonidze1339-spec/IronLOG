// @ts-check

/**
 * @typedef {{weight:string|number,reps:string|number,rir?:string|number,done?:boolean,isWarmup?:boolean}} SetEntry
 * @typedef {{name:string,exId?:string|null,slotId?:string,muscle?:string,note?:string,swappedFrom?:string|null,sets:SetEntry[]}} Exercise
 * @typedef {{exercises:Exercise[],date?:string,startedAt?:number|null,recovery?:unknown,baseRevision?:string}} Draft
 * @typedef {{id:string,date:string,createdAt:number,day:string|number,dayTitle:string,exercises:Exercise[],durationSec?:number,recovery?:unknown,totalSets?:number,totalTonnage?:number}} Workout
 */

/** @param {Workout} w */
function workoutRevision(w) {
  // Та же форма полей до и после импорта JSON.
  return JSON.stringify([w.date,w.recovery,w.exercises.map(ex=>[ex.name,ex.note,ex.sets.map(s=>
    [String(s.weight),String(s.reps),String(s.rir??''),!!s.done,!!s.isWarmup])])]);
}

/** @param {SetEntry} set
 * @returns {'reps'|'weight'|''} */
function setError(set) {
  const weight=String(set.weight??'').trim(), reps=String(set.reps??'').trim();
  if (!/^\d+$/.test(reps) || !Number.isSafeInteger(Number(reps)) || Number(reps)<1) return 'reps';
  if (weight && (!/^\d+(?:[.,]\d+)?$/.test(weight) || !Number.isFinite(Number(weight.replace(',','.'))))) return 'weight';
  return '';
}

/**
 * @param {Draft} draft
 * @param {boolean} includeFilled
 * @param {(exercise:Exercise)=>string} muscleFor
 * @returns {Exercise[]}
 */
function snapshotExercises(draft,includeFilled,muscleFor) {
  return draft.exercises.map(ex => ({
    exId: ex.exId || null,
    name: ex.name,
    muscle: muscleFor(ex),
    note: ex.note || '',
    swappedFrom: ex.swappedFrom || null,
    sets: ex.sets.map(s => ({
      weight: s.weight,
      reps: s.reps,
      rir: s.rir ?? '',
      done: Boolean(s.done || (includeFilled && !s.isWarmup && !setError(s))),
      isWarmup: Boolean(s.isWarmup)
    }))
  }));
}

export { setError, snapshotExercises, workoutRevision };
