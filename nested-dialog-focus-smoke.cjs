'use strict';
// Actual local app entry point with synthetic auth only; never use an actual Google session.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const root=__dirname,prior=execFileSync('git',['show','6a4cfbbce39c409020c61473732646b8d5c1c45c:index.html'],{cwd:root,maxBuffer:2e6});
const synthetic='const payload=readGuestSafely();connectAccount({save:async value=>localStorage.setItem("college-buddy-rebuild:v2",JSON.stringify(value))},container=>model=>{container.textContent="Synthetic authenticated workspace"});accountSwitch({scope:"account",payload,editable:true});accountStatus({scope:"account",mode:"synced",signedIn:true});';
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{try{const u=new URL(req.url,'http://localhost'),p=path.resolve(root,u.pathname==='/'?'index.html':'.'+u.pathname);if(!p.startsWith(root+'/')||!types[path.extname(p)])throw Error();res.writeHead(200,{'Content-Type':types[path.extname(p)],'Cache-Control':'no-store'});res.end(fs.readFileSync(p))}catch{res.writeHead(404);res.end()}});
async function run(browser,origin,width,baseline=false,pointer=false){
 const ctx=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Kolkata',reducedMotion:'reduce',serviceWorkers:'block'}),p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.route('**/*',r=>{const u=r.request().url();if(u.includes('/auth/app-account.mjs'))return r.fulfill({contentType:'text/javascript',body:synthetic});if(!u.startsWith(origin))return r.abort();if(baseline&&r.request().isNavigationRequest()&&new URL(u).pathname==='/')return r.fulfill({contentType:'text/html',body:prior});return r.continue()});
  await p.addInitScript(()=>{const offset=n=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')},subjects=Array.from({length:5},(_,i)=>({id:'p'+i,name:'Synthetic paper '+i,code:'P'+i,target:75})),records=Array.from({length:744},(_,i)=>({subjectId:'p'+(i%5),date:offset(-Math.floor(i/5)-2),status:i<469?'present':i<544?'absent':'cancelled'}));localStorage.setItem('college-buddy-rebuild:v2',JSON.stringify({version:2,profile:{name:'Synthetic',semester:'7',college:'Test',target:75,theme:'light'},subjects,records,slots:[],exams:[],tasks:[],holidays:[],marks:[],gpa:[],history:[],semester:{start:offset(-180),end:offset(90),first:offset(-180),last:offset(85)},readNotices:[],corrections:[],archives:[]}))});
  await p.goto(origin);const more=p.locator('#more'),dlg=p.locator('#dlg'),title=p.locator('#dialog-title'),state=()=>p.evaluate(()=>localStorage.getItem('college-buddy-rebuild:v2')),before=await state();
  assert.equal(JSON.parse(before).records.length,744);await more.waitFor({state:'visible'});
  await p.evaluate(()=>{window.__nestedFocus=[];const original=HTMLElement.prototype.focus;HTMLElement.prototype.focus=function(options){if(this.id==='dialog-title')window.__nestedFocus.push(!!options?.preventScroll);return original.call(this,options)}});
  const key=async l=>{await l.focus();await l.press('Enter')};
  if(pointer)await more.click();else await key(more);
  await dlg.waitFor({state:'visible'});const timetable=dlg.locator('[data-action=timetable]');
  if(pointer)await timetable.click();else await key(timetable);
  await p.getByRole('heading',{name:'Timetable & classes',exact:true}).waitFor();
  if(baseline){assert.equal(await title.evaluate(e=>document.activeElement===e),false,'Exact v39 should demonstrate missing nested title focus');assert.equal(await p.evaluate(()=>window.__nestedFocus.length),0);console.log('REPRODUCED exact v39 missing keyboard focus target on nested timetable dialog');return}
  if(pointer){assert.equal(await title.evaluate(e=>document.activeElement===e),false,'Pointer-only transition must not steal focus');assert.deepEqual(await p.evaluate(()=>window.__nestedFocus),[]);assert.equal(await state(),before);assert.deepEqual(errors,[]);return}
  assert.equal(await title.evaluate(e=>document.activeElement===e),true);
  assert.equal(await title.getAttribute('tabindex'),'-1');assert.deepEqual(await p.evaluate(()=>window.__nestedFocus),[true]);
  await p.keyboard.press('Tab');assert.equal(await dlg.evaluate(e=>e.contains(document.activeElement)),true);
  const add=dlg.locator('[data-action=slot-new]');await key(add);
  await p.getByRole('heading',{name:'Add weekly class',exact:true}).waitFor();assert.equal(await title.evaluate(e=>document.activeElement===e),true);assert.deepEqual(await p.evaluate(()=>window.__nestedFocus),[true,true]);
  assert.ok(await dlg.locator('form[data-form=slot]').isVisible());assert.equal(await dlg.locator('#dialog-body').evaluate(e=>e.scrollTop),0);
  await p.keyboard.press('Escape');await dlg.waitFor({state:'hidden'});await p.waitForFunction(()=>document.activeElement===document.querySelector('#more'));
  assert.equal(await state(),before);assert.deepEqual(errors,[]);assert.equal(await p.locator('html').getAttribute('data-theme'),'dark');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  console.log('PASS nested keyboard context, no-scroll title focus, outer close restoration and exact 744 records '+width+'px');
 }finally{await ctx.close()}
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let b;try{b=await chromium.launch({headless:true,...(process.env.CB_CHROMIUM?{executablePath:process.env.CB_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});const o='http://127.0.0.1:'+server.address().port;await run(b,o,390,true);for(const w of [390,820,1366])await run(b,o,w);await run(b,o,390,false,true)}finally{if(b)await b.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
