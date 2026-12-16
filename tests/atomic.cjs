const assert=require('node:assert/strict');
const browserTest=require('./browser.cjs');
browserTest(async (page,open)=>{
  const reload=async()=>{
    await page.reload();
    await page.waitForFunction(()=>window.ironlogReady);
    await page.evaluate(()=>{if(releaseDialog.open) releaseDialog.close()});
  };
  await page.evaluate(async()=>{
    enterSession();
    Object.assign(getActiveDraft().exercises[0].sets[0],{weight:'87',reps:'7',done:true});
    await saveDrafts();
  });
  const result=await page.evaluate(async()=>{
    const add=IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add=function(...args){
      const req=add.apply(this,args);
      if(this.name==='workouts') req.onsuccess=()=>this.transaction.abort();
      return req;
    };
    return saveCurrentWorkout();
  });
  assert.equal(result,false);
  assert.equal(await page.locator('.finish-card,.finish-burst').count(),0);
  await reload();
  assert.deepEqual(await page.evaluate(()=>[state.history.length,getActiveDraft().exercises[0].sets[0].weight]),[0,'87']);
  assert.ok(await page.evaluate(()=>{enterSession();return saveCurrentWorkout()}));
  await reload();
  assert.deepEqual(await page.evaluate(()=>[state.history.length,state.history[0].exercises[0].sets[0].weight,getActiveDraft().exercises[0].sets[0].weight,localStorage.getItem(STORAGE_KEYS.DRAFT)]),[1,'87','',null]);
  await page.evaluate(async()=>{
    openProfileDrawer('settings');
    Object.defineProperty(navigator,'storage',{configurable:true,value:{estimate:async()=>({usage:85,quota:100}),persisted:async()=>false}});
    await renderStorageInfo();
  });
  assert.match(await page.locator('#storageEstimate').innerText(),/80%/);
  const other=await open();
  function write(value){
    getActiveDraft().exercises[0].sets[0].weight=value;
    return saveDrafts();
  }
  assert.equal(await page.evaluate(write,'90'),true);
  assert.equal(await other.evaluate(write,'95'),false);
  assert.ok(await other.locator('#historyConflict').isVisible());
  await reload();
  assert.equal(await page.evaluate(()=>getActiveDraft().exercises[0].sets[0].weight),'90');
  console.log('OK atomic finish, retry, quota warning');
}).catch(e=>{console.error(e);process.exitCode=1});
