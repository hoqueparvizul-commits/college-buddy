import {AttendanceSync} from './sync-core.mjs?v=18';
import {attendanceProjection,cloudValidator,holdWorkspaceLock} from './account-bridge.mjs?v=37';
import {configured,bootFirebase,FIREBASE_UID,MAX_BYTES} from './firebase-adapter.mjs?v=54';
const clone=x=>JSON.parse(JSON.stringify(x));
const scopeKey='college-buddy:firebase:v1:';
const safeError=code=>({'auth/popup-blocked':'Your browser blocked the sign-in window. Open AttendWise in Chrome or Safari and allow the pop-up.','auth/popup-closed-by-user':'Google sign-in was cancelled.','auth/unauthorized-domain':'Google sign-in is not available on this domain.','auth/operation-not-allowed':'Google sign-in is not enabled.','auth/network-request-failed':'Network unavailable. Try again later.'}[code]||'Google sign-in failed. Try again in your browser.');
export class FirebaseBridge{
 constructor({config,storage,clientFactory=bootFirebase,validate,upgrade,fresh,readGuest,switchView=()=>{},onStatus=()=>{},lock=holdWorkspaceLock,legacy=null}){
  Object.assign(this,{config,storage,clientFactory,validate,upgrade,fresh,readGuest,switchView,onStatus,lock,legacy});
  this.client=null;this.controller=null;this.stopWatch=null;this.releaseLock=null;this.unsubscribe=null;
  this.scope='locked';this.mode=config?.releaseEnabled===true?'checking-session':'not-configured';this.userId=null;this.accountEmail='';this.pendingUid=null;this.generation=0;this.closed=false;
  this.providers={state:config?.releaseEnabled===true?'checking':'not-configured',google:false};this.verifiedEmpty=false;this.initializing=false;this.status();
 }
 isExistingBlank(){const now=this.controller?.current;return !!now&&!now.dirty&&this.mode==='synced'&&JSON.stringify(now.payload)===JSON.stringify(this.project(this.fresh()))}
 status(){this.onStatus({scope:this.scope,mode:this.mode,providers:{...this.providers},signedIn:!!this.userId,accountEmail:this.accountEmail,canSignOut:!!this.client?.current(),canImport:this.scope==='account'&&(this.verifiedEmpty&&!this.controller?.current||this.isExistingBlank()),canStartEmpty:this.scope==='account'&&this.verifiedEmpty&&!this.controller?.current,dirty:!!this.controller?.current?.dirty,conflict:!!this.controller?.conflict,canLegacy:!!this.userId&&!!this.legacy,canLegacyVerify:!!this.userId&&!!this.legacy?.allowLegacyOAuth})}
 signedOut(){this.userId=null;this.lockView(this.providers.google?'sign-in-required':this.providers.state==='not-configured'?'not-configured':'auth-unavailable')}
 localBackup(){if(this.scope!=='account'||!this.userId)throw Error('Sign in first');return clone(this.readGuest())}
 detach(){this.generation++;this.verifiedEmpty=false;this.userId=null;this.accountEmail='';this.pendingUid=null;
  const stop=this.stopWatch;this.stopWatch=null;try{stop?.()}catch{}
  const old=this.controller;this.controller=null;old?.close();
  this.releaseLock?.();this.releaseLock=null;
 }
 lockView(mode='checking-session'){this.scope='locked';this.mode=mode;this.switchView({scope:'locked',payload:null,editable:false});this.status()}
 async start(){
  if(this.closed||this.initializing)return;
  if(!configured(this.config)){this.signedOut();return}
  this.lockView();this.initializing=true;
  try{
   this.client=await this.clientFactory(this.config);await this.client.ready();
   if(this.closed)return;
   // Auth Domain + configured provider were verified administratively before release.
   this.providers={state:'configured',google:true};
   this.unsubscribe=this.client.subscribe(user=>{if(this.initializing||this.closed)return;this.onUser(user)});
   this.initializing=false;await this.activate(this.client.current());
  }catch{this.initializing=false;this.providers={state:'unavailable',google:false};this.detach();this.lockView('auth-unavailable')}
 }
 onUser(user){
  if(this.closed||user&&['signing-out','signout-failed'].includes(this.mode))return;
  // Callback is deferred to avoid auth-provider re-entrancy. Drop stale results immediately.
  if(user?.uid&&(user.uid===this.pendingUid||user.uid===this.userId&&this.controller))return;
  if(!user){this.detach();this.signedOut();return}
  this.detach();this.pendingUid=user.uid;this.lockView();const gen=this.generation;
  queueMicrotask(()=>{if(!this.closed&&gen===this.generation)this.activate(user).catch(()=>{})});
 }
 async activate(user){
  if(this.closed)return;
  if(!user){this.detach();this.signedOut();return}
  if(!FIREBASE_UID(user.uid)){this.detach();this.lockView('unverified-session');return}
  if(user.uid===this.userId&&this.controller)return;
  this.detach();this.pendingUid=user.uid;this.lockView();const gen=this.generation;
  try{
   const uid=await this.client.verify(user);
   if(gen!==this.generation||this.closed)return;
   if(uid!==user.uid)throw Error('Identity mismatch');
   const release=await this.lock('firebase:'+uid);
   if(gen!==this.generation||this.closed){release?.();return}
   if(!release){this.lockView('workspace-open-elsewhere');return}
   this.releaseLock=release;
   const backend=await this.client.backend(uid);
   if(gen!==this.generation||this.closed)return;
   this.userId=uid;this.accountEmail=typeof user.email==='string'?user.email:'';this.pendingUid=null;this.scope='account';
   const projectionValid=cloudValidator(this.validate,this.upgrade);
   const current=this.controller=new AttendanceSync({accountId:uid,storage:this.storage,transport:backend,validateAccountId:FIREBASE_UID,keyPrefix:scopeKey,
    validate:x=>projectionValid(x)&&new TextEncoder().encode(JSON.stringify(x)).length<=MAX_BYTES,
    onChange:s=>{
     if(gen!==this.generation||this.closed||this.controller!==current)return;
     this.mode=s.mode;this.verifiedEmpty=s.mode==='empty';
     this.switchView({scope:'account',payload:s.payload?clone(s.payload):null,editable:!!s.payload});this.status();
    }});
   await current.initialize();
   if(gen!==this.generation||this.closed)return;
   // Ignore local-cache snapshots and acknowledgements already represented by the journal.
   // Transport subscription observes only server snapshots; coalesce notifications.
   let timer;const stop=backend.watch(()=>{clearTimeout(timer);timer=setTimeout(()=>current.sync().catch(()=>{}),500)},()=>{});
   this.stopWatch=()=>{clearTimeout(timer);stop()};
  }catch{if(gen===this.generation){this.detach();this.lockView('auth-or-storage-error')}}
 }
 signInGoogle(){
  if(this.scope!=='locked'||this.mode!=='sign-in-required'||!this.client||!this.providers.google)throw Error('Google sign-in is not available');
  // Must call immediately in the click handler; do not await another network probe first (popup blockers).
  return this.client.signIn().catch(e=>{throw Error(safeError(e?.code))});
 }
 project(data){
  const payload=attendanceProjection(data,this.validate,this.upgrade);
  if(new TextEncoder().encode(JSON.stringify(payload)).length>MAX_BYTES)throw Error('Attendance is too large for one private cloud document. Keep or export your local backup.');
  return payload;
 }
 importData(source,{confirmed=false}={}){
  if(!confirmed||this.scope!=='account'||!this.controller)throw Error('Confirm first upload into a verified empty Google account');
  // New imports require real calendar dates, valid weekly class days/times and unique nonempty class IDs; existing account reads/recovery stay compatible.
  if(!this.validate(source,true))throw Error('Backup contains invalid data, duplicate or empty class IDs, invalid recorded class IDs, invalid weekly class days or times, missing subject IDs, or impossible calendar dates. Original kept; no attendance was copied.');
  const projected=this.project(source);
  if(this.verifiedEmpty&&!this.controller.current)return this.controller.importGuest(projected);
  if(this.isExistingBlank())return this.controller.edit(projected);
  throw Error('Existing Google attendance is not empty; no data was changed');
 }
 importGuest({confirmed=false,blank=false}={}){return this.importData(blank?this.fresh():this.readGuest(),{confirmed})}
 save(payload){
  if(this.scope!=='account'||!this.controller?.current)throw Error('Google account is not editable');
  return this.controller.edit(this.project(payload));
 }
 async legacyExport(){
  if(!this.userId||this.scope!=='account'||!this.legacy)throw Error('Verify Google before recovering an older backup');
  const uid=this.userId,gen=this.generation;
  if(await this.client.verify(this.client.current())!==uid||gen!==this.generation)throw Error('Google account changed');
  const backup=await this.legacy.export();
  if(gen!==this.generation||uid!==this.userId)throw Error('Google account changed');
  if(backup&&[backup.local,backup.cloud].some(p=>p&&!this.validate(p)))throw Error('Invalid previous attendance backup');
  return backup;
 }
 async legacyVerify(){
  if(!this.userId||this.scope!=='account'||!this.legacy)throw Error('Verify Google before recovering an older backup');
  const uid=this.userId,gen=this.generation;
  if(await this.client.verify(this.client.current())!==uid||gen!==this.generation)throw Error('Google account changed');
  return this.legacy.verifyExisting();
 }
 async retry(){if(this.initializing||['signing-out','signout-failed'].includes(this.mode))return;if(this.controller)return this.controller.sync();if(this.client&&this.providers.google)return this.activate(this.client.current());this.unsubscribe?.();this.unsubscribe=null;this.client=null;return this.start()}
 resolve(choice){if(this.scope!=='account'||!this.controller)throw Error('No active account');return this.controller.resolve(choice)}
 async signOut({keepPending=false}={}){
  if(!this.client){this.detach();this.signedOut();return}
  if(this.controller?.current?.dirty&&!keepPending)throw Error('Sync or explicitly retain the private unsynced draft before signing out.');
  this.detach();this.lockView('signing-out');
  try{await this.client.signOut()}catch{this.lockView('signout-failed');throw Error('Could not sign out yet')}
  this.signedOut();
 }
 close(){this.closed=true;this.detach();this.unsubscribe?.();this.lockView('closed')}
}
