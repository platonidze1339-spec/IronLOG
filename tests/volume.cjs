const assert = require('node:assert/strict');

require('./browser.cjs')(async page => {
  await page.emulateMedia({reducedMotion:'reduce'});
  const checkLayout = async () => {
    for (const width of [320,360,375,430,640,740,768,1024,1366]) {
      await page.setViewportSize({width,height:820});
      const overflow = await page.evaluate(async () => {
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const selectors = '#tab-volume,.volume-overview,.volume-toolbar,.volume-summary,.volume-week,#volumeMuscleGrid button,#volumeTrend,#volumeChartContainer,#volumeStats';
        return [...document.querySelectorAll(selectors)].filter(el=>
          el.getClientRects().length && el.scrollWidth > el.clientWidth + 1
        ).map(el=>el.id || el.className);
      });
      assert.deepEqual(overflow,[],width+'px');
    }
  };

  await page.evaluate(()=>switchTab('volume'));
  assert.ok(await page.locator('#volumeChartEmpty').isVisible());
  assert.ok(await page.locator('.volume-groups').isHidden());
  await checkLayout();
  await page.click('#volumeChartEmpty button');
  assert.ok(await page.locator('#tab-workout').isVisible());

  const stats = () => page.evaluate(()=>[
    volWeekTotalSets.textContent,volStatCurrent.textContent,volStatAvg.textContent,volStatMax.textContent,
    volumeChartInstance?.data.datasets[0].data
  ]);
  await page.evaluate(()=>{
    const workout = (offset,chest,legs) => {
      const dt = getWeekMonday(new Date());
      dt.setDate(dt.getDate()+offset*7);
      const group = (muscle,count) => ({name:muscle,muscle,sets:[
        ...Array.from({length:count},()=>({reps:'7',done:true})),
        {weight:'20',reps:'10',done:true,isWarmup:true},
        {weight:'50',reps:'8',done:false},
        {weight:'',reps:'',done:true}
      ]});
      return {id:String(offset),date:formatISODate(dt),exercises:[group('Грудь',chest),group('Ноги',legs)]};
    };
    state.history = [workout(0,8,12),workout(-1,4,8),workout(-3,6,0),workout(-9,33,1)];
    switchTab('volume');
  });
  assert.deepEqual(await stats(),['20','20','18','34',[0,0,0,0,6,0,12,20]]);
  assert.equal(await page.textContent('#volChange b'),'+8');
  assert.equal(await page.locator('#volRing [data-muscle]').count(),2);
  assert.ok(await page.isDisabled('#volNextWeekBtn'));
  const chest = page.locator('#volumeMuscleGrid button[data-muscle="Грудь"]');
  await chest.click();
  assert.equal(await chest.getAttribute('aria-pressed'),'true');
  assert.equal(await page.textContent('#volRing strong'),'40%');
  assert.equal(await page.inputValue('#volumeMuscleSelect'),'Грудь');
  assert.deepEqual(await stats(),['20','8','12,8','33',[0,0,0,0,6,0,4,8]]);
  await page.click('#volPrevWeekBtn svg');
  assert.equal(await page.textContent('#volRing strong'),'33%');
  assert.deepEqual((await stats()).slice(0,2),['12','4']);
  await page.click('#volToday');
  assert.ok(await page.isDisabled('#volNextWeekBtn'));
  await chest.click();
  assert.equal(await page.inputValue('#volumeMuscleSelect'),'all');
  await page.selectOption('#volumeMuscleSelect','Предплечья');
  assert.ok(await page.locator('#volumeChartEmpty').isVisible());
  assert.ok(await page.evaluate(()=>!volumeChartInstance && !Chart.getChart('volumeChart')));
  await page.click('#volumeChartEmpty button');
  assert.equal(await page.getAttribute('#volAll','aria-pressed'),'true');
  await page.selectOption('#volumeMuscleSelect','Ноги');
  assert.equal(await page.textContent('#volRing strong'),'60%');
  for (const theme of ['default','white','winter']) {
    await page.evaluate(theme=>{state.settings.theme=theme;applySeason();renderVolumeScreen()},theme);
    await checkLayout();
  }
  await page.click('#volAll');
  await page.evaluate(()=>{state.volumeWeekOffset=-22;renderVolumeScreen()});
  assert.ok(await page.locator('#volumeChartEmpty button').isVisible());
  await page.click('#volumeChartEmpty button');
  assert.equal(await page.evaluate(()=>state.volumeWeekOffset),0);
  assert.deepEqual(await page.evaluate(()=>{
    const date=new Date(2025,11,29);
    return [volumeWeekName(date,-2),getWeekKeyFromISO('2026-01-03'),volumeRange(date)];
  }),['2025–2026','2025-12-29','29 дек – 4 янв']);
  console.log('OK weekly volume, excluded sets, totals, share, all-time stats, 8-week chart, selection, empty states, year boundary and three themes');
}).catch(error=>{console.error(error);process.exitCode=1});
