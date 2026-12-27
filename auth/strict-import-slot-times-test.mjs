import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';import {execFileSync} from 'node:child_process';
import {FirebaseBridge} from './firebase-bridge.mjs';import {attendanceProjection,cloudValidator} from './account-bridge.mjs';
const before=execFileSync('git',['show','ce555c4d023f60243102bb38cf13ad68675addce:index.html'],{encoding:'utf8'}),after=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
function contract(html){
 const start=html.indexOf('const LEGACY_KEY='),end=html.indexOf('function stats(records,id)',start),find=p=>{const x=html.split('\n').find(l=>l.startsWith(p));assert(x,p);return x;};
 assert(start>=0&&end>start);const c=vm.createContext({structuredClone,Date,Math,state:null});
 const functions=['function strictDate','function holidayEnd','function holidaysOn','function classBounds','function scheduleFor','function attendanceRecordIndex','function pendingScheduled','function slotCaption'];
 vm.runInContext(html.slice(start,end)+'\n'+functions.map(find).join('\n')+'\nthis.api={validate:validState,upgrade:upgradeState,fresh,semesterData,switchSemesterState,pendingScheduled,slotCaption}',c);
 return {c,api:c.api};
}
const old=contract(before),next=contract(after),copy=structuredClone;
function fixture(api){
 const s=api.fresh();s.profile.semester='7';s.subjects=[{id:'s',name:'Synthetic Paper',code:'TEST',target:75}];s.slots=[{id:'c1',subjectId:'s',day:1,start:'09:00',end:'10:00',room:'A',effectiveFrom:'2026-12-01'},{id:'c2',subjectId:'s',day:1,start:'10:00',end:'11:00',room:'A',effectiveFrom:'2026-12-01'}];s.archives=[{id:'6',data:copy(api.semesterData(s))}];return s;
}
const fractional=fixture(old.api);fractional.slots[1].day=1.5;assert(old.api.validate(fractional,true));old.c.state=copy(fractional);assert.equal(old.api.pendingScheduled('2026-12-07').length,1);assert.equal(old.api.pendingScheduled('2026-12-08').length,0);
const inverted=fixture(old.api);inverted.slots[1].end='09:00';assert(old.api.validate(inverted,true));old.c.state=copy(inverted);assert.equal(old.api.pendingScheduled('2026-12-07').length,2);assert.equal(old.api.slotCaption(inverted.slots[1]),'10:00–09:00 · A');
console.log('REPRODUCED exact v44 imported fractional weekday silently disappears; reversed interval remains a scheduled class.');
const invalid=[];
for(const archived of [false,true])for(const defect of [{day:1.5},{start:'25:00'},{start:'9:00'},{start:'10:60'},{end:''},{end:'09:00'},{end:'10:00'},{end:'24:00'}]){
 const s=fixture(next.api),part=archived?s.archives[0].data:s;Object.assign(part.slots[1],defect);
 assert(old.api.validate(s,true));assert(next.api.validate(s));assert.equal(next.api.validate(s,true),false,'new imports reject impossible weekday/time/interval');invalid.push(s);
}
const good=fixture(next.api);good.slots.push({id:'c3',subjectId:'s',day:0,start:'00:00',end:'00:01',room:''},{id:'c4',subjectId:'s',day:6,start:'23:58',end:'23:59',room:''});
assert(next.api.validate(good,true));assert(next.api.validate(next.api.fresh(),true));
for(const blank of [false,true]){
 let projectCount=0,writes=0,edits=0,imports=0;const bridge=new FirebaseBridge({config:{releaseEnabled:false},storage:{getItem:()=>null,setItem:()=>writes++},validate:next.api.validate,upgrade:next.api.upgrade,fresh:next.api.fresh,readGuest:()=>good});
 bridge.scope='account';bridge.mode=blank?'synced':'empty';bridge.userId='SyntheticFirebaseUID000000005';bridge.verifiedEmpty=!blank;
 bridge.controller={current:blank?{dirty:false,payload:attendanceProjection(next.api.fresh(),next.api.validate,next.api.upgrade)}:null,importGuest:p=>{imports++;return p},edit:p=>{edits++;return p}};
 const project=bridge.project.bind(bridge);bridge.project=x=>{projectCount++;return project(x)};
 const previous=JSON.stringify(bridge.controller.current);
 for(const s of invalid){const bytes=JSON.stringify(s);assert.throws(()=>bridge.importData(s,{confirmed:true}),/invalid weekly class days or times/);assert.deepEqual([projectCount,edits,imports,writes],[0,0,0,0]);assert.equal(JSON.stringify(bridge.controller.current),previous);assert.equal(JSON.stringify(s),bytes);}
 assert.equal(bridge.importData(good,{confirmed:true}).slots.length,4);assert.deepEqual([projectCount,edits,imports,writes],blank?[2,1,0,0]:[1,0,1,0]);
}
for(const s of [fractional,inverted]){const bytes=JSON.stringify(s),projected=attendanceProjection(s,next.api.validate,next.api.upgrade);assert(cloudValidator(next.api.validate,next.api.upgrade)(projected));assert.equal(JSON.stringify(projected.slots),JSON.stringify(s.slots));assert.equal(JSON.stringify(s),bytes);const restored=next.api.switchSemesterState(next.api.switchSemesterState(s,'8'),'7');assert.equal(JSON.stringify(restored.slots),JSON.stringify(s.slots));}
console.log('PASS active/archive invalid schedule days and times rejected before confirmation/import projection; legal boundaries, existing cloud and legacy data untouched.');
