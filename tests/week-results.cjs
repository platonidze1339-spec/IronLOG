// Смена дней и итоги тренировок по фактической дате.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page=await browser.newPage({viewport:{width:375,height:812},timezoneId:'Europe/Moscow',serviceWorkers:'block'});
    const errors=[];
    page.setDefaultTimeout(4500);
    page.on('pageerror',err=>errors.push(err.message));
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.clock.setFixedTime(new Date('2026-12-16T12:00:00Z'));
    const origin='http://localhost:8144/';
    await page.route('**/*',r=>r.request().url().startsWith(origin)?
      r.fulfill({path:path.join(__dirname,'..',r.request().url().slice(origin.length)||'index.html')}):r.abort());
    const c=sel=>page.locator(sel).first().click();
    const ev=fn=>page.evaluate(fn);
    const ready=async()=>{
      await page.waitForFunction(()=>window.ironlogReady);
      await ev(()=>{if(releaseDialog.open)releaseDialog.close()});
    };
    const reload=async()=>{await page.reload();await ready()};
    const sheet=key=>c('#weekSheet [data-w="'+key+'"]');
    const slot=(i,root='#daySelector')=>c(root+' [data-slot="'+i+'"]');
    const set=async(i,k)=>{await slot(i,'#emptyPanelCustom');await sheet(k)};
    await page.goto(origin);await ready();
    assert.ok(await page.isVisible('#emptyPanelTemplates .plan-row'));
    await c('[data-empty-tab=custom]');
    const choose=i=>c('#weekSheet [data-w=choose][data-i="'+i+'"]');
    const order=()=>ev(()=>state.program.map(d=>[d.slot,d.title]));
    const exchange='#emptyPanelCustom [data-w=exchange]';
    const apply='[data-w=exchange-apply]';
    await set(0,'train');await set(2,'train');await set(4,'train');
    await c('[data-w=continue]');
    for(const [i,title] of ['Верх','Ноги','Спина'].entries()){
      await page.fill('#bpTitle',title);
      await page.locator('#emptyPanelCustom [data-op=add]').nth(i).click();
      await c('[data-op=next]');
    }
    const original=await ev(()=>plan.map(d=>d.exercises[0].name));
    await c(exchange);
    await choose(1);await choose(5);
    assert.ok(await page.isDisabled(apply));
    await sheet('close');
    await c(exchange);await choose(0);await choose(2);
    assert.match(await page.textContent('.wk-pair-hint'),/Пн.*Ноги/);
    await c(apply);
    assert.deepEqual(await ev(()=>plan.map(d=>d.exercises[0].name)),[original[1],original[0],original[2]]);
    assert.equal(await ev(()=>state.program.length),0);
    await reload();
    assert.deepEqual(await ev(()=>plan.map(d=>d.title)),['Ноги','Верх','Спина']);
    await c('[data-w=finish]');
    await page.waitForSelector('#daySelector .wk-grid');
    await page.waitForFunction(()=>!programBusy);
    assert.deepEqual(await order(),[[0,'Ноги'],[2,'Верх'],[4,'Спина']]);
    // План появился сегодня. Прошедший понедельник пока не считается пропуском.
    const status=i=>page.getAttribute('#daySelector [data-slot="'+i+'"]','data-status');
    assert.equal(await status(0),'');
    await ev(async()=>{
      await changeProgram(()=>{for(const d of state.program)d.since='2026-12-01'});
      renderWorkoutScreen();
    });
    assert.equal(await status(0),'missed');
    assert.equal(await status(1),'');
    await ev(()=>{state.settings.absences={'2026-12-15':'skip'};renderWorkoutScreen()});
    assert.equal(await status(1),'missed');
    await ev(()=>{state.settings.absences={};renderWorkoutScreen()});
    const save=()=>ev(async()=>{
      const draft=getActiveDraft();
      draft.startedAt=Date.now()-300000;
      Object.assign(draft.exercises[0].sets[0],{weight:'55',reps:'7',done:true});
      return saveCurrentWorkout();
    });
    await c('[data-action=begin-session]');assert.ok(await save());
    assert.equal(await status(2),'done');
    assert.equal(await page.textContent('.week-result h3'),'Верх');
    assert.equal(await page.locator('#editPlan,.week-done [data-action=edit-once]').count(),0);
    await c('[data-action=week-extra]');
    await c('#weekSheet [data-w=start][data-i="2"]');
    assert.ok(await save());
    await reload();
    assert.equal(await page.textContent('.week-result h3'),'2 тренировки');
    assert.deepEqual(await page.locator('.week-result dd').allTextContents(),['10 мин','770 кг','2','2']);
    await c('[data-action=week-history]');
    assert.equal(await page.getAttribute('#monthPanel .cal-day[aria-pressed=true]','data-iso'),'2026-12-16');
    await ev(()=>switchTab('workout'));
    await c('.week-next');
    assert.equal(await ev(()=>selectedDate),'2026-12-18');
    await c('[data-action=begin-session]');
    const id=await ev(async()=>{
      const d=getActiveDraft();
      d.exercises[0].sets[0].weight='63';
      await saveDrafts();
      leaveSession();
      switchTab('program');return state.program.find(d=>d.slot===4).day;
    });
    await c('#programWeek [data-w=exchange]');
    await choose(0);await choose(4);await c(apply);
    await page.waitForFunction(()=>!programBusy);
    assert.deepEqual(await order(),[[0,'Спина'],[2,'Верх'],[4,'Ноги']]);
    await c('#programEditBtn');
    await c('#programEditorList .program-day:nth-child(2) [data-action=exchange-days]');
    assert.equal(await page.getAttribute('[data-w=choose][aria-pressed=true]','data-i'),'2');
    await choose(3);await c(apply);
    await page.waitForFunction(()=>!programBusy);
    await reload();
    assert.deepEqual(await order(),[[0,'Спина'],[3,'Верх'],[4,'Ноги']]);
    assert.deepEqual(await page.evaluate(id=>[state.program[0].day===id,state.drafts[id].exercises[0].sets[0].weight,state.history.map(w=>w.date)],id),[true,'63',['2026-12-16','2026-12-16']]);
    assert.equal(await status(2),'done');
    assert.equal(await page.textContent('.week-result h3'),'2 тренировки');
    await ev(()=>openScheduleEditor());
    await c(exchange);await choose(0);await choose(4);await c(apply);
    assert.equal(await ev(()=>plan[0].title),'Ноги');
    await c('[data-w=back]');
    assert.equal(await ev(()=>state.program[0].title),'Спина');
    await ev(()=>switchTab('workout'));
    await c('[data-action=week-extra]');
    await c('#weekSheet [data-w=start][data-i="4"]');
    assert.ok(await save());
    assert.equal(await ev(()=>selectedDate),'2026-12-16');
    assert.equal(await page.textContent('.week-result h3'),'3 тренировки');
    assert.equal(await status(4),'');
    for(const theme of ['default','white','winter']){
      await page.evaluate(t=>{state.settings.theme=t;applySeason()},theme);
      for(const width of [320,375,430,768,1280]){
        await page.setViewportSize({width,height:700});
        assert.ok(await ev(()=>document.documentElement.scrollWidth<=innerWidth&&
          [...document.querySelectorAll('.week-result,.week-next,.week-tools,#daySelector .wk-cell')].every(e=>e.getBoundingClientRect().right<=innerWidth)));
      }
    }
    assert.deepEqual(errors,[]);
    console.log('OK review swaps, program editor, rest, missed, multiple workouts, summary, history link, next date and saved drafts');
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
