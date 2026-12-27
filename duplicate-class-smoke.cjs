'use strict';
// Synthetic authenticated UI fixture used only in intercepted test requests.
const SYNTHETIC_WORKSPACE_MODULE = 'const payload=readGuestSafely();connectAccount({save:async value=>localStorage.setItem("college-buddy-rebuild:v2",JSON.stringify(value))},container=>model=>{container.textContent="Synthetic authenticated workspace"});accountSwitch({scope:"account",payload,editable:true});accountStatus({scope:"account",mode:"synced",signedIn:true});';
// Synthetic guest workspace only; no sign-in, external network or personal attendance.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=__dirname,bug=process.env.CB_EXPECT_DUPLICATE_CLASS_BUG==='1';
const server=http.createServer((req,res)=>{let n=new URL(req.url,'http://local').pathname.slice(1)||'index.html',p=path.resolve(root,n);try{let mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/manifest+json'}[path.extname(p)];if(!p.startsWith(root+'/')||!mime)throw Error();res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'});res.end(fs.readFileSync(p))}catch{res.writeHead(404);res.end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;const browser=await chromium.launch({headless:true,...(process.env.CB_CHROMIUM?{executablePath:process.env.CB_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
try{for(const width of bug?[390]:[390,768,1363]){
 const ctx=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Kolkata',serviceWorkers:'block'}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{let u=route.request().url();if(u.includes('/auth/app-account.mjs'))return route.fulfill({contentType:'text/javascript',body:SYNTHETIC_WORKSPACE_MODULE});if(!u.startsWith(origin))return route.abort();return route.continue()});
 await page.addInitScript(()=>{const n=new Date(),date=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),past=new Date(n);past.setDate(past.getDate()-7);const subjects=[{id:'s',name:'Synthetic Political Science',code:'S',target:75}],slots=[{id:'original',subjectId:'s',day:n.getDay(),start:'09:00',end:'10:00',room:'101'}],records=[{subjectId:'s',date:date(past),status:'present',slotId:'original',slotLabel:'09:00–10:00 · 101'}];localStorage.setItem('college-buddy-rebuild:v2',JSON.stringify({version:2,profile:{name:'Synthetic',college:'Test',semester:'7',target:75,theme:'light'},subjects,slots,records,exams:[],tasks:[],holidays:[],marks:[],gpa:[],history:[],semester:{start:'',end:'',first:'',last:''},readNotices:[],corrections:[],archives:[]}));window.auditDay=n.getDay();window.auditDate=date(n)});
 await page.goto(origin);const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('college-buddy-rebuild:v2')));const before=await state(),day=await page.evaluate(()=>auditDay),date=await page.evaluate(()=>auditDate);
 await page.locator('[data-action=timetable]').first().click();await page.locator('[data-action=slot-new]').click();
 const f=page.locator('form[data-form=slot]');
 const fill=async(start,end,room)=>{await f.locator('[name=subjectId]').selectOption('s');await f.locator('[name=day]').selectOption(String(day));await f.locator('[name=start]').fill(start);await f.locator('[name=end]').fill(end);await f.locator('[name=room]').fill(room)};
 await fill('09:00','10:00','101');await f.locator('button[type=submit]').click();
 if(bug){assert.equal((await state()).slots.length,2);assert.equal(await page.evaluate(d=>scheduleFor(d).length,date),2);console.log('REPRODUCED duplicate weekly class: two marked sessions for one timetable entry');await ctx.close();continue}
 await page.getByText('This subject already has a class at that day and time. Edit the existing class instead.',{exact:true}).waitFor();assert.deepEqual(await state(),before);assert.equal(await f.count(),1);
 // Same period different room is still one class; preserve the existing row.
 await f.locator('[name=room]').fill('202');await f.locator('button[type=submit]').click();assert.deepEqual(await state(),before);
 // Partially overlapping weekly sessions count the same subject twice if admitted.
 await fill('09:30','10:30','202');await f.locator('button[type=submit]').click();
 await page.getByText('This subject already has an overlapping class at that time. Choose a non-overlapping period.',{exact:true}).waitFor();assert.deepEqual(await state(),before);
 await fill('08:30','09:30','202');await f.locator('button[type=submit]').click();assert.deepEqual(await state(),before);
 // A separate adjacent class is valid.
 await fill('10:00','11:00','202');await f.locator('button[type=submit]').click();
 let saved=await state();assert.equal(saved.slots.length,2);assert.deepEqual(saved.records,before.records);let added=saved.slots.find(x=>x.id!=='original');
 // Editing that class onto the first period is rejected.
 await page.locator('[data-action=slot-edit][data-id="'+added.id+'"]').click();await fill('09:00','10:00','202');await f.locator('button[type=submit]').click();
 await page.getByText('This subject already has a class at that day and time. Edit the existing class instead.',{exact:true}).waitFor();assert.deepEqual(await state(),saved);
 await fill('09:45','10:45','202');await f.locator('button[type=submit]').click();await page.getByText('This subject already has an overlapping class at that time. Choose a non-overlapping period.',{exact:true}).waitFor();assert.deepEqual(await state(),saved);

 await f.locator('[data-action=close]').click();
 // Editing an existing class without changing its time is valid.
 await page.locator('[data-action=timetable]').first().click();await page.locator('[data-action=slot-edit][data-id=original]').click();
 await fill('09:00','10:00','303');await f.locator('button[type=submit]').click();saved=await state();assert.equal(saved.slots.length,2);assert.equal(saved.slots.find(x=>x.id==='original').room,'303');assert.deepEqual(saved.records,before.records);assert.equal(await page.evaluate(d=>scheduleFor(d).length,date),2);assert.deepEqual(errors,[]);console.log('PASS duplicate prevention, valid edits, adjacent sessions and historical record preservation '+width+'px');await ctx.close();
}}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
