const assert=require('node:assert/strict');
const browserTest=require('./browser.cjs');
async function run(){
  await browserTest(async p=>{
    await p.evaluate(()=>{state.settings.sideMenu=true;applySeason()});
    await p.click('#menuOpen');
    await p.click('#sideMenu [data-panel=info]');
    assert.equal(await p.evaluate(()=>{
      weightLogDate.value='2024-01-03';
      weightLogDate.dispatchEvent(new Event('change'));
      refreshWeightDate();
      return weightLogDate.value;
    }),'2024-01-03');
    await p.click('#closeProfileBtn');
    assert.equal(await p.evaluate(()=>document.activeElement===menuOpen),true);
    assert.ok(await p.evaluate(()=>{
      openProfileDrawer();
      const today=weightLogDate.value===getTodayISO();
      closeProfileDrawer();
      return today;
    }));
    const downloads=[];
    p.on('download',d=>downloads.push(d.suggestedFilename()));
    assert.deepEqual(await p.evaluate(async()=>{
      const [a,b]=document.querySelectorAll('.share-backup');
      a.click(); b.click();
      const result=[a.hidden,window.calls,b.disabled];
      window.releaseShare();
      await Promise.resolve();
      window.blocked=true;
      await b.onclick();
      return [...result,window.calls,a.disabled];
    }),[false,1,true,2,false]);
    await p.evaluate(async()=>{
      state.settings.autoStartTimer=false;
      enterSession();await HistoryDB.idle();
      window.writes=0;
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(...args){
        if(args[1]==='session') window.writes++;
        return put.apply(this,args);
      };
      const set=getActiveDraft().exercises[0].sets[0];
      set.weight='80';
      renderWorkoutScreen();
    });
    // Быстрый ввод и нажатие должны попадать в одно окно автосохранения
    // даже при долгом ожидании готовности элемента в Playwright.
    await p.clock.install();
    await p.clock.pauseAt(new Date(Date.now()+1000));
    const row=p.locator('.set-entry').first();
    await row.locator('[data-input=reps]').fill('8');
    await row.locator('[data-action=toggle-done]').click();
    await p.clock.runFor(380);
    await p.clock.resume();
    assert.deepEqual(await p.evaluate(async()=>{
      await HistoryDB.idle();
      const set=HistoryDB.session()[STORAGE_KEYS.DRAFT][state.activeDay].exercises[0].sets[0];
      return [window.writes,set.done,set.reps];
    }),[1,true,'8']);
    assert.deepEqual(downloads,[]);
    assert.equal(await p.evaluate(async()=>{
      const now=Date.now;
      let start=0,resolve;
      const delay=new Promise(r=>resolve=r);
      audioCtx={state:'suspended',currentTime:0,resume:()=>delay,
        createOscillator:()=>({frequency:{setValueAtTime(){}},connect(){},start(){start++},stop(){}}),
        createGain:()=>({gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}})};
      document.getElementById('restTimerEnabled').click();
    stopTimer();
      const pending=playBeepSound();
      Date.now=()=>now()+60000;
      audioCtx.state='running';resolve();await pending;
      Date.now=now;
      return start;
    }),0);
  },()=>{
    window.calls=0;
    Object.defineProperty(navigator,'canShare',{value:data=>data.files[0].type==='application/json'});
    Object.defineProperty(navigator,'share',{value:()=>{
      window.calls++;
      if(window.blocked) throw new DOMException('busy','InvalidStateError');
      return new Promise(r=>window.releaseShare=r);
    }});
  });
  await browserTest(async p=>{
    assert.equal(await p.locator('.share-backup:visible').count(),0);
    assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.share-backup')].every(b=>b.hidden)));
  },()=>{
    Object.defineProperty(navigator,'share',{value:async()=>{}});
    Object.defineProperty(navigator,'canShare',{value:()=>false});
  });
  console.log('OK menu focus, date, single write, stale sound, share protection');
}
run();
