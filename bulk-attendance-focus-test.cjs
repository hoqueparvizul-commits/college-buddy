'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const before=process.argv[2]?fs.readFileSync(process.argv[2],'utf8'):execFileSync('git',['show','4a04081573028acd6efdf56c0841e768e7ea5756:index.html'],{encoding:'utf8',maxBuffer:2e6});
const after=fs.readFileSync(__dirname+'/index.html','utf8');
function run(src,{detail=0,cancel=false,screen='home',stale=false}={}){
 const date='2026-12-28',doc={body:{id:'body'}},calls=[];
 const b={dataset:{action:'attendance-bulk-present',id:date},isConnected:true};
 const mk=(id,status,pressed,dt=date)=>({dataset:{action:'mark',id,date:dt,status},disabled:false,getClientRects:()=>[{}],getAttribute:k=>k==='aria-pressed'?String(pressed):null,focus:o=>{calls.push([id,o.preventScroll]);doc.activeElement=id}});
 const unavailable=mk('other-date','present',true,'2026-12-27'),untouched=mk('absent','absent',true),unmarked=mk('not-present','present',false),newMark=mk('new','present',true);
 doc.activeElement=b;let handler,marked=0;
 doc.addEventListener=(name,fn)=>{assert.equal(name,'click');handler=fn};
 let ctx=vm.createContext({document:doc,accountEditable:true,accountEpoch:1,tab:screen,selected:date,$:id=>id==='dlg'?{open:false}:{querySelectorAll:()=>[unavailable,untouched,unmarked,newMark]},markPendingPresent:d=>{assert.equal(d,date);if(cancel)return;marked++;b.isConnected=false;doc.activeElement=doc.body;if(stale)ctx.accountEpoch++}});
 const st=src.indexOf('const attendanceFocusActions='),end=src.indexOf("document.addEventListener('change'",st);
 assert(st>=0&&end>st);vm.runInContext(src.slice(st,end),ctx);
 handler({target:{closest:()=>b},detail});
 return {focus:doc.activeElement,calls,body:doc.body,button:b,marked};
}
let r=run(before);assert.equal(r.focus,r.body);assert.equal(r.marked,1);console.log('REPRODUCED v47 bulk keyboard control detached with no restored focus');
for(const screen of ['home','calendar']){r=run(after,{screen});assert.equal(r.focus,'new');assert.deepEqual(r.calls,[['new',true]]);assert.equal(r.marked,1)}
r=run(after,{cancel:true});assert.equal(r.focus,r.button);assert.equal(r.marked,0);assert.deepEqual(r.calls,[]);
for(const opt of [{detail:1},{stale:true}]){r=run(after,opt);assert.equal(r.focus,r.body);assert.deepEqual(r.calls,[])}
console.log('PASS actual click and focus handlers: keyboard bulk to same-day marked Present; cancel, pointer and stale account unchanged');
