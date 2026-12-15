const assert=require('node:assert/strict');
const browserTest=require('./browser.cjs');

async function history(page) {
  const run=fn=>page.evaluate(fn);
  await run(()=>{
    state.history=Array.from({length:500},(_,i)=>sample(i));
    state.history[0].exercises[0].note='Проверка заметки';
    state.settings.gainsEnabled=true;
    switchTab('history');
  });
  assert.equal(await run(()=>historyList.childElementCount),20);
  assert.equal(await page.locator('[data-action=edit-history]').count(),0);
  await page.locator('[data-action=toggle-history]').first().click();
  assert.match(await page.locator('#hist-body-w0').innerText(),/Проверка заметки/);
  await page.locator('[data-action=toggle-history]').first().click();
  assert.equal(await page.locator('[data-action=edit-history]').count(),0);
  await run(()=>historyList.lastElementChild.scrollIntoView());
  await page.waitForFunction(()=>historyList.childElementCount>=40);
  await run(()=>{
    state.historyFilter='2';renderHistoryScreen();
    calendarDate=state.history[440].date;renderCalendar();
    document.querySelector('[data-session="w440"]').click();
  });
  assert.equal(await run(()=>state.historyFilter),'all');
  assert.ok(await page.locator('#hist-body-w440').isVisible());
  assert.equal(await page.locator('[data-action=edit-history]').count(),1);
  await run(()=>document.querySelector('[data-view=map]').click());
  assert.equal(await page.locator('[data-action=heatmap-day]').count(),126);
  await run(()=>{state.history=[];switchTab('history')});
  assert.equal(await page.locator('[data-action=toggle-history]').count(),0);
  await run(()=>{state.history=[sample(0)];switchTab('progress')});
  assert.equal(await run(()=>Chart.version),'4.4.1');
  assert.ok(await run(()=>!!progressChartInstance));
}

async function training(page) {
  const run=fn=>page.evaluate(fn);
  await run(()=>{state.settings.autoStartTimer=true;enterSession();toggleSetDone(0,0)});
  assert.equal(await run(()=>timerState.running),false);
  for(let i=0;i<2;i++){
    for(const [key,value] of [['weight','60'],['reps','8']]){
      await page.fill('[data-input="'+key+'"][data-ex-idx="0"][data-set-idx="'+i+'"]',value);
    }
  }
  assert.equal(await run(()=>statTonnage.textContent),'0');
  await page.locator('[data-action=toggle-done]').first().click();
  assert.deepEqual(await run(()=>[statTonnage.textContent,document.activeElement.dataset.action,timerState.running]),['480','toggle-done',true]);
  await page.reload(); await page.waitForFunction(()=>document.documentElement.dataset.ironlogReady);
  assert.ok(await run(()=>timerState.running && timerState.secondsLeft>0));
  await run(()=>{stopTimer();timerWidget.classList.add('hidden');enterSession()});
  await page.click('#saveWorkoutBtn');
  await page.click('#chooseSets [value=all]');
  await page.waitForFunction(()=>state.history.length===1);
  assert.equal(await run(()=>state.history[0].totalTonnage),960);
  await run(()=>{
    enterSession();
    Object.assign(getActiveDraft().exercises[0].sets.at(-1),{weight:'79',reps:'7',rir:'3',done:true,isWarmup:true});
    removeSet(0);
  });
  await page.click('#undoSet button');
  assert.deepEqual(await run(()=>getActiveDraft().exercises[0].sets.at(-1)),
    {weight:'79',reps:'7',rir:'3',done:true,isWarmup:true});
}

async function concurrency(page,open) {
  const other=await open();
  await other.evaluate(()=>{state.activeDay=state.program[1].day;renderWorkoutScreen()});
  function save(weight){
    enterSession();
    Object.assign(getActiveDraft().exercises[0].sets[0],{weight,reps:'8',done:true});
    return saveCurrentWorkout();
  }
  for(let i=0;i<8;i++){
    const results=await Promise.all([page.evaluate(save,String(60+i)),other.evaluate(save,String(90+i))]);
    assert.deepEqual(results,[true,true]);
  }
  await page.reload(); await page.waitForFunction(()=>document.documentElement.dataset.ironlogReady);
  assert.equal(await page.evaluate(()=>new Set(state.history.map(w=>w.id)).size),16);
  await page.evaluate(()=>{
    switchTab('history');
    document.querySelector('[data-action=toggle-history]').click();
    document.querySelector('[data-action=edit-history]').click();
  });
  await other.reload(); await other.waitForFunction(()=>document.documentElement.dataset.ironlogReady);
  await other.evaluate(()=>withHistoryLock(()=>commitHistory(state.history.map(w=>({...w,dayTitle:'Изменено'})))));
  assert.equal(await page.evaluate(()=>saveCurrentWorkout()),false);
  assert.ok(await page.locator('#historyConflict').isVisible());
  assert.equal(await page.evaluate(async()=>{await HistoryDB.read();return state.history[0].dayTitle}),'Изменено');
}

async function performanceChecks(page) {
  assert.ok(await page.evaluate(()=>{
    state.history=[sample(0)];
    const awards=historyStats(awardData),records=historyStats(strengthRecords);
    if(awards!==historyStats(awardData)||records!==historyStats(strengthRecords))return false;
    state.history=[sample(1),...state.history];
    if(awards===historyStats(awardData)||records===historyStats(strengthRecords))return false;
    const next=historyStats(strengthRecords);
    state.program[0].exercises[0].name='Новое упражнение';
    return next!==historyStats(strengthRecords);
  }));
  assert.ok(await page.evaluate(()=>{
    enterSession();
    const other=exerciseList.children[1],day=daySelector.firstElementChild;
    const sets=getActiveDraft().exercises[0].sets;
    const n=sets.length;
    addSet(0);
    if(sets.length!==n+1)return false;
    toggleWarmup(0,n);
    removeSet(0);
    document.querySelector('#undoSet button').click();
    return sets.length===n+1 && sets[n].isWarmup && other===exerciseList.children[1] &&
      day===daySelector.firstElementChild && exerciseList.children[0].querySelectorAll('[data-input=weight]').length===n+1;
  }));
}

(async()=>{
  for (const test of [performanceChecks,history,training,concurrency]){
    await browserTest(test);
    console.log('OK',test.name);
  }
})().catch(err=>{console.error(err);process.exitCode=1});
