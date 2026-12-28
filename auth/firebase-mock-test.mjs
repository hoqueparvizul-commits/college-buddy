import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {FirebaseBridge} from './firebase-bridge.mjs';
import {bootFirebase,firestoreTransport,configured,FIREBASE_VERSION} from './firebase-adapter.mjs';
const cp=x=>JSON.parse(JSON.stringify(x)),ctx=vm.createContext({structuredClone,Date,Math});
vm.runInContext(readFileSync(new URL('./validator-v16-fixture.js',import.meta.url),'utf8'),ctx);
const {validate,upgrade,fresh}=ctx.contract;
const config={releaseEnabled:true,apiKey:'AIzaSyntheticMockOnly0000000000000',projectId:'college-buddy-attendance',authDomain:'college-buddy-attendance.firebaseapp.com',appId:'1:123456:web:abcdef'};
assert(configured(config));assert(!configured({...config,releaseEnabled:false}));
assert.throws(()=>configured({...config,projectId:'other'}));
assert.equal(FIREBASE_VERSION,'13.5.0');
const A='SyntheticFirebaseUID000000001',B='SyntheticFirebaseUID000000002';
const uidUser=uid=>({uid,emailVerified:true,isAnonymous:false,providerData:[{providerId:'google.com'}]});
const auth={currentUser:null,authStateReady:async()=>{}};let listener,watcher,online=true,calls=[],rows=new Map(),next=A;let tokenOverride={},reloadFailure=null;
const sdkAuth={
 initializeAuth(app,opts){assert.deepEqual(opts.persistence,[sdkAuth.indexedDBLocalPersistence,sdkAuth.browserLocalPersistence]);return auth},
 indexedDBLocalPersistence:{},browserLocalPersistence:{},browserSessionPersistence:{},browserPopupRedirectResolver:{},
 GoogleAuthProvider:class{setCustomParameters(v){calls.push(v)}},
 reload:async u=>{if(reloadFailure)throw Object.assign(Error(reloadFailure),{code:reloadFailure});if(!online)throw Object.assign(Error('offline'),{code:'auth/network-request-failed'});assert.equal(u.uid,auth.currentUser.uid)},
 getIdTokenResult:async u=>{listener?.(u);return {signInProvider:'google.com',claims:{email_verified:true,sub:u.uid},expirationTime:new Date(Date.now()+3600000).toISOString(),...tokenOverride}},
 onIdTokenChanged(a,cb){listener=cb;return()=>listener=null},
 signInWithPopup:async(a,provider)=>{calls.push('google-popup');auth.currentUser=uidUser(next);listener(auth.currentUser);return {user:auth.currentUser}},
 signOut:async()=>{auth.currentUser=null;listener(null)}
};
const store={initializeFirestore:()=>({}),memoryLocalCache:()=>({}),doc:(db,col,id)=>{assert.equal(col,'collegeBuddyAttendance');return id},
 getDocFromServer:async id=>{if(!online)throw Error('offline');if(auth.currentUser?.uid!==id)throw Error('denied');return snap(id)},
 runTransaction:async(db,fn)=>{if(!online)throw Error('offline');let staged;
  const result=await fn({get:async id=>{assert.equal(id,auth.currentUser.uid);return snap(id)},set:(id,data)=>{assert.equal(id,auth.currentUser.uid);staged=[id,cp(data)]}});
  if(staged){let [id,data]=staged;assert.equal(data.user_id,id);assert.equal(data.revision,(rows.get(id)?.revision||0)+1);rows.set(id,data)}return result},
 onSnapshot:(id,opts,fn)=>{watcher=fn;return()=>{watcher=null}}
};
function snap(id){return {exists:()=>rows.has(id),data:()=>cp(rows.get(id)),metadata:{fromCache:false,hasPendingWrites:false}}}
const loader=async path=>path==='firebase-app.js'?{initializeApp(c,name){assert.equal(c.projectId,config.projectId);return {name}}}:path==='firebase-auth.js'?sdkAuth:store;
const storageRows=new Map(),storage={getItem:k=>storageRows.get(k)??null,setItem:(k,v)=>storageRows.set(k,v)};
const guest=cp(fresh());guest.profile.name='Synthetic student';guest.profile.semester='7';guest.profile.roll='local only';guest.subjects=[{id:'test',name:'Testing',code:'T',target:75}];
guest.records=Array.from({length:600},(_,i)=>({subjectId:'test',date:new Date(Date.UTC(2024,0,1+i)).toISOString().slice(0,10),status:i%3?'present':'absent'}));
const archive={...cp(fresh()),subjects:cp(guest.subjects),records:Array.from({length:144},(_,i)=>({subjectId:'test',date:new Date(Date.UTC(2023,0,1+i)).toISOString().slice(0,10),status:'present'}))};
delete archive.profile;delete archive.version;delete archive.archives;guest.archives=[{id:'6',data:archive}];assert(validate(guest));
const baseline=JSON.stringify(guest);let view,states=[],locks=new Set();
let bridge=new FirebaseBridge({config,storage,clientFactory:c=>bootFirebase(c,loader),validate,upgrade,fresh,readGuest:()=>guest,
 switchView:v=>{view=v},onStatus:s=>states.push(s),
 lock:async id=>{if(locks.has(id))return null;locks.add(id);return()=>locks.delete(id)}});
