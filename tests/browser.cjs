const { chromium } = require('playwright');
const path = require('node:path');
const assert = require('node:assert/strict');

async function browserTest(test,seed,beforeReady) {
  const options = {};
  if (process.env.CHROMIUM_PATH) options.executablePath=process.env.CHROMIUM_PATH;
  const browser=await chromium.launch(options);
  try {
    const context=await browser.newContext({viewport:{width:375,height:790},serviceWorkers:'block'});
    const url='http://localhost:8144/';
    const root=path.resolve(process.env.IRONLOG_ROOT || path.join(__dirname,'..'));
    await context.route('**/*',route=>{
      const target=route.request().url();
      if (!target.startsWith(url)) return route.abort();
      return require('./serve.cjs')(route,root,target.slice(url.length)||'index.html');
    });
    const errors=[];
    if(seed) await context.addInitScript(seed);
    context.on('page',page=>page.on('pageerror',err=>errors.push(err.message)));
    const open=async()=>{
      const page=await context.newPage();
      page.setDefaultTimeout(5000);
      await page.goto(url);
      if(beforeReady) await beforeReady(page);
      await page.waitForFunction(()=>document.documentElement.dataset.ironlogReady || window.ironlogReady || !document.querySelector('script[type=module]') && typeof HistoryDB==='undefined');
      await page.evaluate(()=>{if(releaseDialog.open) releaseDialog.close()});
      return page;
    };
    const page=await open();
    await page.evaluate(()=>{
      state.program=structuredClone(PROGRAM_TEMPLATES[0].days);
      renderWorkoutScreen();
      saveProgram();
      window.sample=i=>{
        const date=new Date();
        date.setDate(date.getDate()-2*i-1);
        const exercises=structuredClone(getActiveDraft().exercises);
        exercises.forEach((ex,j)=>ex.sets.forEach((s,k)=>Object.assign(s,
          {weight:String(50-5*j),reps:String(10-k),rir:'2',done:true})));
        return {id:'w'+i,date:formatISODate(date),day:1,dayTitle:'Верх тела',
          createdAt:date.getTime(),durationSec:3300,exercises,totalTonnage:workoutTotals({exercises}).tonnage,totalSets:20};
      };
    });
    await test(page,open);
    assert.deepEqual(errors,[]);
  } finally {await browser.close()}
}
module.exports=browserTest;
