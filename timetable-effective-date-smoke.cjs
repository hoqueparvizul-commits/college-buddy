'use strict';
// Actual pinned v36 and candidate browser UI with entirely synthetic attendance.
// No external network, real login, or student information.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{execFileSync}=require('node:child_process');
const root=__dirname,old=execFileSync('git',['show','46c4d324f863e8aef263fa8880a1990b5fd5174d:index.html'],{cwd:root,maxBuffer:2e6});
const synthetic='const payload=readGuestSafely();connectAccount({save:async value=>localStorage.setItem("college-buddy-rebuild:v2",JSON.stringify(value))},container=>model=>{container.textContent="Synthetic authenticated workspace"});accountSwitch({scope:"account",payload,editable:true});accountStatus({scope:"account",mode:"synced",signedIn:true});';
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{try{const u=new URL(req.url,'http://localhost'),p=path.resolve(root,u.pathname==='/'?'index.html':'.'+u.pathname);if(!p.startsWith(root+'/')||!types[path.extname(p)])throw Error();res.writeHead(200,{'Content-Type':types[path.extname(p)],'Cache-Control':'no-store'});res.end(fs.readFileSync(p))}catch{res.writeHead(404);res.end()}});
async function run(browser,origin,width,baseline=false,semesterKind='active'){
 const ctx=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Kolkata',reducedMotion:'reduce',serviceWorkers:'block'}),page=await ctx.newPage(),errors=[];let dialogs=0;page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{dialogs++;d.dismiss()});
 try{
 await page.route('**/*',r=>{const u=r.request().url();if(u.includes('/auth/app-account.mjs'))return r.fulfill({contentType:'text/javascript',body:synthetic});if(!u.startsWith(origin))return r.abort();if(baseline&&r.request().isNavigationRequest()&&new URL(u).pathname==='/')return r.fulfill({contentType:'text/html',body:old});return r.continue()});
 await page.addInitScript(kind=>{const NativeDate=Date;globalThis.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:['2026-12-23T12:00:00+05:30']))}static now(){return new NativeDate('2026-12-23T12:00:00+05:30').getTime()}};const subjects=[{id:'s',name:'Synthetic Paper',code:'S',target:75}],slots=[{id:'old',subjectId:'s',day:1,start:'09:00',end:'10:00',room:'R'}],records=['2026-12-14','2026-12-21'].map(date=>({subjectId:'s',date,status:'present',slotId:'old',slotLabel:'09:00–10:00 · R'})),semester=kind==='future'?{start:'2027-01-01',end:'2027-05-31',first:'',last:''}:kind==='ended'?{start:'2026-11-01',end:'2026-12-21',first:'',last:''}:{start:'2026-11-01',end:'2026-12-31',first:'',last:''};localStorage.setItem('college-buddy-rebuild:v2',JSON.stringify({version:2,profile:{name:'Synthetic',college:'Test',semester:'7',target:75,theme:'light'},subjects,records,slots,exams:[],tasks:[],holidays:[],marks:[],gpa:[],history:[],semester,readNotices:[],corrections:[],archives:[]}))},semesterKind);
 await page.goto(origin);await page.locator('.attendance-dial').waitFor();
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('college-buddy-rebuild:v2'))),before=await state();
 await page.locator('[data-action=timetable]').first().click();await page.locator('[data-action=slot-new]').click();
 const f=page.locator('form[data-form=slot]'),effective=f.locator('[name=effectiveFrom]'),submit=f.locator('button[type=submit]');
 await f.locator('[name=day]').selectOption('1');await f.locator('[name=start]').fill('10:00');await f.locator('[name=end]').fill('11:00');
 if(!baseline&&semesterKind!=='active'){
  if(semesterKind==='future'){assert.equal(await effective.inputValue(),'2027-01-01');await submit.click();assert.equal((await state()).slots.at(-1).effectiveFrom,'2027-01-01')}
  else{assert.equal(await effective.inputValue(),'');await submit.click();assert.deepEqual(await state(),before);assert.equal(await f.count(),1);await effective.fill('2026-12-14');await submit.click();assert.equal((await state()).slots.at(-1).effectiveFrom,'2026-12-14')}
  assert.deepEqual((await state()).records,before.records);assert.deepEqual(errors,[]);return;
 }
 if(!baseline){assert.equal(await effective.inputValue(),'2026-12-23');await effective.fill('2026-10-31');await submit.click();await page.getByText('Choose an effective start date within the selected semester.',{exact:true}).waitFor();assert.deepEqual(await state(),before);await effective.fill('2026-12-23')}
 await submit.click();let s=await state(),id=s.slots.at(-1).id;assert.equal(s.slots.length,2);assert.deepEqual(s.records,before.records);
 const pending=d=>page.evaluate(d=>pendingScheduled(d).map(x=>x.id),d);
 if(baseline){assert.deepEqual(await pending('2026-12-14'),[id]);assert.deepEqual(await pending('2026-12-21'),[id]);console.log('REPRODUCED actual v36 new weekly slot creates phantom past pending');return}
 assert.equal(s.slots.at(-1).effectiveFrom,'2026-12-23');assert.deepEqual(await pending('2026-12-14'),[]);assert.deepEqual(await pending('2026-12-21'),[]);
 await page.evaluate(()=>{markPendingPresent('2026-12-14');markPendingPresent('2026-12-21')});assert.equal(dialogs,0);assert.deepEqual(await state(),s);
 assert.deepEqual(await page.evaluate(()=>forecastRemaining().rows),[{date:'2026-12-28',subjectId:'s',slotId:'old'},{date:'2026-12-28',subjectId:'s',slotId:id}]);
 // Explicit earlier effective start makes the old dates eligible, without creating marks.
 await page.locator('[data-action=slot-edit][data-id="'+id+'"]').click();await effective.fill('2026-12-14');await submit.click();
 assert.deepEqual(await pending('2026-12-14'),[id]);assert.deepEqual(await pending('2026-12-21'),[id]);assert.deepEqual((await state()).records,before.records);
 await page.locator('[data-action=slot-edit][data-id="'+id+'"]').click();await effective.fill('2026-12-28');await submit.click();assert.deepEqual(await pending('2026-12-21'),[]);assert.deepEqual(await pending('2026-12-28'),['old',id]);
 // Editing a legacy slot without choosing a date must not backfill an effective date.
 await page.locator('[data-action=slot-edit][data-id=old]').click();assert.equal(await effective.inputValue(),'');await f.locator('[name=room]').fill('R2');await submit.click();
 s=await state();assert(!Object.hasOwn(s.slots.find(x=>x.id==='old'),'effectiveFrom'));assert.equal(s.slots.find(x=>x.id==='old').room,'R2');assert.deepEqual(s.records,before.records);
 assert.deepEqual(errors,[]);console.log('PASS v37 effective start UI, valid backdate, future/ended guard helpers, no phantom/bulk, exact unchanged legacy and marks '+width);
 }finally{await ctx.close()}
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let b;try{b=await chromium.launch({headless:true});const origin='http://127.0.0.1:'+server.address().port;await run(b,origin,390,true);for(const w of [390,820,1366])await run(b,origin,w);await run(b,origin,390,false,'future');await run(b,origin,390,false,'ended')}finally{if(b)await b.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
