import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {FirebaseBridge} from './firebase-bridge.mjs';
import {attendanceProjection,cloudValidator} from './account-bridge.mjs';
const base='8e826f23cfe719cc07d8627a674a7479a68007c7';
const before=execFileSync('git',['show',base+':index.html'],{encoding:'utf8',maxBuffer:2e6});
const after=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
function contract(html){
 const start=html.indexOf("const LEGACY_KEY="),end=html.indexOf('function stats(records,id)',start),strict=html.match(/^function strictDate\(d\)\{[^\n]+\}$/m);
 assert(start>=0&&end>start&&strict,'actual app validation source available');
 const ctx=vm.createContext({structuredClone,Date,Math});
 vm.runInContext(html.slice(start,end)+'\n'+strict[0]+'\nthis.contract={validate:validState,upgrade:upgradeState,fresh,semesterData}',ctx);
 return ctx.contract;
}
const old=contract(before),{validate,upgrade,fresh,semesterData}=contract(after),copy=x=>JSON.parse(JSON.stringify(x));
const source=()=>{const x=copy(fresh());x.profile.semester='7';x.subjects=[{id:'paper',name:'Synthetic Paper',code:'TEST',target:75}];x.records=[{subjectId:'paper',date:'2024-02-29',status:'present'}];x.archives=[{id:'6',data:copy(semesterData(x))}];return x};
const good=source(),original=JSON.stringify(good);
assert(validate(good));assert(validate(good,true));assert(validate(fresh(),true));
const mutations={
 attendance:(s,d)=>{s.records[0].date=d},
 exam:(s,d)=>{s.exams=[{id:'e',title:'Test',date:d,time:'10:00',room:'A',subjectId:'paper'}]},
 task:(s,d)=>{s.tasks=[{id:'t',title:'Test',date:d,priority:'Low',done:false,subjectId:'paper'}]},
 holiday:(s,d)=>{s.holidays=[{id:'h',title:'Test',date:d}]},
 history:(s,d)=>{s.history=[{name:'Synthetic Paper',date:d,from:'unmarked',to:'present',at:'2026-01-01T12:00:00Z'}]},
 correction:(s,d)=>{s.corrections=[{id:'c',subjectId:'paper',date:d,slotId:'',reason:'Test',status:'Draft',decision:'',at:'2026-01-01T12:00:00Z'}]},
 semester:(s,d)=>{s.semester.start=d}
};
for(const bad of ['2026-02-31','2025-02-29','2026-04-31'])for(const [kind,mutate] of Object.entries(mutations))for(const archived of [false,true]){
 const s=source();mutate(archived?s.archives[0].data:s,bad);
 assert(old.validate(s),kind+' exact v35 accepts '+bad);
 assert(validate(s),kind+' lenient existing access preserved');
 assert.equal(validate(s,true),false,kind+' impossible date must reject in '+(archived?'archive':'active'));
}
for(const archived of [false,true]){
 const s=source(),part=archived?s.archives[0].data:s;part.holidays=[{id:'vac',title:'Synthetic range',date:'2026-02-28',end:'2026-02-31'}];
 assert.equal(validate(s,true),false,'bad holiday end');
 part.holidays=[{id:'vac',title:'Synthetic range',date:'2024-02-28',end:'2024-02-29'}];assert(validate(s,true),'valid leap range');
}
const legacy=source();legacy.records[0].date='2026-02-31';legacy.archives[0].data.records[0].date='2026-04-31';const legacyBytes=JSON.stringify(legacy);
const projected=attendanceProjection(legacy,validate,upgrade);
assert.equal(projected.records[0].date,'2026-02-31');assert.equal(projected.archives[0].data.records[0].date,'2026-04-31');assert(cloudValidator(validate,upgrade)(projected));assert.equal(JSON.stringify(legacy),legacyBytes);
function bridgeFor(blank=false){
 let projectCount=0,edits=0,imports=0,writes=0;
 const storage={getItem:()=>null,setItem:()=>{writes++}};
 const bridge=new FirebaseBridge({config:{releaseEnabled:false},storage,validate,upgrade,fresh,readGuest:()=>legacy});
 bridge.scope='account';bridge.mode=blank?'synced':'empty';bridge.userId='SyntheticFirebaseUID000000001';bridge.verifiedEmpty=!blank;
 const initial=blank?{dirty:false,payload:attendanceProjection(fresh(),validate,upgrade)}:null;
 bridge.controller={current:initial,importGuest:payload=>{imports++;bridge.controller.current={payload,dirty:true};return payload},edit:payload=>{edits++;bridge.controller.current={payload,dirty:true};return payload}};
 const actualProject=bridge.project.bind(bridge);bridge.project=x=>{projectCount++;return actualProject(x)};
 return {bridge,stats:()=>({projectCount,edits,imports,writes}),initial:JSON.stringify(initial)};
}
for(const blank of [false,true]){
 const {bridge,stats,initial}=bridgeFor(blank);
 for(const s of [legacy,...Object.values(mutations).map(fn=>{const v=source();fn(v.archives[0].data,'2026-04-31');return v})]){
  const bytes=JSON.stringify(s);
  assert.throws(()=>bridge.importData(s,{confirmed:true}),/impossible calendar dates/);
  assert.deepEqual(stats(),{projectCount:0,edits:0,imports:0,writes:0},'reject before all projection/controller/storage');
  assert.equal(JSON.stringify(bridge.controller.current),initial);assert.equal(JSON.stringify(s),bytes);
 }
 assert.throws(()=>bridge.importData(good),/Confirm/);
 assert.deepEqual(stats(),{projectCount:0,edits:0,imports:0,writes:0});
 const out=bridge.importData(good,{confirmed:true});assert.equal(out.records[0].date,'2024-02-29');
 assert.deepEqual(stats(),{projectCount:blank?2:1,edits:blank?1:0,imports:blank?0:1,writes:0});
 assert.equal(JSON.stringify(good),original);
}
const {bridge}=bridgeFor(false);bridge.client={current:()=>({uid:bridge.userId}),verify:async()=>bridge.userId};bridge.legacy={export:async()=>({local:legacy,cloud:projected})};
const exported=await bridge.legacyExport();assert.equal(JSON.stringify(exported.local),legacyBytes);assert.equal(exported.cloud.records[0].date,'2026-02-31');
bridge.controller.current={dirty:false,payload:projected};
const saved=bridge.save(projected);assert.equal(saved.records[0].date,'2026-02-31','legacy account save remains lenient, no normalization');
assert.equal(JSON.stringify(legacy),legacyBytes);
// Real bridge activation and real AttendanceSync with synthetic verified identity/transport.
// Network and local journal calls are tracked independently of controller method spies.
for(const blank of [false,true]){
 const uid='SyntheticFirebaseUID000000003',u={uid,email:'synthetic@example.invalid'},rows=new Map(),calls=[];
 let remote=blank?{user_id:uid,revision:1,payload:attendanceProjection(fresh(),validate,upgrade)}:null;
 const store={getItem:k=>rows.get(k)??null,setItem:(k,v)=>{calls.push('storage-write');rows.set(k,v)}};
 const backend={read:async()=>{calls.push('read');return remote&&copy(remote)},create:async()=>{calls.push('create');throw Error('unexpected create')},cas:async()=>{calls.push('cas');throw Error('unexpected cas')},watch:()=>()=>{}};
 const config={releaseEnabled:true,apiKey:'AIzaSyntheticMockOnly0000000000000',projectId:'college-buddy-attendance',authDomain:'college-buddy-attendance.firebaseapp.com',appId:'1:123456:web:abcdef'};
 let view;
 const liveBridge=new FirebaseBridge({config,storage:store,validate,upgrade,fresh,readGuest:()=>legacy,clientFactory:async()=>({ready:async()=>{},current:()=>u,verify:async()=>uid,subscribe:()=>()=>{},backend:async()=>backend}),lock:async()=>()=>{},switchView:v=>{view=v}});
 await liveBridge.start();
 assert.equal(view.scope,'account');assert.equal(liveBridge.userId,uid);assert.equal(liveBridge.mode,blank?'synced':'empty');
 const baselineCalls=[...calls],baselineRows=[...rows],baselineRemote=JSON.stringify(remote),baselineCurrent=JSON.stringify(liveBridge.controller.current);
 for(const s of [legacy,...Object.values(mutations).map(fn=>{const v=source();fn(v.archives[0].data,'2026-04-31');return v})]){
  assert.throws(()=>liveBridge.importData(s,{confirmed:true}),/impossible calendar dates/);
  assert.deepEqual(calls,baselineCalls,'no transport lookup/write or journal write on invalid import');
  assert.deepEqual([...rows],baselineRows);assert.equal(JSON.stringify(remote),baselineRemote);assert.equal(JSON.stringify(liveBridge.controller.current),baselineCurrent);
 }
 liveBridge.close();
}
console.log('PASS exact v35 impossible dates reproduce; v36 strict import protects all active and archived date fields, leap day and holiday range valid; empty and blank-account rejection precedes projection, controller and storage; existing legacy cloud/save/export remains readable and byte-preserved. Synthetic only.');
