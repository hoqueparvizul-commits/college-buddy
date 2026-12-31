const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{chromium}=require('playwright');
const root=__dirname;let failure='';
const version=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/Version (\d+) · Run/);assert(version,'visible release version missing');
const cacheName='college-buddy-rebuild-v'+version[1];
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');if(u.pathname==='/probe'){res.setHeader('content-type','text/html');return res.end('<!doctype html><title>Offline cache test</title>')}
 if(u.pathname===failure){res.statusCode=503;return res.end('Synthetic unavailable asset')}
 const f=path.join(root,u.pathname==='/'?'index.html':u.pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.statusCode=404;return res.end('Missing')}
 res.setHeader('content-type',/\.m?js$/.test(f)?'text/javascript':f.endsWith('.html')?'text/html':f.endsWith('.png')?'image/png':f.endsWith('.svg')?'image/svg+xml':'application/json');res.setHeader('cache-control','no-store');fs.createReadStream(f).pipe(res)
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({headless:true});
 try{
  for(const [fail,expected] of [['/auth/vendor/firebase/firebase-auth.js','redundant'],['/icon-512.png','activated'],['','activated']]){
   failure=fail;const ctx=await browser.newContext();const page=await ctx.newPage();await page.goto(origin+'/probe');
   const outcome=await page.evaluate(async cacheName=>{
    const r=await navigator.serviceWorker.register('/sw.js');
    const w=r.installing||r.waiting||r.active;if(!w)throw Error('Missing worker');
    if(!['activated','redundant'].includes(w.state))await new Promise((resolve,reject)=>{
     const timeout=setTimeout(()=>reject(Error('Worker did not settle: '+w.state)),20000);
     w.addEventListener('statechange',()=>{if(['activated','redundant'].includes(w.state)){clearTimeout(timeout);resolve()}});
    });
    const cache=await caches.open(cacheName),keys=(await cache.keys()).map(x=>new URL(x.url).pathname);
    return {state:w.state,keys};
   },cacheName);
   assert.equal(outcome.state,expected,fail);
   if(expected==='activated'){assert(outcome.keys.includes('/auth/vendor/firebase/firebase-auth.js'));assert(outcome.keys.includes('/index.html'));if(fail)assert(!outcome.keys.includes(fail));}
   await ctx.close();
  }
  console.log('PASS real Chromium service worker refuses incomplete critical install and allows optional artwork failure.');
 }finally{await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);server.close();process.exit(1)});
