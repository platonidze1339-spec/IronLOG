const assert=require('node:assert/strict');
require('./browser.cjs')(async page=>{
 await page.clock.setFixedTime(new Date('2026-12-15T12:00:00Z'));
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.evaluate(()=>{state.program=[];renderWorkoutScreen()});
 const snap=async key=>{
   if(process.env.IL_SCREENSHOTS)await page.screenshot({path:'/tmp/'+key+'.png'});
 };
 await page.click('[data-empty-tab=templates]');
 await snap('plans');
 await page.click('#libraryFilter [data-kind=women]');
 await snap('women');
 await page.evaluate(()=>{calendarDate=getTodayISO();switchTab('history')});
 for(const [i,reason] of ['rest','skip','ill'].entries()){
   const date='2026-12-0'+(i+5);
   await page.click('[data-iso="'+date+'"]');
   await page.click('[data-reason='+reason+']');
   assert.equal(await page.getAttribute('[data-iso="'+date+'"]','data-rest'),reason);
 }
 await page.click('[data-move=today]');
 await page.reload();await page.waitForFunction(()=>window.ironlogReady);
 await page.evaluate(()=>{if(releaseDialog.open) releaseDialog.close();switchTab('history')});
 for(const theme of ['default','white','winter']){
   const colors=await page.evaluate(t=>{
     state.settings.theme=t;applySeason();
     return ['05','06','07','08','22'].map(day=>getComputedStyle(document.querySelector('[data-iso="2026-12-'+day+'"]')).backgroundColor)
   },theme);
   assert.equal(new Set(colors).size,5,theme+' '+colors.join(' '));
   await snap('cal'+theme);
 }
 await page.click('[data-iso="2026-12-05"]');await page.click('[data-reason=rest]');
 assert.equal(await page.getAttribute('[data-iso="2026-12-05"]','data-rest'),'0');
 await page.click('[data-move="-1"]');await page.waitForSelector('[data-iso="2026-11-01"]');
 await page.click('[data-move="1"]');await page.waitForSelector('[data-iso="2026-12-01"]');
 console.log('OK calendar colors, persistence, toggle, month navigation');
}).catch(e=>{console.error(e);process.exitCode=1});
