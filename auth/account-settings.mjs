// Optional Settings component for future integration. All text is escaped through textContent.
// Status never contains an account identifier, phone number, access token or attendance payload.
const copy={
 guest:'Guest mode · records are saved on this device.',
 'guest-data-invalid':'Previous local records could not be verified. Restore from a valid local backup before adding new records.',
 'checking-session':'Checking your account…',
 'not-configured':'Account backup is not configured.',
 'auth-unavailable':'Account service is unavailable. No account records were opened.',
 'unverified-session':'Your session could not be verified.',
 'workspace-open-elsewhere':'This account is open in another tab. Close it and retry.',
 'auth-or-storage-error':'Account or device storage could not be verified. Existing data was kept.',
 'loading':'Opening private workspace…',
 'empty':'Account ready. Choose how to start your private backup.',
 'syncing':'Checking cloud backup…',
 'local-changes':'Saved here; waiting for cloud acknowledgement.',
 'synced':'Cloud backup verified.',
 'offline-or-error':'Cloud unavailable. Local changes remain on this device.',
 'conflict':'Two versions differ. Choose which one to keep.',
 'signing-out':'Signing out…',
 'signout-failed':'Sign-out could not be confirmed. Account remains locked.',
 'closed':'Account workspace closed.'
};
export function mountAccountSettings(container,bridge,{confirm=globalThis.confirm}={}){
 let state=null,busy=false,error='';
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
 const button=(title,fn)=>{const b=el('button',title);b.type='button';b.className='btn subtle';b.disabled=busy;
  b.addEventListener('click',async()=>{if(busy)return;busy=true;error='';render();try{await fn()}catch(e){error=e?.message||'Unable to complete this action'}finally{busy=false;render()}});
  return b;
 };
 const confirmAction=(message,fn)=>async()=>{if(confirm(message))await fn()};
 function render(){
  if(!state)return;
  const wrap=el('section');wrap.className='card account-card';
  const heading=el('h3',state.scope==='guest'&&state.providers?.github?'Sign up / Log in':'Account & backup');wrap.append(heading);
  const status=el('p',copy[state.mode]||'Account status unavailable.');status.setAttribute('role','status');wrap.append(status);
  const p=state.providers;
  if(state.scope==='guest'){
   wrap.append(el('p',p.state==='verified'?(p.github?'Use GitHub to create or sign in to your private attendance account. Your existing local records are not uploaded automatically.':'GitHub sign-in is not enabled. Guest records remain local.'):'Sign-in is not available until verified configuration is ready.'));
   if(p.github)wrap.append(button('Continue with GitHub',()=>bridge.signInGitHub()));
   if(p.state!=='not-configured')wrap.append(button('Recheck sign-in availability',()=>bridge.refreshProviders()));
  }else{
   if(state.canImport){
    wrap.append(el('p','Attendance, subjects, timetable, dates, archived attendance and basic profile (name, college, semester, target, theme) can be backed up privately. Other profile details and legacy records remain in guest data.'));
    wrap.append(button('Back up my existing attendance',confirmAction('Copy attendance from this device into this empty signed-in account? Existing local records remain unchanged.',()=>bridge.importGuest({confirmed:true}))));
    wrap.append(button('Start empty account',confirmAction('Create a separate empty account workspace? Existing guest records remain on this device.',()=>bridge.importGuest({confirmed:true,blank:true}))));
   }
   if(state.conflict){
    wrap.append(button('Keep this device’s version',confirmAction('Replace cloud attendance with this device’s version? A private recovery copy of both versions is kept locally.',()=>bridge.resolve('keep-local'))));
    wrap.append(button('Use cloud version',confirmAction('Replace displayed account attendance with the cloud version? A private recovery copy of both versions is kept locally.',()=>bridge.resolve('use-cloud'))));
   }
   if(state.mode!=='signing-out')wrap.append(button('Retry connection',()=>bridge.retry()));
   wrap.append(button('Sign out',async()=>{if(state.dirty&&!confirm('Keep the unsynced account draft privately on this device and sign out?'))return;await bridge.signOut({keepPending:state.dirty})}));
  }
  if(error){const alert=el('p',error);alert.setAttribute('role','alert');wrap.append(alert)}
  container.replaceChildren(wrap);
 }
 return model=>{state=model;render()};
}
