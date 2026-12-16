const assert = require('node:assert/strict');
const browserTest = require('./browser.cjs');

async function run(){
  await browserTest(async page=>{
    const loc = selector=>page.locator(selector);
    const click = selector=>page.click(selector);
    const reload = async()=>{
      await page.reload();
      await page.waitForFunction(()=>window.ironlogReady);
      await page.evaluate(()=>{if(releaseDialog.open) releaseDialog.close()});
    };
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.ok(await loc('#headerTimerBtn').isHidden());
    // Настройки v19.9 с автозапуском и незавершённым отдыхом.
    await page.evaluate(()=>{
      localStorage.setItem(STORAGE_KEYS.SETTINGS,JSON.stringify({autoStartTimer:true,defaultRestSeconds:120}));
      sessionStorage.setItem(restKey,String(Date.now()+90000));
    });
    await reload();
    const started = await page.evaluate(async()=>{
      enterSession();
      Object.assign(getActiveDraft().exercises[0].sets[0],{weight:'56',reps:'7'});
      toggleSetDone(0,0);
      await HistoryDB.idle();
      return getActiveDraft().startedAt;
    });
    assert.ok(started);
    assert.deepEqual(await page.evaluate(()=>[state.settings.autoStartTimer,timerState.running,sessionStorage.getItem(restKey)]),[true,false,null]);
    assert.ok(await loc('#sessionRest').isHidden());
    assert.ok(await loc('#timerWidget').isHidden());
    await click('#sessionBack');
    await click('#faqShortcut');
    await page.fill('#helpSearch','ТАЙМЕР ОТДЫХА');
    await loc('#helpGuide summary:visible').first().click();
    await click('#helpTimerSettings');
    assert.ok(await loc('#restTimerEnabled').isVisible());
    assert.ok(await loc('#autoRestOption').isHidden());
    await click('#restTimerEnabled');
    assert.ok(await loc('#profileAutoRest').isChecked());
    await click('#profileAutoRest');
    assert.ok(!await loc('#autoStartTimerCheckbox').isChecked());
    await click('#closeProfileBtn');
    await click('#headerTimerBtn');
    await click('#autoStartTimerCheckbox');
    assert.ok(await loc('#profileAutoRest').isChecked());
    await reload();
    assert.ok(await loc('#headerTimerBtn').isVisible());
    await page.evaluate(async()=>{
      enterSession();
      Object.assign(getActiveDraft().exercises[0].sets[1],{weight:'58',reps:'8'});
      toggleSetDone(0,1);
      await HistoryDB.idle();
    });
    assert.ok(await loc('#sessionRest').isVisible());
    assert.ok(await loc('#timerWidget').isVisible());
    const end = await page.evaluate(()=>timerState.endTime);
    assert.ok(end);
    await reload();
    assert.deepEqual(await page.evaluate(()=>[timerState.endTime,timerState.running,timerState.defaultSeconds]),[end,true,120]);
    await click('#openProfileBtn');
    await click('[data-profile-tab=settings]');
    assert.ok(await loc('#timerWidget').isHidden());
    await click('#restTimerEnabled');
    await click('#closeProfileBtn');
    assert.deepEqual(await page.evaluate(()=>[timerState.running,timerState.endTime,sessionStorage.getItem(restKey),getActiveDraft().startedAt]),[false,null,null,started]);
    await reload();
    assert.ok(await loc('#headerTimerBtn').isHidden());
    assert.ok(await loc('#timerWidget').isHidden());
    assert.equal(await page.evaluate(()=>getActiveDraft().startedAt),started);
  });

  await browserTest(async page=>{
    const loc = selector=>page.locator(selector);
    const click = selector=>page.click(selector);
    await page.emulateMedia({reducedMotion:'reduce'});
    await click('#openProfileBtn');
    assert.ok(await loc('#weightChartEmpty').isVisible());
    await page.fill('#profName','Екатерина');
    await page.fill('#profHeight','172');
    await page.selectOption('#profSex','f');
    await page.fill('#profWeight','62,3');
    await click('#profileForm button');
    assert.equal(await loc('#profBmiValue').textContent(),'21.1');
    await page.fill('#weightLogInput','62,7');
    await click('#weightLogForm button');
    assert.equal(await loc('.weight-row').count(),1);
    assert.equal(await loc('#wLogLatest').textContent(),'62.7 кг');
    assert.ok(await loc('#weightChart').isVisible());
    await click('.weight-row button');
    assert.equal(await page.evaluate(()=>weightChartInstance),null);
    await click('[data-profile-tab=programs]');
    await click('#profilePlanFilter [data-days="3"]');
    assert.equal(await loc('#profileTemplatesList .plan-row:visible').count(),await page.evaluate(()=>PROGRAM_TEMPLATES.filter(p=>p.days.length===3).length));
    await loc('#profileTemplatesList .plan-row:visible').first().click();
    assert.equal(await loc('#planSheet[open] details').count(),3);
    await page.keyboard.press('Escape');
    await click('[data-profile-tab=stats]');
    await click('[data-profile-link=awards]');
    await click('[data-filter-award=won]');
    assert.ok(await loc('.goal-empty').isVisible());
    await page.evaluate(()=>{
      state.history=Array.from({length:18},(_,i)=>sample(i));
      state.history[0].durationSec=0;
      renderAwards();
    });
    assert.ok(await loc('.goal-row.won').count()>0);
    await click('[data-filter-award=all]');
    assert.equal(await loc('.goal-row').count(),50);
    assert.equal(await loc('.goal-group').count(),10);
    await click('[data-filter-award=near]');
    assert.equal(await loc('.goal-row').count(),10);
    assert.match(await loc('.goal-next').textContent(),/2 тренировки/);
    await click('#openProfileBtn');
    await click('[data-profile-tab=stats]');
    assert.match(await loc('#profileTabStats>p').first().textContent(),/17 из 18/);
    assert.ok(await loc('.life-bars progress').count()>0);
    await click('[data-profile-tab=settings]');
    await click('[data-profile-link=faq]');
    await click('#helpTopics');
    assert.equal(await loc('#helpTopicsList button').count(),8);
    await loc('#helpTopicsList button').last().click();
    assert.equal(await loc('#helpGuide section:visible').count(),1);
    await page.fill('#helpSearch','проверка-без-результатов');
    assert.ok(await loc('#helpEmpty').isVisible());
    await click('#helpClear');
    assert.equal(await loc('#helpGuide section:visible').count(),1);
    await click('#helpReset');
    assert.equal(await loc('#helpGuide section:visible').count(),8);
    await page.fill('#helpSearch','объем');
    assert.ok(await loc('#helpGuide details:visible').count()>0);
    await click('#helpClear');
    await click('[aria-controls=helpNews]');
    assert.equal(await loc('#latestRelease b').textContent(),await page.evaluate(()=>IRONLOG_RELEASE.version));
    assert.equal(await loc('#latestRelease+article b').textContent(),'v19.13');

    for(const width of [320,390,768,1366]){
      await page.setViewportSize({width,height:760});
      for(const theme of ['default','white','winter']){
        const errors=await page.evaluate(theme=>{
          state.settings.theme=theme;
          applySeason();
          const issues=[];
          function check(selector){
            const root=document.querySelector(selector);
            if(!root.clientWidth || root.scrollWidth>root.clientWidth+2) issues.push(selector);
            for(const node of root.querySelectorAll('button,h3,summary,.goal-title,.goal-track,.setting-group,.profile-fields label,.weight-metrics>div')){
              if(node.clientWidth && node.scrollWidth>node.clientWidth+3) issues.push([node.id||node.className,node.scrollWidth,node.clientWidth]);
            }
          }
          switchTab('faq');
          for(const btn of document.querySelectorAll('.help-tabs button')){
            btn.click();
            helpTopicsList.hidden=false;
            check('#tab-faq');
          }
          switchTab('awards');
          document.querySelector('[data-filter-award=all]').click();
          check('#tab-awards');
          state.profile.name='Длинное имя для проверки адаптивной вёрстки профиля';
          state.weightLog=[{date:getTodayISO(),weight:105.5}];
          openProfileDrawer();
          for(const t of ['info','stats','programs','settings']){
            switchProfileDrawerTab(t);
            check('#profileDrawer');
            check('.profile-body');
          }
          closeProfileDrawer();
          return issues;
        },theme);
        assert.deepEqual(errors,[],theme+' '+width+' '+JSON.stringify(errors.slice(0,4)));
      }
    }
  });
  console.log('OK rest opt-in, reload, legacy settings, duration, profile, weight, catalog, achievements, FAQ and responsive themes');
}
run().catch(error=>{console.error(error);process.exitCode=1});
