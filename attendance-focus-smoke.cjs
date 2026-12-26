'use strict';
// Only local synthetic accounts, actual pinned v34 source and current app source.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const root=__dirname,old=execFileSync('git',['show','faf7828f0db16deec82924295132e24e53788a37:index.html'],{cwd:root,maxBuffer:2e6});
const synthetic='const payload=readGuestSafely();connectAccount({save:async value=>localStorage.setItem("college-buddy-rebuild:v2",JSON.stringify(value))},container=>model=>{container.textContent="Synthetic authenticated workspace"});accountSwitch({scope:"account",payload,editable:true});accountStatus({scope:"account",mode:"synced",signedIn:true});';
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{try{const u=new URL(req.url,'http://localhost'),p=path.resolve(root,u.pathname==='/'?'index.html':'.'+u.pathname);if(!p.startsWith(root+'/')||!types[path.extname(p)])throw Error();res.writeHead(200,{'Content-Type':types[path.extname(p)],'Cache-Control':'no-store'});res.end(fs.readFileSync(p))}catch{res.writeHead(404);res.end()}});
async function run(browser,origin,width,baseline=false,touch=false){
 const ctx=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Kolkata',reducedMotion:'reduce',serviceWorkers:'block',hasTouch:touch,isMobile:touch}),page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
 await page.route('**/*',r=>{const u=r.request().url();if(u.includes('/auth/app-account.mjs'))return r.fulfill({contentType:'text/javascript',body:synthetic});if(!u.startsWith(origin))return r.abort();if(baseline&&r.request().isNavigationRequest()&&new URL(u).pathname==='/')return r.fulfill({contentType:'text/html',body:old});return r.continue()});
 await page.addInitScript(()=>{const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),offset=n=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return iso(d)},subjects=Array.from({length:5},(_,i)=>({id:'p'+i,name:'Synthetic paper '+i,code:'P'+i,target:75})),records=Array.from({length:744},(_,i)=>({subjectId:'p'+(i%5),date:offset(-Math.floor(i/5)-2),status:i<469?'present':i<544?'absent':'cancelled'}));localStorage.setItem('college-buddy-rebuild:v2',JSON.stringify({version:2,profile:{name:'Synthetic',semester:'7',college:'Test',target:75,theme:'light'},subjects,records,slots:[],exams:[],tasks:[],holidays:[],marks:[],gpa:[],history:[],semester:{start:offset(-180),end:offset(90),first:offset(-180),last:offset(85)},readNotices:[],corrections:[],archives:[]}))});
 await page.goto(origin);await page.getByRole('button',{name:'Subjects',exact:true}).click();
 await page.evaluate(()=>{window.__focusRestores=[];const focus=HTMLElement.prototype.focus;HTMLElement.prototype.focus=function(options){if(options?.preventScroll)window.__focusRestores.push(this.dataset.action||'');return focus.call(this,options)}});
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('college-buddy-rebuild:v2'))),before=await state();assert.equal(before.records.length,744);
 const mark=status=>page.locator('[data-action=mark][data-id=p0][data-status='+status+']');
 const focused=async l=>assert.equal(await l.evaluate(e=>document.activeElement===e),true,'Equivalent control must retain focus');
 const key=async(l,k='Enter')=>{await l.focus();await l.press(k)};
 const restores=()=>page.evaluate(()=>window.__focusRestores);
 if(touch){await mark('present').tap();assert.equal(await mark('present').evaluate(e=>document.activeElement===e),false,'Touch must not trigger keyboard focus restoration');assert.equal((await state()).records.length,745);assert.deepEqual(await restores(),[],'Touch must not invoke focus restoration');return}
 await key(mark('present'));
 assert.equal((await state()).records.length,745);
 if(baseline){assert.equal(await mark('present').evaluate(e=>document.activeElement===e),false,'Exact v34 must reproduce lost focus');console.log('REPRODUCED exact v34 detached keyboard mark control');return}
 await focused(mark('present'));assert.deepEqual(await restores(),['mark'],'Focus restoration must prevent scroll');assert.equal(await mark('present').getAttribute('aria-pressed'),'true');
 page.once('dialog',d=>d.dismiss());await key(mark('absent'));await focused(mark('absent'));assert.equal((await state()).records.length,745);
 page.once('dialog',d=>d.accept());await key(mark('absent'),'Space');await focused(mark('absent'));assert.equal(await mark('absent').getAttribute('aria-pressed'),'true');
 page.once('dialog',d=>d.accept());await key(mark('absent'));await focused(mark('absent'));assert.equal(await mark('absent').getAttribute('aria-pressed'),'false');assert.deepEqual((await state()).records,before.records);
 const bottom=page.locator('[data-action=mark][data-id=p4][data-status=present]');
 await bottom.focus();const beforeScroll=await page.evaluate(()=>scrollY);await bottom.press('Enter');await focused(bottom);
 assert.equal(await page.evaluate(()=>scrollY),beforeScroll,'Marking must not jump scroll');
 page.once('dialog',d=>d.accept());await key(bottom);await focused(bottom);assert.deepEqual((await state()).records,before.records);
 const prev=page.locator('[data-action=date-prev]'),next=page.locator('[data-action=date-next]');
 await key(prev);await focused(prev);await key(next);await focused(next);
 const day=page.locator('.date-row button').nth(2),date=await day.getAttribute('data-id');await key(day);
 await focused(page.locator('.date-row button[data-id="'+date+'"]'));
 await page.getByRole('button',{name:'Calendar',exact:true}).click();const mp=page.locator('[data-action=month-prev]'),mn=page.locator('[data-action=month-next]');
 await key(mp);await focused(mp);await key(mn);await focused(mn);
 const day2=page.locator('button.day').nth(1),date2=await day2.getAttribute('data-id');await key(day2);await focused(page.locator('button.day[data-id="'+date2+'"]'));
 assert.deepEqual((await state()).records,before.records);assert.deepEqual(errors,[]);assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
 console.log('PASS keyboard mark/change/clear/date/calendar and 744 exact synthetic records '+width);
 }finally{await ctx.close()}
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let b;try{b=await chromium.launch({headless:true});const o='http://127.0.0.1:'+server.address().port;await run(b,o,390,true);for(const w of [390,820,1366])await run(b,o,w);await run(b,o,390,false,true)}finally{if(b)await b.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
