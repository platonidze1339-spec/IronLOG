const assert=require('node:assert/strict');
const browserTest=require('./browser.cjs');
browserTest(async page=>{
  assert.deepEqual(await page.evaluate(()=>[state.history.length,state.history[0].id,localStorage.getItem(STORAGE_KEYS.HISTORY)]),[1,'original',null]);
  console.log('OK interrupted migration and retry');
},()=>{
  if(location.protocol!=='http:'||localStorage.getItem('attempt'))return;
  localStorage.setItem('attempt','1');
  localStorage.setItem('ironlog_history_v1',JSON.stringify([{id:'original',date:'2026-01-02',exercises:[]}]));
  const add=IDBObjectStore.prototype.add;
  IDBObjectStore.prototype.add=function(...args){
    const req=add.apply(this,args);
    if(this.name==='workouts') req.onsuccess=()=>this.transaction.abort();
    return req;
  };
},async page=>{
  await page.getByText('Не удалось открыть историю IronLog').waitFor();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ironlog_history_v1'))[0].id),'original');
  await page.reload();
}).catch(e=>{console.error(e);process.exitCode=1});