assert.equal(states[0].mode,'checking-session');await bridge.start();assert.equal(view.scope,'locked');assert.equal(view.editable,false);assert.equal(rows.size,0);
await bridge.signInGoogle();await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
assert.equal(view.scope,'account');assert.equal(view.payload,null);assert.equal(rows.size,0);assert.throws(()=>bridge.importGuest(),/Confirm/);
await bridge.importGuest({confirmed:true});
assert.equal(JSON.parse(rows.get(A).payload).records.length,600);
assert.equal(JSON.parse(rows.get(A).payload).archives[0].data.records.length,144);
assert.equal(JSON.parse(rows.get(A).payload).profile.roll,undefined);assert.equal(JSON.stringify(guest),baseline);
assert.equal(bridge.mode,'synced');assert(calls.includes('google-popup'));
// Restart an authenticated session while network is unavailable. Only Firebase's restored user
// and valid cached token authorize the matching UID-scoped local journal.
bridge.close();online=false;
const resumed=new FirebaseBridge({config,storage,clientFactory:c=>bootFirebase(c,loader),validate,upgrade,fresh,readGuest:()=>guest,switchView:v=>{view=v},lock:async()=>()=>{}});
await resumed.start();assert.equal(view.scope,'account');assert.equal(view.editable,true);assert.equal(view.payload.records.length,600);assert.equal(resumed.mode,'offline-or-error');resumed.close();online=true;
assert.equal(await (await bootFirebase(config,loader)).verify(auth.currentUser),A);
const restored=(await bootFirebase(config,loader));const exactJournal=storageRows.get('college-buddy:firebase:v1:'+A);
for(const invalid of [{expirationTime:'bad'},{expirationTime:new Date(Date.now()-5000).toISOString()},{signInProvider:'password'},{claims:{email_verified:false,sub:A}},{claims:{email_verified:true,sub:B}}]){tokenOverride=invalid;await assert.rejects(()=>restored.verify(auth.currentUser));assert.equal(storageRows.get('college-buddy:firebase:v1:'+A),exactJournal)}
tokenOverride={};reloadFailure='auth/user-token-expired';await assert.rejects(()=>restored.verify(auth.currentUser));reloadFailure=null;online=false;assert.equal(await restored.verify(auth.currentUser),A);tokenOverride={expirationTime:new Date(Date.now()-5000).toISOString()};await assert.rejects(()=>restored.verify(auth.currentUser));tokenOverride={};online=true;assert.equal(storageRows.get('college-buddy:firebase:v1:'+A),exactJournal);

bridge=new FirebaseBridge({config,storage,clientFactory:c=>bootFirebase(c,loader),validate,upgrade,fresh,readGuest:()=>guest,switchView:v=>{view=v},onStatus:s=>states.push(s),lock:async id=>{if(locks.has(id))return null;locks.add(id);return()=>locks.delete(id)}});
await bridge.start();assert.equal(view.scope,'account');

