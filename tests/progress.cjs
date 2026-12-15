const assert = require('node:assert/strict');
const browserTest = require('./browser.cjs');

browserTest(async page => {
  const run = fn => page.evaluate(fn);
  const visible = selector => page.locator(selector).isVisible();
  const drag = async (from, to) => {
    const center = async selector => {
      const r = await page.locator(selector).boundingBox();
      return [r.x + r.width / 2, r.y + r.height / 2];
    };
    await page.mouse.move(...await center(from));
    await page.mouse.down();
    await page.mouse.move(...await center(to), { steps: 6 });
    await page.mouse.up();
  };
  await run(() => switchTab('progress'));
  assert.ok(await visible('#progressExerciseSelect'));
  assert.ok(await visible('#progressStart'));
  assert.ok(!await visible('#progressRecords'));

  await run(() => {
    const ex = state.program[0].exercises[0];
    const make = (date, weight, reps) => ({
      id: date, date, createdAt: 1,
      exercises: [{exId: ex.id, name: ex.name, sets: [{weight, reps, done:true}]}]
    });
    state.history = [make('2026-01-12','72.5','6'), make('2026-01-06','','8'),
                     make('2025-12-28','70','10'), make('2026-01-16','','7')];
    renderProgressScreen();
  });
  assert.deepEqual(await run(() => [
    progressValue.textContent, progressChange.querySelector('b').textContent,
    prMaxTonnage.textContent, progressChartInstance.data.datasets[0].data,
    progressChartInstance.data.labels.at(-1)
  ]), ['72,5 кг', '+2,5 кг', '700 кг', [70, null, 72.5, null], '16.01.26']);
  assert.match(await page.textContent('#progressCaption'), /12.*2026/);
  await drag('[data-metric=maxWeight]', '[data-metric=tonnage]');
  assert.equal(await run(() => state.progressMetric), 'tonnage');
  assert.equal(await page.textContent('#progressChange b'), '−265 кг');
  await page.locator('[data-metric=maxReps]').press('Enter');
  assert.equal(await page.textContent('#progressValue'), '7 повт.');
  await drag('[data-pane=progress]', '[data-pane=strength]');
  assert.ok(await visible('#powerEx'));
  await page.selectOption('#powerEx', {index:1});
  assert.ok(await run(() => powerName.textContent === powerEx.selectedOptions[0].textContent));
  await page.click('[data-pane=progress]');

  await page.emulateMedia({reducedMotion:'reduce'});
  await page.click('[data-metric=tonnage]');
  await run(() => {
    const w=state.history[0];
    w.exercises[0].sets.push({weight:'', reps:'5', done:true});
    state.history=[w];
    renderProgressScreen();
  });
  assert.ok(await visible('#chartEmptyState'));
  assert.ok(!await visible('#progressStart'));
  assert.ok(await run(() => !progressChartInstance && !Chart.getChart('progressChart')));
  await page.click('[data-metric=best1RM]');
  assert.ok(await visible('#progressChart'));
  assert.ok(!await visible('#progressChange'));
  await run(() => {
    const ex = state.program[0].exercises[0];
    ex.name='Жим гантелей на наклонной скамье поочерёдно с разворотом кистей';
    state.history[0].exercises[0].sets[0].weight='';
    progressExerciseSelect.value='';
    renderProgressScreen();
  });
  assert.equal(await page.locator('.metric-btn:disabled').count(), 3);
  assert.equal(await page.textContent('#prBest1RM'), '11 повт.');
  assert.equal(await page.textContent('#prMaxTonnage'), '2');
  for(const width of [320,375,390,700,768,1280]){
    await page.setViewportSize({width,height:800});
    for(const theme of ['default','white','winter']){
      const fit=await page.evaluate(theme => {
        state.settings.theme=theme;
        applySeason();
        updateProgressChartAndPRs();
        const elements=document.querySelectorAll('#progressHeader button,.metric-btn,.record-grid>div,#progressExerciseName,#progressSummary');
        return document.documentElement.scrollWidth <= innerWidth &&
          [...elements].every(el => el.scrollWidth <= el.clientWidth + 1) &&
          progressChartInstance.width > 0;
      },theme);
      assert.ok(fit, theme+' '+width);
    }
  }

  await run(() => switchTab('history'));
  await page.click('#historyFilterBar [data-filter="2"]');
  assert.equal(await run(() => state.historyFilter), '2');
  await drag('[data-filter="2"]','[data-filter=all]');
  assert.equal(await run(() => state.historyFilter), 'all');
  await run(() => { state.program=[]; switchTab('progress'); });
  assert.ok(!await visible('#progressExerciseSelect'));
  await page.click('#progressStart');
  assert.ok(await visible('#tab-workout'));
  console.log('OK progress, metrics, gaps, gestures, records, chart cleanup, responsive themes and empty state');
}).catch(error => {console.error(error);process.exitCode=1});
