import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';import {execFileSync} from 'node:child_process';
import {FirebaseBridge} from './firebase-bridge.mjs';import {attendanceProjection,cloudValidator} from './account-bridge.mjs';
const before=execFileSync('git',['show','4d36c25d49cf0a4c76bea8d9018944e9991cb9ad:index.html'],{encoding:'utf8'}),after=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
function contract(html){
 const start=html.indexOf('const LEGACY_KEY='),end=html.indexOf('function stats(records,id)',start),find=p=>{const x=html.split('\n').find(l=>l.startsWith(p));assert(x,p);return x;};
 assert(start>=0&&end>start);
 let saves=0,notices=[];const c=vm.createContext({structuredClone,Date,Math,state:null,save:()=>saves++,notify:x=>notices.push(x),confirm:()=>true});
 const functions=['function strictDate','function holidayEnd','function holidaysOn','function classBounds','function scheduleFor','function attendanceRecordIndex','function pendingScheduled','function outsideSemester','function attendanceUnits','function markAttendance','function markPendingPresent','const subName=','function slotCaption','function stats(records,id)'];
 vm.runInContext(html.slice(start,end)+'\n'+functions.map(find).join('\n')+'\nthis.api={validate:validState,upgrade:upgradeState,fresh,semesterData,switchSemesterState,pendingScheduled,attendanceUnits,markAttendance,markPendingPresent,stats}',c);
 return {c,api:c.api,notices,get saves(){return saves}};
}
const old=contract(before),next=contract(after),copy=structuredClone;
function fixture(api){
 const s=api.fresh();s.profile.semester='7';s.subjects=[{id:'s',name:'Synthetic Paper',code:'TEST',target:75}];s.slots=[{id:'c1',subjectId:'s',day:1,start:'09:00',end:'10:00',room:'A',effectiveFrom:'2026-12-01'},{id:'c2',subjectId:'s',day:1,start:'10:00',end:'11:00',room:'A',effectiveFrom:'2026-12-01'}];s.archives=[{id:'6',data:copy(api.semesterData(s))}];return s;
}
const bad=fixture(old.api);bad.slots[1].id='c1';assert(old.api.validate(bad,true));old.c.state=copy(bad);assert.equal(old.api.pendingScheduled('2026-12-07').length,2);
old.api.markPendingPresent('2026-12-07');assert.equal(old.c.state.records.length,0);assert.match(old.notices.at(-1),/Unable to mark/);
old.api.markAttendance({dataset:{id:'s',date:'2026-12-07',status:'present',slot:'c1',slotLabel:'09:00–10:00'}});
assert.equal(old.c.state.records.length,1);assert.equal(old.api.pendingScheduled('2026-12-07').length,0);
assert.deepEqual(Array.from(old.api.attendanceUnits('s','2026-12-07'),x=>x.id),['c1','c1']);
console.log('REPRODUCED exact v43 duplicate imported class IDs: two sessions before, one mark then zero pending.');
const good=fixture(next.api);assert(next.api.validate(good,true));assert(next.api.validate(good));assert(next.api.validate(next.api.fresh(),true));
const invalid=[];
for(const archived of [false,true])for(const id of ['c1','','   ']){
 const s=fixture(next.api),part=archived?s.archives[0].data:s;part.slots[1].id=id;
 assert(old.api.validate(s,true));assert(next.api.validate(s));assert.equal(next.api.validate(s,true),false,'reject duplicate/empty ID in active/archive');
 invalid.push(s);
}
function bridgeFor(blank){
 let projectCount=0,edits=0,imports=0,writes=0;
 const bridge=new FirebaseBridge({config:{releaseEnabled:false},storage:{getItem:()=>null,setItem:()=>writes++},validate:next.api.validate,upgrade:next.api.upgrade,fresh:next.api.fresh,readGuest:()=>bad});
 bridge.scope='account';bridge.mode=blank?'synced':'empty';bridge.userId='SyntheticFirebaseUID000000004';bridge.verifiedEmpty=!blank;
 const initial=blank?{dirty:false,payload:attendanceProjection(next.api.fresh(),next.api.validate,next.api.upgrade)}:null;
 bridge.controller={current:initial,importGuest:payload=>{imports++;return payload},edit:payload=>{edits++;return payload}};
 const project=bridge.project.bind(bridge);bridge.project=x=>{projectCount++;return project(x)};
 return {bridge,stats:()=>({projectCount,edits,imports,writes})};
}
for(const blank of [false,true]){
 const {bridge,stats}=bridgeFor(blank),initial=JSON.stringify(bridge.controller.current);
 for(const s of invalid){const bytes=JSON.stringify(s);assert.throws(()=>bridge.importData(s,{confirmed:true}),/duplicate or empty class IDs/);assert.deepEqual(stats(),{projectCount:0,edits:0,imports:0,writes:0});assert.equal(JSON.stringify(bridge.controller.current),initial);assert.equal(JSON.stringify(s),bytes);}
 assert.equal(bridge.importData(good,{confirmed:true}).slots.length,2);assert.deepEqual(stats(),{projectCount:blank?2:1,edits:blank?1:0,imports:blank?0:1,writes:0});
}
const bytes=JSON.stringify(bad),projected=attendanceProjection(bad,next.api.validate,next.api.upgrade);assert(cloudValidator(next.api.validate,next.api.upgrade)(projected));assert.equal(JSON.stringify(projected.slots),JSON.stringify(bad.slots));assert.equal(JSON.stringify(bad),bytes);const restored=next.api.switchSemesterState(next.api.switchSemesterState(bad,'8'),'7');assert.equal(JSON.stringify(restored.slots),JSON.stringify(bad.slots));
next.c.state=copy(good);next.api.markPendingPresent('2026-12-07');assert.equal(next.c.state.records.length,2);assert(next.api.validate(next.c.state,true));
console.log('PASS duplicate and empty timetable IDs rejected before import project/controller/storage; legitimate adjacent classes, legacy cloud/export and archived data preserved.');
