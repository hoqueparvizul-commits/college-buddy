'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
function extract(p){const s=fs.readFileSync(p,'utf8'),a=s.indexOf('function csvField('),b=s.indexOf('function downloadAttendanceReport(',a);assert(a>=0&&b>a);const state={subjects:[{id:'a',name:'＝1+1',code:'  \ntext'}],records:[{subjectId:'a',date:'2026-01-01',status:'present',slotLabel:'Seminar, "A"'}]};const c={state,reportRows:()=>state.records,subName:id=>state.subjects.find(x=>x.id===id).name};vm.createContext(c);vm.runInContext(s.slice(a,b),c);return c;}
const old=extract(process.argv[2]),now=extract('index.html'),protectedValues=['=1+1','+1','-1','@A','＝1+1','＋1','－1','＠A','  ＝1+1','  \ttext','  \rtext',' \ntext','　－1','\ntext','\ttext'];
const before=JSON.stringify(now.state);
for(const v of protectedValues)assert.equal(now.csvField(v),'"\''+v.replaceAll('"','""')+'"',JSON.stringify(v));
for(const v of ['＝1+1','＋1','－1','＠A','  \ttext','  \rtext',' \ntext'])assert.equal(old.csvField(v),'"'+v+'"','exact v50 reproduction');
for(const v of ['Political Theory','A-101','Seminar, "A"','  Normal','2026-01-01'])assert.equal(now.csvField(v),'"'+v.replaceAll('"','""')+'"');
assert(now.attendanceCsv().includes('"\'＝1+1","\'  \ntext","Seminar, ""A""","present","Yes","Yes"'));
assert.equal(JSON.stringify(now.state),before);
console.log('PASS pinned v50 prefix omissions reproduced; benign ASCII/fullwidth/whitespace controls exported as text, quoting and stored attendance unchanged.');
