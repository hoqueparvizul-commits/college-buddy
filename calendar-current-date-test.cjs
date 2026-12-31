'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
function render(src,clock,selected,year,month){
 const start=src.indexOf('function calendar(){'),end=src.indexOf("let reportPeriod=",start);
 assert(start>=0&&end>start);
 const state={records:[]};
 const c={state,selected,month:new Date(year,month,1),today:()=>clock,dayISO:d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),attendanceRecordIndex:()=>({}),forDate:()=>({holidays:[]}),pendingScheduled:()=>[],guEventsOn:()=>[],dateLabel:x=>x,esc:x=>String(x),guKindLabel:{},guAgenda:()=>'',guDayCard:()=>'',todayCard:()=>'',card:(a,b)=>a+b,head:()=>'',btn:()=>'',icon:()=>'',holidayRangeLabel:()=>'',rowItem:()=>''};
 vm.createContext(c);return vm.runInContext(src.slice(start,end)+'\ncalendar()',c);
}
const old=fs.readFileSync(process.argv[2],'utf8'),now=fs.readFileSync('index.html','utf8');
function buttons(html){return [...html.matchAll(/<button class="day [^"]*" data-action="select-date" data-id="([^"]+)"[^>]*>/g)].map(m=>({date:m[1],html:m[0]}))}
function check(src,today,selected,y,m,expected){const b=buttons(render(src,today,selected,y,m));assert(b.length>=28);const current=b.filter(x=>x.html.includes('aria-current="date"'));assert.deepEqual(current.map(x=>x.date),expected);for(const x of b)assert(x.html.includes('aria-pressed="'+(x.date===selected)+'"'));return b;}
check(old,'2026-12-31','2026-12-25',2026,11,[]);
check(now,'2026-12-31','2026-12-25',2026,11,['2026-12-31']);
check(now,'2026-12-31','2026-12-31',2026,11,['2026-12-31']);
check(now,'2026-12-31','2027-01-01',2027,0,[]);
check(now,'2027-01-01','2026-12-31',2026,11,[]);
check(now,'2027-01-01','2027-01-01',2027,0,['2027-01-01']);
console.log('PASS exact v57 missing accessible current date reproduced; v58 selected/current distinction and year rollover verified.');
