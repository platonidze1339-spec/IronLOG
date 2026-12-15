const assert=require('node:assert/strict');
const browserTest=require('./browser.cjs');
browserTest(async page=>{
  await page.evaluate(()=>{
    localStorage.setItem(STORAGE_KEYS.SETTINGS,JSON.stringify({theme:'white'}));
  });
  await page.addInitScript(()=>{
    const open=IDBFactory.prototype.open;
    IDBFactory.prototype.open=function(...args){
      window.earlyTheme=[document.documentElement.dataset.theme,document.documentElement.classList.contains('dark'),document.querySelector('meta[name=theme-color]').content];
      return open.apply(this,args);
    };
  });
  await page.clock.setFixedTime(new Date('2026-03-31T12:00:00Z'));
  await page.reload();await page.waitForFunction(()=>document.documentElement.dataset.ironlogReady);
  assert.deepEqual(await page.evaluate(()=>window.earlyTheme),['white',false,'#f8f9f8']);
  await page.evaluate(()=>{calendarDate=getTodayISO();switchTab('history')});
  await page.clock.setFixedTime(new Date('2026-04-01T12:00:00Z'));
  assert.ok(await page.evaluate(()=>{
    window.dispatchEvent(new Event('pageshow'));
    return calendarDate===getTodayISO()&&weightLogDate.value===getTodayISO()&&
      document.querySelector('#monthPanel [aria-current=date]').dataset.iso===getTodayISO();
  }));
  console.log('OK early theme and date rollover');
}).catch(e=>{console.error(e);process.exitCode=1});
