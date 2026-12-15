const assert=require('node:assert/strict');
const browserTest=require('./browser.cjs');
browserTest(async page=>{
  const run=fn=>page.evaluate(fn);
  assert.deepEqual(await run(()=>{
    const ex=state.program[0].exercises[0];
    const make=(i,weight)=>({...sample(i),exercises:[{exId:ex.id,name:ex.name,muscle:ex.muscle,sets:[{weight,reps:'10',done:true}]}]});
    state.history=[make(0,'65'),make(1,''),make(2,'60')];
    switchTab('progress');
    return progressChartInstance.data.datasets[0].data;
  }),[60,null,65]);
  assert.deepEqual(await run(()=>{
    state.history=[state.history[1]];
    renderProgressScreen();
    return [document.querySelector('.metric-btn[aria-pressed=true]').dataset.metric,prMaxWeight.textContent,progressChartInstance.data.datasets[0].data];
  }),['maxReps','10 повт.',[10]]);
  assert.deepEqual(await run(()=>{
    const monday=getWeekMonday(new Date());
    monday.setDate(monday.getDate()-84);
    state.history=[{...state.history[0],date:formatISODate(monday)}];
    state.volumeWeekOffset=-12;
    switchTab('volume');
    return [volumeChartInstance.data.labels.at(-1),formatWeekRangeShort(monday),volumeChartInstance.data.datasets[0].data];
  }).then(([a,b,c])=>[a===b,c]),[true,[0,0,0,0,0,0,0,1]]);
  await page.reload();await page.waitForFunction(()=>document.documentElement.dataset.ironlogReady);
  assert.ok(await run(async()=>{
    const ex=state.program[0].exercises[0];
    const w={id:'legacy',date:'2026-01-01',createdAt:1,exercises:[{name:ex.name,sets:[{weight:'88',reps:'7',done:true}]}]};
    await saveDrafts();
    if(!await appendWorkout(w,state.drafts)) return false;
    const rename=()=>{state.program[0].exercises[0].name='Переименование';syncDraftWithProgram(state.program[0].day)};
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      const req=put.apply(this,args);
      if(this.name==='workouts')req.onsuccess=()=>this.transaction.abort();
      return req;
    };
    const failed=await changeProgram(rename);
    IDBObjectStore.prototype.put=put;
    if(failed||state.history[0].exercises[0].exId||state.program[0].exercises[0].name==='Переименование')return false;
    return changeProgram(rename);
  }));
  await page.reload();await page.waitForFunction(()=>document.documentElement.dataset.ironlogReady);
  assert.deepEqual(await run(()=>{
    switchTab('progress');
    return [progressExerciseSelect.value,prMaxWeight.textContent,state.program[0].exercises[0].id===state.history[0].exercises[0].exId];
  }),['Переименование','88 кг',true]);
  console.log('OK gaps, reps, selected week, rename failure and reload');
}).catch(e=>{console.error(e);process.exitCode=1});
