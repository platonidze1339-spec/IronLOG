const assert=require('node:assert/strict');
require('./browser.cjs')(async page=>{
  const ev=f=>page.evaluate(f);
  const c=s=>page.locator(s).first().click();
  const pick=i=>c('.order-row[data-original="'+i+'"] button');
  const order=()=>ev(()=>[...document.querySelectorAll('.order-row')].map(e=>Number(e.dataset.original)));
  const show=()=>c('[data-action=order-exercises]');
  const save=async()=>{
    await c('[data-w=save-order]');
    await page.waitForSelector('#weekSheet',{state:'hidden'});
  };
  const data=await ev(async()=>{
    state.program.forEach((day,i)=>{day.slot=i;day.kind='train';day.since=getTodayISO()});
    saveProgram();
    const day=state.program[0];
    const draft=getOrCreateDraft(day.day);
    draft.exercises[0].note='Пауза';
    Object.assign(draft.exercises[0].sets[0],{weight:'67',reps:'7',done:true});
    await saveDrafts();
    switchTab('program');
    return structuredClone(state.program);
  });
  const original=data[0].exercises;
  await c('.program-toggle');await show();
  assert.ok(await page.isDisabled('[data-w=save-order]'));
  await pick(0);await pick(4);
  assert.deepEqual(await order(),[4,1,2,3,0,5]);
  await page.keyboard.press('Escape');
  assert.deepEqual(await ev(()=>state.program),data);
  await c('[data-action=toggle-edit]');await show();
  await pick(0);await pick(3);
  assert.deepEqual(await order(),[3,1,2,0,4,5]);
  await save();
  const expected=[3,1,2,0,4,5].map(i=>original[i]);
  assert.deepEqual(await ev(()=>state.program[0].exercises),expected);
  assert.deepEqual(await ev(()=>state.program.slice(1)),data.slice(1));
  await page.reload();await page.waitForFunction(()=>window.ironlogReady);
  const saved=await ev(()=>{
    if(releaseDialog.open)releaseDialog.close();
    weekSelect(weekIso(0));
    const draft=getActiveDraft();
    return [state.program[0].exercises,draft.exercises.map(e=>e.name),draft.exercises[3].note,draft.exercises[3].sets[0].weight];
  });
  assert.deepEqual(saved,[expected,expected.map(ex=>ex.name),'Пауза','67']);
  await ev(()=>switchTab('program'));
  await c('.program-toggle');await show();
  const grip=async i=>{
    const r=await page.locator('.order-grip').nth(i).boundingBox();
    return {x:r.x+r.width/2,y:r.y+r.height/2};
  };
  await page.waitForTimeout(380);
  const a=await grip(0),b=await grip(3);
  await page.mouse.move(a.x,a.y);await page.mouse.down();
  await page.mouse.move(b.x,b.y,{steps:10});await page.mouse.up();
  assert.deepEqual(await order(),[1,2,3,0,4,5]);
  await page.waitForTimeout(240);
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:3});
  const send=(type,point)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]});
  await send('touchStart',b);
  for(let i=1;i<=8;i++)await send('touchMove',{x:b.x,y:b.y+(a.y-b.y)*i/8});
  await send('touchEnd');
  assert.deepEqual(await order(),[0,1,2,3,4,5]);
  await send('touchStart',a);await send('touchMove',b);await send('touchCancel');
  assert.deepEqual(await order(),[0,1,2,3,4,5]);
  await page.keyboard.press('Escape');
  const temporary=await ev(async()=>{
    const draft=state.drafts[state.program[0].day];
    draft.oneTime=true;
    draft.exercises.reverse();
    await saveDrafts();return structuredClone(draft);
  });
  await show();await pick(2);await pick(4);await save();
  assert.deepEqual(await ev(()=>state.drafts[state.program[0].day]),temporary);
  await show();
  for(const theme of ['default','winter','white']){
    await page.evaluate(t=>{state.settings.theme=t;applySeason()},theme);
    for(const width of [320,375,430,768,1280]){
      await page.setViewportSize({width,height:640});
      assert.ok(await ev(()=>[...weekSheet.querySelectorAll('.order-row,.order-list,.wk-primary')].every(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth)));
    }
  }
  console.log('OK program order, tap, mouse, touch, cancel, resume, one-time edits and themes');
}).catch(error=>{console.error(error);process.exitCode=1});
