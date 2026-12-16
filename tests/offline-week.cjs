// Проверка install/fetch на локальных ресурсах без HTTP-сервера.
// Проверку регистрации и смены настоящего Service Worker выполняет pwa.cjs.
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..');
const scope='https://zerill.test/';
const url=x=>new URL(x.url??x,scope);
const read=file=>fs.readFileSync(path.join(root,file));
const cachesByName=new Map(),events={},misses=[];
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.json':'application/json'};
const self={
  location:new URL(scope),registration:{scope},clients:{matchAll:async()=>[],claim:async()=>{}},
  addEventListener:(name,fn)=>events[name]=fn
};
const caches={
  keys:async()=>[...cachesByName.keys()],
  async open(name){
    if(cachesByName.has(name))return cachesByName.get(name);
    const entries=new Map();
    const cache={
      async addAll(requests){
        for(const req of requests){
          const asset=url(req).pathname.slice(1)||'index.html';
          const body=read(asset);
          assert.ok(body.length>0,asset);
          entries.set(req.url,new Response(body,{headers:{'content-type':types[path.extname(asset)]}}));
        }
      },
      keys:async()=>[...entries.keys()].map(x=>new Request(x)),
      match:async key=>entries.get(url(key).href)?.clone()
    };
    cachesByName.set(name,cache);
    return cache;
  }
};
const context=vm.createContext({
  self,caches,URL,Response,
  Request:class extends Request{constructor(input,init){super(url(input),init)}},
  fetch:async req=>{misses.push(req.url);throw Error('offline')},
  importScripts:src=>vm.runInContext(read(src).toString(),context)
});
vm.runInContext(read('sw.js').toString(),context);
const dispatch=name=>new Promise(resolve=>events[name]({waitUntil:resolve}));
(async()=>{
  await dispatch('install');await dispatch('activate');
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page=await browser.newPage({serviceWorkers:'block'});
    page.setDefaultTimeout(4500);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',async r=>{
      const req=r.request();
      if(!req.url().startsWith(scope))return r.abort();
      const response=await new Promise(resolve=>events.fetch({
        request:{url:req.url(),method:req.method(),mode:req.isNavigationRequest()?'navigate':'same-origin'},
        clientId:'offline-test',respondWith:resolve,waitUntil:()=>{}
      }));
      await r.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
    });
    await page.goto(scope);
    await page.waitForFunction(()=>window.ironlogReady);
    await page.click('[data-empty-tab=templates]');
    await page.click('#catalogHero [data-action=apply-template]');
    for(const slot of [0,2,4,6])await page.click('#weekSheet [data-slot="'+slot+'"]');
    await page.click('#weekSheet [data-w=apply]');
    await page.waitForSelector('#daySelector .wk-grid');
    await page.reload();
    await page.waitForFunction(()=>window.ironlogReady);
    assert.deepEqual(await page.evaluate(()=>state.program.map(d=>d.slot)),[0,2,4,6]);
    assert.deepEqual(errors,[]);
    assert.deepEqual(misses,[]);
    console.log('OK offline install and fetch simulation, schedule saved and reopened from cache');
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
