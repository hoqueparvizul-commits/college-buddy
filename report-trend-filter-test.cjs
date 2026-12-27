'use strict';
// Reproduce approved exact v41; verify only synthetic records are passed into filtered report charts.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const current=fs.readFileSync('index.html','utf8'),prior=process.env.CB_V41_EXACT?fs.readFileSync(process.env.CB_V41_EXACT,'utf8'):execFileSync('git',['show','87c37837637e3ca327c5e7c823f4f651fe929620:index.html'],{encoding:'utf8',maxBuffer:2e6});
const fn=(s,n)=>s.split('\n').find(x=>x.startsWith('function '+n+'('));
const records=[{subjectId:'a',date:'2026-12-26',status:'present'},{subjectId:'a',date:'2026-12-25',status:'absent'},{subjectId:'a',date:'2026-11-20',status:'absent'},{subjectId:'b',date:'2026-12-26',status:'absent'},{subjectId:'a',date:'2026-12-26',status:'cancelled'},{subjectId:'a',date:'2026-01-02',status:'present'},{subjectId:'a',date:'2026-01-03',status:'absent'}];
function fixture(src){let c=vm.createContext({state:{records:structuredClone(records),subjects:[{id:'a',name:'A',target:75},{id:'b',name:'B',target:75}],semester:{start:'',end:''}},reportSubject:'a',reportPeriod:'custom',reportFrom:'2026-12-26',reportTo:'2026-12-26',today:()=> '2026-12-27',dateObj:d=>new Date(d+'T12:00:00'),dayISO:d=>d.toLocaleDateString('en-CA'),addDays:(d,n)=>{let z=new Date(d+'T12:00:00');z.setDate(z.getDate()+n);return z.toLocaleDateString('en-CA')},dateLabel:d=>d,strictDate:d=>/^\d{4}-\d\d-\d\d$/.test(d)&&!isNaN(Date.parse(d)),subName:x=>x,fmt:v=>v===null?'—':String(v)+'%',esc:v=>String(v),card:(h,b)=>h+b,head:(i,t)=>t,metric:(v,k)=>k+':'+v,btn:()=>'',icon:()=>'',rowItem:()=>'',empty:()=>'',paginatedRecords:r=>'<div>'+r.length+' records</div>'});
 for(const n of ['stats','reportBounds','reportFutureSemester','reportDatesInvalid','reportRows','trendBlocks','trendView','reportPage'])vm.runInContext(fn(src,n),c);return c}
const run=(c,s)=>vm.runInContext(s,c),readBars=s=>[...s.matchAll(/<small>(\d+\/\d+)<\/small>/g)].map(m=>m[1]);
const a=fixture(prior),b=fixture(current);
assert.equal(run(a,'stats(reportRows()).percent'),100);assert(readBars(run(a,'reportPage()')).includes('1/2'));assert(readBars(run(a,'reportPage()')).includes('0/1'));
console.log('REPRODUCED v41 chart includes unselected dates despite 100% summary');
assert.deepEqual(readBars(run(b,'reportPage()')),['0/0','0/0','0/0','0/0','0/0','1/1','0/0','0/0','0/0','0/0','0/0','1/1']);
assert.equal(run(b,'stats(reportRows()).total'),1);const original=JSON.stringify(b.state.records);
b.reportSubject='';assert.equal(run(b,'stats(reportRows()).percent'),50);assert.deepEqual(readBars(run(b,'reportPage()')).filter(x=>x!=='0/0'),['1/2','1/2']);
b.reportSubject='a';b.reportFrom=b.reportTo='2026-01-02';assert.equal(run(b,'stats(reportRows()).percent'),100);assert.deepEqual(readBars(run(b,'reportPage()')).filter(x=>x!=='0/0'),['1/1','1/1']);
b.reportFrom='2026-01-04';assert.equal(readBars(run(b,'reportPage()')).length,0);
b.reportPeriod='semester';b.state.semester={start:'2027-01-01',end:'2027-05-31'};assert.equal(readBars(run(b,'reportPage()')).length,0);
assert.deepEqual(readBars(run(b,"trendView('month','')")),readBars(run(a,"trendView('month','')")));assert.equal(JSON.stringify(b.state.records),original);
console.log('PASS actual custom/subject/old date chart counts match filtered rows, invalid/future reports hide charts, independent overview and records unchanged');
