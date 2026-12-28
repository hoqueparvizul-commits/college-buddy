// Official modular Firebase SDK only. The version is exact, not a floating CDN alias.
export const FIREBASE_VERSION='13.5.0';
export const FIREBASE_PROJECT='college-buddy-attendance';
export const FIREBASE_AUTH_DOMAIN=FIREBASE_PROJECT+'.firebaseapp.com';
export const FIREBASE_UID=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
const URLBASE='./vendor/firebase/';
export function configured(c){
 if(c?.releaseEnabled!==true||!c?.apiKey||!c?.appId)return false;
 if(c.projectId!==FIREBASE_PROJECT||c.authDomain!==FIREBASE_AUTH_DOMAIN||!/^AIza[A-Za-z0-9_-]{20,60}$/.test(c.apiKey)||!/^1:\d+:web:[a-f0-9]+$/i.test(c.appId))throw Error('Invalid AttendWise Firebase configuration');
 return true;
}
export async function bootFirebase(c,load=path=>import(URLBASE+path)){
 if(!configured(c))throw Error('Google sign-in is not configured');
 const [a,b]=await Promise.all([load('firebase-app.js'),load('firebase-auth.js')]);
 const app=a.initializeApp({apiKey:c.apiKey,authDomain:c.authDomain,projectId:c.projectId,appId:c.appId},'CollegeBuddyAttendance');
 const auth=b.initializeAuth(app,{persistence:[b.indexedDBLocalPersistence,b.browserLocalPersistence],popupRedirectResolver:b.browserPopupRedirectResolver});
 const provider=new b.GoogleAuthProvider();
 // Scope to standard Google identity; never request Drive, Gmail, or provider refresh tokens separately.
 provider.setCustomParameters({prompt:'select_account'});
 let dbApiPromise=null;
 const getDB=()=>dbApiPromise??=(async()=>{const f=await load('firebase-firestore.js');return {f,db:f.initializeFirestore(app,{localCache:f.memoryLocalCache()})}})();
 const verify=async user=>{
  if(!user||!FIREBASE_UID(user.uid)||user.isAnonymous||auth.currentUser?.uid!==user.uid)throw Error('No Google account');
  // Only a Firebase-restored user can reopen a private local journal offline; no app flag.
  let token;
  try{await b.reload(user);token=await b.getIdTokenResult(user,true)}
  catch(error){
   if(error?.code!=='auth/network-request-failed')throw error;
   token=await b.getIdTokenResult(user,false);
  }
  if(!Number.isFinite(Date.parse(token.expirationTime))||Date.parse(token.expirationTime)<=Date.now())throw Error('Google session has expired');
  if(auth.currentUser?.uid!==user.uid||token.signInProvider!=='google.com'||token.claims?.email_verified!==true||token.claims?.sub!==user.uid||user.emailVerified!==true||!user.providerData.some(p=>p.providerId==='google.com'))throw Error('Google session could not be verified');
  return user.uid;
 };
 return {auth,ready:()=>auth.authStateReady(),current:()=>auth.currentUser,subscribe:cb=>b.onIdTokenChanged(auth,cb),
  signIn:()=>b.signInWithPopup(auth,provider),signOut:()=>b.signOut(auth),verify,
  backend:async uid=>{if(auth.currentUser?.uid!==uid)throw Error('Account changed');let {f,db}=await getDB();return firestoreTransport(f,db,uid,()=>auth.currentUser?.uid===uid)}
 };
}
export const MAX_BYTES=900000;
const clone=x=>JSON.parse(JSON.stringify(x));
function decode(snap,uid){
 if(!snap.exists())return null;
 const r=snap.data();
 if(r.user_id!==uid||!Number.isSafeInteger(r.revision)||r.revision<1||typeof r.payload!=='string'||new TextEncoder().encode(r.payload).length>MAX_BYTES)throw Error('Unexpected private attendance record');
 return {user_id:uid,revision:r.revision,payload:JSON.parse(r.payload)};
}
export function firestoreTransport(f,db,uid,active){
 if(!FIREBASE_UID(uid))throw Error('Invalid account');
 const doc=f.doc(db,'collegeBuddyAttendance',uid);
 const check=id=>{if(id!==uid||!active())throw Error('Account changed')};
 const write=async(id,base,payload)=>{
  check(id);const encoded=JSON.stringify(payload);
  if(new TextEncoder().encode(encoded).length>MAX_BYTES)throw Error('Attendance exceeds one-document backup limit; export your current records');
  return f.runTransaction(db,async tx=>{
   check(id);const previous=decode(await tx.get(doc),uid);
   if(base===0?previous!==null:previous?.revision!==base)return null;
   check(id);const entry={user_id:id,revision:base+1,payload:encoded};tx.set(doc,entry);
   return {user_id:id,revision:base+1,payload:clone(payload)};
  });
 };
 return {async read(id){check(id);const r=decode(await f.getDocFromServer(doc),uid);check(id);return r},
  create:(id,payload)=>write(id,0,payload),cas:(id,base,payload)=>write(id,base,payload),
  watch(fn,onError){return f.onSnapshot(doc,{includeMetadataChanges:true},s=>{if(active()&&!s.metadata.fromCache&&!s.metadata.hasPendingWrites)fn()},()=>{if(active())onError?.()})}
 };
}
