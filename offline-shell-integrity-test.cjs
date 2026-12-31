const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=process.argv[3]||__dirname,old=fs.readFileSync(process.argv[2],'utf8'),fixed=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const version=html.match(/Version (\d+) · Run/);assert(version,'visible release version missing');
const cacheName='college-buddy-rebuild-v'+version[1];assert(fixed.includes("const CACHE='"+cacheName+"';"),'offline cache version must match visible release');
function fixture(src,failures){
 const handlers={},stores=new Map([['college-buddy-rebuild-v54',new Set(['./index.html','./auth/app-account.mjs?v=54'])]]);
 const valid=u=>!failures.has(u);
 const get=n=>{if(!stores.has(n))stores.set(n,new Set());return stores.get(n)};
 const caches={open:async n=>({add:async u=>{if(!valid(u))throw Error('HTTP 503 '+u);get(n).add(u)},addAll:async us=>{if(us.some(u=>!valid(u)))throw Error('Incomplete critical shell');us.forEach(u=>get(n).add(u))}}),keys:async()=>[...stores.keys()],delete:async n=>stores.delete(n)};
 const self={addEventListener:(type,fn)=>handlers[type]=fn,clients:{claim:async()=>{}},location:{origin:'https://example.test'},registration:{scope:'https://example.test/college-buddy/'}};
 vm.runInNewContext(src,{self,caches,URL,fetch:()=>Promise.reject(Error('offline'))});
 const event=type=>new Promise((resolve,reject)=>handlers[type]({waitUntil:p=>Promise.resolve(p).then(resolve,reject)}));
 return {event,stores};
}
(async()=>{
 const broken='./auth/vendor/firebase/firebase-auth.js';
 const v55=fixture(old,new Set([broken]));await v55.event('install');await v55.event('activate');
 assert(!v55.stores.has('college-buddy-rebuild-v54'));assert(!v55.stores.get('college-buddy-rebuild-v55').has(broken),'old worker activated despite missing auth dependency');
 for(const missing of ['./','./index.html','./auth/app-account.mjs?v=57','./auth/firebase-config.mjs',broken,'./auth/vendor/firebase/firebase-firestore.js','./auth/sync-core.mjs?v=18']){
  const v56=fixture(fixed,new Set([missing]));await assert.rejects(v56.event('install'),/Incomplete critical shell/);
  assert(v56.stores.get('college-buddy-rebuild-v54').has('./index.html'),'previous offline shell preserved');
 }
 const optional=fixture(fixed,new Set(['./icon-512.png']));await optional.event('install');await optional.event('activate');assert(optional.stores.get(cacheName).has(broken));assert(!optional.stores.has('college-buddy-rebuild-v54'));
 const complete=fixture(fixed,new Set());await complete.event('install');await complete.event('activate');assert.equal(complete.stores.get(cacheName).size,21);assert(!complete.stores.has('college-buddy-rebuild-v54'));
 assert(html.includes('app-account.mjs?v=57'));assert(fixed.includes('app-account.mjs?v=57'));
 console.log('PASS v55 partial activation reproduced; current release failed critical assets block activation, optional artwork and full install pass.');
})().catch(e=>{console.error(e);process.exit(1)});
