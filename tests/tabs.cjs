const assert=require('node:assert/strict');
const browserTest=require('./browser.cjs');
async function run(){
 for(const fallback of [false,true]){
  await browserTest(async(a,open)=>{
    const b=await open();
    await a.evaluate(async()=>{enterSession();await HistoryDB.idle()});
    await b.waitForFunction(()=>document.querySelector('[data-action=begin-session]')?.innerText.includes('Продолжить'));
    await a.evaluate(async()=>{getActiveDraft().exercises[0].name='Замена дня';await saveDrafts()});
    await b.waitForFunction(()=>document.querySelector('.day-preview').innerText.includes('Замена дня'));
    await a.evaluate(()=>document.getElementById('restTimerEnabled').click());
    await b.waitForFunction(()=>state.settings.restTimerEnabled);
    await b.evaluate(()=>{timerState.secondsLeft=39});
    await a.evaluate(()=>{state.settings.defaultRestSeconds=150;saveSettings()});
    await b.waitForFunction(()=>timerState.defaultSeconds===150);
    assert.equal(await b.evaluate(()=>timerState.secondsLeft),39);
    await a.evaluate(async()=>{
      leaveSession();
      await HistoryDB.save([sample(1)],{},{append:true});
      state.editingWorkoutId='w1';state.editDraft=structuredClone(state.history[0]);
      await saveDrafts();
    });
    await b.waitForFunction(()=>HistoryDB.remoteEditId()==='w1');
    assert.equal(await b.evaluate(()=>restoreBackup(prepareBackup(backupSnapshot()))),false);
    await a.evaluate(async()=>{stopEditing();await HistoryDB.idle()});
    await b.waitForFunction(()=>!HistoryDB.remoteEditId());
    await b.evaluate(()=>{state.volumeWeekOffset=-7});
    await a.evaluate(async()=>{if(!await restoreBackup(prepareBackup(backupSnapshot())))throw Error('import')});
    await b.waitForFunction(()=>state.volumeWeekOffset===0);
    assert.equal(await a.evaluate(()=>localStorage.getItem('ironlog_sync_signal')),null);
  },fallback?()=>{window.BroadcastChannel=undefined}:undefined);
 }
 console.log('OK remote preview, timer, edit protection, import, storage fallback');
}
run();
