import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {pathToFileURL} from 'node:url';
const before=path.resolve(process.argv[2]),after=path.resolve(process.argv[3]),load=p=>import(pathToFileURL(p+'/auth/google-account-settings.mjs').href);
let doc;
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.parent=null;this.dataset={};this.attributes={};this.disabled=false;this.hidden=false;this._text='';this.events={};this.className='';}
 get classList(){return{contains:n=>this.className.split(/\s+/).includes(n),add:n=>{if(!this.className.split(/\s+/).includes(n))this.className+=' '+n;}}}
 get isConnected(){return this===doc.body||!!this.parent?.isConnected}
 get firstElementChild(){return this.children[0]??null}
 get childElementCount(){return this.children.length}
 append(...items){for(const e of items){e.parent=this;this.children.push(e)}}
 prepend(e){e.parent=this;this.children.unshift(e)}
 get textContent(){return this._text+this.children.map(e=>e.textContent).join('')}
 set textContent(s){this.replaceChildren();this._text=String(s)}
 setAttribute(k,v){this.attributes[k]=String(v)}
 getAttribute(k){return this.attributes[k]??null}
 contains(e){return this===e||this.children.some(c=>c.contains(e))}
 matches(s){return s==='button[data-account-action]'&&this.tag==='button'&&!!this.dataset.accountAction}
 closest(sel){if(sel.startsWith('.')&&this.classList.contains(sel.slice(1)))return this;return this.parent?.closest(sel)??null}
 querySelectorAll(sel){return this.children.flatMap(e=>[...(e.matches(sel)?[e]:[]),...e.querySelectorAll(sel)])}
 getClientRects(){return this.isConnected&&!this.hidden?[{}]:[]}
 replaceChildren(...items){if(doc.activeElement!==this&&this.contains(doc.activeElement))doc.activeElement=doc.body;for(const c of this.children)c.parent=null;this.children=[];this._text='';this.append(...items)}
 focus(){if(this.isConnected&&!this.disabled)doc.activeElement=this}
 addEventListener(k,fn){this.events[k]=fn}
 async fireClick(detail=0){if(!this.disabled)return this.events.click?.({detail})}
}
function make(){doc={createElement:tag=>new Element(tag),activeElement:null,body:null,documentElement:null};doc.body=doc.createElement('body');doc.activeElement=doc.body;globalThis.document=doc;const root=doc.createElement('div');doc.body.append(root);let called=0;const bridge={generation:7,legacyExport:async()=>{called++;return{found:true,cloud:{records:[{}],archives:[]}}},legacyVerify:async()=>{},localBackup:()=>({records:[]}),retry:async()=>{},signOut:async()=>{}};const model={scope:'account',mode:'synced',providers:{google:true,state:'configured'},signedIn:true,accountEmail:'student@example.invalid',canSignOut:true,canImport:false,canStartEmpty:false,dirty:false,conflict:false,canLegacy:true,canLegacyVerify:true};return{root,bridge,model,called:()=>called}}
const button=(root,key)=>root.querySelectorAll('button[data-account-action]').find(x=>x.dataset.accountAction===key);
const panel=root=>root.children[0].children.find(x=>x.classList.contains('account-backups')).children[2];
{
 const {root,bridge,model}=make();const update=(await load(before)).mountGoogleAccountSettings(root,bridge,{confirm:()=>true});update(model);const toggle=button(root,'previous-recovery');toggle.focus();await toggle.fireClick();
 assert.equal(toggle.isConnected,false);assert.equal(button(root,'previous-recovery').getAttribute('aria-expanded'),'true');
 console.log('REPRO exact previous draft: native activation target DOM node was destroyed on opening disclosure. Browser failure recorded separately.');
}
{
 const {root,bridge,model,called}=make();const update=(await load(after)).mountGoogleAccountSettings(root,bridge,{confirm:()=>true});update(model);let toggle=button(root,'previous-recovery');
 assert.equal(toggle.getAttribute('aria-expanded'),'false');assert(panel(root).hidden);
 toggle.focus();await toggle.fireClick();assert.equal(button(root,'previous-recovery'),toggle);assert.equal(doc.activeElement,toggle);assert.equal(toggle.getAttribute('aria-expanded'),'true');assert(!panel(root).hidden);assert(button(root,'Check previous account backup'));assert.equal(called(),0);
 update({...model,providers:{...model.providers}});assert.equal(button(root,'previous-recovery'),toggle);assert.equal(doc.activeElement,toggle);
 await toggle.fireClick();assert.equal(button(root,'previous-recovery'),toggle);assert.equal(doc.activeElement,toggle);assert(panel(root).hidden);assert.equal(toggle.getAttribute('aria-expanded'),'false');
 await toggle.fireClick(1);assert.equal(toggle.getAttribute('aria-expanded'),'true');const check=button(root,'Check previous account backup');await check.fireClick();assert.equal(called(),1);assert(button(root,'Download cloud backup · 1 records'));
 // A different status must render, preserving available controls and open disclosure.
 update({...model,mode:'offline-or-error'});toggle=button(root,'previous-recovery');assert.equal(toggle.getAttribute('aria-expanded'),'true');assert(button(root,'Download cloud backup · 1 records'));
 // Even an identical display model on a different generation must clear recovered details.
 bridge.generation++;update({...model,mode:'offline-or-error'});toggle=button(root,'previous-recovery');assert.equal(toggle.getAttribute('aria-expanded'),'false');assert.equal(button(root,'Download cloud backup · 1 records'),undefined);assert(panel(root).hidden);
 update({...model,mode:'sign-in-required',signedIn:false,canLegacy:false,accountEmail:'',canLegacyVerify:false});assert.equal(button(root,'previous-recovery'),undefined);assert(button(root,'Continue with Google'));
 console.log('PASS disclosure DOM identity, keyboard/pointer semantics, equivalent status no-op, real status change, generation change clears recovery, signed-out lock retained; no account data.');
}
// Extract exact source event handler. Not a browser test; demonstrates a queued close cannot override newer focus.
function dialogHandler(dir){
 const html=fs.readFileSync(dir+'/index.html','utf8'),line=html.split('\n').find(l=>l.startsWith("$('dlg').addEventListener('close',"));assert(line);
 let fn;const dlg={open:false,addEventListener:(e,g)=>{assert.equal(e,'close');fn=g;},contains:e=>e===child};const body={},de={},child={},opener={isConnected:true,focus(){ctx.document.activeElement=opener;calls++}},newControl={};let calls=0;
 const ctx=vm.createContext({$:()=>dlg,lastFocus:opener,dialogMode:'menu',document:{activeElement:newControl,body,documentElement:de}});vm.runInContext(line,ctx);
 return{ctx,dlg,opener,newControl,body,child,run:fn,calls:()=>calls};
}
let d=dialogHandler(before);d.run();assert.equal(d.ctx.document.activeElement,d.opener);console.log('REPRO old queued dialog-close callback overrides focus already moved to another control.');
d=dialogHandler(after);d.run();assert.equal(d.ctx.document.activeElement,d.newControl);assert.equal(d.calls(),0);
d=dialogHandler(after);d.ctx.document.activeElement=d.body;d.run();assert.equal(d.ctx.document.activeElement,d.opener);assert.equal(d.calls(),1);
d=dialogHandler(after);d.ctx.document.activeElement=d.child;d.run();assert.equal(d.ctx.document.activeElement,d.opener);assert.equal(d.calls(),1);
d=dialogHandler(after);d.dlg.open=true;d.run();assert.equal(d.ctx.lastFocus,d.opener);assert.equal(d.ctx.dialogMode,'menu');assert.equal(d.ctx.document.activeElement,d.newControl);
console.log('PASS delayed dialog close preserves newer focus and restores connected opener when focus remains on body or dialog.');
