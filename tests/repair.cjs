const assert=require('node:assert/strict');
const browserTest=require('./browser.cjs');
async function run(){
 await browserTest(async p=>{
  const id=await p.evaluate(async()=>{
    const ex=state.program[0].exercises[0],w=sample(1);
    const name=ex.name;
    w.exercises[0].exId=ex.id;
    state.history=[w];ex.name='Другое движение';
    if(findExerciseIdByName(name)===ex.id)throw Error('reused ID');
    ex.name=name;state.history=[];
    w.exercises.forEach(e=>e.exId=null);
    await HistoryDB.idle();
    if(!await HistoryDB.save([w],{},{append:true})) throw Error('save');
    applyProgramTemplate(PROGRAM_TEMPLATES[0].id);
    for(const slot of [0,1,3,4])weekSheet.querySelector('[data-slot="'+slot+'"]').click();
    weekSheet.querySelector('[data-w=apply]').click();
    confirmModalOk.click();
    return ex.id;
  });
  await p.waitForFunction(()=>!programBusy && state.history[0].exercises[0].exId);
  await p.reload();await p.waitForFunction(()=>window.ironlogReady);
  assert.deepEqual(await p.evaluate(()=>{
    const ex=state.program[0].exercises[0];
    const data=structuredClone(backupSnapshot());
    delete data.program[0].exercises[0].id;
    data.profile.weight='70 кг';
    const prepared=prepareBackup(data);
    data.profile.weight='0';
    return [ex.id,!!getLastExerciseHistory(ex),prepared.program[0].exercises[0].id,prepared.profile.weight,prepareBackup(data).profile.weight,validBodyWeight('0.04')];
  }),[id,true,id,'70','',false]);
  assert.equal(await p.evaluate(async()=>{
    await HistoryDB.idle();
    const previous=localStorage.getItem(STORAGE_KEYS.PROGRAM);
    const data=prepareBackup(structuredClone(backupSnapshot()));
    data.program[0].title='Не должно сохраниться';
    data.history[0].id='other';
    const add=IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add=function(...args){
      const req=add.apply(this,args);
      if(this.name==='workouts') req.onsuccess=()=>this.transaction.abort();
      return req;
    };
    try{
      await HistoryDB.recoverBackup(data.history,backupValues(data));
      return false;
    }catch{
      return localStorage.getItem(STORAGE_KEYS.PROGRAM)===previous;
    }finally{IDBObjectStore.prototype.add=add}
  }),true);
  await p.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('ironlog-history');
    req.onsuccess=()=>{
      const tx=req.result.transaction('meta','readwrite');
      tx.objectStore('meta').delete('revision');
      tx.oncomplete=()=>{req.result.close();resolve(true)};tx.onabort=reject;
    };
  }));
  await p.reload();await p.waitForSelector('#rescueRepair');
  p.once('dialog',d=>d.accept());await p.click('#rescueRepair');
  await p.waitForFunction(()=>window.ironlogReady);
  assert.equal(await p.evaluate(()=>state.history[0].id),'w1');
 });
 for(const full of [false,true]){
  await browserTest(async p=>{
    assert.equal(await p.evaluate(()=>state.history.length),Number(full));
    if(full)assert.equal(await p.evaluate(()=>state.profile.weight),'72');
  },()=>{
    if(location.protocol!=='http:'||localStorage.getItem('seeded'))return;
    localStorage.setItem('seeded','1');
    localStorage.setItem('ironlog_history_v1','{"broken":true}');
  },async p=>{
    await p.waitForSelector('#rescueRepair');
    assert(await p.evaluate(()=>!!conflictRefresh.onclick&&!!conflictExport.onclick));
    p.once('dialog',d=>d.accept());
    if(full)await p.setInputFiles('#rescueFile',{name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({
      version:2,history:[{id:'one',date:'2025-11-01',exercises:[]}],program:[],drafts:{},edit:null,settings:{},profile:{weight:'72 кг'},weightLog:[]
    }))});
    else await p.click('#rescueRepair');
    await p.waitForFunction(()=>window.ironlogReady);
  });
 }
 console.log('OK template identity, old profiles, missing revision, emergency repair and restore');
}
run();
