'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const before=execFileSync('git',['show','6a4cfbbce39c409020c61473732646b8d5c1c45c:index.html'],{encoding:'utf8',maxBuffer:2e6}),after=fs.readFileSync('index.html','utf8');
function fixture(src,wasOpen=true,keyboard=true,inside=true){
 const doc={body:{id:'body'}},outer={id:'more',isConnected:true},old={id:'old-button',isConnected:true,matches:q=>q===':focus-visible'&&keyboard};
 doc.activeElement=wasOpen?old:outer;
 const calls=[],heading={textContent:'',focus(options){calls.push(['heading',options.preventScroll]);doc.activeElement=this}},dlg={open:wasOpen,showModal(){calls.push(['showModal']);this.open=true}};
 let content={contains:n=>inside&&n===old,set innerHTML(_){old.isConnected=false;if(doc.activeElement===old)doc.activeElement=doc.body},scrollTop:50};
 const context=vm.createContext({accountEditable:true,lastFocus:wasOpen?outer:null,dialogMode:'',document:doc,$:id=>({dlg,'dialog-title':heading,'dialog-body':content}[id])});
 vm.runInContext(src.slice(src.indexOf('function openDialog('),src.indexOf('function closeDialog('))+";openDialog('New content','<form></form>','next')",context);
 return {context,doc,heading,outer,calls,content,old};
}
let r=fixture(before);assert.equal(r.doc.activeElement,r.doc.body);assert.deepEqual(r.calls,[]);console.log('REPRODUCED exact v39 nested focused element removed without new focus target');
r=fixture(after);assert.equal(r.doc.activeElement,r.heading);assert.deepEqual(r.calls,[['heading',true]]);assert.equal(r.context.lastFocus,r.outer);assert.equal(r.content.scrollTop,0);assert.equal(r.context.dialogMode,'next');
for(const [keyboard,inside] of [[false,true],[true,false],[false,false]]){r=fixture(after,true,keyboard,inside);assert.deepEqual(r.calls,[]);assert.equal(r.context.lastFocus,r.outer)}
r=fixture(after,false);assert.deepEqual(r.calls,[['showModal']]);assert.equal(r.context.lastFocus,r.outer);assert.equal(r.content.scrollTop,0);
assert.match(after,/<h3 id="dialog-title" tabindex="-1">/);
console.log('PASS keyboard-only nested title focus, no scroll, pointer and outside focus untouched; initial dialog and original outer focus preserved');
