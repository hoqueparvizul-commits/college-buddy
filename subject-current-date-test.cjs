'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
function render(src,clock,selected){
 const start=src.indexOf('function subjects(){'),end=src.indexOf('function calendar(){',start);assert(start>=0&&end>start);
 const dayISO=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),dateObj=s=>new Date(s+'T12:00:00'),addDays=(s,n)=>{let d=dateObj(s);d.setDate(d.getDate()+n);return dayISO(d)};
 const state={subjects:[],records:[]};const c={state,selected,today:()=>clock,dateObj,addDays,dateLabel:x=>x,esc:x=>String(x),upcomingNote:()=>'',icon:()=>'',btn:()=>'',card:()=>'',empty:()=>''};vm.createContext(c);return vm.runInContext(src.slice(start,end)+'\nsubjects()',c);
}
const old=fs.readFileSync(process.argv[2],'utf8'),now=fs.readFileSync('index.html','utf8');
function check(src,today,selected,expected){const html=render(src,today,selected),b=[...html.matchAll(/<button class="([^"]*)" data-action="select-date" data-id="([^"]+)"[^>]*>/g)];assert.equal(b.length,7);assert.deepEqual(b.filter(x=>x[0].includes('aria-current="date"')).map(x=>x[2]),expected);for(const x of b)assert(x[0].includes('aria-pressed="'+(x[2]===selected)+'"'));assert.deepEqual(b.filter(x=>x[1].split(' ').includes('today')).map(x=>x[2]),expected);}
check(old,'2026-12-31','2027-01-01',[]);
check(now,'2026-12-31','2027-01-01',['2026-12-31']);
check(now,'2027-01-01','2026-12-31',['2027-01-01']);
check(now,'2027-01-01','2027-01-01',['2027-01-01']);
check(now,'2027-01-01','2027-01-10',[]);
assert.match(now,/\.date-row button\.today:not\(\.selected\),\.day\.today:not\(\.selected\)/);
console.log('PASS Subjects seven-day strip identifies today distinctly from selected date, including year rollover and offscreen today. No data writes.');
