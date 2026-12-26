'use strict';
// Synthetic authenticated UI fixture used only in intercepted test requests.
const SYNTHETIC_WORKSPACE_MODULE = 'const payload=readGuestSafely();connectAccount({save:async value=>localStorage.setItem("college-buddy-rebuild:v2",JSON.stringify(value))},container=>model=>{container.textContent="Synthetic authenticated workspace"});accountSwitch({scope:"account",payload,editable:true});accountStatus({scope:"account",mode:"synced",signedIn:true});';
// Synthetic local fixture only. Real account login, network and Firebase are blocked.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(process.env.CB_ROOT||__dirname);
const server=http.createServer((req,res)=>{let n=new URL(req.url,'http://local').pathname.slice(1)||'index.html',p=path.resolve(root,n);try{if(!p.startsWith(root+'/'))throw Error();let mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(p)];if(!mime)throw Error();res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'});res.end(fs.readFileSync(p))}catch{res.writeHead(404);res.end()}});
const bug=process.env.CB_EXPECT_FUTURE_BUG==='1';
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CB_CHROMIUM?{executablePath:process.env.CB_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
try{for(const width of [390,...(bug?[]:[1024])]){
 const context=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Kolkata',serviceWorkers:'block'});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.route('**/*',route=>{let url=route.request().url();if(url.includes('/auth/app-account.mjs'))return route.fulfill({contentType:'text/javascript',body:SYNTHETIC_WORKSPACE_MODULE});if(!url.startsWith(base))return route.abort();return route.continue()});
 await page.addInitScript(()=>{const today=new Date(),date=n=>{const d=new Date(today);d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};const day=n=>{const d=new Date(today);d.setDate(d.getDate()+n);return d.getDay()};
 const subjects=[{id:'a',name:'Synthetic theory',code:'A',target:75},{id:'b',name:'Synthetic politics',code:'B',target:75}];
 const slots=[{id:'a1',subjectId:'a',day:day(1),start:'09:00',end:'10:00',room:'1'},{id:'b1',subjectId:'b',day:day(1),start:'10:00',end:'11:00',room:'1'}];
 const fixture={version:2,profile:{name:'Synthetic audit',college:'Test',semester:'7',target:75,theme:'light'},subjects,slots,records:[{subjectId:'a',date:date(-1),status:'present'},{subjectId:'b',date:date(1),status:'absent',slotId:'b1',slotLabel:'10:00–11:00'}],exams:[],tasks:[],holidays:[],marks:[],gpa:[],history:[],semester:{start:date(-10),end:date(20),first:date(-10),last:date(20)},readNotices:[],corrections:[],archives:[]};
 if(!localStorage.getItem('college-buddy-rebuild:v2'))localStorage.setItem('college-buddy-rebuild:v2',JSON.stringify(fixture));window.fixtureDates={tomorrow:date(1),today:date(0),yesterday:date(-1)};});
 await page.goto(base);await page.getByRole('button',{name:'Subjects',exact:true}).click();
 await page.locator('[data-action=date-next]').click();
 const present=page.locator('[data-action=mark][data-id=a][data-status=present]'),absent=page.locator('[data-action=mark][data-id=b][data-status=absent]');
 assert.equal(await present.count(),1);
 if(bug){
  assert.equal(await present.isEnabled(),true);await present.click();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('college-buddy-rebuild:v2')).records.filter(r=>r.subjectId==='a'&&r.date===fixtureDates.tomorrow).length),1);
  console.log('REPRODUCED: v19 Subjects accepts future Present and persists it as attendance.');await context.close();continue;
 }
 assert.equal(await present.isEnabled(),false);assert.equal(await absent.isEnabled(),true,'old future mark can be cleared');assert.equal(await page.locator('[data-action=mark][data-id=b][data-status=present]').isEnabled(),false);
 await page.getByText('Upcoming classes can be marked on their date. Existing marks may be cleared.',{exact:true}).waitFor();
 // A forged click bypasses disabled button styling but must still be rejected by the handler.
 await present.evaluate(el=>{el.removeAttribute('disabled');el.click()});
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('college-buddy-rebuild:v2')).records.filter(r=>r.subjectId==='a'&&r.date===fixtureDates.tomorrow).length),0);
 await absent.click();assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('college-buddy-rebuild:v2')).records.filter(r=>r.subjectId==='b'&&r.date===fixtureDates.tomorrow).length),0);
 await page.getByRole('button',{name:'Calendar',exact:true}).click();
 const tomorrow=await page.evaluate(()=>fixtureDates.tomorrow);if(!await page.locator('[data-action=select-date][data-id="'+tomorrow+'"]').count())await page.locator('[data-action=month-next]').click();
 await page.locator('[data-action=select-date][data-id="'+tomorrow+'"]').click();
 assert.equal(await page.locator('[data-action=mark][data-id=a][data-status=present]').isEnabled(),false);
 assert.equal(await page.locator('[data-action=mark][data-id=b][data-status=absent]').isEnabled(),false);
 assert.equal(await page.locator('[data-action=attendance-bulk-present]').count(),0);
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('college-buddy-rebuild:v2')).records.length),1);
 // Today's valid mark remains enabled. Marking yesterday's original record unaffected.
 await page.getByRole('button',{name:'Subjects',exact:true}).click();
 await page.locator('[data-action=date-prev]').click();
 await page.locator('[data-action=mark][data-id=a][data-status=present]').click();
 const records=await page.evaluate(()=>JSON.parse(localStorage.getItem('college-buddy-rebuild:v2')).records);
 assert.equal(records.length,2);assert.equal(records[0].status,'present');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);
 assert.deepEqual(errors,[]);await context.close();console.log('PASS future manual mark guard, future legacy explicit clear, both Subjects and Calendar, current and historical records intact, '+width+'px');
 }
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
