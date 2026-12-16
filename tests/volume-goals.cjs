const assert = require('node:assert/strict');

require('./browser.cjs')(async page=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  const click = selector=>page.locator(selector).click();
  const input = muscle=>page.locator('#volGoalRows input[name="'+muscle+'"]');
  const card = muscle=>page.locator('#volumeMuscleGrid [data-muscle="'+muscle+'"]');
  const save = ()=>click('#volumeGoals [type=submit]');
  const goals = ()=>page.evaluate(()=>state.settings.volumeGoals);
  const status = ()=>page.textContent('#volGoalStatus b');
  const edit = ()=>click('#volGoalsOpen');
  await page.evaluate(()=>{state.settings.ratingEnabled=false;saveSettings();switchTab('volume')});
  assert.ok(await page.locator('.volume-groups').isHidden());
  await edit();
  assert.equal(await page.locator('#volGoalRows input').count(),8);
  await input('Грудь').fill('11');
  await click('#volGoalRows [data-muscle=Грудь] [data-step="1"]');
  await input('Спина').fill('11');
  await click('#volGoalRows [data-muscle=Спина] [data-step="-1"]');
  for(const n of ['-2','0.5','1000']){
    await input('Икры').fill(n);
    await save();
    assert.ok(await page.locator('#volGoalError').isVisible());
    assert.equal(await goals(),undefined);
  }
  await input('Икры').fill('0');
  await save();
  assert.deepEqual(await goals(),{Грудь:12,Спина:10});
  assert.equal(await status(),'0 из 2');
  await edit();
  await click('#volGoalsClear');
  await page.keyboard.press('Escape');
  assert.deepEqual(await goals(),{Грудь:12,Спина:10});
  await page.reload();
  await page.waitForFunction(()=>window.ironlogReady);
  assert.deepEqual(await goals(),{Грудь:12,Спина:10});
  assert.equal(await page.evaluate(()=>state.settings.ratingEnabled),false);
  assert.deepEqual(await page.evaluate(()=>prepareBackup(backupSnapshot()).settings.volumeGoals),await goals());
  await page.evaluate(()=>{
    const monday=getWeekMonday(new Date());
    const ex=(muscle,n)=>({muscle,name:muscle,sets:[
      ...Array.from({length:n},()=>({reps:'7',done:true})),
      {reps:'7',isWarmup:true,done:true},{reps:'7',done:false}]});
    state.history=[{id:'one',date:formatISODate(monday),exercises:[ex('Грудь',8),ex('Спина',11),ex('Ноги',5)]}];
    switchTab('volume');
  });
  assert.equal(await page.textContent('#volWeekTotalSets'),'24');
  assert.equal(await status(),'1 из 2');
  assert.equal(await card('Грудь').locator('b').textContent(),'8 / 12');
  assert.equal(await card('Спина').locator('b').textContent(),'11 / 10');
  assert.equal(await card('Спина').evaluate(b=>b.style.getPropertyValue('--share')),'100%');
  assert.ok(await card('Ноги').locator('i').isHidden());
  await card('Грудь').click();
  assert.equal(await status(),'Ещё 4 подхода');
  assert.equal(await page.textContent('#volAmount'),'8 из 12');
  assert.equal(await page.textContent('#volWeekTotalSets'),'24');
  assert.equal(await page.textContent('#volRing strong'),'33%');
  await click('#volPrevWeekBtn');
  assert.equal(await status(),'Ещё 12 подходов');
  await click('#volToday');
  await card('Спина').click();
  assert.equal(await status(),'Выполнена');
  await edit();
  await input('Спина').fill('');
  await input('Предплечья').fill('999');
  for (const width of [320,375,430,768,1280]){
    await page.setViewportSize({width,height:width===320?550:840});
    for (const theme of ['default','white','winter']){
      const overflow=await page.evaluate(theme=>{
        state.settings.theme=theme;applySeason();
        const els=document.querySelectorAll('#volumeGoals,#volumeGoals form,#volGoalRows,#volGoalRows>div,.vol-actions,#volGoalStatus,#volumeMuscleGrid button');
        return [...els].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.id||el.className);
      },theme);
      assert.deepEqual(overflow,[],width+' '+theme);
    }
  }
  await page.evaluate(()=>blockedKeys.add(STORAGE_KEYS.SETTINGS));
  await save();
  assert.ok(await page.locator('#volGoalError').isVisible());
  assert.deepEqual(await goals(),{Грудь:12,Спина:10});
  await page.evaluate(()=>blockedKeys.delete(STORAGE_KEYS.SETTINGS));
  await save();
  assert.deepEqual(await goals(),{Грудь:12,Предплечья:999});
  assert.equal(await status(),'Не задана');
  await edit();
  await click('#volGoalsClear');
  await save();
  assert.deepEqual(await goals(),{});
  assert.equal(await page.textContent('#volWeekTotalSets'),'24');
  assert.ok(await page.locator('#volGoalStatus').isHidden());
  console.log('OK weekly goals, input, steps, validation, week changes, progress, persistence, backup, rollback and layout');
}).catch(error=>{console.error(error);process.exitCode=1});
