import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';import {execFileSync} from 'node:child_process';
import {FirebaseBridge} from './firebase-bridge.mjs';import {attendanceProjection,cloudValidator} from './account-bridge.mjs';
const before=execFileSync('git',['show','7b6c469b835507c78016728416a9b2b855621e73:index.html'],{encoding:'utf8'}),after=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
function contract(html){let i=html.indexOf('const LEGACY_KEY='),j=html.indexOf('function advice(',i);assert(i>=0&&j>i);const strict=html.match(/^function strictDate[^\n]+$/m)[0],c=vm.createContext({structuredClone,Date,Math});vm.runInContext(html.slice(i,j)+'\n'+strict+'\nthis.api={validate:validState,upgrade:upgradeState,fresh,semesterData,switchSemesterState,stats}',c);return c.api}
const old=contract(before),next=contract(after),copy=structuredClone;
function fixture(api,id='a'){let s=api.fresh();s.profile.semester='7';s.subjects=[{id,name:'First synthetic paper',code:'TEST1',target:75},{id:'b',name:'Second synthetic paper',code:'TEST2',target:75}];s.records=[{subjectId:id,date:'2026-12-01',status:'present'},{subjectId:'b',date:'2026-12-01',status:'absent'}];return s}
const wrong=fixture(old,'');assert(old.validate(wrong,true));assert.equal(old.stats(wrong.records,'').percent,50);assert.equal(old.stats(wrong.records).percent,50);console.log('REPRODUCED v45 accepted empty subject ID; first subject shows 50% instead of its actual 100%.');
if(process.argv[2]==='old')process.exit(0);
assert.equal(next.stats(wrong.records,'').percent,100);assert.equal(next.stats(wrong.records,'b').percent,0);assert.equal(next.stats(wrong.records).percent,50);
const invalid=[];for(const archived of [false,true])for(const id of ['','   ','\t']){let bad=fixture(next,id),s=archived?fixture(next):bad;if(archived)s.archives=[{id:'6',data:copy(next.semesterData(bad))}];assert(old.validate(s,true));assert(next.validate(s));assert(!next.validate(s,true));invalid.push(s)}
const good=fixture(next);good.archives=[{id:'6',data:copy(next.semesterData(good))}];assert(next.validate(good,true));assert(next.validate(next.fresh(),true));
for(const blank of [false,true]){
 let projectCount=0,writes=0,edits=0,imports=0;const b=new FirebaseBridge({config:{releaseEnabled:false},storage:{getItem:()=>null,setItem:()=>writes++},validate:next.validate,upgrade:next.upgrade,fresh:next.fresh,readGuest:()=>good});
 b.scope='account';b.mode=blank?'synced':'empty';b.userId='SyntheticFirebaseUID000000006';b.verifiedEmpty=!blank;
 b.controller={current:blank?{dirty:false,payload:attendanceProjection(next.fresh(),next.validate,next.upgrade)}:null,importGuest:x=>{imports++;return x},edit:x=>{edits++;return x}};
 const project=b.project.bind(b);b.project=x=>{projectCount++;return project(x)};const before=JSON.stringify(b.controller.current);
 for(const s of invalid){let bytes=JSON.stringify(s);assert.throws(()=>b.importData(s,{confirmed:true}),/missing subject IDs/);assert.deepEqual([projectCount,writes,edits,imports],[0,0,0,0]);assert.equal(JSON.stringify(s),bytes);assert.equal(JSON.stringify(b.controller.current),before)}
 assert.equal(b.importData(good,{confirmed:true}).records.length,2);assert.deepEqual([projectCount,writes,edits,imports],blank?[2,0,1,0]:[1,0,0,1]);
}
const bytes=JSON.stringify(wrong);const projected=attendanceProjection(wrong,next.validate,next.upgrade);assert(cloudValidator(next.validate,next.upgrade)(projected));assert.equal(JSON.stringify(projected.records),JSON.stringify(wrong.records));assert.equal(JSON.stringify(wrong),bytes);assert.equal(JSON.stringify(next.switchSemesterState(next.switchSemesterState(wrong,'8'),'7').records),JSON.stringify(wrong.records));
console.log('PASS missing subject IDs rejected in strict new import before any mutation; explicit legacy empty-ID stats truthful; overall/normal subject stats and existing records preserved. Synthetic only.');
