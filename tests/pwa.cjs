const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
let next=false;
const server=http.createServer((req,res)=>{
  const name=req.url==='/'?'index.html':req.url.slice(1);
  if(!/^[a-z0-9_./-]+$/i.test(name)||name.includes('..')||!fs.statSync(name,{throwIfNoEntry:false})?.isFile())return res.writeHead(404).end();
  let body=fs.readFileSync(name);
  if(next&&name==='js/release.js')body=String(body).replace(/(build:\s*'[^']+)'/, "$1-test2'");
  if(next&&name==='sw.js')body+='\n// update';
  res.setHeader('content-type',({'.js':'text/javascript','.html':'text/html','.css':'text/css'})[path.extname(name)]||'application/octet-stream');
  res.setHeader('cache-control','no-store');res.end(body);
});
server.listen(0,'127.0.0.1',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-proxy-server','--host-resolver-rules=MAP fonts.googleapis.com ~NOTFOUND, MAP fonts.gstatic.com ~NOTFOUND']});
 try{
  const context=await browser.newContext({viewport:{width:375,height:790}});
  const p=await context.newPage();
  p.setDefaultTimeout(9000);
  p.on('pageerror',console.error);
  await p.goto('http://localhost:'+server.address().port);
  await p.waitForFunction(()=>window.ironlogReady&&navigator.serviceWorker.controller);
  await p.evaluate(async()=>{
    releaseDialog.close();state.program=structuredClone(PROGRAM_TEMPLATES[0].days);
    saveProgram();renderWorkoutScreen();enterSession();getActiveDraft().exercises[0].sets[0].weight='77';await saveDrafts();
  });
  const other=await p.context().newPage();
  await other.goto(p.url());
  await other.waitForFunction(()=>window.ironlogReady&&navigator.serviceWorker.controller);
  next=true;
  await p.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update()});
  await p.waitForFunction(()=>!updateBar.hidden);
  await p.evaluate(()=>{updateNow.click();if(focusedDay===null||updateNow.disabled)throw Error('session');leaveSession()});
  await p.click('#updateLater');
  await p.evaluate(()=>checkUpdate.click());
  await p.click('#updateNow');
  await p.waitForFunction(()=>window.ironlogReady&&IRONLOG_RELEASE.build.endsWith('test2'));
  await p.context().setOffline(true);
  if(!await other.evaluate(async()=>!(await (await fetch('./js/release.js')).text()).includes('test2'))) throw Error('old client lost its cache');
  await p.reload();
  await p.waitForFunction(()=>window.ironlogReady&&getActiveDraft().exercises[0].sets[0].weight==='77');
  await p.evaluate(async()=>{
    const files=['./training.css','./js/screens/moves.js','./ios.css','./zerill-180.png','./assets/flow.svg',
      ...Array.from({length:11},(_,i)=>'./assets/lift-'+i+'.webp')];
    for(const file of files) {
      const response=await fetch(file);
      if(!response.ok || !(await response.blob()).size) throw Error('Offline asset missing '+file);
    }
  });
  await p.context().setOffline(false);
  await p.evaluate(()=>new Promise(resolve=>{
    const db=indexedDB.open('ironlog-history');
    db.onsuccess=()=>{
      const tx=db.result.transaction('meta','readwrite');
      tx.objectStore('meta').delete('revision');tx.oncomplete=()=>resolve(true);
    };
  }));
  await p.reload();
  await p.waitForSelector('#rescue #checkUpdate');
  await p.click('#checkUpdate');
  console.log('OK update, session guard, previous client cache, offline restart, recovery update');
 }finally{await browser.close();server.close()}
});
