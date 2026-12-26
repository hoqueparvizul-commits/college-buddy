import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {attendanceProjection,cloudValidator} from './account-bridge.mjs';
import {FirebaseBridge} from './firebase-bridge.mjs';
const base='46c4d324f863e8aef263fa8880a1990b5fd5174d';
const old=execFileSync('git',['show',base+':index.html'],{encoding:'utf8',maxBuffer:2e6}),html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const copy=x=>JSON.parse(JSON.stringify(x));
const FrozenDate=class extends Date{constructor(...args){super(...(args.length?args:['2026-12-23T06:30:00Z']))}};
function extract(h){
 const start=h.indexOf('const LEGACY_KEY='),end=h.indexOf('function stats(records,id)',start);
 const one=name=>{const a=h.match(new RegExp('^function '+name+'\\([^\\n]+$','m'));assert(a,name);return a[0]};
 const helpers=['strictDate','holidayEnd','holidaysOn','scheduleFor','attendanceRecordIndex','pendingScheduled','classBounds','forecastRemaining','reviewPending','slotCaption','markPendingPresent'].map(one);
 if(h.includes('function slotStartDefault('))helpers.push(h.slice(h.indexOf('function slotStartDefault('),h.indexOf('function timetable(){')));
 const c=vm.createContext({Date:FrozenDate,Math,structuredClone,state:null,notify:()=>{},confirm:()=>{throw Error('must not ask to mark phantom class')},save:()=>{throw Error('must not save phantom class')},subName:x=>x});
 vm.runInContext(h.slice(start,end)+'\n'+helpers.join('\n')+'\nthis.contract={fresh,validState,upgradeState,semesterData,switchSemesterState,scheduleFor,pendingScheduled,forecastRemaining,reviewPending,markPendingPresent};'+(h.includes('function slotStartDefault(')?'Object.assign(this.contract,{slotStartDefault,slotEffectiveIssue})':''),c);
 return {c,...c.contract};
}
const v=extract(html),b=extract(old);
const fixture=()=>{const s=copy(v.fresh());s.profile.semester='7';s.semester={start:'2026-11-01',end:'2026-12-31',first:'2026-11-01',last:'2026-12-31'};s.subjects=[{id:'s',name:'Synthetic',code:'S',target:75}];s.slots=[{id:'old',subjectId:'s',day:1,start:'09:00',end:'10:00',room:'R'}];s.records=['2026-12-14','2026-12-21'].map(date=>({subjectId:'s',date,status:'present',slotId:'old',slotLabel:'09:00–10:00'}));return s};
const f=fixture(),original=JSON.stringify(f.records),newSlot={id:'new',subjectId:'s',day:1,start:'10:00',end:'11:00',room:'R',effectiveFrom:'2026-12-23'};
b.c.state=copy(f);b.c.state.slots.push(newSlot);assert.equal(b.pendingScheduled('2026-12-14').length,1);assert.equal(b.pendingScheduled('2026-12-21').length,1);
v.c.state=f;f.slots.push(newSlot);
assert.equal(v.slotStartDefault(null),'2026-12-23');assert.equal(v.slotStartDefault(f.slots[0]),'');assert.equal(v.slotStartDefault(newSlot),'2026-12-23');
const future={start:'2027-01-01',end:'2027-05-31'},ended={start:'2026-01-01',end:'2026-06-30'};
assert.equal(v.slotStartDefault(null,'2026-12-23',future),'2027-01-01');assert.equal(v.slotStartDefault(null,'2026-12-23',ended),'');
assert(v.slotEffectiveIssue(null,'',ended));assert(v.slotEffectiveIssue(null,'2026-07-01',ended));assert.equal(v.slotEffectiveIssue(null,'2026-06-30',ended),'');
assert(v.slotEffectiveIssue(null,'2026-10-31'));assert(v.slotEffectiveIssue(null,'2027-01-01'));assert(v.slotEffectiveIssue(null,'2026-11-31'));assert.equal(v.slotEffectiveIssue(null,'2026-11-01'),'');
assert.equal(v.slotEffectiveIssue(f.slots[0],''),'');assert.equal(v.slotEffectiveIssue(f.slots[0],'2026-12-14'),'');assert(v.slotEffectiveIssue(newSlot,''));
for(const date of ['2026-12-14','2026-12-21']){assert.equal(v.pendingScheduled(date).length,0);v.markPendingPresent(date)}
assert.equal(JSON.stringify(f.records),original);assert.equal(v.reviewPending().length,0);
assert.deepEqual(copy(v.forecastRemaining().rows),[{date:'2026-12-28',subjectId:'s',slotId:'old'},{date:'2026-12-28',subjectId:'s',slotId:'new'}]);
assert.equal(v.scheduleFor('2026-12-28').length,2);assert.equal(v.scheduleFor('2027-01-04').length,0);
newSlot.effectiveFrom='2026-12-14';assert.equal(v.pendingScheduled('2026-12-14')[0].id,'new','explicit backdate boundary included');assert.equal(v.pendingScheduled('2026-12-21')[0].id,'new');
newSlot.effectiveFrom='2026-12-28';assert.equal(v.scheduleFor('2026-12-28').length,2,'effective boundary included');
assert.equal(JSON.stringify(f.records),original);assert(v.validState(f,true));
const projected=attendanceProjection(f,v.validState,v.upgradeState);assert.equal(projected.slots[1].effectiveFrom,'2026-12-28');assert(!Object.hasOwn(projected.slots[0],'effectiveFrom'));assert(cloudValidator(v.validState,v.upgradeState)(projected));
const archived=v.switchSemesterState(f,'8');assert.equal(archived.archives[0].data.slots[1].effectiveFrom,'2026-12-28');const restored=v.switchSemesterState(archived,'7');assert.equal(restored.slots[1].effectiveFrom,'2026-12-28');assert.equal(JSON.stringify(restored.records),original);assert(!Object.hasOwn(restored.slots[0],'effectiveFrom'));
const archiveProjection=attendanceProjection(archived,v.validState,v.upgradeState);assert.equal(archiveProjection.archives[0].data.slots[1].effectiveFrom,'2026-12-28');assert(cloudValidator(v.validState,v.upgradeState)(archiveProjection));
for(const date of ['2026-02-31','2025-02-29','2026-04-31']){
 const bad=copy(f);bad.slots[1].effectiveFrom=date;assert.equal(v.validState(bad,true),false);assert(v.validState(bad),'legacy/date load compatibility retained');
 const badArchive=copy(archived);badArchive.archives[0].data.slots[1].effectiveFrom=date;assert.equal(v.validState(badArchive,true),false);
 const bridge=new FirebaseBridge({config:{releaseEnabled:false},storage:{},validate:v.validState,upgrade:v.upgradeState,fresh:v.fresh,readGuest:()=>bad});bridge.scope='account';bridge.verifiedEmpty=true;bridge.controller={current:null,importGuest:()=>{throw Error('must not write')}};
 assert.throws(()=>bridge.importData(bad,{confirmed:true}),/impossible calendar dates/);assert.throws(()=>bridge.importData(badArchive,{confirmed:true}),/impossible calendar dates/);
}
const goodLeap=copy(f);goodLeap.slots[1].effectiveFrom='2024-02-29';assert(v.validState(goodLeap,true));
let sent;const bridge=new FirebaseBridge({config:{releaseEnabled:false},storage:{},validate:v.validState,upgrade:v.upgradeState,fresh:v.fresh,readGuest:()=>archived});bridge.scope='account';bridge.verifiedEmpty=true;bridge.controller={current:null,importGuest:p=>{sent=p}};
bridge.importData(archived,{confirmed:true});assert.equal(sent.archives[0].data.slots[1].effectiveFrom,'2026-12-28');assert.equal(JSON.stringify(f.records),original);
console.log('PASS exact v36 phantom reproduction; v37 effective boundary, no past bulk/phantom, correct Dec28 forecast, future/ended date defaults, explicit backdate, legacy no field, strict imported dates, archive/sync projection and unchanged marked records. Synthetic only.');
