const assert=require('node:assert/strict');
const browserTest=require('./browser.cjs');
browserTest(async page=>{
  await page.evaluate(()=>enterSession());
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:740});
    for(const id of ['dayModal','exerciseModal','swapModal','confirmModal']){
      const valid=await page.evaluate(id=>{
        const trigger=document.querySelector('[data-action="add-set"]');
        trigger.focus();
        window.trigger=trigger;
        window.confirmed=false;
        if(id==='dayModal') openDayModal();
        if(id==='exerciseModal') openExerciseModal(state.activeDay);
        if(id==='swapModal') openSwapModal(0);
        if(id==='confirmModal') showConfirmModal('Тест','Отмена',()=>window.confirmed=true);
        const box=document.getElementById(id);
        const r=box.getBoundingClientRect();
        return box.matches(':modal')&&box.contains(document.activeElement)&&r.width>0&&r.left>=0&&r.right<=innerWidth;
      },id);
      assert.ok(valid,id);
      if(id==='swapModal'){
        await page.evaluate(()=>showConfirmModal('Тест','Отмена',()=>window.confirmed=true));
        await page.keyboard.press('Escape');
        await page.waitForSelector('#confirmModal',{state:'hidden'});
        assert.ok(await page.evaluate(()=>swapModal.open&&swapModal.contains(document.activeElement)));
      }
      await page.keyboard.press('Escape');
      await page.waitForSelector('#'+id,{state:'hidden'});
      assert.ok(await page.evaluate(()=>document.activeElement===window.trigger&&!window.confirmed&&swapExerciseIdx==null),id);
    }
  }
  await page.evaluate(()=>showConfirmModal('Тест','Подтверждение',()=>window.confirmed=true));
  await page.click('#confirmModalOk');
  assert.ok(await page.evaluate(()=>window.confirmed&&!confirmModal.open));
  console.log('OK dialogs');
}).catch(e=>{console.error(e);process.exitCode=1});
