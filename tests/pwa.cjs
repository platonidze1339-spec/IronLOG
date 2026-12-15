const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const previous=process.env.IRONLOG_ROOT;
let next=false;
const server=http.createServer((req,res)=>{
  if(!req.url.startsWith('/IronLOG/'))return res.writeHead(404).end();
  const name=req.url.slice('/IronLOG/'.length)||'index.html';
  const file=path.join(previous&&!next?previous:process.cwd(),name);
  if(!/^[a-z0-9_./-]+$/i.test(name)||name.includes('..')||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return res.writeHead(404).end();
  let body=fs.readFileSync(file);
  if(!previous&&next&&['js/release.js','sw.js'].includes(name))body=String(body).replace('v19-1-esm','v19-1-esm-test2');
  res.setHeader('content-type',({'.js':'text/javascript','.html':'text/html','.css':'text/css'})[path.extname(name)]||'application/octet-stream');
  res.setHeader('cache-control','no-store');res.end(body);
});
server.listen(0,'127.0.0.1',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-proxy-server','--host-resolver-rules=MAP fonts.googleapis.com ~NOTFOUND, MAP fonts.gstatic.com ~NOTFOUND']});
 try{
  const context=await browser.newContext({viewport:{width:375,height:790}});
  const p=await context.newPage();
  p.setDefaultTimeout(9000);
  const errors=[];
  context.on('page',page=>page.on('pageerror',err=>errors.push(err.message)));
  p.on('pageerror',err=>errors.push(err.message));
  const ready=()=> (document.documentElement.dataset.ironlogReady||window.ironlogReady)&&navigator.serviceWorker.controller;
  await p.goto('http://localhost:'+server.address().port+'/IronLOG/');
  await p.waitForFunction(ready);
  await p.evaluate(()=>releaseDialog.close());
  await p.locator('#emptyTemplatesList [data-action=apply-template]').first().click();
  await p.click('[data-action=begin-session]');
  await p.locator('[data-input=weight]').first().fill('77');
  await p.locator('[data-input=weight]').first().blur();
  const oldSource=await p.evaluate(async()=>await (await fetch('./js/release.js')).text());
  const other=await context.newPage();
  await other.goto(p.url());
  await other.waitForFunction(ready);
  next=true;
  await p.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update()});
  await p.waitForFunction(()=>!updateBar.hidden);
  await p.evaluate(()=>{
    updateNow.click();
    if(!document.body.classList.contains('training-now')||updateNow.disabled)throw Error('session');
  });
  await p.click('#sessionBack');
  await p.click('#updateLater');
  await p.evaluate(()=>checkUpdate.click());
  await Promise.all([p.waitForEvent('load'),p.click('#updateNow')]);
  await p.waitForFunction(()=>document.documentElement.dataset.ironlogReady);
  await p.evaluate(()=>{
    for(const key of ['state','HistoryDB','getActiveDraft','switchTab','saveDrafts','IRONLOG_RELEASE','ironlogReady']){
      if(key in window) throw Error('Global leak: '+key);
    }
    if(!faqVersion.textContent.includes('v19.1')) throw Error('wrong version');
  });
  await context.setOffline(true);
  if(await other.evaluate(async()=>await (await fetch('./js/release.js')).text())!==oldSource) throw Error('old client lost its cache');
  await p.reload();
  await p.waitForFunction(()=>document.documentElement.dataset.ironlogReady);
  await p.evaluate(()=>releaseDialog.close());
  await p.click('[data-action=begin-session]');
  if(await p.locator('[data-input=weight]').first().inputValue()!=='77') throw Error('draft lost');
  if(errors.length) throw Error(errors.join('\n'));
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
