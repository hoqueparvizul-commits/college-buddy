'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=__dirname,bug=process.env.CB_EXPECT_REPORT_FILTER_BUG==='1';
const server=http.createServer((req,res)=>{let n=new URL(req.url,'http://local').pathname.slice(1)||'index.html',p=path.resolve(root,n);try{let mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/manifest+json'}[path.extname(p)];if(!p.startsWith(root+'/')||!mime)throw Error();res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'});res.end(fs.readFileSync(p))}catch{res.writeHead(404);res.end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;const browser=await chromium.launch({headless:true,...(process.env.CB_CHROMIUM?{executablePath:process.env.CB_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
try{for(const width of bug?[390]:[390,768,1363]){
 const ctx=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Kolkata',serviceWorkers:'block'}),page=await ctx.newPage(),err=[];
 page.on('pageerror',e=>err.push(e.message)); page.on('dialog',d=>d.accept());
 await page.route('**/*',route=>{let url=route.request().url();if(url.endsWith('/auth/firebase-config.mjs'))return route.fulfill({contentType:'text/javascript',body:'export default {releaseEnabled:false}'});if(!url.startsWith(origin))return route.abort();return route.continue()});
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
 assert.deepEqual(err,[]);await ctx.close();console.log('PASS deleted subject report filter reset, surviving records and CSV '+width+'px');
}}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
