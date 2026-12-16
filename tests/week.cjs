// Проверка основного потока v20 без сети и без пользовательских данных.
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
    assert.equal(await page.locator('#emptyPanelCustom .wk-cell').count(),7);
    assert.deepEqual(await ev(()=>[weekSuggest.checked,weekProgress.checked,weekMove.checked,document.querySelector('[data-w=suggest]')]),[false,false,false,null]);
    await set(0,'train');await set(2,'train');await set(4,'light');
    await page.fill('#wkName','Три дня');
    await c('[data-w=continue]');
    await page.fill('#bpTitle','Верх');await c('[data-op=add]');await c('[data-op=more]');
    await reload();
    assert.equal(await page.inputValue('#bpTitle'),'Верх');
    assert.equal(await page.inputValue('[data-sets="0"]'),'4');
    await c('[data-op=next]');await c('[data-op=copy]');
    await c('#weekSheet .wk-line');await c('[data-op=next]');await c('[data-op=next]');
    assert.equal(await page.locator('#emptyPanelCustom .day-ring').count(),1);
    await c('[data-w=finish]');
    await page.waitForSelector('#daySelector .wk-grid');
    assert.deepEqual(await ev(()=>[weekDay(selectedDate),state.program.map(d=>d.slot),state.program[1].title,state.program[2].kind]),[2,[0,2,4],'Верх','light']);
    await c('[data-action=begin-session]');
    await ev(async()=>{
      Object.assign(getActiveDraft().exercises[0].sets[0],{weight:'55',reps:'7',done:true});
      await saveDrafts();
    });
    await reload();
    assert.match(await page.textContent('[data-action=begin-session]'),/Продолжить/);
    await c('[data-action=begin-session]');
    assert.ok(await ev(()=>saveCurrentWorkout()));
    assert.equal(await page.locator('.wk-progress').count(),0);
    await ev(()=>openProfileDrawer('settings'));
    for(const id of ['weekSuggest','weekProgress','weekMove'])await c('#'+id);
    await c('#closeProfileBtn');
    await reload();
    assert.equal(await page.textContent('.wk-progress b'),'1 из 2');
    assert.equal(await page.getAttribute('#daySelector [data-slot="2"]','data-status'),'done');
    await slot(4);await page.waitForSelector('.wk-light .wk-rest');
    await slot(5);await page.waitForSelector('.wk-rest');
    const target=page.locator('#daySelector [data-slot="0"]');
    const box=await target.boundingBox();
    await page.mouse.move(box.x+10,box.y+10);
    await page.mouse.down();await page.waitForSelector('#weekSheet[open]');await page.mouse.up();
    await sheet('move');await sheet('once');await sheet(3);
    await page.waitForFunction(()=>!programBusy&&weekSlot(state.program[0])===3);
    await reload();
    assert.deepEqual(await ev(()=>[weekSlot(state.program[0]),weekSlot(state.program[0],'2026-12-21'),state.program[0].slot]),[3,0,0]);
    await ev(()=>switchTab('history'));
    assert.equal(await page.getAttribute('[data-iso="2026-12-17"]','data-plan'),'train');
    assert.equal(await page.getAttribute('[data-iso="2026-12-18"]','data-plan'),'light');
    assert.equal(await page.getAttribute('[data-iso="2026-12-14"]','data-plan'),'');
    assert.equal(await page.getAttribute('[data-iso="2026-12-21"]','data-plan'),'train');
    await ev(()=>switchTab('workout'));
    await slot(3);await c('[data-w=options]');
    assert.equal(await page.locator('#weekSheet :is([data-w=copy],[data-w=view],[data-w=edit])').count(),0);
    await sheet('schedule');
    await slot(0,'#emptyPanelCustom');await sheet('copy');await sheet(6);
    assert.equal(await ev(()=>plan.length),4);
    await page.fill('#wkName','Новая неделя');
    await c('[data-w=continue]');
    for(let i=0;i<4;i++)await c('[data-op=next]');
    await c('[data-w=finish]');
    await page.waitForFunction(()=>!programBusy&&state.program[0].planName==='Новая неделя');
    assert.equal(await ev(()=>state.history.length),1);
    await ev(()=>{const data=prepareBackup(structuredClone(backupSnapshot()));return withHistoryLock(()=>restoreBackup(data))});
    await reload();
    assert.equal(await ev(()=>state.program[0].planName),'Новая неделя');
    for(let i=0;i<11;i++){
      await page.evaluate(i=>applyProgramTemplate(PROGRAM_TEMPLATES[i].id),i);
      assert.ok(await page.isDisabled('#weekSheet [data-w=apply]'));
      await sheet('suggest');
      assert.equal(await page.locator('#weekSheet .wk-line').count(),await page.evaluate(i=>PROGRAM_TEMPLATES[i].days.length,i));
      await sheet('close');
    }
    await ev(()=>applyProgramTemplate(PROGRAM_TEMPLATES[2].id));
    for(const i of [5,4,0,2])await slot(i,'#weekSheet');
    await c('#weekSheet [data-i="0"]');await c('#weekSheet [data-i="2"]');
    await slot(6,'#weekSheet');
    await sheet('apply');await c('#confirmModalOk');
    await page.waitForFunction(()=>!programBusy&&state.program.length===5);
    assert.deepEqual(await ev(()=>[state.program[0].title,state.program[4].kind,state.history[0].exercises[0].sets[0].weight]),['Низ A','light','55']);
    for(const theme of ['default','winter','white']){
      await page.evaluate(t=>{state.settings.theme=t;applySeason()},theme);
      for(const width of [320,375,430,768,1280]){
        await page.setViewportSize({width,height:812});
        assert.ok(await ev(()=>document.documentElement.scrollWidth<=innerWidth&&
          [...document.querySelectorAll('#daySelector .wk-cell')].every(b=>b.getBoundingClientRect().right<=innerWidth)));
      }
    }
    assert.deepEqual(errors,[]);
    console.log('OK v20 builder, drafts, completion, all experiments, hold, rollover, copy, calendar, edit, backup, 11 templates, themes');
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
