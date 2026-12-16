const assert = require('node:assert/strict');
const browserTest = require('./browser.cjs');

browserTest(async page=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>{
    state.program=[];
    renderWorkoutScreen();
  });
  const click = selector=>page.locator(selector).first().click();
  const fit = async name=>{
    const report=await page.evaluate(()=>{
      const view=document.documentElement;
      const problems=[];
      if(view.scrollWidth>view.clientWidth) problems.push(['page',view.scrollWidth]);
      for(const node of document.querySelectorAll('.app-header .nav-btn,.hero-actions button,.catalog-head,.plan-copy,.ios-page-heading,.plan-row,.set-entry,.program-tools,.metric-picker button,#profileTabs>div,.sheet-days,.phone-tabs button,.cal-toolbar')){
        if(node.offsetWidth && node.scrollWidth>node.clientWidth+1)
          problems.push([node.id||node.className,node.scrollWidth,node.clientWidth]);
      }
      return [view.clientWidth,problems];
    });
    assert.deepEqual(report[1],[],name+' '+JSON.stringify(report));
  };
  await click('[data-empty-tab=templates]');
  const widths=[320,360,375,390,430,600,640,768,820,1024,1366];
  for(const width of widths){
    await page.setViewportSize({width,height:820});
    await fit('catalog');
  }
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.locator('#emptyTemplatesList .plan-row').count(),10);
  assert.ok(await page.evaluate(async()=>{
    const imgs=[...document.querySelectorAll('#emptyTemplatesList img')];
    await Promise.all(imgs.map(img=>img.decode()));
    return imgs.length===11 && imgs.every(img=>img.naturalWidth>0);
  }));
  assert.equal(await page.locator('.plan-group h4').count(),2);
  for(const kind of ['general','women']){
    await click('#libraryFilter [data-kind='+kind+']');
    const ids=await page.locator('#emptyTemplatesList [data-tpl-id]').evaluateAll(nodes=>[...new Set(nodes.map(n=>n.dataset.tplId))]);
    assert.deepEqual(ids,await page.evaluate(k=>PROGRAM_TEMPLATES.filter(t=>t.category===k).map(t=>t.id),kind));
  }
  await click('.plan-row:visible');
  await fit('details');
  assert.equal(await page.locator('#planSheet[open] details').count(),3);
  await page.keyboard.press('Escape');
  await click('#libraryFilter [data-kind=all]');
  await click('[data-empty-tab=custom]');
  await page.waitForSelector('#emptyPanelCustom .wk-grid');
  await click('#emptyPanelCustom [data-slot="0"]');
  await click('#weekSheet [data-w=train]');
  await click('#emptyPanelCustom [data-w=continue]');
  await page.waitForSelector('#emptyPanelCustom .bp-list');
  await click('[data-empty-tab=templates]');
  await click('.more-action');
  assert.equal(await page.locator('#planSheet[open] details').count(),4);
  await click('#planSheet .main-action');
  for(const slot of [0,1,3,4])await click('#weekSheet [data-slot="'+slot+'"]');
  await click('#weekSheet [data-w=apply]');
  await click('#daySelector [data-slot="1"]');
  await page.waitForSelector('.day-preview');
  assert.equal(await page.locator('#daySelector .wk-cell').count(),7);
  assert.match(await page.textContent('#daySelector .wk-head'),/Вторник/);
  await click('#daySelector [data-w=options]');
  await click('#weekSheet [data-w=close]');
  await page.evaluate(()=>switchTab('program'));
  await click('#programEditorList .program-day:nth-child(2) [data-action=toggle-day]');
  await click('#programEditorList .program-day:nth-child(2) [data-action=toggle-edit]');
  await click('#programEditorList .program-day:nth-child(2) [data-action=edit-day]');
  await page.waitForSelector('#dayModal[open]');
  await page.keyboard.press('Escape');
  await page.evaluate(()=>switchTab('workout'));
  assert.ok(await page.locator('#headerTimerBtn').isHidden());
  await click('#openProfileBtn');
  await click('[data-profile-tab=settings]');
  await click('#restTimerEnabled');
  await click('#closeProfileBtn');
  await click('[data-action=begin-session]');
  await page.fill('[data-input=weight]','60');
  await page.fill('[data-input=reps]','8');
  await click('[data-action=toggle-done]');
  await click('#sessionRest');
  await click('#timerToggleBtn');
  await page.waitForSelector('#headerTimerText.ios-running',{state:'attached'});
  await click('#timerResetBtn');
  await click('#closeTimerWidget');
  await click('#sessionBack');
  await click('.phone-tabs [data-tab=progress]');
  await click('[data-pane=strength]');
  assert.ok(await page.locator('#powerEx').isVisible());
  assert.equal(await page.locator('.phone-tabs [aria-current=page]').getAttribute('data-tab'),'progress');
  await click('#awardsShortcut');
  assert.ok(await page.locator('#tab-awards').isVisible());
  await click('#awardsShortcut');
  assert.ok(await page.locator('#powerEx').isVisible());
  await click('[data-pane=progress]');
  assert.ok(await page.locator('#progressExerciseSelect').isVisible());
  await click('#openProfileBtn');
  await click('[data-profile-tab=settings]');
  for(const theme of ['white','winter','default']){
    await click('#themePicker [value='+theme+']');
    assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
    await fit(theme);
  }
  await click('#sideToggle');
  await click('#recoveryEnabled');
  await click('#closeProfileBtn');
  await click('#menuOpen');
  await click('#menuTabs [data-route=progress]');
  await click('[data-pane=strength]');
  await page.waitForSelector('#powerEx');
  for(const width of widths){
    await page.setViewportSize({width,height:820});
    await fit('navigation');
    for(const tab of ['workout','history','progress','volume','program','faq','awards']){
      await page.evaluate(t=>switchTab(t),tab);
      await fit(tab);
    }
    await page.evaluate(()=>{switchTab('workout');enterSession()});
    await fit('session');
    await page.evaluate(()=>leaveSession());
  }
  console.log('OK iOS layout, program selection, day editor, session, timer, themes and menu');
}).catch(e=>{console.error(e);process.exitCode=1});
