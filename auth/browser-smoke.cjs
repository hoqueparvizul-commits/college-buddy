'use strict';
// Synthetic browser tests only: official SDK module is intercepted in this test context.
// No external network, real credentials, real user data or hosted settings are used.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(process.env.CB_ROOT||path.join(__dirname,'..'));
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.css':'text/css'};
const server=http.createServer((req,res)=>{const file=path.resolve(root,new URL(req.url,'http://test').pathname.slice(1)||'index.html');if(!file.startsWith(root+'/')||!types[path.extname(file)]){res.writeHead(404);return res.end()};try{res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-store'});res.end(fs.readFileSync(file))}catch{res.writeHead(404);res.end()}});
const MOCK=`
const ids=['10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002'];
let session=null,listener=null,watcher=null,rows=new Map(),next=0;
const copy=x=>JSON.parse(JSON.stringify(x));
window.__authTest={calls:[],rows,online:true,nextAccount(){next=1},signInAgain(){session={user:{id:ids[0]}};listener('SIGNED_IN',session)}};
export function createClient(url,key,options){
 const t=window.__authTest;t.calls.push({url,key,options});
 return {auth:{
 getSession:async()=>({data:{session},error:null}),
 onAuthStateChange:cb=>{listener=cb;return {data:{subscription:{unsubscribe(){}}}}},
 getUser:async()=>({data:{user:session?.user},error:t.online?null:{message:'offline'}}),
 signInWithOAuth:async opts=>{t.calls.push(opts);session={user:{id:ids[next]}};listener('SIGNED_IN',session);return {error:null}},
 signOut:async()=>{session=null;listener('SIGNED_OUT',null);return {error:null}}
 },from(){let where={},op='read',payload;const q={select(){return q},eq(k,v){where[k]=v;return q},insert(p){payload=p;op='insert';return q},update(p){payload=p;op='update';return q},
 maybeSingle:async()=>{if(!t.online)return {error:{message:'offline'}};const id=where.user_id||payload.user_id;if(id!==session?.user.id)return {error:{code:'42501'}};let row=rows.get(id);if(op==='insert'){if(row)return {error:{code:'23505'}};row=payload;rows.set(id,copy(row))}if(op==='update'){if(!row||row.revision!==where.revision)return {data:null};row={...row,...payload};rows.set(id,copy(row))};return {data:row?copy(row):null,error:null}}};return q},channel(){return {on(e,o,cb){watcher=cb;return this},subscribe(){return this}}},removeChannel(){watcher=null}};
}`;
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CB_CHROMIUM?{executablePath:process.env.CB_CHROMIUM,args:['--no-sandbox']}:{})});
try{
for(const width of [390,1024]){
 let context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',acceptDownloads:true});let page=await context.newPage(),errs=[],github=false,probe=0,vendor=0,enabled=false;
 page.on('pageerror',e=>errs.push(e.message));page.on('dialog',d=>d.accept());
 await page.route('**/*',async route=>{const url=route.request().url();if(url.endsWith('/auth/config.mjs')&&!enabled)return route.fulfill({contentType:'text/javascript',body:'export default {releaseEnabled:false}'});if(url.endsWith('/auth/config.mjs')&&enabled)return route.fulfill({contentType:'text/javascript',body:"export default {releaseEnabled:true,url:'https://stmcdphbjmniwytxelyd.supabase.co',publishableKey:'sb_publishable_synthetic_test_only'}"});
 if(url.includes('/auth/v1/settings')){probe++;return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'apikey,accept','Access-Control-Allow-Methods':'GET, OPTIONS','Content-Type':'application/json'},body:JSON.stringify({external:{github}})})}
 if(url.endsWith('/auth/vendor/supabase-2.121.0.mjs')){vendor++;return route.fulfill({contentType:'text/javascript',body:MOCK})}if(!url.startsWith(origin))return route.abort();return route.continue()});
 await page.addInitScript(()=>{if(localStorage.getItem('college-buddy-rebuild:v2'))return;const records=Array.from({length:744},(_,i)=>({subjectId:'synthetic',date:new Date(Date.UTC(2023,0,1+i)).toISOString().slice(0,10),status:i%3?'present':'absent'}));localStorage.setItem('college-buddy-rebuild:v2',JSON.stringify({version:2,profile:{name:'Synthetic Guest',college:'Test College',semester:'7',target:75,theme:'light',roll:'guest-only'},subjects:[{id:'synthetic',name:'Synthetic paper',code:'T',target:75}],records,exams:[],tasks:[],slots:[],holidays:[],marks:[],gpa:[],history:[],semester:{start:'',end:'',first:'',last:''},readNotices:[],corrections:[],archives:[]}))});
 async function settings(){await page.locator('[data-action=menu]').click();await page.locator('[data-action=settings]').click()}
 await page.goto(origin);await settings();await page.getByText('Account backup is not configured.',{exact:true}).waitFor();assert.equal(probe,0);assert.equal(vendor,0);assert.equal(await page.getByRole('button',{name:'Continue with GitHub'}).count(),0);
 enabled=true;await page.reload();await page.getByRole('button',{name:'Home',exact:true}).waitFor();await settings();await page.getByText('GitHub sign-in is not enabled. Guest records remain local.',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Continue with GitHub'}).count(),0);
 github=true;await page.getByRole('button',{name:'Recheck sign-in availability'}).click();
 await page.getByRole('button',{name:'Continue with GitHub'}).click();await page.getByRole('button',{name:'Back up my existing attendance'}).waitFor();
 assert.equal(await page.evaluate(()=>window.__authTest.rows.size),0,'No automatic guest upload');
 assert.equal(await page.evaluate(()=>window.__authTest.calls.at(-1).provider),'github');
 assert.equal(await page.evaluate(()=>window.__authTest.calls.at(-1).options.redirectTo),'https://hoqueparvizul-commits.github.io/college-buddy/');
 const original=await page.evaluate(()=>localStorage.getItem('college-buddy-rebuild:v2'));
 await page.getByRole('button',{name:'Back up my existing attendance'}).click();
 await page.getByRole('button',{name:'Home',exact:true}).waitFor();
 await settings();await page.getByText('Cloud backup verified.',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>[...window.__authTest.rows.values()][0].payload.records.length),744);
 assert.equal(await page.evaluate(()=>[...window.__authTest.rows.values()][0].payload.profile.roll),undefined);
 assert.equal(await page.evaluate(()=>localStorage.getItem('college-buddy-rebuild:v2')),original);
 await page.getByRole('button',{name:'Sign out',exact:true}).click();await page.getByRole('button',{name:'Home',exact:true}).waitFor();
 await settings();await page.evaluate(()=>window.__authTest.nextAccount());await page.getByRole('button',{name:'Continue with GitHub'}).click();
 await page.getByRole('button',{name:'Start empty account'}).click();await page.getByRole('button',{name:'Home',exact:true}).waitFor();await settings();await page.getByText('Cloud backup verified.',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>[...window.__authTest.rows.values()][1].payload.records.length),0);
 assert.equal(await page.evaluate(()=>localStorage.getItem('college-buddy-rebuild:v2')),original);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(errs,[]);
 await context.close();console.log('PASS synthetic account gate, opt-in 744 records, GitHub redirect, two-account isolation, viewport '+width);
}
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
