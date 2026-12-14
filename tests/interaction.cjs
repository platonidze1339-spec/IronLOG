const assert=require('node:assert/strict');
const browserTest=require('./browser.cjs');
browserTest(async page=>{
  const result=await page.evaluate(()=>{
    enterSession();
    const calc=calcExerciseStats;
    let calls=0;
    calcExerciseStats=(...args)=>{calls++;return calc(...args)};
    const changes=[];
    function check(fn){
      calls=0;
      fn();
      changes.push([calls,statTonnage.textContent,statSetsDone.textContent]);
    }
    function input(i,key,value){
      const el=exerciseList.querySelector('[data-ex-idx="'+i+'"][data-set-idx="0"][data-input="'+key+'"]');
      el.value=value;
      el.dispatchEvent(new Event('input',{bubbles:true}));
    }
    input(0,'weight','60');input(0,'reps','8');
    check(()=>toggleSetDone(0,0));
    input(1,'weight','30');input(1,'reps','5');
    check(()=>toggleSetDone(1,0));
    check(()=>input(0,'weight','65'));
    check(()=>input(1,'reps','6'));
    check(()=>input(0,'reps',''));
    updateWorkoutSummary();
    return [changes,statTonnage.textContent];
  });
  assert.deepEqual(result,[[[1,'480','1'],[1,'630','2'],[1,'670','2'],[1,'700','2'],[1,'180','1']],'180']);
  assert.deepEqual(await page.evaluate(()=>{
    const values=[];
    openDayModal();dayModalTitle.value='A';openDayModal();values.push(dayModalTitle.value);closeDayModal();
    openExerciseModal(state.activeDay);exModalName.value='B';openExerciseModal(state.activeDay);values.push(exModalName.value);closeExerciseModal();
    openSwapModal(0);swapModalName.value='C';openSwapModal(1);values.push(swapModalName.value,swapExerciseIdx);closeSwapModal();
    showConfirmModal('1','',()=>values.push(1));showConfirmModal('2','',()=>values.push(2));confirmModalOk.click();
    return values;
  }),['A','B','C',0,1]);
  console.log('OK single exercise updates and repeated dialogs');
}).catch(e=>{console.error(e);process.exitCode=1});
