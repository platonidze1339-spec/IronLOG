const assert=require('node:assert/strict');
const browserTest=require('./browser.cjs');
async function run(){
  await browserTest(async page=>{
    assert.equal(await page.evaluate(()=>state.profile.name),'Восстановлен');
  },()=>{
    if(location.protocol==='http:')localStorage.setItem('ironlog_idb_v1','1');
  },async page=>{
    await page.locator('#rescueImport').waitFor();
    page.once('dialog',d=>d.accept());
    const full={version:2,history:[],program:[],drafts:{},edit:null,profile:{name:'Восстановлен'},weightLog:[],settings:{}};
    await Promise.all([page.waitForEvent('load'),page.setInputFiles('#rescueFile',{name:'data.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(full))})]);
  });
  await browserTest(async(page,open)=>{
    await page.evaluate(async()=>{await saveDrafts();switchTab('program');openDayModal('add')});
    await page.fill('#dayModalTitle','Проверка');
    await page.locator('#dayModalForm button[type=submit]').click();
    await page.waitForFunction(()=>state.program.at(-1).title==='Проверка');
    await page.evaluate(()=>{state.editingWorkoutId='test';renderProgramScreen()});
    assert.ok(await page.evaluate(()=>programEditorList.inert));
    await page.evaluate(()=>{state.editingWorkoutId=null;renderProgramScreen()});
    const other=await open();
    await other.evaluate(async()=>{getActiveDraft().exercises[0].note='Чужой черновик';await saveDrafts()});
    assert.ok(await page.evaluate(async()=>{
      const count=state.program.length;
      const ok=await changeProgram(()=>{state.program=[];state.drafts={}});
      return !ok&&count===state.program.length&&JSON.parse(localStorage.getItem(STORAGE_KEYS.PROGRAM)).length===count;
    }));
  });
  console.log('OK full rescue, program edit, conflict rollback');
}
run().catch(e=>{console.error(e);process.exitCode=1});
