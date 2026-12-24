import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {AccountBridge,attendanceProjection,cloudValidator,probeProviders,checkConfig,PROJECT_URL,SITE_URL,holdWorkspaceLock} from './account-bridge.mjs';
const A='10000000-0000-4000-8000-000000000001',B='20000000-0000-4000-8000-000000000002';
const cp=x=>JSON.parse(JSON.stringify(x));
const ctx=vm.createContext({structuredClone,Date,Math});
vm.runInContext(readFileSync(new URL('./validator-v16-fixture.js',import.meta.url),'utf8'),ctx);
const {validate,upgrade,fresh}=ctx.contract;
let guest=cp(fresh());guest.profile.name='Synthetic student';guest.profile.roll='SYNTHETIC-ROLL';
guest.subjects=[{id:'paper',name:'Testing',code:'T',target:75}];
guest.records=[{subjectId:'paper',date:'2026-12-24',status:'present',localOnlyTag:'do not send'}];
guest.exams=[{id:'x',title:'Legacy exam',date:'2026-12-30',time:'',room:''}];
assert(validate(guest));
const large=cp(guest);large.records=Array.from({length:744},(_,i)=>{
 const date=new Date(Date.UTC(2023,0,1+i)).toISOString().slice(0,10);
 return {subjectId:'paper',date,status:['present','absent','cancelled'][i%3]};
});assert(validate(large));
const bigProjected=attendanceProjection(large,validate,upgrade);
assert.deepEqual(bigProjected.records,large.records);
const projected=attendanceProjection(guest,validate,upgrade);
assert.equal(projected.records.length,1);assert(!('localOnlyTag' in projected.records[0]));
assert(!('roll' in projected.profile));assert.equal(projected.exams.length,0);
assert.equal(guest.exams.length,1);assert.equal(guest.profile.roll,'SYNTHETIC-ROLL');
assert(cloudValidator(validate,upgrade)(projected));
assert(!cloudValidator(validate,upgrade)({...projected,secret:'bad'}));
const config={releaseEnabled:true,url:PROJECT_URL,publishableKey:'sb_publishable_mock_only'};
let settingsFetches=0,enabled={github:false};
const fetcher=async (url,request)=>{
 assert.equal(url,PROJECT_URL+'/auth/v1/settings');assert.equal(request.cache,'no-store');
 assert.equal(request.credentials,'omit');settingsFetches++;
 return {ok:true,json:async()=>({external:{...enabled,email:true}})};
};
assert.equal((await probeProviders({releaseEnabled:false},async()=>assert.fail('Disabled feature must not fetch'))).state,'not-configured');
assert.throws(()=>checkConfig({...config,publishableKey:'sb_secret_do_not_use'}));
assert.deepEqual(await probeProviders(config,fetcher),{state:'verified',github:false});
assert.equal((await probeProviders(config,async()=>{throw Error('offline')})).state,'unavailable');
console.log('PASS exact project and publishable-key gate, read-only provider probe, real v16 validator and 744 synthetic records preserved exactly.');
const rows=new Map(),storageStore=new Map();
const storage={getItem:k=>storageStore.get(k)??null,setItem:(k,v)=>storageStore.set(k,v)};
let session=null,authListener=null,watcher=null,calls=[],online=true;
const auth={
 getSession:async()=>({data:{session},error:null}),
 getUser:async()=>({data:{user:session?.user},error:online?null:{message:'offline'}}),
 onAuthStateChange(fn){authListener=fn;return {data:{subscription:{unsubscribe(){authListener=null}}}}},
 signInWithOAuth:async opts=>{calls.push(['github',opts]);return {error:null}},
 signInWithOtp:async opts=>{calls.push(['send',opts.phone]);return {error:null}},
 verifyOtp:async opts=>{calls.push(['verify',opts.type]);return {error:null}},
 signOut:async opts=>{assert.equal(opts.scope,'local');session=null;authListener?.('SIGNED_OUT',null);return {error:null}}
};
function query(){
 let where={},op='select',payload;
 const q={select(){return q},eq(k,v){where[k]=v;return q},insert(p){op='insert';payload=p;return q},update(p){op='update';payload=p;return q},
 async maybeSingle(){
  if(!online)return {error:{message:'offline'}};
  let owner=where.user_id??payload?.user_id;
  if(owner!==session?.user?.id)return {error:{code:'42501',message:'RLS denied'}};
  let r=rows.get(owner);
  if(op==='insert'){if(r)return {error:{code:'23505'}};rows.set(owner,cp(payload));return {data:cp(payload),error:null}}
  if(op==='update'){if(!r||r.revision!==where.revision)return {data:null,error:null};
   r={...r,...payload};rows.set(owner,cp(r));return {data:cp(r),error:null}}
  return {data:r?cp(r):null,error:null}
 }};
 return q;
}
const client={auth,from(table){assert.equal(table,'college_buddy_state');return query()},channel(name){assert(name.startsWith('college-buddy-own-state-'));return {on(ev,opts,cb){assert.equal(opts.filter,'user_id=eq.'+session.user.id);watcher=cb;return this},subscribe(){return this}}},removeChannel(){watcher=null}};
let view,events=[],locks=new Set(),clock=0,guestWrites=0;
const bridge=new AccountBridge({config,storage,fetcher,clientFactory:async()=>client,validate,upgrade,fresh,
 readGuest:()=>guest,writeGuest:v=>{guest=v;guestWrites++},
 lock:async id=>{if(locks.has(id))return null;locks.add(id);return()=>locks.delete(id)},
 switchView:v=>{view=v;events.push({scope:v.scope,payload:v.payload?cp(v.payload):null})},
 onStatus:s=>{assert(!('token' in s))},now:()=>clock});
