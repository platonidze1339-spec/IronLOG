const assert=require('node:assert/strict');
const path=require('node:path');
const browserTest=require('./browser.cjs');
const release=require('node:fs').readFileSync(path.join(__dirname,'../js/release.js'),'utf8');
const version=release.match(/version:\s*'([^']+)'/)[1];
if(!process.env.IRONLOG_ROOT) throw Error('Set IRONLOG_ROOT to the previous release directory');
browserTest(async page=>{
  await page.evaluate(async()=>{
    enterSession();
    Object.assign(getActiveDraft().exercises[0].sets[0],{weight:'55',reps:'7',done:true});
    await saveCurrentWorkout();
    enterSession();
    Object.assign(getActiveDraft().exercises[0].sets[0],{weight:'73',reps:'4',done:true});
    await saveDrafts();
    switchTab('history');
    document.querySelector('[data-action=toggle-history]').click();
    document.querySelector('[data-action=edit-history]').click();
    state.editDraft.exercises[0].sets[0].weight='63';
    await saveDrafts();
  });
  await page.route('http://localhost:8144/**',route=>route.fulfill({path:path.join(__dirname,'..',new URL(route.request().url()).pathname.slice(1)||'index.html')}));
  for(let i=0;i<2;i++){
    await page.reload();
    await page.waitForFunction(()=>window.ironlogReady);
    assert.deepEqual(await page.evaluate(()=>[IRONLOG_RELEASE.version,state.history[0].exercises[0].sets[0].weight,state.editDraft.exercises[0].sets[0].weight,state.drafts[state.activeDay].exercises[0].sets[0].weight,localStorage.getItem(STORAGE_KEYS.DRAFT),localStorage.getItem(STORAGE_KEYS.EDIT)]),[version,'55','63','73',null,null]);
  }
  assert.ok(await page.evaluate(()=>{if(releaseDialog.open)releaseDialog.close();return saveCurrentWorkout()}));
  await page.reload();
  await page.waitForFunction(()=>window.ironlogReady);
  assert.deepEqual(await page.evaluate(()=>[state.history[0].exercises[0].sets[0].weight,state.editingWorkoutId,state.program.length,state.drafts['1'].exercises[0].sets[0].weight]),['63',null,0,'73']);
  await page.waitForSelector('#emptyPanelTemplates .plan-row');
  await page.evaluate(()=>applyProgramTemplate(PROGRAM_TEMPLATES[0].id));
  for (const i of [0,1,3,4]) await page.click('#weekSheet [data-slot="'+i+'"]');
  await page.click('#weekSheet [data-w=apply]');
  await page.click('#confirmModalOk');
  await page.waitForSelector('#daySelector .wk-grid');
  await page.reload();await page.waitForFunction(()=>window.ironlogReady);
  assert.deepEqual(await page.evaluate(()=>[state.history[0].exercises[0].sets[0].weight,state.program.map(d=>d.slot)]),['63',[0,1,3,4]]);
  console.log('OK upgrade with unfinished workout and active edit');
}).catch(e=>{console.error(e);process.exitCode=1});
