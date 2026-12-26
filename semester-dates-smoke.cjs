'use strict';
// Synthetic authenticated UI fixture used only in intercepted test requests.
const SYNTHETIC_WORKSPACE_MODULE = 'const payload=readGuestSafely();connectAccount({save:async value=>localStorage.setItem("college-buddy-rebuild:v2",JSON.stringify(value))},container=>model=>{container.textContent="Synthetic authenticated workspace"});accountSwitch({scope:"account",payload,editable:true});accountStatus({scope:"account",mode:"synced",signedIn:true});';
// Exact app entry point, synthetic data only. Real auth and external network blocked.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(process.env.CB_ROOT||__dirname),bug=process.env.CB_EXPECT_SEMESTER_BUG==='1';
const server=http.createServer((req,res)=>{let n=new URL(req.url,'http://local').pathname.slice(1)||'index.html',p=path.resolve(root,n);try{let mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/manifest+json'}[path.extname(p)];if(!p.startsWith(root+'/')||!mime)throw Error();res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'});res.end(fs.readFileSync(p))}catch{res.writeHead(404);res.end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CB_CHROMIUM?{executablePath:process.env.CB_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
try{for(const width of bug?[390]:[390,1024]){
 const ctx=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Kolkata',serviceWorkers:'block'}),page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{let url=route.request().url();if(url.includes('/auth/app-account.mjs'))return route.fulfill({contentType:'text/javascript',body:SYNTHETIC_WORKSPACE_MODULE});if(!url.startsWith(origin))return route.abort();return route.continue()});
 await page.addInitScript(()=>{
  const now=new Date(),date=n=>{const d=new Date(now);d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
  const subjects=[{id:'paper',name:'Synthetic Political Theory',code:'P1',target:75}],slots=[{id:'class',subjectId:'paper',day:now.getDay(),start:'09:00',end:'10:00',room:'1'}],make=n=>Array.from({length:n},(_,i)=>({subjectId:'paper',date:date(-i-1),status:i%3?'present':'absent'}));
  const semester={start:date(-400),first:date(-390),last:date(20),end:date(30)},data={subjects,slots,records:make(600),exams:[],tasks:[],holidays:[],marks:[],gpa:[],history:[],semester,readNotices:[],corrections:[]};
  const payload={version:2,profile:{name:'Synthetic Test',college:'Test College',semester:'7',target:75,theme:'light'},...data,archives:[{id:'6',data:{...data,records:make(144)}}]};if(!localStorage.getItem('college-buddy-rebuild:v2'))localStorage.setItem('college-buddy-rebuild:v2',JSON.stringify(payload));window.auditDates={first:date(15),last:date(5),beyond:date(31),before:date(-401),validFirst:date(-20),validLast:date(18)};
 });
 await page.goto(origin);
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('college-buddy-rebuild:v2')));
 const before=await state(),dates=await page.evaluate(()=>auditDates);
 await page.locator('[data-action=semester]').first().click();
 const form=page.locator('form[data-form=semester]');
 await form.locator('[name=first]').fill(dates.first);await form.locator('[name=last]').fill(dates.last);
 await form.locator('button[type=submit]').click();
 if(bug){const saved=await state();assert.equal(saved.semester.first,dates.first);assert.equal(saved.semester.last,dates.last);assert.equal(await page.locator('#dlg').evaluate(el=>el.open),false);assert.equal(await page.evaluate(()=>classBounds().valid),false);console.log('REPRODUCED v20: first class AFTER last class accepted and persisted. Planner class bounds invalid.');await ctx.close();continue}
 const assertUnchanged=async()=>{assert.deepEqual(await state(),before);assert.equal(await page.locator('#dlg').evaluate(el=>el.open),true)};
 await page.getByText('Last class must be on or after the first class.',{exact:true}).waitFor();await assertUnchanged();assert.equal(await form.locator('[name=last]').getAttribute('aria-invalid'),'true');assert.equal(await form.locator('[name=last]').getAttribute('aria-describedby'),'semester-date-error');assert.equal(await page.evaluate(()=>document.activeElement.name),'last');
 await form.locator('[name=last]').fill(dates.beyond);await form.locator('button[type=submit]').click();
 await page.getByText('Last class cannot be after the semester end.',{exact:true}).waitFor();await assertUnchanged();
 await form.locator('[name=last]').fill(dates.validLast);await form.locator('[name=first]').fill(dates.before);await form.locator('button[type=submit]').click();
 await page.getByText('First class cannot be before the semester start.',{exact:true}).waitFor();await assertUnchanged();assert.equal(await form.locator('[name=first]').getAttribute('aria-invalid'),'true');assert.equal(await form.locator('[name=last]').getAttribute('aria-invalid'),null);
 // Same-day first/last and open-ended optional fields must remain supported.
 await form.locator('[name=first]').fill(dates.validFirst);await form.locator('[name=last]').fill(dates.validFirst);await form.locator('button[type=submit]').click();
 let saved=await state();assert.equal(saved.semester.first,dates.validFirst);assert.equal(saved.semester.last,dates.validFirst);assert.deepEqual(saved.records,before.records);assert.deepEqual(saved.archives,before.archives);
 await page.locator('[data-action=semester]').first().click();await form.locator('[name=first]').fill('');await form.locator('[name=last]').fill(dates.validLast);await form.locator('button[type=submit]').click();
 saved=await state();assert.equal(saved.semester.first,'');assert.equal(saved.semester.last,dates.validLast);assert.deepEqual(saved.records,before.records);assert.deepEqual(saved.archives,before.archives);
 assert.equal(await page.evaluate(()=>classBounds().valid),true);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);
 await ctx.close();console.log('PASS semester date ordering, valid same-day and partial dates, rejected forms preserve 744 records across semesters, '+width+'px');
}
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
