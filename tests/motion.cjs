const assert = require('node:assert/strict');

require('./browser.cjs')(async page => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:320,height:780});
  const checks = await page.evaluate(() => {
    const has = (el,name) => el.getAnimations({subtree:true}).some(a => a.animationName===name || a.id===name);
    enterSession();
    const set = getActiveDraft().exercises[0].sets[0];
    const btn = document.querySelector('[data-action=toggle-done]');
    btn.click();
    const invalid = !set.done && !btn.matches('.just-checked');
    Object.assign(set,{weight:'60',reps:'8'});
    btn.focus();
    btn.click();
    const pop = has(btn,'zl-hit') && has(btn,'zl-check') && has(statTonnage,'zerill');
    btn.click();
    const undone = !set.done && btn.getAttribute('aria-pressed')==='false' && !has(btn,'zl-hit');
    btn.click();
    return [invalid,pop,undone,btn===document.activeElement,set.done,statSetsDone.textContent,statTonnage.textContent];
  });
  assert.deepEqual(checks,[true,true,true,true,true,'1','480']);
  assert.ok(await page.evaluate(()=>saveCurrentWorkout()));
  assert.equal(await page.textContent('.finish-card strong'),'Тренировка сохранена');
  assert.equal(await page.textContent('.finish-card small'),'1 подход · 480 кг · <1 мин');
  assert.equal(await page.locator('.finish-burst[aria-hidden=true] i').count(),32);
  for (const [width,theme] of [[320,'default'],[390,'winter'],[1280,'white']]) {
    await page.setViewportSize({width,height:790});
    assert.ok(await page.evaluate(theme => {
      state.settings.theme = theme;
      applySeason();
      const card = document.querySelector('.finish-card');
      const box = card.getBoundingClientRect();
      return box.left>=0 && box.right<=innerWidth && card.scrollWidth<=card.clientWidth+1 &&
        document.documentElement.scrollWidth<=innerWidth &&
        !document.elementFromPoint(innerWidth/2,box.top+15).closest('#toast');
    },theme),theme);
  }
  await page.evaluate(()=>showToast('Обычное сообщение'));
  assert.equal(await page.locator('.finish-burst,.finish-card').count(),0);
  assert.equal(await page.textContent('#toastInner'),'Обычное сообщение');

  const effects = await page.evaluate(() => {
    const active = (selector,name) => document.querySelector(selector)?.getAnimations({subtree:true})
      .some(a => a.animationName===name || a.id===name);
    switchTab('history');
    const calendar = active('.cal-day .cal-ring','zl-ring-in');
    switchTab('awards');
    const trophy = active('.goals-cover','zl-cup') && active('.goals-cover','zl-spark');
    switchTab('program');
    const program = active('.program-ring','zerill');
    switchTab('volume');
    const arc = volRing.querySelector('[data-muscle]');
    const ring = active('#volRing','zl-arc');
    const group = Array.from(volumeMuscleGrid.children).find(b => b.dataset.muscle===arc.dataset.muscle);
    group.click();
    const focus = arc.isConnected && !arc.classList.contains('muted') && active('#volAmount','zerill');
    switchTab('workout');
    return [calendar,trophy,program,ring,focus,active('.day-ring','zl-arc')];
  });
  assert.deepEqual(effects,[true,true,true,true,true,true]);

  await page.emulateMedia({reducedMotion:'reduce'});
  // Браузер сообщает об изменении matchMedia перед следующим кадром.
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
  assert.ok(await page.evaluate(async () => {
    enterSession();
    getActiveDraft().exercises[0].sets[0].reps='7';
    toggleSetDone(0,0);
    if (document.querySelector('.just-checked')) return false;
    return saveCurrentWorkout();
  }));
  assert.equal(await page.textContent('.finish-card small'),'1 подход · <1 мин');
  assert.equal(await page.locator('.finish-burst').count(),0);
  assert.ok(await page.evaluate(() => {
    switchTab('program');
    return state.history.length===2 && !document.getAnimations().some(a=>a.id==='zerill'||a.animationName?.startsWith('zl-'));
  }));
  console.log('OK motion, rapid undo, saved totals, nonblocking banner, calendar, awards, program, volume, reduced motion');
}).catch(error=>{console.error(error);process.exitCode=1});
