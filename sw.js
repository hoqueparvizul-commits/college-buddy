const CACHE='college-buddy-rebuild-v17';
const SHELL=['./','./index.html','./manifest.webmanifest','./icon.svg','./icon.svg?v=7','./icon-192.png','./icon-512.png','./auth/app-account.mjs','./auth/account-settings.mjs','./auth/account-bridge.mjs','./auth/sync-core.mjs','./auth/config.mjs'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('college-buddy-rebuild-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);
 if(e.request.method!=='GET'||url.origin!==self.location.origin||!e.request.url.startsWith(self.registration.scope))return;
 // OAuth callbacks and query-bearing navigation must never enter the shared shell cache.
 if(e.request.mode==='navigate'){
  if(url.search)return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok)caches.open(CACHE).then(c=>c.put('./index.html',r.clone()));return r}).catch(()=>caches.match('./index.html')));
 }else if(url.pathname.endsWith('/auth/config.mjs'))e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>caches.match(e.request)));
 else e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
});
