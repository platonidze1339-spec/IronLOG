const assert=require('node:assert/strict');
const browserTest=require('./browser.cjs');
browserTest(async page=>{
  const run=fn=>page.evaluate(fn);
  assert.ok(await run(()=>{
    const trigger=document.querySelector('#openProfileBtn');
    trigger.focus();window.originalFocus=document.activeElement;
    openProfileDrawer('settings');
    return document.querySelector('main').inert && document.activeElement===closeProfileBtn;
  }));
  await page.keyboard.press('Escape');
  assert.ok(await run(()=>profileDrawer.inert&&!document.querySelector('main').inert&&document.activeElement===window.originalFocus));
  assert.deepEqual(await run(async()=>{
    enterSession();
    await saveDrafts();
    const put=IDBObjectStore.prototype.put;
    let writes=0;
    IDBObjectStore.prototype.put=function(...args){
      if(args[1]==='session')writes++;
      return put.apply(this,args);
    };
    const input=exerciseList.querySelector('[data-input=note]');
    for(let i=1;i<=40;i++){
      input.value='Запись '+i;
      input.dispatchEvent(new Event('input',{bubbles:true}));
    }
    const before=writes;
    window.dispatchEvent(new Event('pagehide'));
    await HistoryDB.read(true);
    IDBObjectStore.prototype.put=put;
    return [before,writes,HistoryDB.session()[STORAGE_KEYS.DRAFT][state.activeDay].exercises[0].note];
  }),[0,1,'Запись 40']);
  assert.ok(await run(()=>{
    const ex=getActiveDraft().exercises[0];
    ex.sets.at(-1).weight='30';
    removeSet(0);
    if(undoSet.hidden)return false;
    switchTab('faq');
    if(!undoSet.hidden||document.body.classList.contains('training-now'))return false;
    switchTab('workout');
    return document.body.classList.contains('training-now')&&getActiveDraft().exercises[0].note==='Запись 40';
  }));
  assert.ok(await run(async()=>{
    const set=getActiveDraft().exercises[0].sets[0];
    Object.assign(set,{weight:'63',reps:'7',done:true});
    const note=exerciseList.querySelector('[data-input=note]');
    note.value='последняя правка';
    note.dispatchEvent(new Event('input',{bubbles:true}));
    return saveCurrentWorkout();
  }));
  await page.reload();await page.waitForFunction(()=>window.ironlogReady);
  assert.equal(await run(()=>state.history[0].exercises[0].note),'последняя правка');
  assert.ok(await run(()=>{
    const now=new Date(),date=formatISODate(new Date(now.getFullYear(),now.getMonth()+1,3));
    state.history=[{...state.history[0],date}];
    calendarDate=getTodayISO();
    switchTab('history');
    document.querySelector('[data-move="1"]').click();
    return calendarDate===date&&document.querySelector('[data-move="1"]').disabled;
  }));
  assert.ok(await run(async()=>{
    let start=0,resolve;
    const wait=new Promise(r=>resolve=r);
    audioCtx={state:'interrupted',currentTime:0,resume:()=>wait,
      createOscillator:()=>({frequency:{setValueAtTime(){}},connect(){},start(){start++},stop(){}}),
      createGain:()=>({gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}})};
    document.getElementById('restTimerEnabled').click();
    stopTimer();
    const playing=playBeepSound();
    if(start)return false;
    audioCtx.state='running';resolve();await playing;
    return start===3;
  }));
  console.log('OK drawer, 40 inputs to 1 write, navigation, final note, future month, audio resume');
}).catch(e=>{console.error(e);process.exitCode=1});
