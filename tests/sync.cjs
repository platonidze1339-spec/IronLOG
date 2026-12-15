const assert=require('node:assert/strict');
require('./browser.cjs')(async(a,open)=>{
  const b=await open();
  await a.evaluate(async()=>{
    state.settings.theme='white';saveSettings();
    await HistoryDB.save([sample(1)],{},{append:true});
  });
  await b.waitForFunction(()=>state.settings.theme==='white'&&state.history[0]?.id==='w1');
  await b.evaluate(()=>{enterSession();getActiveDraft().notes='локально';});
  await a.evaluate(async()=>{await HistoryDB.save([sample(2),...state.history],{},{append:true});});
  await b.waitForTimeout(450);
  assert.deepEqual(await b.evaluate(()=>[state.history.length,getActiveDraft().notes]),[1,'локально']);
  await b.evaluate(()=>leaveSession());
  await b.waitForFunction(()=>state.history.length===2);
  await a.evaluate(()=>{state.program[0].title='Новый день';saveProgram()});
  await b.waitForFunction(()=>state.program[0].title==='Новый день');
  await a.evaluate(()=>{
    Object.defineProperty(navigator,'share',{value:async({files})=>{window.shared=JSON.parse(await files[0].text())}});
    Object.defineProperty(navigator,'canShare',{value:()=>!window.failShare});
    const btn=document.querySelector('.share-backup');btn.hidden=false;btn.click();
  });
  await a.waitForFunction(()=>window.shared?.history.length===2);
  const event=a.waitForEvent('download');
  await a.evaluate(()=>{window.failShare=true;document.querySelector('.share-backup').click()});
  assert.match((await event).suggestedFilename(),/\.json$/);
  console.log('OK sync, active session, share and download');
});
