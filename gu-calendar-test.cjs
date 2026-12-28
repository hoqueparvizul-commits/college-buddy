'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const old=fs.readFileSync(process.argv[2],'utf8'),now=fs.readFileSync('index.html','utf8');
const start=now.indexOf('const GU_CALENDAR='),end=now.indexOf('function holidayEnd(h)',start);
const state={holidays:[{id:'personal',title:'Personal closure',date:'2027-01-14'}],records:[{subjectId:'s',date:'2026-12-25',status:'present'}]};
const dateISO=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const c={state,dayISO:dateISO,dateLabel:x=>x,esc:x=>String(x),card:(a,b)=>a+b,head:(a,b)=>b};
vm.createContext(c);vm.runInContext(now.slice(start,end)+'\nthis.events=GU_CALENDAR;',c);
assert.equal(c.events.length,111);
const counts={};for(const e of c.events){assert.match(e[0],/^202[67]-\d\d-\d\d$/);assert.match(e[1],/^202[67]-\d\d-\d\d$/);assert(e[0]<=e[1]);counts[e[2]]=(counts[e[2]]||0)+1;assert.match(c.guEventSource(e),/^https:\/\/gauhati\.ac\.in\//)}
assert.deepEqual(counts,{restricted:46,holiday:43,academic:15,exam:5,vacation:2});
const before=JSON.stringify(state),titles=d=>Array.from(c.guEventsOn(d),e=>e[3]),kinds=d=>Array.from(c.guEventsOn(d),e=>e[2]);
assert(titles('2026-12-25').includes('Christmas Day'));assert(titles('2026-10-18').some(t=>t.includes('Durga Puja')));assert(titles('2026-10-25').some(t=>t.includes('Durga Puja')));assert(!titles('2026-10-26').some(t=>t.includes('Durga Puja')));
for(let d=1;d<=18;d++)assert(titles('2027-01-'+String(d).padStart(2,'0')).includes('Winter vacation'));assert(!titles('2027-01-19').includes('Winter vacation'));
for(let d=1;d<=31;d++)assert(titles('2027-07-'+String(d).padStart(2,'0')).includes('Summer vacation'));
assert(kinds('2027-01-14').includes('vacation')&&kinds('2027-01-14').includes('holiday'));assert.deepEqual(kinds('2026-12-24'),['restricted']);
assert(titles('2027-03-10').includes('Eid al-Fitr'));assert(kinds('2026-12-28').includes('academic'));assert(!kinds('2026-12-28').includes('vacation'));assert(!c.guEventsOn('2028-01-14').length);
assert.match(c.guAgenda(2027,0),/Winter vacation/);assert.match(c.guAgenda(2027,1),/last week of February \(exact date not specified\)/);assert.match(c.guAgenda(2027,6),/Summer vacation/);assert.match(c.guAgenda(2026,11),/Optional employee leave, not student holidays/);assert.match(c.guAgenda(2027,0),/does not cancel your scheduled classes or change attendance marks/);assert.equal(JSON.stringify(state),before);
for(const [a,b] of [['function holidaysOn(','function holidayRangeLabel('],['function holidayError(','function scheduleFor('],['function scheduleFor(','function classBounds('],['function classBounds(','function forDate('],['function stats(records,','function ']]){if(b==='function ')continue;let x=old.indexOf(a),y=old.indexOf(b,x+1),u=now.indexOf(a),v=now.indexOf(b,u+1);assert(x>=0&&y>x&&u>=0&&v>u);let expected=old.slice(x,y); // v57 changes only save feedback, not holiday/schedule/forecast semantics.
for(const [from,to] of [
 ["state=next;save();holidayList();notify('Holiday saved. Existing attendance marks were kept.');","state=next;const saved=save();holidayList();if(saved!==false)notify('Holiday saved. Existing attendance marks were kept.');"],
 ["save();holidayList();notify('Holiday removed. Existing attendance marks were kept.');","const saved=save();holidayList();if(saved!==false)notify('Holiday removed. Existing attendance marks were kept.');"],
 ["state=next;save();notify(pending.length+' previously unmarked '","state=next;if(save()!==false)notify(pending.length+' previously unmarked '"]]) expected=expected.replace(from,to);
assert.equal(expected,now.slice(u,v),a)}
console.log('PASS 111 exact dated reference events, spans/categories/sources, overlaps and unspecified dates; existing personal holidays and schedule/forecast untouched.');
