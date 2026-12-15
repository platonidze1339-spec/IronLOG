const assert=require('node:assert/strict'),fs=require('node:fs/promises');
require('./browser.cjs')(async p=>{
  await p.evaluate(()=>{
    const w=sample(1);
    w.date='2026-03-01';
    w.exercises=w.exercises.slice(0,1); // Старая запись без галочек во всей тренировке.
    w.exercises[0].exId='csv-custom';
    w.exercises[0].name='=Жим, "тест"';
    w.exercises[0].sets=[{weight:10,isWarmup:true},{weight:'62,5',reps:8,rir:''}];
    state.history=[w,sample(3)];
    state.weightLog=[{date:w.date,weight:75.4}];
    switchTab('program');
  });
  const download=async()=>{
    const wait=p.waitForEvent('download');
    await p.click('#csvSave');
    return fs.readFile(await (await wait).path(),'utf8');
  };
  await p.click('#tab-program .export-csv');
  await p.fill('#csvFrom','2026-03-02');
  await p.fill('#csvTo','2026-03-01');
  assert(await p.isDisabled('#csvSave'));
  await p.fill('#csvFrom','2026-03-01');
  await p.selectOption('#csvMove',{label:'=Жим, "тест"'});
  await p.uncheck('#csvWarm');
  assert(await p.evaluate(()=>csvDialog.scrollWidth<=csvDialog.clientWidth));
  const csv=await download();
  assert(csv.startsWith('\ufeff"date"'));
  assert.equal(csv.trim().split('\r\n').length,2);
  assert(csv.includes(`"'=Жим, ""тест"""`));
  assert(csv.includes('"62.5","8","","0"'));
  await p.evaluate(()=>openProfileDrawer('settings'));
  await p.click('#profileDrawer .export-csv');
  await p.selectOption('#csvSource','weight');
  await p.selectOption('#csvFormat',';');
  assert.equal(await download(),'\ufeff"date";"weight"\r\n"2026-03-01";"75,4"\r\n');
  console.log('OK CSV filters, quotes, decimals, mobile and body weight');
});
