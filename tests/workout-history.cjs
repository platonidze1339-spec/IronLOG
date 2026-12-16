const assert = require('node:assert/strict');

require('./browser.cjs')(async page => {
  await page.emulateMedia({reducedMotion:'reduce'});
  const inspectWidths = async selectors => {
    for (const width of [320,375,430,768,1280]) {
      await page.setViewportSize({width,height:844});
      const overflow = await page.evaluate(selectors => {
        return [...document.querySelectorAll(selectors)].filter(el =>
          el.getClientRects().length && el.scrollWidth > el.clientWidth+1
        ).map(el => el.id || el.className);
      },selectors);
      assert.deepEqual(overflow,[],String(width)+' px');
    }
  };

  const arcs = page.locator('.day-ring circle[data-muscle]');
  const groups = await page.evaluate(() => new Set(getActiveDraft().exercises.map(getExerciseMuscle)).size);
  assert.equal(await arcs.count(),groups);
  await page.click('[data-action=begin-session] svg');
  const expected = await page.evaluate(() => {
    const exercises = getActiveDraft().exercises;
    for (const s of exercises[0].sets) Object.assign(s,{weight:'65',reps:'7',done:true});
    exercises[0].sets[0].isWarmup = true;
    Object.assign(exercises[1].sets[0],{weight:'',reps:'',done:true});
    renderWorkoutScreen();
    return {done:exercises[0].sets.length-1, total:exercises.flatMap(e=>e.sets).length-1};
  });
  assert.equal(await page.textContent('#statSetsDone'),String(expected.done));
  assert.equal(await page.textContent('#statSetsTotal'),String(expected.total));
  const pct = Math.round(100*expected.done/expected.total)+'%';
  assert.equal(await page.textContent('#sessionPercent'),pct);
  assert.equal(await page.locator('#workoutProgressBar').evaluate(el=>Number(el.style.strokeDashoffset)),100-parseInt(pct,10));
  await page.click('#sessionBack svg');
  assert.equal(await page.textContent('.day-ring b'),pct);
  assert.equal(await page.locator('.day-count svg').count(),1);
  assert.equal(await arcs.count(),0);
  await inspectWidths('#tab-workout,.day-preview,.day-preview li,.day-ring');

  await page.evaluate(() => {
    const date = '2024-09-11';
    state.history = [0,1].map(i=>({...sample(i),date,dayTitle:'Ноги и плечи · тренировка '+(i+1),muscles:'Квадрицепс, ягодичные, задняя дельта'}));
    calendarDate = date;
    switchTab('history');
  });
  assert.equal(await page.textContent('#historyCount'),'2');
  assert.equal(await page.locator('.cal-event').count(),2);
  assert.equal(await page.locator('.cal-stats b').first().textContent(),'2');
  assert.equal(await page.locator('.hist-toggle time').first().getAttribute('datetime'),'2024-09-11');
  assert.deepEqual(await page.locator('.cal-event .history-load').allTextContents(),
    await page.locator('.hist-toggle .history-load').allTextContents());
  await page.locator('#historyFilterBar button').nth(2).click();
  assert.equal(await page.textContent('#historyCount'),'0');
  await page.click('.history-empty button');
  assert.equal(await page.locator('.hist-card').count(),2);
  await page.click('.cal-event[data-session=w1]>svg');
  assert.equal(await page.getAttribute('.hist-toggle[data-id=w1]','aria-expanded'),'true');
  assert.ok(await page.locator('#hist-body-w1 .hist-ex').first().isVisible());
  for (const theme of ['default','white','winter']) {
    await page.evaluate(theme=>{state.settings.theme=theme;applySeason()},theme);
    await inspectWidths('#tab-history,.cal-toolbar,.cal-stats,.cal-event,.hist-toggle,.hist-body,.history-copy');
  }
  await page.click('.cal-toolbar [data-move="-1"] svg');
  assert.ok(await page.locator('.rest-options').isVisible());
  await page.evaluate(()=>{state.history=[];renderHistoryScreen()});
  assert.ok(await page.locator('#historyFilterBar').isHidden());
  await page.click('.history-empty button');
  assert.ok(await page.locator('.day-preview').isVisible());
  console.log('OK workout ring, warmup, invalid set, calendar, filters, selected workout, themes, empty history');
}).catch(error=>{console.error(error);process.exitCode=1});
