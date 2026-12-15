const assert = require('node:assert/strict');

require('./browser.cjs')(async page => {
  await page.emulateMedia({reducedMotion:'reduce'});
  const program = page.locator('#tab-program');
  const first = program.locator('.program-day').first();
  const dayToggle = first.locator('.program-toggle');
  const edit = first.locator('[data-action=toggle-edit]');
  const checkFit = async () => {
    for (const width of [320,360,390,550,599,600,640,740,780,820,1024,1366]) {
      await page.setViewportSize({width,height:844});
      const issues = await program.evaluate(node=>{
        const selectors = '.program-head,.program-tools,.program-tools button,.program-overview,.program-toggle,.program-field-head,.program-field-options,.program-options,.program-move,.program-files,.program-files button,.program-body';
        const overflow = [...node.querySelectorAll(selectors)].filter(el=>
          el.getClientRects().length && el.scrollWidth > el.clientWidth+1
        ).map(el=>el.id || el.className);
        const tools = node.querySelector('.program-tools').getBoundingClientRect();
        const art = node.querySelector('.program-art').getBoundingClientRect();
        if (tools.top < art.bottom - 1 && tools.right > art.left + 1) overflow.push('artwork');
        return overflow;
      });
      assert.deepEqual(issues,[],width+'px');
    }
  };

  await page.evaluate(()=>switchTab('program'));
  await page.locator('.program-art').evaluate(img=>img.decode());
  assert.equal(await page.textContent('#programTitle'),'4 дня');
  assert.match(await page.textContent('#programTotals'),/74 подхода/);
  assert.equal(await program.locator('.program-day').count(),4);
  assert.equal(await program.locator('.program-move').count(),0);
  assert.equal(await dayToggle.locator('circle[data-muscle]').count(),3);
  await dayToggle.click();
  assert.equal(await dayToggle.getAttribute('aria-expanded'),'true');
  assert.equal(await first.locator('.program-move').count(),6);
  await first.locator('[data-action=swap-program] svg').first().click();
  assert.ok(await page.isVisible('#swapModal[open]'));
  await page.click('#swapModalCancel');
  await edit.click();
  await first.locator('[data-action=more]').first().click();
  await page.waitForFunction(()=>!programBusy && state.program[0].exercises[0].defaultSets===5);
  assert.match(await dayToggle.innerText(),/21 подход/);
  assert.match(await page.textContent('#programTotals'),/75 подходов/);
  await first.locator('select').first().selectOption('Спина');
  await page.waitForFunction(()=>!programBusy && state.program[0].exercises[0].muscle==='Спина');
  assert.equal(await dayToggle.locator('circle[data-muscle="Спина"]').count(),1);
  await edit.click();
  assert.equal(await first.locator('.program-move').first().getAttribute('data-muscle'),'Спина');
  await page.click('#programExpand');
  assert.equal(await program.locator('.program-move').count(),23);
  await page.click('#programExpand');
  assert.equal(await program.locator('.program-body:visible').count(),0);
  await page.click('#programAddDayBtn');
  await page.fill('#dayModalTitle','Проверка');
  await page.click('#dayModalForm button[type=submit]');
  const last = program.locator('.program-day').last();
  await page.waitForFunction(()=>!programBusy && programTitle.textContent==='5 дней');
  await last.locator('[data-action=open-add-exercise]').click();
  await page.fill('#exModalName','Подъёмы на носки с паузой');
  await page.fill('#exModalSets','4');
  await page.click('#exerciseModalForm button[type=submit]');
  await page.waitForFunction(()=>!programBusy && programTotals.textContent.includes('79 подходов'));
  assert.ok(await last.locator('.program-move').isVisible());
  await page.reload();
  await page.waitForFunction(()=>window.ironlogReady);
  await page.evaluate(()=>switchTab('program'));
  assert.equal(await page.textContent('#programTitle'),'5 дней');
  assert.match(await page.textContent('#programTotals'),/79 подходов/);
  await page.click('#clearProgramBtn');
  await page.click('#confirmModalCancel');
  assert.equal(await program.locator('.program-day').count(),5);
  const [picker] = await Promise.all([page.waitForEvent('filechooser'),page.click('#programImport')]);
  assert.equal(await picker.element().getAttribute('id'),'importDataInput');
  await page.evaluate(()=>{
    state.program[0].title='Очень длинное название тренировочного дня для проверки';
    state.program[0].exercises[1].name='ДлинноеНазваниеУпражнения'.repeat(4);
    renderProgramScreen();
  });
  await page.click('#programEditBtn');
  assert.equal(await program.locator('.program-field').count(),24);
  for (const theme of ['default','winter','white']) {
    await page.evaluate(theme=>{state.settings.theme=theme;applySeason()},theme);
    await checkFit();
  }
  await page.click('#programEditBtn');
  await page.click('#programExpand');
  await checkFit();
  await page.evaluate(()=>{state.editingWorkoutId='locked';renderProgramScreen()});
  assert.ok(await page.evaluate(()=>programEditorList.inert && programEditBtn.hidden && clearProgramBtn.hidden));
  assert.ok(await page.isVisible('#exportDataBtn'));
  await page.evaluate(()=>{
    state.editingWorkoutId=null;
    state.program=[];
    renderProgramScreen();
    document.querySelector('#tab-program .share-backup').hidden=true;
  });
  await checkFit();
  await program.locator('[data-action=prog-empty-add-day]').click();
  assert.ok(await page.isVisible('#emptyPanelCustom'));
  console.log('OK program summary, day cards, set and muscle edits, persistence, new day, new exercise, lock, import picker, builder, layout and themes');
}).catch(error=>{console.error(error);process.exitCode=1});
