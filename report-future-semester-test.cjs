'use strict';
// Exact historical reproduction and current report logic. All records synthetic.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const prior=execFileSync('git',['show','3ec52dc142fc7e84c1dd2904040dd3885cd61877:index.html'],{encoding:'utf8',maxBuffer:2e6}),current=fs.readFileSync('index.html','utf8');
const chunk=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert.ok(i>=0&&j>i);return s.slice(i,j)};
const fixture=s=>{
 const ctx=vm.createContext({
  state:{semester:{start:'2027-01-05',end:'2027-05-30'},subjects:[{id:'a'}],records:[{subjectId:'a',date:'2026-12-20',status:'present'}]},
  reportPeriod:'semester',reportSubject:'',reportFrom:'',reportTo:'',today:()=> '2026-12-27',
  dateObj:d=>new Date(d+'T12:00:00Z'),strictDate:v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v,
  subName:x=>x,notify:()=>{},prepareReportPrint:()=>{ctx.prepared++},window:{print:()=>{ctx.prints++}},restoreReportScreen:()=>{},
  URL:{createObjectURL:()=>{ctx.downloads++;return 'blob:synthetic'},revokeObjectURL:()=>{}},Blob:class {},document:{createElement:()=>({click(){}})},setTimeout:()=>{},
  attendanceCsv:()=> 'synthetic',prints:0,prepared:0,downloads:0
 });
 vm.runInContext(chunk(s,'function reportBounds(){','function trendBlocks(')+chunk(s,'function printReport(){','window.addEventListener?.(\'beforeprint\'')+chunk(s,'function downloadAttendanceReport(){','function correctionList(){'),ctx);
 return ctx;
};
const before=fixture(prior);
assert.equal(vm.runInContext('reportDatesInvalid()',before),true);
assert.match(prior,/End date must follow start date\./);
console.log('REPRODUCED exact v38 misleading error for valid future semester');
const c=fixture(current),run=x=>vm.runInContext(x,c),set=(start,end)=>{c.state.semester={start,end}};
const original=JSON.stringify(c.state.records);
assert.equal(run('reportFutureSemester()'),true);assert.equal(run('reportDatesInvalid()'),false);assert.equal(run('reportRows().length'),0);
run('printReport();downloadAttendanceReport()');assert.equal(c.prints,0);assert.equal(c.prepared,0);assert.equal(c.downloads,0);
set('2026-12-28','2027-01-28');assert.equal(run('reportFutureSemester()'),true);assert.equal(run('reportRows().length'),0);
set('2026-12-28','');assert.equal(run('reportFutureSemester()'),true);
set('2026-12-28','2026-12-27');assert.equal(run('reportFutureSemester()'),false);assert.equal(run('reportDatesInvalid()'),true);
set('2026-12-27','2027-01-28');assert.equal(run('reportFutureSemester()'),false);assert.equal(run('reportDatesInvalid()'),false);assert.equal(run('reportRows().length'),0);
run('printReport();downloadAttendanceReport()');assert.equal(c.prints,1);assert.equal(c.prepared,1);assert.equal(c.downloads,1);
set('2026-12-01','2026-12-23');assert.equal(run('reportRows().length'),1);
set('2026-12-28','2027-01-28');c.reportPeriod='all';assert.equal(run('reportFutureSemester()'),false);assert.equal(run('reportRows().length'),1);
c.reportPeriod='custom';c.reportFrom='2026-12-21';c.reportTo='2026-12-19';assert.equal(run('reportDatesInvalid()'),true);assert.equal(run('reportRows().length'),0);
run('printReport();downloadAttendanceReport()');assert.equal(c.prints,1);assert.equal(c.downloads,1);
c.reportFrom='2026-12-20';c.reportTo='2026-12-20';assert.equal(run('reportDatesInvalid()'),false);assert.equal(run('reportRows().length'),1);
assert.equal(JSON.stringify(c.state.records),original);
console.log('PASS future/starts today/ended/invalid/custom/all-time boundaries and exact preservation');
