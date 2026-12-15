const assert=require('node:assert/strict');
require('./browser.cjs')(async p=>{
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.evaluate(()=>{
    Object.assign(state.settings,{sideMenu:true,recoveryEnabled:true,ratingEnabled:true});
    applySeason();enterSession();
  });
  await p.click('#sessionRecovery summary');
  const box=p.locator('#sessionRecovery');
  for(const key of ['sleep','food','mood','stress','energy','after']){
    await box.locator('[data-field='+key+'][data-score="4"]').click();
    await p.evaluate(()=>sessionRecovery.scorePending);
  }
  assert.equal(await box.locator('.rec-count').textContent(),'6 / 6');
  assert.ok(await box.locator('.session-score').isVisible());
  await box.locator('[data-field=caffeine][data-score="Да"]').click();
  await p.evaluate(()=>sessionRecovery.scorePending);
  assert.equal(await box.locator('.rec-count').textContent(),'6 / 6');
  await box.locator('[data-field=after][data-score="4"]').click();
  await p.evaluate(()=>sessionRecovery.scorePending);
  assert.equal(await box.locator('.rec-count').textContent(),'5 / 6');
  assert.ok(await box.locator('.session-score').isHidden());
  for(const width of [320,375,430,768,1280]){
    await p.setViewportSize({width,height:844});
    assert.ok(await box.evaluate(b=>b.scrollWidth<=b.clientWidth));
    await p.evaluate(()=>{leaveSession();switchTab('history')});
    for(const selector of ['.cal-stats','.rest-options']){
      assert.ok(await p.locator(selector).evaluate(node=>{
        const boxes=[...node.children].map(c=>c.getBoundingClientRect());
        const outer=node.getBoundingClientRect();
        return Math.abs(boxes[0].left+boxes[2].right-outer.left-outer.right)<2 && boxes[0].top===boxes[2].top;
      }));
    }
    await p.evaluate(()=>{switchTab('workout');enterSession();sessionRecovery.querySelector('details').open=true});
  }
  console.log('OK recovery scores, rating, calendar alignment');
}).catch(e=>{console.error(e);process.exitCode=1});
