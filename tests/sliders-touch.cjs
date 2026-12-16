const assert=require('node:assert/strict');
require('./browser.cjs')(async page=>{
 await page.setViewportSize({width:390,height:900});
 await page.evaluate(()=>{state.history=[sample(0)];switchTab('workout')});
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:3});
 const pos=async(s,frac=.5)=>{const b=await page.locator(s).boundingBox();return {x:b.x+b.width*frac,y:b.y+b.height/2}};
 const send=(type,a)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:a?[a]:[]});
 async function gesture(...pts){
   let a=pts.shift();
   await send('touchStart',a);
   if(!pts.length) await page.waitForTimeout(60);
   for(const b of pts){
     for(let i=1;i<=5;i++)await send('touchMove',{x:a.x+(b.x-a.x)*i/5,y:a.y+(b.y-a.y)*i/5});
     a=b;
   }
   await send('touchEnd');
   await page.waitForTimeout(140);
 }
 const loc=s=>page.locator(s);
 const mobile=name=>pos('.phone-tabs [data-tab="'+name+'"]');
 const tab=()=>page.evaluate(()=>state.activeTab);
 await gesture(await mobile('workout'),await mobile('program'),await mobile('history'),await mobile('progress'));
 assert.equal(await tab(),'progress');
 await gesture(await mobile('workout'));
 assert.equal(await tab(),'workout');
 await gesture(await pos('.day-choice:first-child'),await pos('.day-choice:nth-child(2)'));
 assert.equal(await loc('.day-choice:nth-child(2)').getAttribute('aria-current'),'true');
 await page.waitForTimeout(420);
 await gesture(await pos('#openProfileBtn'));
 await page.waitForFunction(()=>!profileDrawer.inert);
 await page.waitForTimeout(300);
 await gesture(await pos('[data-profile-tab=info]'),await pos('[data-profile-tab=settings]'));
 assert.ok(await loc('#profileTabSettings').isVisible());
 await gesture(await pos('input[value=default]'),await pos('input[value=winter]'),await pos('input[value=white]'));
 assert.equal(await page.evaluate(()=>state.settings.theme),'white');
 const toggle='#restTimerEnabled';
 await gesture(await pos(toggle,.2),await pos(toggle,.8));
 assert.equal(await loc(toggle).isChecked(),true);
 await gesture(await pos(toggle,.8),await pos(toggle,.2));
 assert.equal(await loc(toggle).isChecked(),false);
 await gesture(await pos(toggle,.5));
 assert.equal(await loc(toggle).isChecked(),true);
 const a=await pos('#weightHints');
 await gesture(a,{x:a.x-10,y:a.y-162});
 assert.equal(await loc('#weightHints').isChecked(),false);
 assert.ok(await loc('.profile-body').evaluate(b=>b.scrollTop>0));
 await page.click('#closeProfileBtn');
 await page.waitForTimeout(350);
 await page.evaluate(()=>{state.program=Array.from({length:10},(_,i)=>({...state.program[0],day:i+1,title:'День '+(i+1)}));state.activeDay=1;renderWorkoutScreen()});
 const b=await pos('.day-choice:nth-child(3)');
 await gesture(b,{x:b.x-122,y:b.y-2});
 assert.ok(await loc('.day-strip').evaluate(b=>b.scrollLeft>0));
 assert.equal(await loc('.day-choice:first-child').getAttribute('aria-current'),'true');
 console.log('OK native touch: rapid reversals, next taps, day slider, profile, themes, toggles, horizontal + vertical scroll');
}).catch(error=>{console.error(error);process.exitCode=1});
