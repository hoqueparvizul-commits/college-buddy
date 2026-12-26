'use strict';
const SYNTHETIC_WORKSPACE_MODULE = 'const payload=readGuestSafely();connectAccount({save:async value=>localStorage.setItem("college-buddy-rebuild:v2",JSON.stringify(value))},container=>model=>{container.textContent="Synthetic authenticated workspace"});accountSwitch({scope:"account",payload,editable:true});accountStatus({scope:"account",mode:"synced",signedIn:true});';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=__dirname;
fs.mkdirSync(path.join(root,'screenshots'),{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{ const url=new URL(req.url,'http://local');const seg=url.pathname.split('/').filter(Boolean);const scope=seg.shift();if(!['before','after'].includes(scope)){res.writeHead(404);res.end();return}const dir=path.join(root,scope),file=path.resolve(dir,seg.join('/')||'index.html');try{if(!file.startsWith(dir+'/')||!mime[path.extname(file)])throw Error();res.writeHead(200,{'Content-Type':mime[path.extname(file)],'Cache-Control':'no-store'});res.end(fs.readFileSync(file))}catch{res.writeHead(404);res.end()}});
(async()=>{
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CB_CHROMIUM?{executablePath:process.env.CB_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
const themeState=theme=>({version:2,profile:{name:'Synthetic demonstration',college:'Demo college',semester:'7',target:75,theme},subjects:[{id:'s1',name:'Political Theory',code:'TEST1',target:75},{id:'s2',name:'Public Administration',code:'TEST2',target:75}],records:[{subjectId:'s1',date:'2026-12-22',status:'present'},{subjectId:'s1',date:'2026-12-23',status:'present'},{subjectId:'s2',date:'2026-12-24',status:'absent'}],corrections:[],slots:[],exams:[],tasks:[],holidays:[],marks:[],gpa:[],history:[],semester:{start:'2026-06-08',end:'2026-12-31',first:'2026-06-08',last:'2026-12-31'},readNotices:[],archives:[]});
const fixture=async(scope,width,theme='light',reduce='no-preference', accountEnabled=false)=>{
 const ctx=await browser.newContext({viewport:{width,height:844},timezoneId:'Asia/Kolkata',serviceWorkers:'block',reducedMotion:reduce,deviceScaleFactor:1});
 await ctx.route('**/*',r=>{const u=r.request().url();if(scope==='after'&&!accountEnabled&&u.includes('/auth/app-account.mjs'))return r.fulfill({contentType:'text/javascript',body:SYNTHETIC_WORKSPACE_MODULE});if(u.includes('/auth/firebase-config.mjs'))return r.fulfill({contentType:'text/javascript',body:'export default {releaseEnabled:'+accountEnabled+'}'});if(!u.startsWith(origin))return r.abort();return r.continue()});
 await ctx.addInitScript(state=>{localStorage.setItem('college-buddy-rebuild:v2',JSON.stringify(state))},themeState(theme));
 const page=await ctx.newPage();let errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/'+scope+'/');await page.locator('#nav .nav-btn').first().waitFor();await page.waitForTimeout(150);
 return {ctx,page,errors};
};

const pick=(page,id)=>page.locator('#nav .nav-btn[data-id="'+id+'"]');
const navState=page=>page.evaluate(()=>({data:localStorage.getItem('college-buddy-rebuild:v2'),active:document.querySelector('#nav .nav-btn.active')?.dataset.id,focus:document.activeElement?.id}));
const sample=page=>page.evaluate(()=>{const n=document.querySelector('#nav'),c=getComputedStyle(n,'::before'),icon=n.querySelector('.nav-btn.active .icon'),p=icon?getComputedStyle(icon):null,r=n.getBoundingClientRect();return {scale:c.scale,transform:c.transform,origin:c.transformOrigin,width:parseFloat(c.width),radius:c.borderRadius,opacity:c.opacity,position:n.getAttribute('data-morph'),x:r.left+parseFloat(c.left)+(c.transform==='none'?0:new DOMMatrix(c.transform).m41),icon:p?.transform||null}});
const motion=async(page,id)=>page.evaluate(async id=>{
 const nav=document.querySelector('#nav');const btn=nav.querySelector('[data-id="'+id+'"]');const t0=performance.now();let a=[];
 btn.click();while(performance.now()-t0<375){await new Promise(requestAnimationFrame);const c=getComputedStyle(nav,'::before'),raw=c.scale.split(' ').map(Number);a.push({ms:performance.now()-t0,x:c.transform==='none'?0:new DOMMatrix(c.transform).m41,sx:Number.isFinite(raw[0])?raw[0]:1,sy:Number.isFinite(raw[1])?raw[1]:1,origin:c.transformOrigin,dir:nav.dataset.morph||null,radius:c.borderRadius,opacity:c.opacity});}
 return a;
},id);
const verifyMorph=(frames,dir)=>{const a=frames.filter(x=>x.dir===dir);assert(a.length>=7,dir+' sampled actual frames');assert(Math.max(...a.map(x=>x.sx))>1.25,dir+' capsule actually stretched');assert(Math.min(...a.map(x=>x.sy))<.88,dir+' capsule actually squashed');assert(Math.min(...a.map(x=>x.sx))<.98,dir+' capsule actually overshoots size');assert(new Set(a.map(x=>x.radius)).size>2,dir+' asymmetric corner shape changed');assert.equal(frames.at(-1).dir,null);assert.equal(frames.at(-1).sx,1);assert.equal(frames.at(-1).sy,1);console.log('PASS actual '+dir+' morph',JSON.stringify({samples:a.length,stretch:Math.max(...a.map(x=>x.sx)),squash:Math.min(...a.map(x=>x.sy)),settled:frames.at(-1).x}));};
try{
for(const theme of ['light','dark']){
 const before=await fixture('before',390,theme),after=await fixture('after',390,theme);const pg=after.page;const initial=await navState(pg);
 await before.page.screenshot({path:path.join(root,'screenshots','before-mobile-'+theme+'.png')});
 await pg.screenshot({path:path.join(root,'screenshots','after-mobile-'+theme+'.png')});
 const forward=await motion(pg,'analytics');verifyMorph(forward,'right');const end=await sample(pg),dest=await pick(pg,'analytics').boundingBox();assert(Math.abs(end.x-dest.x-2)<1.5);assert.equal((await navState(pg)).active,'analytics');
 const backward=await motion(pg,'home');verifyMorph(backward,'left');const end2=await sample(pg),home=await pick(pg,'home').boundingBox();assert(Math.abs(end2.x-home.x-2)<1.5);assert.equal((await navState(pg)).active,'home');
 // Fast alternating actual click sequence; correct target and no stale token after animation.
 await pg.evaluate(async()=>{let nav=document.querySelector('#nav');for(let id of ['calendar','subjects','analytics','home','calendar']){nav.querySelector('[data-id="'+id+'"]').click();await new Promise(r=>setTimeout(r,37));}});await pg.waitForTimeout(330);
 assert.equal((await navState(pg)).active,'calendar');assert.equal((await sample(pg)).position,null);assert.equal((await navState(pg)).data,initial.data);
 await pg.locator('#more').click();await pg.locator('[data-action=settings]').click();await pg.waitForTimeout(320);assert.equal((await sample(pg)).opacity,'0');assert.equal((await sample(pg)).position,null);
 await pick(pg,'home').click();await pg.waitForTimeout(320);
 // Capture real browser frames, each from the same settled starting point.
 for(const [i,dt] of [0,42,80,112,158,200,242,300,365].entries()){
   await pick(pg,'home').click();await pg.waitForTimeout(320);await pg.evaluate(()=>document.querySelector('#nav [data-id=analytics]').click());await pg.waitForTimeout(dt);
   await pg.screenshot({path:path.join(root,'screenshots',theme+'-motion-'+String(i).padStart(2,'0')+'.png'),clip:{x:0,y:746,width:390,height:98},animations:'allow'});
 }
 await pick(pg,'analytics').click();await pg.waitForTimeout(320);await pg.screenshot({path:path.join(root,'screenshots','after-stats-'+theme+'.png')});assert.equal((await navState(pg)).data,initial.data);
 assert.deepEqual(before.errors,[]);assert.deepEqual(after.errors,[]);await before.ctx.close();await after.ctx.close();
}
for(const width of [760,768,1024,1366]){
 const a=await fixture('after',width),b=await fixture('before',width);const p=a.page,old=b.page;
 await pick(p,'analytics').click();await pick(old,'analytics').click();await p.waitForTimeout(330);
 assert.deepEqual(await p.locator('.bottom').boundingBox(),await old.locator('.bottom').boundingBox(),width+' rail changed');
 for(let id of ['home','subjects','calendar','analytics'])assert.deepEqual(await pick(p,id).boundingBox(),await pick(old,id).boundingBox());
 assert.equal(await p.locator('#nav').getAttribute('data-morph'),null);assert.equal(await old.locator('.nav-btn.active').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(232, 242, 255)');assert.equal(await p.locator('.nav-btn.active').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(230, 240, 255)');
 if(width===768){await old.screenshot({path:path.join(root,'screenshots','before-tablet.png')});await p.screenshot({path:path.join(root,'screenshots','after-tablet.png')});}
 assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);await a.ctx.close();await b.ctx.close();console.log('PASS unchanged desktop/tablet rail',width);
}
const reduced=await fixture('after',390,'light','reduce');await pick(reduced.page,'analytics').click();assert.equal((await sample(reduced.page)).position,null);assert.equal(await reduced.page.evaluate(()=>getComputedStyle(document.querySelector('#nav'),'::before').transitionDuration),'0s');assert.equal(await reduced.page.evaluate(()=>getComputedStyle(document.querySelector('#nav'),'::before').animationName),'none');await reduced.ctx.close();
console.log('PASS reduced motion, both live directions, rapid interruption, themes, stable synthetic state');
} finally {await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
