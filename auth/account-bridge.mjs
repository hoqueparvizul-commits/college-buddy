// College Buddy attendance-only authentication draft. No real credentials included.
// Do not deploy until the release checklist has been completed.
import {AttendanceSync,supabaseTransport,watchOwnAttendance} from './sync-core.mjs';
export const SITE_URL='https://hoqueparvizul-commits.github.io/college-buddy/';
export const PROJECT_URL='https://stmcdphbjmniwytxelyd.supabase.co';
export const SDK_VERSION='2.121.0';
export const GUEST_KEY='college-buddy-rebuild:v2';
const UID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clone=value=>JSON.parse(JSON.stringify(value));
const disabled=()=>({github:false});
const ARRAY_FIELDS=['subjects','records','slots','holidays','history','corrections','readNotices'];
const LEGACY_FIELDS=['exams','tasks','marks','gpa'];
const PROFILE_FIELDS=['name','college','semester','target','theme'];
const FIELDS=['version','profile','semester','archives',...ARRAY_FIELDS,...LEGACY_FIELDS];

// Deliberately whitelist only attendance-related schema fields. Legacy exam/task/grade data
// remains in the original local guest backup, not uploaded. Per-field whitelist strips unknown
// properties e.g. token/secret-like metadata before sending. RLS, not this, is security authority.
const pick=(obj,keys)=>Object.fromEntries(keys.filter(k=>Object.prototype.hasOwnProperty.call(obj??{},k)).map(k=>[k,clone(obj[k])]));
const ROW_FIELDS={
 subjects:['id','name','code','target'],records:['subjectId','date','status','slotId','slotLabel'],
 slots:['id','subjectId','day','start','end','room','effectiveFrom'],holidays:['id','date','title','end'],
 history:['name','date','from','to','at'],corrections:['id','subjectId','date','slotId','reason','status','decision','at']
};
function projectSemester(source){
 const piece={semester:pick(source.semester,['start','end','first','last'])};
 for(const field of ARRAY_FIELDS){
   const rows=source[field]??[];
   piece[field]=field==='readNotices'?[...rows]:rows.map(row=>pick(row,ROW_FIELDS[field]));
 }
 for(const field of LEGACY_FIELDS)piece[field]=[];
 return piece;
}
export function attendanceProjection(source,validate,upgrade){
 if(!validate(source))throw Error('Invalid local attendance data; original kept');
 const clean=upgrade(clone(source));
 const result={version:2,profile:pick(clean.profile,PROFILE_FIELDS),...projectSemester(clean),
  archives:clean.archives.map(a=>({id:a.id,data:projectSemester(a.data)}))};
 if(!validate(result)||new TextEncoder().encode(JSON.stringify(result)).length>2_000_000)
   throw Error('Attendance backup is invalid or too large; original kept');
 return result;
}
function canonical(value){
 if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
 return value;
}
export function cloudValidator(validate,upgrade){
 return value=>{try{
  if(!value||value.version!==2||Object.keys(value).some(k=>!FIELDS.includes(k)))return false;
  return JSON.stringify(canonical(attendanceProjection(value,validate,upgrade)))===JSON.stringify(canonical(value));
 }catch{return false}};
}
export function checkConfig(config){
 if(config?.releaseEnabled!==true||!config?.publishableKey)return false;
 if(config.url!==PROJECT_URL||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.publishableKey??''))
   throw Error('Use only this project’s publishable key; not a service role or secret');
 return true;
}
// Official auth/v1/settings endpoint, read-only, fetch must not be intercepted by an offline cache.
export async function probeProviders(config,fetcher=fetch){
 if(!checkConfig(config))return {state:'not-configured',...disabled()};
 try{
  const res=await fetcher(PROJECT_URL+'/auth/v1/settings',{
   method:'GET',headers:{apikey:config.publishableKey,Accept:'application/json'},
   cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!res.ok)throw Error('Cannot verify providers');
  const body=await res.json();
  if(!body?.external||typeof body.external!=='object')throw Error('Invalid settings');
  return {state:'verified',github:body.external.github===true};
 }catch{return {state:'unavailable',...disabled()}}
}
// SDK is vendored from the pinned npm lock, lazy-loaded after release flag + explicit configuration.
// Do not import a CDN floating @2 tag. Do not store GitHub provider access/refresh tokens separately.
export async function bootOfficialClient(config,loadSdk=()=>import('./vendor/supabase-2.121.0.mjs')){
 if(!checkConfig(config))throw Error('Account feature not configured');
 const {createClient}=await loadSdk();
 return createClient(PROJECT_URL,config.publishableKey,{auth:{
  flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,
  storageKey:'college-buddy:auth-session:v1'
 }});
}

// One account workspace writer per origin, using Web Locks. A browser with no Web Locks
// cannot enable synced writes in this draft: fail closed, guest continues working.
// A held lock prevents simultaneous tabs clobbering one shared, local offline journal.
export async function holdWorkspaceLock(accountId,locks=globalThis.navigator?.locks){
 if(!locks?.request)return null;
 let resolveAcquired,release;
 const acquired=new Promise(r=>resolveAcquired=r);
 const hold=new Promise(r=>release=r);
 locks.request('college-buddy:workspace:'+accountId,{mode:'exclusive',ifAvailable:true},async lock=>{
  resolveAcquired(lock?release:null);if(lock)await hold;
 }).catch(()=>resolveAcquired(null));
 return acquired;
}

// API contract: switchView({scope,payload,editable}) is synchronous; caller MUST clear old DOM/dialog,
// selected reports, exports, pending form values and in-memory state on a scope transition.
// With scope:'locked' disable view and editing. Never render private data for another account.
export class AccountBridge{
 constructor({config,storage,fetcher=fetch,clientFactory=bootOfficialClient,validate,upgrade,
  fresh,readGuest,writeGuest,switchView=()=>{},onStatus=()=>{},lock=holdWorkspaceLock,now=Date.now,allowOfflineGuest=()=>false}){
  Object.assign(this,{config,storage,fetcher,clientFactory,validate,upgrade,fresh,
   readGuest,writeGuest,switchView,onStatus,lock,now,allowOfflineGuest});
  this.providers={state:'not-configured',...disabled()};this.client=null;
  this.controller=null;this.stopWatch=null;this.releaseLock=null;this.subscription=null;
  this.scope='guest';this.userId=null;this.mode='guest';this.generation=0;
  this.verifiedEmpty=false;this.syncQueue=Promise.resolve();this.closed=false;
  this.status();
 }
 status(){
  this.onStatus({
   scope:this.scope,mode:this.mode,providers:{...this.providers},
   signedIn:!!this.userId,canImport:this.scope==='account'&&this.verifiedEmpty&&!this.controller?.current,
   dirty:!!this.controller?.current?.dirty,conflict:!!this.controller?.conflict
  });
 }
 guest(){
  this.scope='guest';this.userId=null;this.mode='guest';this.verifiedEmpty=false;
  let guest;try{guest=clone(this.readGuest())}catch{guest=this.fresh();this.mode='guest-data-invalid'}
  this.switchView({scope:'guest',payload:guest,editable:true});this.status();
 }
 detach(){
  this.generation++;this.verifiedEmpty=false;this.userId=null;
  const stop=this.stopWatch;this.stopWatch=null;try{stop?.()}catch{}
  const old=this.controller;this.controller=null;old?.close();
  const release=this.releaseLock;this.releaseLock=null;release?.();
 }
 lockView(mode='loading'){
  this.scope='locked';this.mode=mode;this.switchView({scope:'locked',payload:null,editable:false});this.status();
 }
 async start(){
  if(!checkConfig(this.config)){this.guest();return}
  this.lockView('checking-session');
  try{
   this.providers=await probeProviders(this.config,this.fetcher);this.status();
   // An existing authenticated session is still validated even if provider settings are unavailable.
   this.client=await this.clientFactory(this.config);
   const {data,error}=await this.client.auth.getSession();if(error)throw error;
   // Register immediately after getSession and process via a deferred non-async callback,
   // avoiding Supabase auth lock/deadlock.
   const sub=this.client.auth.onAuthStateChange((event,session)=>this.onAuth(event,session));
   this.subscription=sub.data.subscription;
   await this.activate(data.session);
  }catch{this.detach();if(this.allowOfflineGuest()){this.providers={state:'unavailable',...disabled()};this.guest()}else this.lockView('auth-unavailable')}
 }
 onAuth(event,session){
  if(this.closed||event==='INITIAL_SESSION')return;
  if(event==='SIGNED_OUT'||!session){this.detach();this.guest();return}
  if(session.user?.id===this.userId&&this.controller){
    if(event==='TOKEN_REFRESHED')this.controller.sync().catch(()=>{});
    return;
  }
  // Lock immediately before entering an async callback; a stale result cannot populate another account.
  this.detach();this.lockView('checking-session');
  const gen=this.generation;
  queueMicrotask(()=>{if(!this.closed&&gen===this.generation)this.activate(session).catch(()=>{
   if(gen===this.generation){this.detach();this.lockView('auth-unavailable')}
  })});
 }
 async activate(session){
  if(this.closed)return;
  if(!session){this.detach();this.guest();return}
  if(!UID.test(session.user?.id??'')){this.detach();this.lockView('unverified-session');return}
  const claimed=session.user.id;
  if(claimed===this.userId&&this.controller)return;
  this.detach();this.lockView('checking-session');const gen=this.generation;
  try{
   const {data,error}=await this.client.auth.getUser();
   if(gen!==this.generation||this.closed)return;
   if(error||!data?.user||data.user.id!==claimed||data.user.is_anonymous===true)
     throw Error('Session not verified');
   const release=await this.lock(claimed);
   if(gen!==this.generation||this.closed){release?.();return}
   if(!release){this.lockView('workspace-open-elsewhere');return}
   this.releaseLock=release;this.userId=claimed;this.scope='account';
   const local=this.controller=new AttendanceSync({accountId:claimed,storage:this.storage,
    transport:supabaseTransport(this.client),validate:cloudValidator(this.validate,this.upgrade),
    onChange:s=>{
      if(gen!==this.generation||this.closed||this.controller!==local)return;
      this.mode=s.mode;this.verifiedEmpty=s.mode==='empty';
      this.switchView({scope:'account',payload:s.payload?clone(s.payload):null,editable:!!s.payload});
      this.status();
    }});
   await local.initialize();
   if(gen!==this.generation||this.closed)return;
   this.stopWatch=watchOwnAttendance(this.client,local);
  }catch{
    if(gen===this.generation){this.detach();this.lockView('auth-or-storage-error')}
  }
 }
 async refreshProviders(){
  this.providers=await probeProviders(this.config,this.fetcher);this.status();return this.providers;
 }
 async signInGitHub(){
  if(this.scope!=='guest'||!this.client)throw Error('Sign in only from guest mode');
  const p=await this.refreshProviders();
  if(this.scope!=='guest'||!p.github)throw Error('GitHub sign-in is not enabled');
  const {error}=await this.client.auth.signInWithOAuth({provider:'github',options:{redirectTo:SITE_URL}});
  if(error)throw Error('GitHub sign-in failed; try again later');
 }
 importGuest({confirmed=false,blank=false}={}){
  if(!confirmed||this.scope!=='account'||!this.verifiedEmpty||!this.controller||this.controller.current)
    throw Error('Confirm first upload only into a verified empty account');
  const source=blank?this.fresh():this.readGuest();
  return this.controller.importGuest(attendanceProjection(source,this.validate,this.upgrade));
 }
 save(payload){
  if(this.scope==='guest'){if(!this.validate(payload))throw Error('Invalid guest state');this.writeGuest(clone(payload));return Promise.resolve()}
  if(this.scope!=='account'||!this.controller?.current)throw Error('Account is not editable');
  return this.controller.edit(attendanceProjection(payload,this.validate,this.upgrade));
 }
 async retry(){if(this.controller)return this.controller.sync();if(this.client){const r=await this.client.auth.getSession();if(r.error)throw Error('Unable to verify session');return this.activate(r.data.session)}return this.start()}
 resolve(choice){if(this.scope!=='account'||!this.controller)throw Error('No active account');return this.controller.resolve(choice)}
 async signOut({keepPending=false}={}){
  if(!this.client){this.detach();this.guest();return}
  if(this.controller?.current?.dirty&&!keepPending)throw Error('Unsynced local changes. Sync or explicitly keep the private draft before signing out.');
  // Close before signOut so delayed network completion cannot apply to guest or a new account.
  this.detach();this.lockView('signing-out');
  const {error}=await this.client.auth.signOut({scope:'local'});
  if(error){this.lockView('signout-failed');throw Error('Could not sign out yet')}
  this.guest();
 }
 close(){this.closed=true;this.detach();this.subscription?.unsubscribe();this.lockView('closed')}
}
