'use strict';
// Synthetic authenticated UI fixture used only in intercepted test requests.
const SYNTHETIC_WORKSPACE_MODULE = 'const payload=readGuestSafely();connectAccount({save:async value=>localStorage.setItem("college-buddy-rebuild:v2",JSON.stringify(value))},container=>model=>{container.textContent="Synthetic authenticated workspace"});accountSwitch({scope:"account",payload,editable:true});accountStatus({scope:"account",mode:"synced",signedIn:true});';
/* Synthetic-only UI preview / regression. Never reads any actual student account or private backup. */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(process.env.CB_ROOT||'.');
const output=path.resolve(process.env.CB_PREVIEW_DIR||'college-buddy-preview');
const publicFiles=new Set(['index.html','sw.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','auth/app-account.mjs','auth/firebase-config.mjs','auth/firebase-adapter.mjs','auth/firebase-bridge.mjs','auth/google-account-settings.mjs','auth/legacy-recovery.mjs','auth/legacy-config.mjs','auth/legacy-recovery-config.mjs','auth/account-bridge.mjs','auth/account-settings.mjs','auth/sync-core.mjs']);
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
 const loc=new URL(req.url,'http://localhost'),file=loc.pathname==='/'?'index.html':loc.pathname.replace(/^\//,'');
 if(!publicFiles.has(file)){res.writeHead(404);res.end('Not found');return}
 try{const bin=fs.readFileSync(path.join(root,file));res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bin)}catch{res.writeHead(404);res.end('Not found')}
});
const listen=()=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>resolve('http://127.0.0.1:'+server.address().port))});
const close=()=>new Promise(resolve=>server.close(()=>resolve()));
async function seed(page,origin){
 await page.addInitScript(({expectedOrigin})=>{
  if(location.origin!==expectedOrigin||sessionStorage.getItem('cb-preview-seeded'))return;
  const dayISO=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const offset=n=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return dayISO(d)};
  const subjects=['Contemporary Political Theory','Public Institutions in India','Advanced Public Administration','Research Methodology I','Political Ideas'].map((name,i)=>({id:'p'+i,name,code:'PSC-'+(701+i),target:75}));
  const records=Array.from({length:744},(_,i)=>({subjectId:'p'+(i%5),date:offset(-Math.floor(i/5)-2),status:i<469?'present':i<544?'absent':'cancelled'}));
  const weekday=new Date().getDay();
  const slots=subjects.map((x,i)=>({id:'slot'+i,subjectId:x.id,day:(weekday+Math.floor(i/3))%7,start:String(8+i).padStart(2,'0')+':00',end:String(9+i).padStart(2,'0')+':00',room:'Room '+(i+1)}));
  const state={version:2,profile:{name:'Synthetic preview',college:'Example College',semester:'7',target:75,theme:'light'},subjects,records,exams:[],tasks:[],slots,holidays:[{id:'sample-vacation',title:'Example vacation',date:offset(7),end:offset(9)}],marks:[],gpa:[],history:[],semester:{start:offset(-180),end:offset(90),first:offset(-180),last:offset(85)},readNotices:[],corrections:[],archives:[]};
  localStorage.setItem('college-buddy-rebuild:v2',JSON.stringify(state));sessionStorage.setItem('cb-preview-seeded','1');
 },{expectedOrigin:origin});
}
async function screenshot(page,width,view){
 if(width===360)return;
 const name=width+'-'+view;const file=path.join(output,name+'.jpg');
 let bytes=await page.screenshot({path:file,type:'jpeg',quality:64,animations:'disabled'});
 assert(bytes.length<250000,'Preview image too large: '+name);
 if(process.env.CB_PREVIEW_LOG==='1'){
  const encoded=bytes.toString('base64'),chunk=3000;
  console.log('CBPREVIEW-BEGIN '+name+' '+bytes.length);
  for(let i=0;i<encoded.length;i+=chunk)console.log('CBPREVIEW '+name+' '+String(i/chunk).padStart(4,'0')+' '+encoded.slice(i,i+chunk));
  console.log('CBPREVIEW-END '+name);
 }
}
async function go(page,id){await page.locator('nav[aria-label="Primary navigation"] button[data-id="'+id+'"]').click();await page.locator('nav[aria-label="Primary navigation"] button[data-id="'+id+'"][aria-current="page"]').waitFor();await page.evaluate(()=>window.scrollTo(0,0))}
async function checkLayout(page,width,view){
 // Theme/navigation redraw replaces the logo image; wait for decoding before asserting.
 await page.waitForFunction(()=>{const img=document.querySelector('#logo img');return !!(img?.complete&&img.naturalWidth>0)},{},{timeout:5000});
 let dims=await page.evaluate(()=>{
  const boxes=[...document.querySelectorAll('main .card, main .mark, main .card-head, main .day, main .date-row button, .header-inner, .nav-btn')].filter(e=>e.getClientRects().length);
  return {viewport:innerWidth,vw:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,off:boxes.filter(e=>{const b=e.getBoundingClientRect();return b.left < -2||b.right>document.documentElement.clientWidth+2}).map(e=>e.className+' '+e.textContent.slice(0,45)).slice(0,15),clipped:[...document.querySelectorAll('main .mark')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.textContent),logo:document.querySelector('#logo img')?.complete&&document.querySelector('#logo img')?.naturalWidth>0};
 });
 assert.equal(dims.viewport,width,view+' width');assert(dims.scroll<=width+2,view+' page overflow '+JSON.stringify(dims));assert.deepEqual(dims.off,[],view+' clipped boxes');assert.deepEqual(dims.clipped,[],view+' mark label clipping');assert(dims.logo,'Official logo asset missing');
}
async function main(){
 fs.mkdirSync(output,{recursive:true});const origin=await listen();let browser;
 try{
 browser=await chromium.launch({headless:true,...(process.env.CB_CHROMIUM?{executablePath:process.env.CB_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
 for(const width of [360,390,768,1363]){
  const height=width<500?844:900;
  const context=await browser.newContext({viewport:{width,height},timezoneId:'Asia/Kolkata',reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
  const page=await context.newPage();await page.route('**/auth/app-account.mjs*',route=>route.fulfill({contentType:'text/javascript',body:SYNTHETIC_WORKSPACE_MODULE}));const errors=[];page.on('pageerror',e=>errors.push(e.message));await seed(page,origin);
  await page.goto(origin,{waitUntil:'networkidle'});await page.locator('#logo img').waitFor();
  assert.equal(await page.locator('.nav-btn').count(),4);await page.locator('.attendance-dial').waitFor();
  assert((await page.locator('.hero-rate .stat').textContent()).includes('86.2%'));assert.equal(await page.locator('.planner-summary').count(),1);assert.equal(await page.locator('#attendance-planner').count(),0);
  assert.equal(await page.getByLabel('Dashboard filter').count(),0,'Removed dashboard filter bar');
  assert.equal(await page.locator('.dashboard-grid > .card').count(),4,'All sections remain available');
  assert.equal(await page.locator('.dashboard-grid > .card').first().locator('h3').textContent(),'Overall attendance');
  assert.equal(await page.locator('.home-semester-label').textContent(),'Sem 7');
  const headerGap=await page.evaluate(()=>document.querySelector('.dashboard-grid .hero').getBoundingClientRect().top-document.querySelector('.header').getBoundingClientRect().bottom);
  assert(headerGap<=16&&headerGap>=0,'No blank filter space: '+headerGap);

  await checkLayout(page,width,'home');await screenshot(page,width,'home');
  await go(page,'subjects');assert.equal(await page.locator('.subject-grid>.paper-card').count(),5);assert.equal(await page.locator('.date-row button[aria-pressed=true]').count(),1);
  if(width===1363){const rects=await page.locator('.subject-grid>.paper-card').evaluateAll(es=>es.slice(0,2).map(e=>e.getBoundingClientRect().x));assert(rects[1]>rects[0]+150,'Desktop should display two paper cards per row')}
  await checkLayout(page,width,'subjects');await screenshot(page,width,'subjects');
  await go(page,'calendar');assert.equal(await page.locator('.calendar-month').count(),1);assert.equal(await page.locator('.calendar-detail').count(),1);assert.equal(await page.locator('button.day[aria-pressed=true]').count(),1);
  await checkLayout(page,width,'calendar');await screenshot(page,width,'calendar');
  await go(page,'analytics');assert.equal(await page.locator('#attendance-planner').count(),1);assert.equal(await page.locator('.report-record').count(),0);assert.equal(await page.locator('.stats-four .metric').count(),4);
  await checkLayout(page,width,'stats');await screenshot(page,width,'stats');
  // Expanded report is 50 rows, but full CSV and print include all 744.
  await page.locator('[data-action=report-toggle]').click();assert.equal(await page.locator('.report-record').count(),50);
  assert((await page.locator('#report-page-status-top').textContent()).includes('1–50 of 744'));
  const pagedMetrics=await page.evaluate(()=>({nodes:document.querySelectorAll('*').length,height:document.documentElement.scrollHeight}));assert(pagedMetrics.nodes<1300,'Paginated report should not inflate DOM: '+JSON.stringify(pagedMetrics));console.log('College Buddy '+width+'px expanded report page: '+JSON.stringify(pagedMetrics));
  await page.locator('[data-action=report-page-next]').first().click();assert((await page.locator('#report-page-status-top').textContent()).includes('51–100 of 744'));
  await page.locator('#report-subject').selectOption('p0');assert((await page.locator('#report-page-status-top').textContent()).includes('1–50 of 149'));
  await page.locator('#report-subject').selectOption('');assert((await page.locator('#report-page-status-top').textContent()).includes('1–50 of 744'));
  await page.locator('[data-action=report-page-next]').first().click();
  const dlPromise=page.waitForEvent('download');await page.locator('[data-action=report-csv]').click();const dl=await dlPromise;const csv=fs.readFileSync(await dl.path(),'utf8');assert.equal(csv.trimEnd().split(/\r?\n/).length,745,'Header + every filtered record in CSV');
  await page.evaluate(()=>dispatchEvent(new Event('beforeprint')));assert.equal(await page.locator('.report-record').count(),744);assert.equal(await page.locator('.report-page-controls').count(),0);
  await page.evaluate(()=>dispatchEvent(new Event('afterprint')));assert.equal(await page.locator('.report-record').count(),50);assert((await page.locator('#report-page-status-top').textContent()).includes('51–100 of 744'));
  await page.locator('[data-action=report-toggle]').click();assert.equal(await page.locator('.report-record').count(),0);
  // Fixed dark-only appearance and unchanged legacy profile preference on every screen.
  await page.locator('#more').click();await page.locator('dialog button[data-action=settings]').click();assert.equal(await page.locator('form[data-form=theme]').count(),0);assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('college-buddy-rebuild:v2')).profile.theme),'light');
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');await checkLayout(page,width,'dark settings');
  for(const v of ['home','subjects','calendar','analytics']){await go(page,v);await checkLayout(page,width,'dark '+v)}
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('college-buddy-rebuild:v2')).records.length),744);
  const stats=await page.evaluate(()=>{let a=JSON.parse(localStorage.getItem('college-buddy-rebuild:v2')).records;return [a.filter(x=>x.status==='present').length,a.filter(x=>x.status==='absent').length,a.filter(x=>x.status==='cancelled').length]});assert.deepEqual(stats,[469,75,200]);
  assert.deepEqual(errors,[],'Uncaught page errors: '+errors.join('; '));console.log('PASS College Buddy preview '+width+'px: Home, Subjects, Calendar, Stats, dark theme, pagination, all 744 CSV/print rows, layout and record integrity.');await context.close();
  // Reproduce a newly started semester with zero attendance and no timetable.
  const empty=await browser.newContext({viewport:{width,height},timezoneId:'Asia/Kolkata',reducedMotion:'reduce',serviceWorkers:'block'});
  const ep=await empty.newPage();await ep.route('**/auth/app-account.mjs*',r=>r.fulfill({contentType:'text/javascript',body:SYNTHETIC_WORKSPACE_MODULE}));
  await ep.addInitScript(()=>{localStorage.setItem('college-buddy-rebuild:v2',JSON.stringify({version:2,profile:{name:'Synthetic empty',college:'Example College',semester:'8',target:75,theme:'dark'},subjects:Array.from({length:5},(_,i)=>({id:'e'+i,name:'Paper '+i,code:'P'+i,target:75})),records:[],slots:[],exams:[],tasks:[],holidays:[],marks:[],gpa:[],history:[],readNotices:[],corrections:[],semester:{start:'',end:'',first:'',last:''},archives:[]}))});
  await ep.goto(origin,{waitUntil:'networkidle'});await ep.locator('.hero-rate .no-marks').waitFor();
  assert.equal(await ep.locator('.hero-rate .stat').textContent(),'No marks yet');
  assert.equal(await ep.locator('.home-semester-label').textContent(),'Sem 8');
  assert.equal(await ep.locator('.daily-card [data-action=timetable]').count(),1);
  assert.equal(await ep.locator('.daily-card [data-action=timetable]').textContent(),'Set timetable');
  assert.equal(await ep.getByLabel('Dashboard filter').count(),0);
  assert.equal(await ep.locator('.daily-empty').count(),1);await checkLayout(ep,width,'empty semester home');await screenshot(ep,width,'empty-home');
  await ep.getByRole('button',{name:'Set timetable',exact:true}).click();await ep.locator('dialog[open]').waitFor();
  console.log('PASS empty semester dashboard '+width+'px: no filter gap, one timetable action, five papers and no marks.');await empty.close();
 }
 }finally{if(browser)await browser.close();await close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
