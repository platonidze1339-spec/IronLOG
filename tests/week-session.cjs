// Начало с чистого хранилища и жесты в мобильном Chromium.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page=await browser.newPage({viewport:{width:375,height:812},timezoneId:'Europe/Moscow',hasTouch:true,isMobile:true,serviceWorkers:'block'});
    const errors=[];
    page.setDefaultTimeout(5000);
    page.on('pageerror',err=>errors.push(err.message));
    await page.clock.install({time:new Date('2026-12-16T12:00:00Z')});
    const origin='http://localhost:8144/';
    await page.route('**/*',r=>r.request().url().startsWith(origin)?
      r.fulfill({path:path.join(__dirname,'..',r.request().url().slice(origin.length)||'index.html')}):r.abort());
    const c=sel=>page.locator(sel).first().tap(),ev=fn=>page.evaluate(fn);
    const ready=async()=>{
      await page.waitForFunction(()=>window.ironlogReady);
      await ev(()=>{if(releaseDialog.open)releaseDialog.close()});
    };
    const reload=async()=>{await page.reload();await ready()};
    const cdp=await page.context().newCDPSession(page);
    const point=async selector=>{
      const b=await page.locator(selector).boundingBox();
      return {x:b.x+b.width/2,y:b.y+b.height/2};
    };
    const touch=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[p]:[]});
    async function drag(from,to){
      const a=await point(from),b=await point(to);
      await touch('touchStart',a);
      for(let j=1;j<=6;j++)await touch('touchMove',{x:a.x+(b.x-a.x)*j/6,y:a.y});
      await touch('touchEnd');
      await page.waitForSelector(to+'[aria-pressed=true]');
      assert.ok(await page.locator(to).evaluate(n=>Math.abs(parseFloat(n.parentNode.style.getPropertyValue('--slide-x'))-n.offsetLeft)<1));
    }
    await page.goto(origin);await ready();
    const day=i=>'#daySelector [data-slot="'+i+'"]';
    const resume='#daySelector [data-w=resume]';
    const start='[data-action=begin-session]';
    await c('#catalogHero .main-action');
    for(const i of [0,2,3,4])await c('#weekSheet [data-slot="'+i+'"]');
    await c('#weekSheet [data-w=apply]');
    await c(start);
    await c('#sessionBack');
    const before=await ev(()=>({
      id:state.activeDay,time:getActiveDraft().startedAt,keys:Object.keys(state.drafts)
    }));
    assert.ok(before.time);
    await ev(()=>{
      const rail=daySelector.querySelector('.wk-grid');
      window.railDetached=false;
      new MutationObserver(records=>{
        if(records.some(r=>Array.from(r.removedNodes).includes(rail)))window.railDetached=true;
      }).observe(daySelector,{childList:true});
    });
    await c(day(3));
    assert.equal(await ev(()=>selectedDate),'2026-12-17');
    assert.ok(await page.isVisible(start));
    assert.equal(await ev(()=>document.documentElement.scrollWidth),375);
    assert.ok(await page.isVisible(resume));
    const clock=await page.textContent('#resumeClock');
    await page.waitForFunction(t=>resumeClock.textContent!==t,clock);
    await drag(day(3),day(5));
    assert.ok(await page.isVisible('.wk-rest'));
    await drag(day(5),day(2));
    await drag(day(2),day(3));
    assert.equal(await ev(()=>window.railDetached),false);
    assert.deepEqual(await ev(()=>Object.keys(state.drafts)),before.keys);
    await c(resume);
    assert.deepEqual(await ev(()=>[focusedDay,getActiveDraft().startedAt]),[String(before.id),before.time]);

    await page.fill('[data-input=weight]','55');
    await page.fill('[data-input=reps]','7');
    await c('[data-action=toggle-done]');
    await c('#sessionBack');
    await page.setViewportSize({width:320,height:680});
    for(const i of [3,0,6,2,4,3,5]){
      await c(day(i));
      assert.equal(await page.getAttribute(day(i),'aria-pressed'),'true');
      assert.equal(await ev(()=>document.documentElement.scrollWidth),320);
    }
    await c(resume);
    const check=()=>ev(()=>{
      const d=getActiveDraft(),set=d.exercises[0].sets[0];
      return [state.activeDay,d.startedAt,set.weight,set.reps,set.done];
    });
    const expected=[before.id,before.time,'55','7',true];
    assert.deepEqual(await check(),expected);
    await c('#sessionBack');
    await c(day(3));
    await reload();
    await c(day(5));
    await c(resume);
    assert.deepEqual(await check(),expected);
    assert.deepEqual(errors,[]);
    console.log('OK switching days during a workout, touch, timer, progress, reload');
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