const edit=cp(view.payload);edit.records.push({subjectId:'test',date:'2026-12-24',status:'present'});
await bridge.save(edit);assert.equal(rows.get(A).revision,2);
online=false;const pending=cp(view.payload);pending.records.push({subjectId:'test',date:'2026-12-25',status:'absent'});await bridge.save(pending);
assert.equal(bridge.mode,'offline-or-error');assert.equal(rows.get(A).revision,2);
await assert.rejects(()=>bridge.signOut(),/unsynced/);await bridge.signOut({keepPending:true});assert.equal(view.scope,'locked');assert.equal(view.editable,false);assert.equal(JSON.stringify(guest),baseline);
online=true;next=B;await bridge.signInGoogle();await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
assert.equal(view.payload,null);await bridge.importGuest({confirmed:true,blank:true});assert.equal(JSON.parse(rows.get(B).payload).records.length,0);
assert.equal(JSON.parse(rows.get(A).payload).records.length,601);await bridge.signOut();
next=A;await bridge.signInGoogle();await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));assert.equal(JSON.parse(rows.get(A).payload).records.length,602);
const remote=rows.get(A),rp=JSON.parse(remote.payload);rp.records.push({subjectId:'test',date:'2026-12-26',status:'present'});rows.set(A,{...remote,revision:remote.revision+1,payload:JSON.stringify(rp)});
const conflict=cp(view.payload);conflict.records.push({subjectId:'test',date:'2026-12-27',status:'absent'});await bridge.save(conflict);assert.equal(bridge.mode,'conflict');
await bridge.resolve('use-cloud');assert.equal(bridge.mode,'synced');assert.equal(view.payload.records.at(-1).date,'2026-12-26');assert(storageRows.has('college-buddy:firebase:v1:'+A+':conflict-recovery'));
assert.equal(JSON.stringify(guest),baseline);await bridge.signOut();assert.equal(locks.size,0);
assert.equal(bridge.mode,'sign-in-required');assert(!watcher);
const test=firestoreTransport(store,{},A,()=>false);await assert.rejects(()=>test.read(A),/changed/);
const mods=await Promise.all([import('./vendor/firebase/firebase-app.js'),import('./vendor/firebase/firebase-auth.js'),import('./vendor/firebase/firebase-firestore.js')]);
assert.equal(typeof mods[0].initializeApp,'function');assert.equal(typeof mods[1].signInWithPopup,'function');assert.equal(typeof mods[2].runTransaction,'function');
console.log('PASS Google-only identity gate, popup path, no auto copy, exact 744 records across two semesters, distinct UID journals, offline pending/retry, transaction conflict, signout and vendored SDK exports. Mock only.');
import {legacyRecovery} from './legacy-recovery.mjs';
const legacyUID='10000000-0000-4000-8000-000000000001';
const oldCloud=JSON.parse(rows.get(A).payload);
const oldLocal=cp(oldCloud);oldLocal.records.push({subjectId:'test',date:'2026-12-28',status:'present'});
let oldSession=true,riskyCalls=0,readCalls=0;
const oldClient={auth:{
 getSession:async()=>({data:{session:oldSession?{user:{id:legacyUID}}:null},error:null}),
 getUser:async()=>({data:{user:{id:legacyUID,is_anonymous:false}},error:null}),
 signInWithOAuth:async()=>{riskyCalls++;return {error:null}}
},from(table){assert.equal(table,'college_buddy_state');return {select(fields){assert.equal(fields,'user_id,revision,payload');return this},eq(k,v){assert.equal(k,'user_id');assert.equal(v,legacyUID);return this},maybeSingle:async()=>{readCalls++;return {data:{user_id:legacyUID,revision:4,payload:oldCloud},error:null}}}}};
const oldRecovery=legacyRecovery({validate,upgrade,storage:{getItem:k=>k==='college-buddy:cloud:v1:'+legacyUID?JSON.stringify({revision:4,dirty:true,payload:oldLocal}):null},
 clientFactory:async()=>oldClient,allowLegacyOAuth:false});
let result=await oldRecovery.export();assert.equal(result.cloud.records.length,oldCloud.records.length);assert.equal(result.local.records.length,oldLocal.records.length);assert(result.localDirty);
assert.equal(readCalls,1);oldSession=false;assert.equal(await oldRecovery.export(),null);assert.equal(readCalls,1);
await assert.rejects(()=>oldRecovery.verifyExisting(),/not enabled/);assert.equal(riskyCalls,0);
console.log('PASS old account read-only recovery: verified legacy session only, both latest divergent cloud and local drafts preserved, no sign-up/login fallback, no provider or data mutations.');
