const CACHE='college-buddy-rebuild-v59';
const SHELL=['./','./index.html','./manifest.webmanifest','./icon.svg','./icon.svg?v=7','./icon-192.png','./icon-512.png','./auth/app-account.mjs?v=57','./auth/firebase-config.mjs','./auth/firebase-adapter.mjs?v=54','./auth/firebase-bridge.mjs?v=54','./auth/google-account-settings.mjs?v=47','./auth/legacy-recovery.mjs?v=37','./auth/legacy-config.mjs','./auth/legacy-recovery-config.mjs','./auth/account-bridge.mjs?v=37','./auth/sync-core.mjs?v=18','./auth/vendor/firebase/firebase-app.js','./auth/vendor/firebase/firebase-auth.js','./auth/vendor/firebase/chunk-ONFKVUWF.js','./auth/vendor/firebase/firebase-firestore.js'];
// A partial icon download may not block an update, but an incomplete app cannot replace a working offline shell.
const OPTIONAL=new Set(['./icon.svg','./icon.svg?v=7','./icon-192.png','./icon-512.png']);
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(async c=>{
 await c.addAll(SHELL.filter(u=>!OPTIONAL.has(u)));
 await Promise.allSettled(SHELL.filter(u=>OPTIONAL.has(u)).map(u=>c.add(u)));
})));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('college-buddy-rebuild-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);
 if(e.request.method!=='GET'||url.origin!==self.location.origin||!e.request.url.startsWith(self.registration.scope))return;
 // OAuth callbacks and query-bearing navigation must never enter the shared shell cache.
 if(e.request.mode==='navigate'){
  if(url.search)return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok)caches.open(CACHE).then(c=>c.put('./index.html',r.clone()));return r}).catch(()=>caches.match('./index.html')));
 }else if(url.pathname.endsWith('/auth/firebase-config.mjs')||url.pathname.endsWith('/auth/legacy-config.mjs')||url.pathname.endsWith('/auth/legacy-recovery-config.mjs'))e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>caches.match(e.request)));
 else if(url.pathname.includes('/auth/vendor/firebase/')&&url.pathname.endsWith('.js'))e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(response=>{if(response.ok)caches.open(CACHE).then(c=>c.put(e.request,response.clone()));return response})));
 else e.respondWith(caches.match(e.request).then(r=>{const net=fetch(e.request).then(response=>{if(response.ok)caches.open(CACHE).then(c=>c.put(e.request,response.clone()));return response}).catch(()=>r);return r||net}));
});
