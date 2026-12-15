// Сохраняем классический worker для обновления ранее установленных версий.
const BUILD = 'v19-1-esm';
const CACHE_NAME = 'ironlog-pwa-' + BUILD;

// После любого изменения файлов обновляйте BUILD здесь и build в js/release.js
const LOCAL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './frost.svg',
  './aurora.svg',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './tailwind.css',
  './vendor/chart.umd.js',
  './js/charts.js',
  './js/release.js',
  './js/templates.js',
  './js/state.js',
  './js/workout-model.js',
  './js/pwa.js',
  './js/utils.js',
  './js/write-queue.js',
  './js/history-db.js',
  './js/history-data.js',
  './js/storage.js',
  './js/local-store.js',
  './js/store-events.js',
  './js/backup.js',
  './js/screens/templates-catalog.js',
  './js/screens/profile.js',
  './js/screens/builder.js',
  './js/screens/modals.js',
  './js/timers.js',
  './js/navigation.js',
  './js/standards.js',
  './js/screens/labs.js',
  './js/screens/recovery.js',
  './js/screens/workout.js',
  './js/screens/history-list.js',
  './js/screens/history.js',
  './js/screens/progress.js',
  './js/screens/volume.js',
  './js/screens/program.js',
  './js/screens/faq.js',
  './js/sync.js',
  './js/app.js'
];

const CDN_ASSETS = [
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // cache: 'reload' берёт свежие файлы, минуя HTTP-кэш браузера
      await cache.addAll(LOCAL_ASSETS.map((url) => new Request(url, { cache: 'reload' })));
      await Promise.allSettled(
        CDN_ASSETS.map(async (url) => {
          try {
            const res = await fetch(url, { mode: 'cors' });
            if (res && (res.status === 200 || res.type === 'opaque')) {
              await cache.put(url, res);
            }
          } catch (_) {
            try {
              const res = await fetch(url, { mode: 'no-cors' });
              if (res) await cache.put(url, res);
            } catch (__) {}
          }
        })
      );
    })
  );
});
self.addEventListener('message',event=>{
  if(event.data?.type==='IRONLOG_ACTIVATE') event.waitUntil(self.skipWaiting());
  if(event.data?.type==='IRONLOG_BUILD') event.ports[0]?.postMessage(BUILD);
});

// Закрепляем старые ресурсы за открытыми страницами до их перезагрузки.
// Список хранится в Cache Storage и переживает остановку worker.
const scope=self.registration.scope;
const bindingsName='ironlog-clients-'+scope;
const bindingKey=id=>new URL('__ironlog_tab__/'+encodeURIComponent(id),scope).href;
let bindings;
async function clientVersions(){
  if(!bindings) bindings=(async()=>{
    const store=await caches.open(bindingsName);
    const entries=await Promise.all((await store.keys()).map(async key=>[key.url,await (await store.match(key)).text()]));
    return new Map(entries);
  })();
  return bindings;
}
async function retainClients(){
  const pages=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const live=new Set(pages.filter(p=>p.url.startsWith(scope)).map(p=>bindingKey(p.id)));
  const old=[];
  for(const name of await caches.keys()){
    if(name!==CACHE_NAME && name.startsWith('ironlog-pwa-') && await caches.match(scope,{cacheName:name})) old.push(name);
  }
  const store=await caches.open(bindingsName);
  const versions=await clientVersions();
  for(const key of versions.keys()) if(!live.has(key)){
    versions.delete(key);
    await store.delete(key);
  }
  for(const key of live) if(old.length && !old.includes(versions.get(key))){
    const name=old[old.length-1];
    await store.put(key,new Response(name));
    versions.set(key,name);
  }
  const used=new Set(versions.values());
  for(const name of old) if(!used.has(name)) await caches.delete(name);
}
self.addEventListener('activate',event=>{
  event.waitUntil(retainClients().catch(()=>{}).then(()=>self.clients.claim()));
});

function navigationResponse(response,req){
  if(req.mode!=='navigate'||!response.redirected) return response;
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers:response.headers});
}
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith('http')) return;
  event.respondWith((async()=>{
    let version=CACHE_NAME;
    if(req.mode!=='navigate'&&event.clientId){
      const versions=await clientVersions().catch(()=>null);
      version=versions?.get(bindingKey(event.clientId))||CACHE_NAME;
    }
    const cache=await caches.open(version).catch(()=>null);
    const hit=await cache?.match(req).catch(()=>null);
    if(hit && new URL(req.url).origin===self.location.origin) return navigationResponse(hit,req);
    const network=(async()=>{
      const res=await fetch(req);
      if(cache&&!res.redirected&&(res.status===200||res.type==='opaque')){
        try{await cache.put(req,res.clone());}catch{ /* Сетевой ответ доступен даже при исчерпанной квоте. */ }
      }
      return navigationResponse(res,req);
    })().catch(()=>null);
    if(hit){
      event.waitUntil(network);
      return hit;
    }
    const response=await network;
    if(response) return response;
    if(req.mode==='navigate'&&cache){
      const fallback=await cache.match('./index.html');
      if(fallback) return navigationResponse(fallback,req);
    }
    return new Response('Offline',{status:503,statusText:'Offline'});
  })());
});
