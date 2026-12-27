import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {attendanceProjection,cloudValidator} from './account-bridge.mjs';
const baseline=execFileSync('git',['show','b448f38e4fc7f826e35c9e5a4f748c21d40ba001:index.html'],{encoding:'utf8'});
const candidate=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
function harness(h){
 const lines=h.split('\n'),line=(prefix)=>{const x=lines.find(l=>l.startsWith(prefix));assert(x,prefix);return x;};
 const core=h.slice(h.indexOf('const LEGACY_KEY='),h.indexOf('function stats(records,id)'));
 const guardStart=h.indexOf('function slotSubjectIssue(')>=0?h.indexOf('function slotSubjectIssue('):h.indexOf('function slotOverlapIssue(');
 const guards=h.slice(guardStart,h.indexOf('function timetable(',guardStart));
 let handler,notices=[],saves=0,seq=0;
 const c=vm.createContext({Date,Math,structuredClone,crypto:{randomUUID:()=>('new'+(++seq))},accountEditable:true,state:null,
 document:{addEventListener:(type,fn)=>{assert.equal(type,'submit');handler=fn;}},FormData:class{constructor(f){return Object.entries(f.values)}},
 notify:x=>notices.push(x),save:()=>saves++,closeDialog(){},timetable(){},confirm:()=>true});
 const source=core+'\n'+guards+'\n'+['function stats(records,id)','function strictDate','function holidayEnd','function holidaysOn','function classBounds','function scheduleFor','function attendanceRecordIndex','function pendingScheduled','function outsideSemester','function markAttendance','function remove(kind,id)','const subName='].map(line).join('\n')+'\n'+line("document.addEventListener('submit'")+'\nthis.api={fresh,validState,upgradeState,switchSemesterState,pendingScheduled,stats,markAttendance,remove};';
 vm.runInContext(source,c);
 const api=c.api;
 const patch=(id,subjectId,more={})=>{handler({target:{dataset:{form:'slot',...(id?{id}:{})},values:{subjectId,day:'1',start:'09:00',end:'10:00',room:'A',effectiveFrom:'2026-12-01',...more}},preventDefault(){}})};
 const mark=(id,date,status,slot)=>api.markAttendance({dataset:{id,date,status,slot,slotLabel:'09:00–10:00'}});
 return {api,c,patch,mark,notices,get saves(){return saves;}};
}
function fixture(h,statuses){
 const d=h.api.fresh();d.profile.semester='7';d.subjects=[{id:'a',name:'A',code:'A',target:75},{id:'b',name:'B',code:'B',target:75}];d.slots=[{id:'slot1',subjectId:'a',day:1,start:'09:00',end:'10:00',room:'A',effectiveFrom:'2026-12-01'}];d.records=statuses.map((status,i)=>({subjectId:'a',date:['2026-12-07','2026-12-14','2026-12-21'][i],status,slotId:'slot1',slotLabel:'09:00–10:00'}));assert(h.api.validState(d,true));h.c.state=d;return d;
}
const old=harness(baseline);fixture(old,['present']);old.patch('slot1','b');assert.equal(old.saves,1);assert.equal(old.c.state.slots[0].subjectId,'b');assert.equal(old.api.pendingScheduled('2026-12-07').length,1);old.mark('b','2026-12-07','present','slot1');assert.equal(old.saves,2);assert.equal(old.api.stats(old.c.state.records).total,2);assert(old.api.validState(old.c.state,true));console.log('REPRODUCED exact v42 duplicate session following subject reassignment');
for(const status of ['present','absent','cancelled']){
 const h=harness(candidate);fixture(h,[status]);const exact=JSON.stringify(h.c.state);h.patch('slot1','b');assert.equal(h.saves,0);assert.equal(JSON.stringify(h.c.state),exact);assert.match(h.notices.at(-1),/attendance history/);
}
const h=harness(candidate);assert(h.api.validState(old.c.state,true));const legacySnapshot=JSON.stringify(old.c.state);const legacyProjection=attendanceProjection(old.c.state,h.api.validState,h.api.upgradeState);assert.equal(JSON.stringify(legacyProjection.records),JSON.stringify(old.c.state.records));assert.equal(JSON.stringify(old.c.state),legacySnapshot);fixture(h,['present','absent','cancelled']);const originalRecords=JSON.stringify(h.c.state.records),originalHistory=JSON.stringify(h.c.state.history);
h.patch('slot1','a',{room:'B'});assert.equal(h.saves,1);assert.equal(h.c.state.slots[0].room,'B');assert.equal(JSON.stringify(h.c.state.records),originalRecords);
h.patch('','a',{start:'10:00',end:'11:00'});let unmarked=h.c.state.slots.find(s=>s.id!=='slot1');assert(unmarked);h.patch(unmarked.id,'b',{start:'10:00',end:'11:00'});assert.equal(h.c.state.slots.find(s=>s.id===unmarked.id).subjectId,'b');
h.api.remove('slot','slot1');assert.equal(JSON.stringify(h.c.state.records),originalRecords);h.patch('','b',{effectiveFrom:'2026-12-28'});assert.equal(h.c.state.slots.filter(s=>s.start==='09:00').length,1);assert.equal(h.api.pendingScheduled('2026-12-07').some(s=>s.start==='09:00'),false);assert.equal(JSON.stringify(h.c.state.records),originalRecords);assert.equal(JSON.stringify(h.c.state.history),originalHistory);
const projected=attendanceProjection(h.c.state,h.api.validState,h.api.upgradeState);assert(cloudValidator(h.api.validState,h.api.upgradeState)(projected));assert.equal(JSON.stringify(projected.records),originalRecords);
const archived=h.api.switchSemesterState(h.api.switchSemesterState(h.c.state,'8'),'7');assert.equal(JSON.stringify(archived.records),originalRecords);
h.mark('a','2026-12-07','present','slot1');assert.equal(h.c.state.records.length,2); // Existing historic mark may still be cleared.
console.log('PASS all marked statuses protected; same-subject/unmarked edits, delete/recreate, past records and cloud/archive preservation; historical clear works.');
