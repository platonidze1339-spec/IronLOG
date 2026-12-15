const assert=require('node:assert/strict');
require('./browser.cjs')(async page=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  const run=fn=>page.evaluate(fn);
  assert.deepEqual(await run(()=>[state.settings.ratingEnabled,tabAvailable('recovery'),!!ratingEnabled.closest('#sideOptions')]),[true,false,false]);
  await run(()=>enterSession());
  await page.click('#sessionRecovery summary');
  for(const field of ['sleep','food','mood','stress','energy','after']){
    await page.click('[data-field='+field+'][data-score="3"]');
    await run(()=>sessionRecovery.scorePending);
  }
  assert.ok(await run(()=>{
    Object.assign(getActiveDraft().exercises[0].sets[0],{weight:'55',reps:'7',done:true});
    return saveCurrentWorkout();
  }));
  await page.reload();await page.waitForFunction(()=>window.ironlogReady);
  await run(()=>{if(releaseDialog.open) releaseDialog.close();switchTab('history')});
  assert.equal(await page.locator('.rating-chip').first().textContent(),'★ 2,50 / 5');
  await run(()=>openProfileDrawer('settings'));
  await page.click('#sideToggle');
  await page.click('#recoveryEnabled');
  await page.click('#recoveryEnabled');
  assert.deepEqual(await run(()=>[state.settings.ratingEnabled,tabAvailable('recovery')]),[true,false]);
  await page.click('#sideToggle');
  await page.click('#ratingEnabled');
  await page.click('#closeProfileBtn');
  await run(()=>{switchTab('workout');enterSession()});
  assert.equal(await page.locator('#sessionRecovery details').count(),0);
  await run(()=>{leaveSession();openProfileDrawer('info')});
  await page.fill('#profName','Иван');
  await page.fill('#profHeight','182');
  await page.fill('#profWeight','76,5');
  await page.click('#profileForm button');
  assert.equal(await page.locator('#profBmiValue').textContent(),'23.1');
  await page.click('#closeProfileBtn');
  await page.click('#awardsShortcut');
  await page.click('[data-filter-award=all]');
  assert.equal(await page.locator('.goal-row').count(),50);
  await page.click('[data-filter-award=won]');
  assert.ok(await page.locator('.goal-row.won').count()>0);
  console.log('OK rating without menu, history, independent settings, profile and goals');
}).catch(e=>{console.error(e);process.exitCode=1});
