'use strict';
// Synthetic browser fixture only; real sign-in and all external network blocked.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(process.env.CB_ROOT||__dirname),bug=process.env.CB_EXPECT_CLASS_BOUNDS_BUG==='1';
const server=http.createServer((req,res)=>{let n=new URL(req.url,'http://local').pathname.slice(1)||'index.html',p=path.resolve(root,n);try{let mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/manifest+json'}[path.extname(p)];if(!p.startsWith(root+'/')||!mime)throw Error();res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'});res.end(fs.readFileSync(p))}catch{res.writeHead(404);res.end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CB_CHROMIUM?{executablePath:process.env.CB_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
try{for(const width of bug?[390]:[390,768,1363]){
const ctx=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Kolkata',serviceWorkers:'block'}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',route=>{let url=route.request().url();if(url.endsWith('/auth/firebase-config.mjs'))return route.fulfill({contentType:'text/javascript',body:'export default {releaseEnabled:false}'});if(!url.startsWith(base))return route.abort();return route.continue()});
await page.addInitScript(()=>{const now=new Date(),date=n=>{const d=new Date(now);d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')},day=n=>{const d=new Date(now);d.setDate(d.getDate()+n);return d.getDay()};
const subjects=[{id:'a',name:'Synthetic Theory',code:'A',target:75}];
const slots=[{id:'next',subjectId:'a',day:day(0),start:'09:00',end:'10:00',room:'1'},{id:'in',subjectId:'a',day:day(-1),start:'09:00',end:'10:00',room:'1'},{id:'old',subjectId:'a',day:day(-4),start:'09:00',end:'10:00',room:'1'}];
const semester={start:date(-7),first:date(-3),last:date(-1),end:date(3)},data={subjects,slots,records:[{subjectId:'a',date:date(-4),status:'present',slotId:'old',slotLabel:'09:00–10:00'}],exams:[],tasks:[],holidays:[],marks:[],gpa:[],history:[],semester,readNotices:[],corrections:[]};
localStorage.setItem('college-buddy-rebuild:v2',JSON.stringify({version:2,profile:{name:'Synthetic student',college:'Test',semester:'7',target:75,theme:'light'},...data,archives:[]}));window.fixtureDates={today:date(0),yesterday:date(-1),old:date(-4)};});
await page.goto(base);const dates=await page.evaluate(()=>fixtureDates),state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('college-buddy-rebuild:v2'))),before=await state();
const phantom=page.locator('.home-view [data-action=mark][data-slot=next][data-status=present]');
if(bug){assert.equal(await phantom.count(),1);assert.equal(await phantom.isEnabled(),true);await phantom.click();assert.equal((await state()).records.length,2);console.log('REPRODUCED v21: a weekday slot after last class appears on Home and can add a phantom counted mark.');await ctx.close();continue}
assert.equal(await phantom.count(),0);await page.getByText('No classes scheduled.',{exact:true}).waitFor();
await page.getByRole('button',{name:'Calendar',exact:true}).click();assert.equal(await page.locator('[data-action=mark][data-slot=next]').count(),0);
await page.getByRole('button',{name:'Subjects',exact:true}).click();assert.equal(await page.locator('[data-action=mark][data-slot=next]').count(),0);
await page.getByText('Manual attendance mark',{exact:true}).waitFor();
await page.locator('[data-action=mark][data-id=a][data-status=present]').evaluate(el=>{el.dataset.slot='next';el.click()});assert.deepEqual(await state(),before);
await page.locator('[data-action=date-prev]').click();await page.locator('[data-action=mark][data-id=a][data-slot=in][data-status=present]').click();assert.equal((await state()).records.length,2);
for(let i=0;i<3;i++)await page.locator('[data-action=date-prev]').click();
assert.equal(await page.locator('[data-action=mark][data-slot=old][data-status=present]').getAttribute('aria-pressed'),'true');
assert.deepEqual((await state()).records.find(r=>r.date===dates.old),before.records[0]);
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);await ctx.close();console.log('PASS timetable respects first/last dates on Home, Calendar and Subjects; historical mark preserved, in-bound session works, forged scheduled mark rejected at '+width+'px');
}}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
