const assert=require('node:assert/strict');
const browserTest=require('./browser.cjs');
browserTest(async(page,open)=>{
  page.setDefaultTimeout(20000);
  assert.deepEqual(await page.evaluate(async()=>{
    state.settings.sideMenu=true;
    state.settings.recoveryEnabled=true;
    enterSession();
    const d=getActiveDraft(),set=d.exercises[0].sets[0],jobs=[];
    for(let i=0;i<100;i++)for(const value of ['1','10','100']){
      set.weight=value;
      set.reps='8';
      set.done=true;
      d.exercises[0].note=String(i);
      jobs.push(saveDrafts());
    }
    const results=await Promise.all(jobs);
    const saved=HistoryDB.session()[STORAGE_KEYS.DRAFT][state.activeDay];
    return [results.filter(Boolean).length,saved.exercises[0].sets[0].weight,saved.exercises[0].note,document.querySelector('#historyConflict').open];
  }),[300,'100','99',false]);
  assert.deepEqual(await page.evaluate(async()=>{
    const root=document.querySelector('#sessionRecovery');
    const buttons=root.querySelectorAll('fieldset:first-of-type button');
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      const req=put.apply(this,args);
      if(args[1]==='session')req.onsuccess=()=>this.transaction.abort();
      return req;
    };
    buttons[0].click();buttons[1].click();await root.scorePending;
    IDBObjectStore.prototype.put=put;
    const failed=[!!getActiveDraft().recovery,root.querySelectorAll('[aria-pressed=true]').length];
    buttons[1].click();buttons[2].click();await root.scorePending;
    return [...failed,buttons[2].ariaPressed,getActiveDraft().recovery[buttons[2].dataset.field]];
  }),[false,0,'true',3]);
  const other=await open();
  assert.ok(await other.evaluate(async()=>{
    state.activeDay=state.program[1].day;
    getActiveDraft().exercises[0].note='from other tab';
    return saveDrafts();
  }));
  assert.deepEqual(await page.evaluate(async()=>{
    const active=getActiveDraft();
    await HistoryDB.refreshInactiveDrafts();
    return [active===getActiveDraft(),state.drafts[state.program[1].day].exercises[0].note];
  }),[true,'from other tab']);
  assert.ok(await page.evaluate(async()=>{
    const ex=getActiveDraft().exercises[0];
    for(let i=0;i<30;i++){ex.note='note'+i;saveDrafts();}
    return saveCurrentWorkout();
  }));
  await page.reload();await page.waitForFunction(()=>document.documentElement.dataset.ironlogReady);
  assert.deepEqual(await page.evaluate(()=>[state.history.length,state.history[0].exercises[0].note,!!state.history[0].recovery,state.drafts[state.program[1].day].exercises[0].note]),[1,'note29',true,'from other tab']);
  console.log('OK queue, recovery abort and retry, inactive drafts, finish');
}).catch(e=>{console.error(e);process.exitCode=1});
