'use strict';
// Browser-entry synthetic test. Replaces Firebase adapter only in Playwright routes;
// no real auth requests, account credentials or hosted database writes.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(process.env.CB_ROOT||path.join(__dirname,'..'));
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.css':'text/css'};
const server=http.createServer((req,res)=>{const file=path.resolve(root,new URL(req.url,'http://test').pathname.slice(1)||'index.html');if(!file.startsWith(root+'/')||!types[path.extname(file)]){res.writeHead(404);return res.end()};try{res.writeHead(200,{'Content-Type':types[path.extname(file)],'Cache-Control':'no-store'});res.end(fs.readFileSync(file))}catch{res.writeHead(404);res.end()}});
const MOCK=`
export const MAX_BYTES=900000;
export const FIREBASE_UID=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
export const configured=c=>c.releaseEnabled===true;
const userFor=uid=>({uid,email:uid+'-long-synthetic-address-for-responsive-testing@example.invalid'});
let current=localStorage.getItem('test-user')?userFor(localStorage.getItem('test-user')):null,listener=null,rows=new Map(JSON.parse(localStorage.getItem('test-rows')||'[]')),next='syntheticA',calls=[];let offline=localStorage.getItem('test-offline')==='yes',fail=false;const persist=()=>localStorage.setItem('test-rows',JSON.stringify([...rows]));
const copy=x=>JSON.parse(JSON.stringify(x));
window.__fbTest={rows,calls,badSession:()=>localStorage.setItem('test-invalid','yes'),goodSession:()=>localStorage.removeItem('test-invalid'),next(){next='syntheticB'},fail(){fail=true},offline(){offline=true;localStorage.setItem('test-offline','yes')},online(){offline=false;localStorage.removeItem('test-offline')}};
export async function bootFirebase(){
 calls.push('boot');
 const check=id=>{if(id!==current?.uid)throw Error('unauthorized')};
 return {ready:async()=>{},current:()=>current,subscribe:cb=>{listener=cb;return()=>{listener=null}},
 signIn:async()=>{calls.push('Google popup');if(fail||offline){fail=false;throw Object.assign(Error('network'),{code:'auth/network-request-failed'})}current=userFor(next);localStorage.setItem('test-user',next);listener(current)},signOut:async()=>{current=null;localStorage.removeItem('test-user');listener(null)},
 verify:async user=>{check(user.uid);if(localStorage.getItem('test-invalid')==='yes')throw Error('Invalid mock session');return user.uid},
 backend:async uid=>({read:async id=>{check(id);if(offline)throw Error('offline');return rows.has(id)?copy(rows.get(id)):null},
 create:async(id,payload)=>{check(id);if(rows.has(id))return null;const r={user_id:id,revision:1,payload:copy(payload)};rows.set(id,r);persist();return copy(r)},
 cas:async(id,rev,payload)=>{check(id);if(rows.get(id)?.revision!==rev)return null;const r={user_id:id,revision:rev+1,payload:copy(payload)};rows.set(id,r);persist();return copy(r)},watch:()=>()=>{} })};
}
`;
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CB_CHROMIUM?{executablePath:process.env.CB_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
try{
for(const theme of ['light','dark'])for(const width of [390,820,1366]){
 const context=await browser.newContext({viewport:{width,height:900},colorScheme:theme,serviceWorkers:'block',acceptDownloads:true});const page=await context.newPage(),errs=[];let enabled=false;
 page.on('pageerror',e=>errs.push(e.message));page.on('dialog',d=>d.accept());
 const output=path.join(root,'account-polish-preview');fs.mkdirSync(output,{recursive:true});
 async function capture(name){
  const geometry=await page.evaluate(()=>{const w=document.documentElement.clientWidth,items=[...document.querySelectorAll('#account-panel .account-card,#account-panel button,#account-panel input[type=file],#account-panel .account-identity,.settings-grid>.card,.settings-group-title')].filter(e=>e.getClientRects().length);return {w,scroll:document.documentElement.scrollWidth,off:items.filter(e=>{const r=e.getBoundingClientRect();return r.left<-2||r.right>w+2}).map(e=>e.className+' '+e.textContent.slice(0,40))}});
  assert(geometry.scroll<=geometry.w+2,'App horizontal overflow: '+JSON.stringify(geometry));assert.deepEqual(geometry.off,[],'Clipped account or settings controls');assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  if(theme==='dark')await page.screenshot({path:path.join(output,width+'-'+name+'.png'),fullPage:true,animations:'disabled'});
 }
 await context.route('**/*',async route=>{const url=route.request().url();if(url.endsWith('/auth/firebase-config.mjs'))return route.fulfill({contentType:'text/javascript',body:'export default {releaseEnabled:'+enabled+'}'});
 if(new URL(url).pathname.endsWith('/auth/firebase-adapter.mjs'))return route.fulfill({contentType:'text/javascript',body:MOCK});
 if(!url.startsWith(origin))return route.abort();return route.continue()});
 await page.addInitScript(()=>{if(location.origin==='null'||localStorage.getItem('college-buddy-rebuild:v2'))return;const subjects=[{id:'synthetic',name:'Synthetic paper',code:'T',target:75}];const mk=(n,y)=>Array.from({length:n},(_,i)=>({subjectId:'synthetic',date:new Date(Date.UTC(y,0,1+i)).toISOString().slice(0,10),status:i%3?'present':'absent'}));const semester={start:'',end:'',first:'',last:''};const data={subjects,records:mk(600,2024),exams:[],tasks:[],slots:[],holidays:[],marks:[],gpa:[],history:[],semester,readNotices:[],corrections:[]};localStorage.setItem('college-buddy-rebuild:v2',JSON.stringify({version:2,profile:{name:'Synthetic Guest',college:'Test College',semester:'7',target:75,theme:'light',roll:'guest-only'},...data,archives:[{id:'6',data:{...data,records:mk(144,2023)}}]}))});
 async function settings(){await page.locator('[data-action=menu]').click();await page.locator('[data-action=settings]').click()}
 await page.goto(origin+'/?account=1#stats');await page.getByText('Google sign-in is unavailable.',{exact:true}).waitFor();
 assert.equal(await page.locator('#nav .nav-btn').count(),0);assert.equal(await page.getByRole('button',{name:'Continue with Google'}).count(),0);assert.equal(await page.locator('.account-status-box[data-mode=not-configured]').count(),1);assert.equal(await page.locator('.account-identity-email').count(),0);
 enabled=true;await page.reload();await page.getByRole('button',{name:'Continue with Google'}).waitFor();
 assert.equal(await page.title(),'AttendWise · Academic Companion');
 assert.equal(await page.locator('.account-auth-brand .account-kicker').innerText(),'AttendWise');
 assert.equal(await page.locator('.account-auth-brand .account-byline').innerText(),'Run by Parvizul');
 assert.equal(await page.locator('#nav .nav-btn').count(),0);assert.equal(await page.locator('.header').isVisible(),false);assert.equal(await page.getByRole('button',{name:'Continue as guest'}).count(),0);
 assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'dark');assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 assert.equal(await page.locator('.account-status-box[data-mode=sign-in-required] [role=status]').textContent(),'Sign in required');
 assert.equal(await page.locator('.account-privacy-note').count(),1);assert.equal(await page.locator('.account-identity-email').count(),0);await capture('login');
 // Failed login stays locked; no local flag or query-string bypass.
 await page.evaluate(()=>window.__fbTest.fail());const google=page.getByRole('button',{name:'Continue with Google'});await google.focus();await google.press('Enter');await page.getByRole('alert').waitFor();
 assert.equal(await google.evaluate(e=>document.activeElement===e),true,'Keyboard focus restored after failed Google popup');assert.equal(await page.locator('.account-identity-email').count(),0);await capture('login-error');
 assert.equal(await page.locator('#nav .nav-btn').count(),0);await page.getByRole('button',{name:'Continue with Google'}).click();
 await page.getByRole('button',{name:'Back up my existing attendance'}).waitFor();
 assert.equal(await page.locator('.account-setup h2').textContent(),'Set up your attendance');
 assert.match(await page.locator('.account-identity-email').textContent(),/^syntheticA-/);
 assert.equal(await page.locator('#account-panel input[type=file]').count(),1);await capture('setup');
 assert.equal(await page.evaluate(()=>window.__fbTest.rows.size),0);
 assert.equal(await page.evaluate(()=>window.__fbTest.calls.at(-1)),'Google popup');
 assert.equal(await page.getByRole('button',{name:'Continue with GitHub'}).count(),0);
 const original=await page.evaluate(()=>localStorage.getItem('college-buddy-rebuild:v2'));
 await page.getByRole('button',{name:'Back up my existing attendance'}).click();await page.getByRole('button',{name:'Home',exact:true}).waitFor();await settings();
 await page.getByText('Cloud backup verified.',{exact:true}).waitFor();
 assert.deepEqual(await page.locator('.settings-group-title').allTextContents(),['Workspace','Account & data','Appearance & help']);
 assert.equal(await page.locator('.account-status-box[data-mode=synced] [role=status]').textContent(),'Cloud backup verified.');
 assert.match(await page.locator('.account-identity-email').textContent(),/^syntheticA-/);
 const recovery=page.getByRole('button',{name:'Recover previous attendance'});assert.equal(await recovery.getAttribute('aria-expanded'),'false');
 // Account-state redraws can replace the disclosure between locator focus and key dispatch.
 const recoveryNode=await recovery.elementHandle();await recovery.focus();
 await page.waitForFunction(()=>{const e=document.activeElement;return e?.dataset.accountAction==='previous-recovery'&&!e.disabled&&e.getAttribute('aria-expanded')==='false'&&e.textContent.trim()==='Recover previous attendance'&&document.querySelector('.account-status-box')?.dataset.mode==='synced'},{},{timeout:5000});
 await page.keyboard.press('Enter');const hide=page.getByRole('button',{name:'Hide previous account recovery'});
 assert.equal(await hide.getAttribute('aria-expanded'),'true');assert.equal(await page.locator('#account-recovery-panel').isVisible(),true);
 await page.waitForFunction(()=>{const e=document.activeElement;return e?.getAttribute('aria-expanded')==='true'&&e.textContent.trim()==='Hide previous account recovery'&&!e.disabled},{},{timeout:5000});
 assert.equal(await hide.evaluate(e=>document.activeElement===e),true,'Disclosure keyboard focus preserved');
 assert.equal(await hide.evaluate((e,original)=>e===original&&original.isConnected,recoveryNode),true,'Native activation keeps the original disclosure DOM button');
 await page.evaluate(()=>accountStatus(accountModel));
 assert.equal(await hide.evaluate(e=>document.activeElement===e),true,'Focused disclosure survives account-status redraw');
 assert.equal(await hide.evaluate((e,original)=>e===original&&original.isConnected,recoveryNode),true,'Equivalent status does not replace the focused button');
 await page.evaluate(()=>{lastFocus=document.querySelector('#more');document.querySelector('#dlg').dispatchEvent(new Event('close'))});
 assert.equal(await hide.evaluate(e=>document.activeElement===e),true,'A delayed dialog close cannot steal newer keyboard focus');
 await hide.press('Enter');assert.equal(await page.locator('#account-recovery-panel').isVisible(),false);assert.equal(await recovery.evaluate((e,original)=>e===original&&document.activeElement===e,recoveryNode),true,'Collapsed disclosure keeps keyboard focus and identity');await capture('settings');
 await page.locator('[data-action=menu]').click();await page.locator('[data-action=account-open]').click();await page.locator('.account-entry h1').waitFor();assert.match(await page.locator('.account-identity-email').textContent(),/^syntheticA-/);await capture('account-entry');await page.getByRole('button',{name:'Back to Home'}).click();await settings();
 assert.equal(await page.locator('.brandtext h1').innerText(),'AttendWise');
 assert.equal(await page.locator('.brandtext small').innerText(),'Run by Parvizul');
 assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');assert.equal(await page.locator('form[data-form=theme]').count(),0);assert.equal(await page.evaluate(()=>document.querySelector('meta[name=theme-color]').content),'#171717');
 await page.getByRole('heading',{name:'About AttendWise',exact:true}).waitFor();
 await page.locator('[data-action=menu]').click();await page.locator('dialog [data-action=share-app]').click();
 await page.getByRole('heading',{name:'Share AttendWise',exact:true}).waitFor();
 assert.equal(await page.getByRole('link',{name:'Open AttendWise ↗'}).getAttribute('href'),'https://hoqueparvizul-commits.github.io/college-buddy/');
 assert.equal(await page.getByRole('img',{name:'Scan QR code to open AttendWise'}).count(),1);
 await page.locator('dialog [data-action=close]').click();
 const verify=await page.evaluate(()=>[...window.__fbTest.rows.values()][0].payload);
 assert.equal(verify.profile.theme,'light','legacy profile preference not rewritten');assert.equal(verify.records.length,600);assert.equal(verify.archives[0].data.records.length,144);assert.equal(verify.profile.roll,undefined);assert.equal(await page.evaluate(()=>localStorage.getItem('college-buddy-rebuild:v2')),original);
 // Close/reopen in the same browser profile, using only the synthetic SDK persistence.
 await page.goto('about:blank');
 const reopened=await context.newPage();
 await reopened.addInitScript(()=>{window.__loginFlash=false;new MutationObserver(()=>{if([...document.querySelectorAll('button')].some(e=>e.textContent.includes('Continue with Google')))window.__loginFlash=true}).observe(document,{childList:true,subtree:true})});
 await reopened.goto(origin+'/');await reopened.getByRole('button',{name:'Home',exact:true}).waitFor();
 assert.equal(await reopened.evaluate(()=>window.__loginFlash),false,'Durable verified session reopens without login screen');
 assert.deepEqual(await reopened.evaluate(()=>{const p=JSON.parse(localStorage.getItem('college-buddy:firebase:v1:syntheticA')).payload;return [p.records.length,p.archives[0].data.records.length]}),[600,144]);
 await reopened.evaluate(()=>window.__fbTest.badSession());await reopened.reload();await reopened.locator('.account-status-box[data-mode=auth-or-storage-error]').waitFor();
 assert.equal(await reopened.locator('#nav .nav-btn').count(),0);assert.equal(await reopened.getByRole('button',{name:'Continue with Google'}).count(),0);
 await reopened.evaluate(()=>window.__fbTest.goodSession());await reopened.getByRole('button',{name:'Retry connection'}).click();await reopened.getByRole('button',{name:'Home',exact:true}).waitFor();await reopened.close();
 await page.goto(origin+'/');await page.getByRole('button',{name:'Home',exact:true}).waitFor();await settings();
 // QR remains canonical and no unrelated primary login.
 await page.evaluate(()=>window.__fbTest.offline());await page.reload();await page.getByRole('button',{name:'Home',exact:true}).waitFor();await settings();await page.getByText('Cloud unavailable. Private local changes remain on this device.',{exact:true}).waitFor();assert.equal(await page.locator('.account-status-box[data-mode=offline-or-error]').count(),1);await capture('offline');await page.evaluate(()=>window.__fbTest.online());
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('college-buddy:firebase:v1:syntheticA')).payload.records.length),600);
 await page.getByRole('button',{name:'Sign out',exact:true}).click();await page.getByRole('button',{name:'Continue with Google'}).waitFor();assert.equal(await page.locator('#nav .nav-btn').count(),0);assert.equal(await page.locator('.account-identity-email').count(),0);
 await page.reload();await page.getByRole('button',{name:'Continue with Google'}).waitFor();assert.equal(await page.locator('#nav .nav-btn').count(),0);

 await page.evaluate(()=>window.__fbTest.next());await page.getByRole('button',{name:'Continue with Google'}).click();await page.getByRole('button',{name:'Start empty account'}).waitFor();assert.match(await page.locator('.account-identity-email').textContent(),/^syntheticB-/);
 // Explicit file import into a different, empty, verified account. Source must remain unchanged.
 // Malformed backup slot IDs must never reach the confirmation, cloud or local data mutation.
 let invalidBackupDialogs=0;const countInvalidDialogs=()=>invalidBackupDialogs++;page.on('dialog',countInvalidDialogs);
 const originalRows=await page.evaluate(()=>JSON.stringify([...window.__fbTest.rows]));
 const invalidClass=(id,start,end)=>({id,subjectId:'synthetic',day:1,start,end,room:'A',effectiveFrom:'2026-12-01'});
 for(const archived of [false,true])for(const defect of [{id:'same'},{id:''},{day:1.5},{start:'25:00'},{end:'09:00'},{end:'10:00'}]){
  const bad=JSON.parse(original),target=archived?bad.archives[0].data:bad;target.slots=[invalidClass('same','09:00','10:00'),{...invalidClass('other','10:00','11:00'),...defect}];
  const fileInput=page.locator('#account-panel input[type=file]'),originalInput=await fileInput.elementHandle();
  await fileInput.setInputFiles({name:'malformed-attendance.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});
  await page.waitForFunction(input=>!input.isConnected,originalInput,{timeout:5000});
  await page.getByText('Backup contains invalid data, duplicate or empty class IDs, invalid recorded class IDs, invalid weekly class days or times, missing subject IDs, or impossible calendar dates. Original kept; no attendance was copied.',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>JSON.stringify([...window.__fbTest.rows])),originalRows);
  assert.equal(await page.evaluate(()=>localStorage.getItem('college-buddy-rebuild:v2')),original);
  assert.equal(invalidBackupDialogs,0);
 }
 for(const archived of [false,true])for(const id of ['', '   ']){
  const bad=JSON.parse(original),target=archived?bad.archives[0].data:bad,old=target.subjects[0].id;target.subjects[0].id=id;
  for(const key of ['records','slots','exams','tasks','marks','corrections'])for(const row of target[key]||[])if(row.subjectId===old)row.subjectId=id;
  const fileInput=page.locator('#account-panel input[type=file]'),originalInput=await fileInput.elementHandle();
  await fileInput.setInputFiles({name:'malformed-subject.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});
  await page.waitForFunction(input=>!input.isConnected,originalInput,{timeout:5000});
  await page.getByText('Backup contains invalid data, duplicate or empty class IDs, invalid recorded class IDs, invalid weekly class days or times, missing subject IDs, or impossible calendar dates. Original kept; no attendance was copied.',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>JSON.stringify([...window.__fbTest.rows])),originalRows);
  assert.equal(await page.evaluate(()=>localStorage.getItem('college-buddy-rebuild:v2')),original);
  assert.equal(invalidBackupDialogs,0);
 }
 for(const archived of [false,true])for(const id of ['   ', '\t']){
  const bad=JSON.parse(original),target=archived?bad.archives[0].data:bad;
  target.records[0].slotId=id;
  const fileInput=page.locator('#account-panel input[type=file]'),originalInput=await fileInput.elementHandle();
  await fileInput.setInputFiles({name:'malformed-record-slot.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});
  await page.waitForFunction(input=>!input.isConnected,originalInput,{timeout:5000});
  await page.getByText('Backup contains invalid data, duplicate or empty class IDs, invalid recorded class IDs, invalid weekly class days or times, missing subject IDs, or impossible calendar dates. Original kept; no attendance was copied.',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>JSON.stringify([...window.__fbTest.rows])),originalRows);
  assert.equal(await page.evaluate(()=>localStorage.getItem('college-buddy-rebuild:v2')),original);
  assert.equal(invalidBackupDialogs,0);
 }
 page.off('dialog',countInvalidDialogs);
 console.log('PASS invalid active and archived class IDs/days/times blocked before confirmation '+width+' '+theme);
 await page.locator('#account-panel input[type=file]').setInputFiles({name:'synthetic-attendance.json',mimeType:'application/json',buffer:Buffer.from(original)});
 await page.getByRole('button',{name:'Home',exact:true}).waitFor();await settings();await page.getByText('Cloud backup verified.',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>[...window.__fbTest.rows.values()][1].payload.records.length),600);
 assert.equal(await page.evaluate(()=>[...window.__fbTest.rows.values()][1].payload.archives[0].data.records.length),144);
 assert.equal(await page.evaluate(()=>localStorage.getItem('college-buddy-rebuild:v2')),original);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(errs,[]);
 await context.close();console.log('PASS synthetic Google-only auth, 744 records across semesters, explicit backup import, distinct private accounts, viewport '+width+' '+theme);
}
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
