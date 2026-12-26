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
const MOCK=`
export const MAX_BYTES=900000;
export const FIREBASE_UID=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
export const configured=c=>c.releaseEnabled===true;
let current=null,listener=null,rows=new Map(),next='syntheticA',calls=[];
const copy=x=>JSON.parse(JSON.stringify(x));
window.__fbTest={rows,calls,next(){next='syntheticB'}};
export async function bootFirebase(){
 calls.push('boot');
 const check=id=>{if(id!==current?.uid)throw Error('unauthorized')};
 return {ready:async()=>{},current:()=>current,subscribe:cb=>{listener=cb;return()=>{listener=null}},
 signIn:async()=>{calls.push('Google popup');current={uid:next};listener(current)},signOut:async()=>{current=null;listener(null)},
 verify:async user=>{check(user.uid);return user.uid},
 backend:async uid=>({read:async id=>{check(id);return rows.has(id)?copy(rows.get(id)):null},
 create:async(id,payload)=>{check(id);if(rows.has(id))return null;const r={user_id:id,revision:1,payload:copy(payload)};rows.set(id,r);return copy(r)},
 cas:async(id,rev,payload)=>{check(id);if(rows.get(id)?.revision!==rev)return null;const r={user_id:id,revision:rev+1,payload:copy(payload)};rows.set(id,r);return copy(r)},watch:()=>()=>{} })};
}
`;
const themeState=theme=>({version:2,profile:{name:'Synthetic demonstration',college:'Demo college',semester:'7',target:75,theme},subjects:[{id:'s1',name:'Political Theory',code:'TEST1',target:75},{id:'s2',name:'Public Administration',code:'TEST2',target:75}],records:[{subjectId:'s1',date:'2026-12-22',status:'present'},{subjectId:'s1',date:'2026-12-23',status:'present'},{subjectId:'s2',date:'2026-12-24',status:'absent'}],corrections:[],slots:[],exams:[],tasks:[],holidays:[],marks:[],gpa:[],history:[],semester:{start:'2026-06-08',end:'2026-12-31',first:'2026-06-08',last:'2026-12-31'},readNotices:[],archives:[]});
const fixture=async(scope,width,theme='light',reduce='no-preference', accountEnabled=false,seed=null)=>{
 const ctx=await browser.newContext({viewport:{width,height:844},colorScheme:theme,timezoneId:'Asia/Kolkata',serviceWorkers:'block',reducedMotion:reduce,deviceScaleFactor:1});
 await ctx.route('**/*',r=>{const u=r.request().url();if(scope==='after'&&!accountEnabled&&u.includes('/auth/app-account.mjs'))return r.fulfill({contentType:'text/javascript',body:SYNTHETIC_WORKSPACE_MODULE});if(u.includes('/auth/firebase-config.mjs'))return r.fulfill({contentType:'text/javascript',body:'export default {releaseEnabled:'+accountEnabled+'}'});if(u.includes('/auth/firebase-adapter.mjs')&&accountEnabled)return r.fulfill({contentType:'text/javascript',body:MOCK});if(!u.startsWith(origin))return r.abort();return r.continue()});
 await ctx.addInitScript(state=>{localStorage.setItem('college-buddy-rebuild:v2',JSON.stringify(state))},seed||themeState(theme));
 const page=await ctx.newPage();let errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/'+scope+'/');if(accountEnabled&&scope==='after'){await page.getByRole('button',{name:'Continue with Google'}).waitFor()}else await page.locator('#nav .nav-btn').first().waitFor();await page.waitForTimeout(150);
 return {ctx,page,errors};
};
const bounds=page=>page.locator('.bottom').boundingBox();
const data=page=>page.evaluate(()=>localStorage.getItem('college-buddy-rebuild:v2'));
const pill=page=>page.evaluate(()=>{let n=document.querySelector('#nav'),r=n.getBoundingClientRect(),c=getComputedStyle(n,'::before');return {left:r.left+parseFloat(c.left)+(c.transform==='none'?0:new DOMMatrix(c.transform).m41),width:parseFloat(c.width),opacity:c.opacity,transition:c.transitionDuration}});
try{
 for(const width of [320,360,390,600,759,760,768,820,1366]){
  const a=await fixture('after',width), pg=a.page;
  const initial=await data(pg);
  assert.equal(await pg.locator('#nav .nav-btn').count(),4);
  assert.deepEqual(await pg.locator('#nav .nav-btn span').allTextContents(),['Home','Subjects','Calendar','Stats']);
  const b=await bounds(pg);
  if(width<760){assert(b.x>=9 && b.x+b.width<=width-9 && b.width<=453,'mobile float bounds');assert(b.y+b.height<=837);for(const nav of await pg.locator('#nav .nav-btn').all()){const x=await nav.boundingBox();assert(x.width>=44&&x.height>=44,'tap target')}}
  if(width>=760){const old=await fixture('before',width);assert.deepEqual(await bounds(old.page),b,'desktop rail geometry change');for(let i=0;i<4;i++)assert.deepEqual(await old.page.locator('#nav .nav-btn').nth(i).boundingBox(),await pg.locator('#nav .nav-btn').nth(i).boundingBox());assert.equal(await old.page.locator('#nav .nav-btn.active').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(232, 242, 255)');assert.equal(await pg.locator('#nav .nav-btn.active').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(16, 44, 83)');if(width===768){await old.page.screenshot({path:path.join(root,'screenshots','before-tablet.png')});await pg.screenshot({path:path.join(root,'screenshots','after-tablet.png')})}await old.ctx.close();}
  for(const label of ['Calendar','Stats','Subjects','Home']){
   await pg.getByRole('button',{name:label,exact:true}).click();
   await pg.waitForTimeout(310);
   assert.equal(await pg.locator('#nav [aria-current=page]').count(),1);
   assert.equal(await pg.locator('#nav [aria-current=page]').getAttribute('aria-label'),label);
   if(width<760){const t=await pg.locator('#nav [aria-current=page]').boundingBox(),p=await pill(pg);assert.equal(p.opacity,'1');assert(Math.abs(p.left-t.x-2)<1.5);assert(Math.abs(p.width-t.width+4)<1.5);}
  }
  await pg.getByRole('button',{name:'Stats',exact:true}).click();await pg.locator('[data-action=report-toggle]').click();await pg.locator('#attendance-detail').waitFor();
  await pg.getByRole('button',{name:'Calendar',exact:true}).click();await pg.getByRole('button',{name:'Subjects',exact:true}).click();await pg.getByRole('button',{name:'Stats',exact:true}).click();await pg.waitForTimeout(310);
  assert.equal(await pg.locator('#nav [aria-current=page]').getAttribute('aria-label'),'Stats');
  assert.equal(await data(pg),initial,'navigation mutated attendance');
  if(width<760){await pg.locator('#more').click();await pg.locator('[data-action=settings]').click();await pg.waitForTimeout(310);assert.equal(await pg.locator('#nav [aria-current=page]').count(),0);assert.equal((await pill(pg)).opacity,'0');await pg.getByText('Synthetic authenticated workspace',{exact:true}).waitFor();assert.equal(await pg.getByRole('button',{name:'Continue with Google'}).count(),0);await pg.locator('#nav').getByRole('button',{name:'Home',exact:true}).click();await pg.waitForTimeout(310);assert.equal((await pill(pg)).opacity,'1')}
  await a.ctx.setOffline(true);await pg.getByRole('button',{name:'Calendar',exact:true}).click();assert.equal(await pg.locator('#nav [aria-current=page]').getAttribute('aria-label'),'Calendar');await a.ctx.setOffline(false);
  assert.equal(await data(pg),initial);assert.deepEqual(a.errors,[]);await a.ctx.close();console.log('PASS responsive routing/geometry/state',width);
 }
 for(const theme of ['light','dark']){
  const before=await fixture('before',390,theme),after=await fixture('after',390,theme);
  await before.page.getByRole('button',{name:'Stats',exact:true}).click();await after.page.getByRole('button',{name:'Stats',exact:true}).click();await after.page.waitForTimeout(400);
  await before.page.screenshot({path:path.join(root,'screenshots','before-mobile-'+theme+'.png')});await after.page.screenshot({path:path.join(root,'screenshots','after-mobile-'+theme+'.png')});
  assert.deepEqual(before.errors,[]);assert.deepEqual(after.errors,[]);await before.ctx.close();await after.ctx.close();
 }
 const reduced=await fixture('after',390,'light','reduce');await reduced.page.getByRole('button',{name:'Stats',exact:true}).click();assert.equal((await pill(reduced.page)).transition,'0s');await reduced.ctx.close();console.log('PASS reduced motion');

 const gate=await fixture('after',390,'light','no-preference',true);
 const gateOriginal=await data(gate.page);

 await gate.page.getByRole('button',{name:'Continue with Google'}).click();
 await gate.page.getByRole('button',{name:'Back up my existing attendance'}).waitFor();
 assert.equal(await gate.page.locator('#nav .nav-btn').count(),0,'account gate must hide navigation');
 assert.equal(await gate.page.locator('.bottom').isVisible(),false,'empty floating nav must be hidden');
 assert.equal(await data(gate.page),gateOriginal,'account gate modified local data');
 assert.equal(await gate.page.evaluate(()=>window.__fbTest.rows.size),0,'account gate wrote synthetic data prematurely');
 assert.deepEqual(gate.errors,[]);await gate.ctx.close();console.log('PASS synthetic active account gate hides nav and retains state');

 // v31: real neutral full-workspace and first-party Google-entry previews using isolated synthetic data.
 const richTheme=theme=>{const p=themeState(theme);const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));const now=Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day)),d=n=>new Date(now+n*86400000).toISOString().slice(0,10),weekday=new Date(now).getUTCDay();p.subjects.push({id:'s3',name:'Research Methods',code:'TEST3',target:80});p.records=[{subjectId:'s1',date:d(-4),status:'present'},{subjectId:'s1',date:d(-3),status:'present'},{subjectId:'s2',date:d(-3),status:'absent'},{subjectId:'s3',date:d(-2),status:'cancelled'},{subjectId:'s3',date:d(-1),status:'present'},{subjectId:'s1',date:d(0),status:'present',slotId:'t1',slotLabel:'09:00–10:00 · Hall A'}];p.slots=[{id:'t1',subjectId:'s1',day:weekday,start:'09:00',end:'10:00',room:'Hall A'},{id:'t2',subjectId:'s2',day:weekday,start:'10:00',end:'11:00',room:'Hall B'},{id:'t3',subjectId:'s3',day:(weekday+1)%7,start:'11:00',end:'12:00',room:'Hall C'}];p.holidays=[{id:'h1',title:'Academic recess',date:d(2)}];p.semester={start:d(-45),first:d(-40),last:d(25),end:d(30)};return p};
 const luminance=hex=>{const s=hex.trim().replace(/^#/,'');assert.equal(s.length,6);return [0,2,4].map(i=>parseInt(s.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0)};
 const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
 for(const theme of ['light','dark'])for(const width of [390,820,1366]){
  const p=await fixture('after',width,theme,'no-preference',true,richTheme(theme)),pg=p.page,initial=await data(pg);
  await pg.getByRole('heading',{name:'Sign in to your workspace',exact:true}).waitFor();await pg.getByRole('button',{name:'Continue with Google'}).click();await pg.getByRole('button',{name:'Back up my existing attendance'}).waitFor();await pg.screenshot({path:path.join(root,'screenshots','glass-'+theme+'-'+width+'-account-setup.png')});pg.on('dialog',d=>d.accept());await pg.getByRole('button',{name:'Back up my existing attendance'}).click();await pg.locator('#nav .nav-btn').first().waitFor();
  const snapshot=async name=>{await pg.waitForTimeout(340);assert.ok(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'overflow '+name+theme+width);assert.equal(await data(pg),initial,'preview changed guest records');await pg.screenshot({path:path.join(root,'screenshots','glass-'+theme+'-'+width+'-'+name+'.png')})};
  const visual=await pg.evaluate(()=>{const r=getComputedStyle(document.documentElement),card=getComputedStyle(document.querySelector('.card')),header=getComputedStyle(document.querySelector('.header'));return {colors:Object.fromEntries(['--fg','--muted','--brand','--brand2','--green','--red','--amber','--action'].map(k=>[k,r.getPropertyValue(k).trim()])),surfaces:Object.fromEntries(['--bg','--card','--line','--soft','--accent-soft'].map(k=>[k,r.getPropertyValue(k).trim()])),canvasColor:r.backgroundColor,canvas:r.backgroundImage,bodyCanvas:getComputedStyle(document.body).backgroundImage,canvasToken:r.getPropertyValue('--glass-canvas').trim(),screen:matchMedia('screen').matches,transparency:matchMedia('(prefers-reduced-transparency:reduce)').matches,forced:matchMedia('(forced-colors:active)').matches,glassRules:[...document.styleSheets].flatMap(s=>{try{return [...s.cssRules].filter(x=>x.cssText.includes('--glass-canvas')).map(x=>x.cssText.slice(0,100))}catch{return []}}),panel:card.backgroundImage,cardBlur:card.backdropFilter,headerBlur:header.backdropFilter,blurSupported:CSS.supports('backdrop-filter','blur(1px)')}});
  console.log('GLASS COMPUTED '+theme+' '+width+' '+JSON.stringify(visual));await snapshot('home');assert.ok(visual.canvas.includes('radial-gradient'));assert.ok(visual.panel.includes('linear-gradient'));assert.equal(visual.cardBlur,'none','no per-card blur');if(visual.blurSupported)assert.ok(visual.headerBlur.includes('blur(12px)'));assert.equal(visual.colors['--action'],'#1768ce');
  const wanted={'--bg':'#171717','--card':'#191919','--line':'#2b2b2b','--soft':'#262628','--accent-soft':'#102c53'};assert.deepEqual(visual.surfaces,wanted);assert.equal(visual.colors['--fg'],'#f4f4f5');assert.equal(visual.colors['--muted'],'#a2a4aa');assert.equal(visual.colors['--brand'],'#63a2ff');assert.equal(visual.canvasColor,'rgb(23, 23, 23)');for(const surface of [visual.canvas,visual.panel]){const colors=[...surface.matchAll(/rgba?\((\d+), (\d+), (\d+)/g)];assert.ok(colors.length>0);for(const rgb of colors){const channels=rgb.slice(1,4).map(Number);assert.ok(Math.max(...channels)-Math.min(...channels)<=10,'dominant colored wash '+rgb[0])}}const conservative='#262628';for(const [k,color] of Object.entries(visual.colors)){if(k!=='--action')assert.ok(contrast(color,conservative)>=4.5,k+' contrast '+theme)}assert.ok(contrast('#ffffff',visual.colors['--action'])>=4.5);
  await snapshot('home');
  for(const [label,name] of [['Subjects','subjects'],['Calendar','calendar'],['Stats','stats']]){await pg.locator('#nav').getByRole('button',{name:label,exact:true}).click();await pg.getByRole('heading',{name:label,exact:true}).waitFor();await snapshot(name)}
  await pg.locator('[data-action=report-toggle]').click();await pg.locator('#attendance-detail').waitFor();await pg.locator('.report-filter').scrollIntoViewIfNeeded();await snapshot('report');
  await pg.emulateMedia({media:'print'});assert.equal(await pg.locator('.header').isVisible(),false);assert.equal(await pg.locator('.report-in-stats .card').first().evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 255, 255)');await pg.emulateMedia({media:'screen'});
  await pg.locator('#more').click();await pg.locator('dialog').waitFor();await snapshot('menu');await pg.locator('dialog [data-action=settings]').click();await pg.getByRole('heading',{name:'Settings',exact:true}).waitFor();assert.equal(await pg.locator('form[data-form=theme]').count(),0);assert.equal(await pg.locator('html').getAttribute('data-theme'),'dark');await snapshot('settings');
  await pg.locator('.settings-grid>.card').first().locator('[data-action=profile]').click();await pg.getByRole('heading',{name:'Student details',exact:true}).waitFor();await snapshot('profile');
  await pg.locator('#more').click();await pg.locator('dialog [data-action=account-open]').click();await pg.getByRole('button',{name:'Sign out',exact:true}).click();await pg.getByRole('heading',{name:'Sign in to your workspace',exact:true}).waitFor();
  const google=pg.getByRole('button',{name:'Continue with Google',exact:true});assert.equal(await google.count(),1);assert.ok(await google.isEnabled());assert.equal(await pg.locator('html').getAttribute('data-theme'),'dark');await pg.mouse.move(0,0);await pg.waitForFunction(()=>{const e=document.querySelector('.account-google-cta');return e&&!e.matches(':hover')&&getComputedStyle(e).backgroundColor==='rgb(19, 19, 20)'});assert.equal(await google.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(19, 19, 20)');assert.equal(await google.evaluate(e=>getComputedStyle(e).color),'rgb(227, 227, 227)');assert.ok(contrast('#e3e3e3','#131314')>=4.5);await google.hover();await pg.waitForFunction(()=>{const e=document.querySelector('.account-google-cta');return e&&e.matches(':hover')&&getComputedStyle(e).backgroundColor==='rgb(38, 38, 40)'&&getComputedStyle(e).color==='rgb(244, 244, 245)'});assert.ok(contrast('#f4f4f5','#262628')>=4.5);await pg.mouse.move(0,0);await pg.waitForFunction(()=>{const e=document.querySelector('.account-google-cta');return e&&!e.matches(':hover')&&getComputedStyle(e).backgroundColor==='rgb(19, 19, 20)'});assert.equal(await pg.getByRole('button',{name:'Continue with GitHub'}).count(),0);assert.equal(await pg.getByRole('button',{name:'Continue as guest'}).count(),0);assert.equal(await pg.locator('.header').isVisible(),false);assert.equal(await pg.locator('.bottom').isVisible(),false);await snapshot('login');assert.deepEqual(p.errors,[]);await p.ctx.close();console.log('PASS exact neutral Political World surfaces, glass private workspace, contrast, print and compulsory Google login '+theme+' '+width+'px');
 }
 const force=await fixture('after',390,'light','reduce',false,richTheme('light'));await force.page.emulateMedia({forcedColors:'active'});assert.equal(await force.page.locator('.header').evaluate(e=>getComputedStyle(e).backdropFilter),'none');assert.equal(await force.page.locator('.card').first().evaluate(e=>getComputedStyle(e).boxShadow),'none');assert.equal(await force.page.locator('.btn').first().evaluate(e=>getComputedStyle(e).transitionDuration),'0s');assert.deepEqual(force.errors,[]);await force.ctx.close();console.log('PASS forced-colors and reduced motion no glass blur or animation');
}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
