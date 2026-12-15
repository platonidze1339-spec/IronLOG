const assert=require('node:assert/strict');
const browserTest=require('./browser.cjs');
async function rescue(){
  await browserTest(async page=>{
    assert.equal(await page.evaluate(()=>state.profile.name),'Тест');
  },()=>{
    if(location.protocol!=='http:'||localStorage.getItem('testSeed'))return;
    localStorage.setItem('testSeed','1');
    localStorage.setItem('ironlog_idb_v1','1');
    localStorage.setItem('ironlog_draft_v1','bad');
    localStorage.setItem('ironlog_profile_v1',JSON.stringify({name:'Тест'}));
  },async page=>{
    await page.locator('#rescueExport').waitFor();
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#rescueExport')]);
    const data=JSON.parse(require('node:fs').readFileSync(await download.path(),'utf8'));
    assert.equal(data.profile.name,'Тест');
    assert.equal(data.raw.ironlog_draft_v1,'bad');
    page.once('dialog',d=>d.accept());
    await Promise.all([page.waitForEvent('load'),page.click('#rescueRepair')]);
  });
  console.log('OK recovery screen, rescue JSON and repair');
}
async function normal(){
  await browserTest(async page=>{
    assert.deepEqual(await page.evaluate(()=>{
      const previous=state.program;
      state.program=[{day:1,exercises:[{name:'Махи тест'}]}];
      state.history=[{...sampleForStrength(),date:'2026-01-02'}];
      function sampleForStrength(){return {id:'dead',exercises:[{name:benchmarks.deadlift[0],sets:[{weight:'150',reps:'5',done:true}]}]}}
      renderStrength();
      const ex=document.getElementById('powerEx'),kg=document.getElementById('powerValue');
      const first=kg.value;
      ex.value=moveKey(benchmarks.deadlift[0]);ex.onchange();
      state.program=previous;state.history=[];
      return [first,kg.value];
    }),['','150']);
    assert.ok(await page.evaluate(async()=>{
      await saveDrafts();
      const raw=IDBDatabase.prototype.transaction;
      let failed=false;
      IDBDatabase.prototype.transaction=function(...args){
        if(!failed){failed=true;this.close();}
        return raw.apply(this,args);
      };
      getActiveDraft().exercises[0].note='Reconnect';
      try{return await saveDrafts()}finally{IDBDatabase.prototype.transaction=raw}
    }));
    assert.ok(await page.evaluate(async()=>{
      state.settings.sideMenu=true;state.profile.sex='m';
      const data=backupSnapshot();data.settings={};data.profile={name:'Clean'};
      blockedKeys.add(STORAGE_KEYS.SETTINGS);
      if(!await restoreBackup(prepareBackup(data)))return false;
      return !state.profile.sex&&!state.settings.sideMenu&&!blockedKeys.has(STORAGE_KEYS.SETTINGS);
    }));
    assert.ok(await page.evaluate(()=>{
      state.drafts={};updateSessionTimerUI();
      const date=document.getElementById('weightLogDate');
      date.value='2025-01-01';refreshWeightDate();
      if(date.value!==getTodayISO())return false;
      date.value='2025-02-02';date.dispatchEvent(new Event('input'));refreshWeightDate();
      return date.value==='2025-02-02'&&!Object.keys(state.drafts).length;
    }));
  });
  console.log('OK strength groups, reconnect, import defaults, midnight and timer');
}
rescue().then(normal).catch(e=>{console.error(e);process.exitCode=1});
