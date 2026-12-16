const assert = require('node:assert/strict');
const browserTest = require('./browser.cjs');

browserTest(async page=>{
  await page.clock.setFixedTime(new Date('2026-12-24T10:00:00Z'));
  await page.evaluate(()=>{
    const records=[['2026-12-23',11],['2026-12-23',7],['2026-12-20',19],
      ['2026-12-10',10],['2026-12-08',11],['2024-02-29',5]];
    state.history=records.map(([date,count],i)=>{
      const w=sample(i);
      w.date=date;
      const ex=w.exercises[0];
      const set={weight:'100',reps:'10',done:true,isWarmup:false};
      ex.sets=Array.from({length:count},()=>({...set}));
      ex.sets.unshift({...set,isWarmup:true},{...set,done:false});
      w.exercises=[ex];
      const totals=workoutTotals(w);
      w.totalSets=totals.sets;
      w.totalTonnage=totals.tonnage;
      return w;
    });
    calendarDate=null;
    switchTab('history');
  });
  const loc=s=>page.locator('#monthPanel '+s);
  const day=date=>loc('[data-iso="'+date+'"]');
  const selected=()=>loc('.cal-day[aria-pressed=true]').getAttribute('data-iso');
  const title=loc('.cal-title');
  assert.equal(await selected(),'2026-12-23');
  assert.equal(await loc('.cal-event').count(),2);
  assert.equal(await loc('.cal-detail h4 span').textContent(),'18 подходов');
  assert.equal(await loc('.cal-day i').count(),1);
  assert.equal(await loc('.cal-stats b').first().textContent(),'5');
  for(const [d,level] of [[8,2],[9,0],[10,1],[20,3],[23,2]]){
    const date=day('2026-12-'+String(d).padStart(2,'0'));
    assert.equal(await date.getAttribute('data-level'),String(level));
    assert.equal(await date.locator('.cal-ring').count(),Number(level>0));
  }
  assert.ok(await day('2026-12-25').isDisabled());
  assert.equal(await day('2026-12-24').getAttribute('aria-current'),'date');
  await day('2026-12-23').press('ArrowUp');
  assert.equal(await selected(),'2026-12-16');
  await day('2026-12-16').dragTo(day('2026-12-10'));
  assert.equal(await selected(),'2026-12-10');
  await page.evaluate(()=>{
    state.history=state.history.map(w=>w.date==='2026-12-10'?{...w,date:'2026-12-11'}:w);
    renderCalendar();
  });
  assert.equal(await day('2026-12-10').getAttribute('data-level'),'0');
  assert.equal(await day('2026-12-11').getAttribute('data-level'),'1');
  assert.equal(await loc('.rest-options button').count(),3);

  await title.click();
  assert.equal(await loc('.cal-months button').count(),12);
  assert.equal(await loc('[data-month="2026-12"] small').textContent(),'5 тренировок');
  assert.ok(await loc('[data-year="2027"]').isDisabled());
  await page.keyboard.press('Escape');
  assert.ok(await loc('.cal-picker').isHidden());
  assert.ok(await title.evaluate(b=>document.activeElement===b));
  await title.click();
  await loc('[data-year="2025"]').click();
  await loc('[data-year="2024"]').click();
  assert.equal(await loc('[data-month="2024-02"] small').textContent(),'1 тренировка');
  await loc('[data-month="2024-02"]').click();
  assert.equal(await selected(),'2024-02-29');
  assert.equal(await loc('.cal-day').count(),29);
  await loc('[data-move="today"]').click();
  assert.equal(await selected(),'2026-12-24');
  assert.ok(await loc('[data-move="1"]').isDisabled());
  await loc('[data-move="-1"]').click();
  assert.equal(await selected(),'2026-11-01');
  assert.equal(await loc('.cal-day').count(),30);

  await loc('[data-move="1"]').click();
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:3});
  const drag=async (source,dest)=>{
    const coords=async s=>{const b=await page.locator(s).boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2}};
    const a=await coords(source), b=await coords(dest);
    const send=(type,k)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k}]});
    await send('touchStart',0);
    for(let i=1;i<=8;i++)await send('touchMove',i/8);
    await send('touchEnd',1);
    await page.waitForTimeout(300);
  };
  const first='.cal-stats div:first-child', last='.cal-stats div:last-child';
  await drag(first,last);
  assert.equal(await selected(),'2026-11-01');
  await drag(last,first);
  assert.equal(await selected(),'2026-12-23');
  await drag('[data-iso="2026-12-23"]','[data-iso="2026-12-21"]');
  assert.equal(await selected(),'2026-12-21');
  await drag('[data-reason=rest]','[data-reason=ill]');
  assert.equal(await page.locator('.cal-day[aria-pressed=true]').getAttribute('data-rest'),'ill');
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
  for(const width of [320,375,390,730,768,1280]){
    await page.setViewportSize({width,height:810});
    const issues=await page.evaluate(()=>{
      const panel=document.querySelector('#monthPanel');
      const failures=[];
      for(const theme of ['default','white','winter']){
        state.settings.theme=theme;
        applySeason();
        for(const month of ['2021-02','2026-09','2026-11','2026-12']){
          selectCalendarMonth(month);
          const cells=[...panel.querySelectorAll('.cal-day')];
          const rows=new Set(cells.map(el=>el.offsetTop)).size;
          const expected={'2021-02':4,'2026-09':5,'2026-11':6,'2026-12':5};
          if(rows!==expected[month]) failures.push([theme,month,rows]);
          for(const picker of [false,true]){
            if(picker) panel.querySelector('.cal-title').click();
            const check='.cal-toolbar,.cal-title,.cal-stats,.cal-key,.cal-stats span,.cal-stats b,.cal-day,.cal-detail,.cal-event,.rest-options button,.cal-picker,.cal-months button';
            for(const el of panel.querySelectorAll(check)){
              if(el.clientWidth && el.scrollWidth>el.clientWidth+1)
                failures.push([theme,month,el.className||el.tagName,el.scrollWidth-el.clientWidth]);
            }
            if(document.documentElement.scrollWidth>innerWidth) failures.push('page');
            if(picker) panel.querySelector('.cal-title').click();
          }
        }
      }
      return failures;
    });
    assert.deepEqual(issues,[],width+'px '+JSON.stringify(issues.slice(0,5)));
  }
  console.log('OK calendar rings, date edits, drag, touch, keyboard, picker, leap day, 4–6 rows, themes and layout');
}).catch(error=>{console.error(error);process.exitCode=1});
