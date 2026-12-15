const assert=require('node:assert/strict');
const browserTest=require('./browser.cjs');
function seed(){
  if(location.protocol!=='http:') return;
  if(localStorage.getItem('seeded'))return;
  localStorage.setItem('seeded','1');
  const history=Array.from({length:2000},(_,i)=>({
    id:'old'+i,date:'2026-01-01',dayTitle:'День '+i,createdAt:2000-i,
    exercises:[{name:'Жим',note:'Тест',sets:[{weight:'60',reps:'8',rir:'2',done:true}]}]
  }));
  localStorage.setItem('ironlog_history_v1',JSON.stringify(history));
  localStorage.setItem('ironlog_profile_v1',JSON.stringify({name:'Иван'}));
}
browserTest(async page=>{
  const reload=async()=>{await page.reload();await page.waitForFunction(()=>document.documentElement.dataset.ironlogReady)};
  const check=()=>page.evaluate(()=>[state.history.length,state.history[0].id,state.history.at(-1).id,
    state.history[999].exercises[0].sets[0].rir,state.profile.name,localStorage.getItem(STORAGE_KEYS.HISTORY)]);
  const expected=[2000,'old0','old1999','2','Иван',null];
  assert.deepEqual(await check(),expected);
  assert.deepEqual(await page.evaluate(async()=>{
    const counts={};
    for(const key of ['put','add','clear','delete']){
      const original=IDBObjectStore.prototype[key];
      IDBObjectStore.prototype[key]=function(...args){
        if(this.name==='workouts') counts[key]=(counts[key]||0)+1;
        return original.apply(this,args);
      };
    }
    await withHistoryLock(()=>appendWorkout(sample(1),state.drafts));
    await withHistoryLock(()=>commitHistory(state.history.map((w,i)=>i?w:{...w,dayTitle:'Правка'})));
    return counts;
  }),{add:1,put:1});
  await reload();
  assert.deepEqual(await page.evaluate(()=>[state.history.length,state.history[0].dayTitle]),[2001,'Правка']);
  assert.equal(await page.evaluate(()=>withHistoryLock(()=>commitHistory(state.history.slice(1)))),true);
  await reload();
  assert.deepEqual(await check(),expected);
  assert.equal(await page.evaluate(async()=>{
    const snapshot=prepareBackup(JSON.parse(JSON.stringify(backupSnapshot())));
    await withHistoryLock(()=>commitHistory([]));
    return withHistoryLock(()=>restoreBackup(snapshot));
  }),true);
  await reload();
  assert.deepEqual(await check(),expected);
  assert.equal(await page.evaluate(async()=>{
    const original=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      const req=original.apply(this,args);
      if(this.name==='workouts')req.onsuccess=()=>this.transaction.abort();
      return req;
    };
    return withHistoryLock(()=>commitHistory(state.history.map((w,i)=>i?w:{...w,id:'old0',dayTitle:'Сбой'}),{...state.drafts,test:{exercises:[]}}));
  }),false);
  await reload();
  assert.deepEqual(await page.evaluate(()=>[state.history[0].dayTitle,!!state.drafts.test]),['День 0',false]);
  console.log('OK migration, incremental writes, reload, delete, import, abort');
},seed).catch(e=>{console.error(e);process.exitCode=1});