await bridge.start();assert.equal(view.scope,'guest');
await assert.rejects(()=>bridge.signInGitHub(),/not enabled/);
assert.equal(calls.length,0);assert.equal(rows.size,0);
enabled={github:true};await bridge.signInGitHub();assert.equal(calls[0][1].options.redirectTo,SITE_URL);assert.equal(calls[0][1].provider,'github');
assert.equal(rows.size,0); // provider calls never upload local data.
async function activate(id){
 session={user:{id,is_anonymous:false}};authListener('SIGNED_IN',session);
 await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
}
await activate(A);assert.equal(view.scope,'account');assert.equal(view.payload,null);
assert.throws(()=>bridge.importGuest(),/Confirm/);assert.equal(rows.size,0);
await bridge.importGuest({confirmed:true});assert.equal(rows.get(A).payload.records.length,1);
assert.equal(rows.get(A).payload.exams.length,0);assert.equal(guest.exams.length,1);
const edit=cp(view.payload);edit.records.push({subjectId:'paper',date:'2026-12-25',status:'present'});
await bridge.save(edit);assert.equal(rows.get(A).revision,2);assert.equal(rows.get(A).payload.records.length,2);assert.equal(guest.records.length,1);assert.equal(guestWrites,0);
assert.throws(()=>bridge.importGuest({confirmed:true}),/empty/);
online=false;
const offline=cp(view.payload);offline.records.push({subjectId:'paper',date:'2026-12-26',status:'absent'});
await bridge.save(offline);assert.equal(bridge.mode,'offline-or-error');assert.equal(rows.get(A).payload.records.length,2);
await assert.rejects(()=>bridge.signOut(),/Unsynced/);
await bridge.signOut({keepPending:true});assert.equal(view.scope,'guest');assert.equal(view.payload.records.length,1);
assert.equal(locks.size,0);assert(!watcher);
online=true;
await activate(B);assert.equal(view.scope,'account');assert.equal(view.payload,null);assert.equal(rows.has(B),false);
await bridge.importGuest({confirmed:true,blank:true});assert.equal(rows.get(B).payload.records.length,0);assert.equal(rows.get(A).payload.records.length,2);
await bridge.signOut();
await activate(A);assert.equal(rows.get(A).payload.records.length,3);assert.equal(bridge.mode,'synced');
assert.equal(guestWrites,0);
console.log('PASS provider gating + exact OAuth redirect + opt-in initial upload + guest/account isolation + two account separation + local signout + offline retry.');
// Cloud conflict simulated from second device; no silent overwrite and backup on explicit resolution.
const newer=cp(rows.get(A));newer.revision++;newer.payload.records.push({subjectId:'paper',date:'2026-12-27',status:'present'});rows.set(A,newer);
const local=cp(view.payload);local.records.push({subjectId:'paper',date:'2026-12-28',status:'absent'});
await bridge.save(local);assert.equal(bridge.mode,'conflict');assert.equal(rows.get(A).payload.records.at(-1).date,'2026-12-27');
await bridge.resolve('use-cloud');assert.equal(view.payload.records.at(-1).date,'2026-12-27');assert(storageStore.has('college-buddy:cloud:v1:'+A+':conflict-recovery'));
assert.equal(bridge.mode,'synced');
assert.equal(await holdWorkspaceLock(A,null),null);
await bridge.signOut();
let unblock;const originalGetUser=auth.getUser;
auth.getUser=()=>new Promise(r=>unblock=r);
session={user:{id:A,is_anonymous:false}};authListener('SIGNED_IN',session);
await new Promise(r=>setImmediate(r));assert.equal(view.scope,'locked');
session=null;authListener('SIGNED_OUT',null);
unblock({data:{user:{id:A,is_anonymous:false}},error:null});
await new Promise(r=>setImmediate(r));assert.equal(view.scope,'guest');
assert.equal(view.payload.records.length,1);
auth.getUser=originalGetUser;
locks.add(A);await activate(A);assert.equal(view.scope,'locked');assert.equal(view.payload,null);
locks.delete(A);await bridge.signOut();
bridge.close();assert.equal(view.scope,'locked');
console.log('PASS CAS conflict, explicit recovery, fail-closed lock and cleanup. MOCK ONLY: no hosted authentication/sync has been verified.');
