'use strict';
// Synthetic authenticated UI fixture used only in intercepted test requests.
const SYNTHETIC_WORKSPACE_MODULE = 'const payload=readGuestSafely();connectAccount({save:async value=>localStorage.setItem("college-buddy-rebuild:v2",JSON.stringify(value))},container=>model=>{container.textContent="Synthetic authenticated workspace"});accountSwitch({scope:"account",payload,editable:true});accountStatus({scope:"account",mode:"synced",signedIn:true});';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=__dirname,bug=process.env.CB_EXPECT_REPORT_FILTER_BUG==='1';
const server=http.createServer((req,res)=>{let n=new URL(req.url,'http://local').pathname.slice(1)||'index.html',p=path.resolve(root,n);try{let mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/manifest+json'}[path.extname(p)];if(!p.startsWith(root+'/')||!mime)throw Error();res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'});res.end(fs.readFileSync(p))}catch{res.writeHead(404);res.end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;const browser=await chromium.launch({headless:true,...(process.env.CB_CHROMIUM?{executablePath:process.env.CB_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
try{for(const width of bug?[390]:[390,768,1363]){
 const ctx=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Kolkata',serviceWorkers:'block'}),page=await ctx.newPage(),err=[];
 page.on('pageerror',e=>err.push(e.message)); page.on('dialog',d=>d.accept());
 await page.route('**/*',route=>{let url=route.request().url();if(url.includes('/auth/app-account.mjs'))return route.fulfill({contentType:'text/javascript',body:SYNTHETIC_WORKSPACE_MODULE});if(!url.startsWith(origin))return route.abort();return route.continue()});
 await page.addInitScript(()=>{const subjects=[{id:'a',name:'Synthetic A',code:'A',target:75},{id:'b',name:'Synthetic B',code:'B',target:75}],records=[{subjectId:'a',date:'2026-01-01',status:'present'},{subjectId:'b',date:'2026-01-02',status:'present'},{subjectId:'b',date:'2026-01-03',status:'absent'}];localStorage.setItem('college-buddy-rebuild:v2',JSON.stringify({version:2,profile:{name:'Synthetic',college:'Test',semester:'7',target:75,theme:'light'},subjects,records,slots:[],exams:[],tasks:[],holidays:[],marks:[],gpa:[],history:[],semester:{start:'',end:'',first:'',last:''},readNotices:[],corrections:[],archives:[]}));});
 await page.goto(origin);await page.getByRole('button',{name:'Stats',exact:true}).click();
 await page.locator('[data-action=report-toggle]').click();await page.locator('#report-subject').selectOption('a');
 assert.equal(await page.locator('.report-record').count(),1);
 await page.getByRole('button',{name:'Subjects',exact:true}).click();await page.locator('[data-action=subject-edit][data-id=a]').click();
 await page.locator('[data-action=subject-delete]').click();
 await page.getByRole('button',{name:'Stats',exact:true}).click();
 if(!(await page.locator('#report-subject').count()))await page.locator('[data-action=report-toggle]').click();
 assert.equal(await page.locator('#report-subject').inputValue(),'');
 const rows=await page.locator('.report-record').count();
 if(bug){assert.equal(rows,0);assert.equal(await page.evaluate(()=>reportSubject),'a');console.log('REPRODUCED deleted-subject hidden filter: UI All subjects, zero rows despite two surviving marks');await ctx.close();continue}
 assert.equal(rows,2);assert.equal(await page.evaluate(()=>reportSubject),'');
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('college-buddy-rebuild:v2')).records.length),2);
 assert.ok((await page.evaluate(()=>attendanceCsv())).includes('Synthetic B'));

 // v29: an inverted custom range is an error, not an exportable empty report.
 const stableRecords=await page.evaluate(()=>JSON.parse(localStorage.getItem('college-buddy-rebuild:v2')).records);
 await page.locator('#report-period').selectOption('custom');
 await page.locator('#report-from').fill('2026-01-04');await page.locator('#report-to').fill('2026-01-01');
 const dateWarning=page.getByRole('alert').filter({hasText:'End date must follow start date.'});
 await dateWarning.waitFor();const csvButton=page.getByRole('button',{name:'CSV',exact:true}),printButton=page.getByRole('button',{name:'Print / PDF',exact:true});
 assert.equal(await csvButton.isEnabled(),false);assert.equal(await printButton.isEnabled(),false);
 assert.equal(await page.locator('.report-record').count(),0);
 assert.equal(await page.locator('#attendance-detail .attendance-trend').count(),0,'invalid report must not expose out-of-range chart data');
 let downloads=0;page.on('download',()=>downloads++);
 await page.evaluate(()=>{window.__printCalls=0;window.print=()=>{window.__printCalls++;window.__printedRecordCount=document.querySelectorAll('.report-record').length;window.__printedTrendCounts=[...document.querySelectorAll('#attendance-detail .attendance-trend')].map(e=>[...e.querySelectorAll('.trend-column small:last-child')].map(x=>x.textContent));window.dispatchEvent(new Event('afterprint'))}});
 await page.evaluate(()=>{downloadAttendanceReport();printReport()});
 assert.equal(await page.evaluate(()=>window.__printCalls),0);assert.equal(downloads,0);
 await page.locator('#report-from').fill('2026-01-02');await page.locator('#report-to').fill('2026-01-02');
 assert.equal(await dateWarning.count(),0);assert.equal(await csvButton.isEnabled(),true);assert.equal(await printButton.isEnabled(),true);
 assert.equal(await page.locator('.report-record').count(),1);
 const chartCounts=await page.locator('#attendance-detail .attendance-trend').evaluateAll(es=>es.map(e=>[...e.querySelectorAll('.trend-column small:last-child')].map(x=>x.textContent)));assert.deepEqual(chartCounts,[['0/0','0/0','0/0','0/0','0/0','1/1'],['0/0','0/0','0/0','0/0','0/0','1/1']]);
 const [filteredDownload]=await Promise.all([page.waitForEvent('download'),csvButton.click()]);
 assert.match(filteredDownload.suggestedFilename(),/^attendwise-attendance-.*\.csv$/);const csv=fs.readFileSync(await filteredDownload.path(),'utf8');assert.ok(csv.includes('2026-01-02'));assert.ok(csv.includes('Synthetic B'));assert.ok(!csv.includes('2026-01-03'));assert.equal(downloads,1);
 await printButton.click();assert.equal(await page.evaluate(()=>window.__printCalls),1);assert.equal(await page.evaluate(()=>window.__printedRecordCount),1);assert.deepEqual(await page.evaluate(()=>window.__printedTrendCounts),chartCounts);
 await page.locator('#report-to').fill('2026-01-04');await page.locator('#report-from').fill('2026-01-04');
 assert.equal(await dateWarning.count(),0);assert.equal(await csvButton.isEnabled(),true);assert.equal(await printButton.isEnabled(),true);assert.equal(await page.locator('.report-record').count(),0);assert.deepEqual(await page.locator('#attendance-detail .attendance-trend').evaluateAll(es=>es.map(e=>[...e.querySelectorAll('.trend-column small:last-child')].map(x=>x.textContent))),[Array(6).fill('0/0'),Array(6).fill('0/0')]);
 await page.locator('#report-period').selectOption('all');assert.equal(await page.locator('.report-record').count(),2);
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('college-buddy-rebuild:v2')).records),stableRecords);
 // v39: a correctly configured future semester has not begun, not an invalid range.
 const dated=await page.evaluate(()=>({now:today(),tomorrow:addDays(today(),1),end:addDays(today(),30)}));
 const setSemester=async start=>{
  await page.getByRole('button',{name:'More options',exact:true}).click();
  await page.locator('dialog [data-action=settings]').click();
  await page.locator('[data-action=semester]').click();
  const form=page.locator('form[data-form=semester]');
  await form.locator('[name=start]').fill(start);
  await form.locator('[name=end]').fill(dated.end);
  await form.getByRole('button',{name:'Save',exact:true}).click();
  await page.getByRole('button',{name:'Stats',exact:true}).click();
  if(!await page.locator('#report-period').count())await page.locator('[data-action=report-toggle]').click();
  await page.locator('#report-period').selectOption('semester');
 };
 await setSemester(dated.tomorrow);
 const futureMessage=page.locator('#attendance-detail [role=status]').filter({hasText:'This semester begins'});
 await futureMessage.waitFor();
 assert.equal(await dateWarning.count(),0);assert.equal(await page.locator('.report-record').count(),0);
 assert.equal(await csvButton.isEnabled(),false);assert.equal(await printButton.isEnabled(),false);
 assert.equal(await page.locator('#attendance-detail').getByRole('heading',{name:'Weekly trend',exact:true}).count(),0);
 await page.evaluate(()=>{downloadAttendanceReport();printReport()});
 assert.equal(await page.evaluate(()=>window.__printCalls),1);assert.equal(downloads,1);
 await page.locator('#report-period').selectOption('all');assert.equal(await page.locator('.report-record').count(),2);
 assert.equal(await csvButton.isEnabled(),true);
 await setSemester(dated.now);assert.equal(await futureMessage.count(),0);assert.equal(await dateWarning.count(),0);
 assert.equal(await csvButton.isEnabled(),true);assert.equal(await printButton.isEnabled(),true);
 assert.equal(await page.locator('.report-record').count(),stableRecords.filter(r=>r.date===dated.now).length);
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('college-buddy-rebuild:v2')).records),stableRecords);
 console.log('PASS valid future semester state, disabled premature report, start-today boundary, preserved all-time records '+width+'px');
 // About must always report the exact service worker cache version.
 const cacheVersion=fs.readFileSync(path.join(root,'sw.js'),'utf8').match(/const CACHE='college-buddy-rebuild-v(\d+)'/);assert.ok(cacheVersion);
 await page.getByRole('button',{name:'More options',exact:true}).click();await page.locator('dialog [data-action=settings]').click();
 await page.getByText('Version '+cacheVersion[1]+' · Run by Parvizul',{exact:true}).waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 console.log('PASS invalid dates block export and print, corrected/empty reports, preserved marks and current About version '+width+'px');
 assert.deepEqual(err,[]);await ctx.close();console.log('PASS deleted subject report filter reset, surviving records and CSV '+width+'px');
}}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
