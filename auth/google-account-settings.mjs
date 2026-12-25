const copy={
 guest:'Guest mode · records are saved on this device.', 'guest-data-invalid':'Local data could not be verified. Restore a valid local backup before adding records.',
 'checking-session':'Checking your Google account…','not-configured':'Google account backup is not configured.',
 'auth-unavailable':'Google account service is unavailable. Private records remain locked.',
 'unverified-session':'Your Google session could not be verified.',
 'workspace-open-elsewhere':'This account is open in another tab. Close it and retry.',
 'auth-or-storage-error':'Account or device storage could not be verified. Existing data was kept.',
 'loading':'Opening private attendance workspace…',
 'empty':'Google account ready. Choose how to start your private backup.',
 'syncing':'Checking cloud backup…','local-changes':'Saved here; waiting for cloud acknowledgement.',
 'synced':'Cloud backup verified.','offline-or-error':'Cloud unavailable. Private local changes remain on this device.',
 'conflict':'Two versions differ. Choose which one to keep.','signing-out':'Signing out…',
 'signout-failed':'Sign-out could not be confirmed. Account remains locked.','closed':'Account workspace closed.'
};
const count=x=>(x.records?.length??0)+(x.archives??[]).reduce((sum,a)=>sum+(a.data.records?.length??0),0);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function mountGoogleAccountSettings(container,bridge,{confirm=globalThis.confirm}={}){
 let state=null,busy=false,error='',recovery=null,showRecovery=false;
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
 const button=(title,fn,primary=false)=>{const isGoogle=title==='Continue with Google',b=el('button',isGoogle&&busy?'Connecting to Google…':title);b.type='button';b.className='btn '+(primary?'primary':'subtle');b.disabled=busy;
  if(isGoogle){const mark=el('span','G');mark.className='account-google-mark';mark.setAttribute('aria-hidden','true');b.prepend(mark);b.classList.add('account-google-cta');b.setAttribute('aria-busy',String(busy));}
  b.addEventListener('click',async()=>{if(busy)return;busy=true;error='';render();try{await fn()}catch(e){error=e?.message||'Unable to complete this action'}finally{busy=false;render()}});return b};
 const confirmed=(message,fn)=>async()=>{if(confirm(message))await fn()};
 function download(payload,label){
  const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
  const a=el('a');a.href=url;a.download='college-buddy-previous-'+label+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function backupInput(wrap){
  const label=el('label','Import a private attendance backup');const input=el('input');input.type='file';input.accept='.json,application/json';input.disabled=busy;label.append(input);
  input.addEventListener('change',async()=>{
   const file=input.files[0],generation=bridge.generation;if(!file||busy)return;
   busy=true;error='';try{
    if(file.size>5*1024*1024)throw Error('Backup file is too large');
    const source=JSON.parse(await file.text());
    if(generation!==bridge.generation)throw Error('Google account changed; select the backup again');
    const projected=bridge.project(source),total=count(projected);
    if(!confirm('Copy '+total+' attendance records from this file into your empty Google account? Existing records in the file and on this device stay unchanged.'))return;
    if(generation!==bridge.generation)throw Error('Google account changed');
    await bridge.importData(source,{confirmed:true});
   }catch(e){error=e?.message||'Backup could not be read'}finally{busy=false;render()}
  });wrap.append(label);
 }
 function render(){
  if(!state)return;
  const entry=!!container.closest('.account-entry'),gate=!!container.closest('.account-gate'),authCard=state.scope==='guest'||gate;
  const wrap=el('section');wrap.className='card account-card'+(authCard?' account-auth-card':'');
  if(authCard){
   const brand=el('div');brand.className='account-auth-brand';const logo=el('img');logo.src='./icon.svg?v=7';logo.alt='';logo.width=68;logo.height=68;
   const kicker=el('span','College Buddy');kicker.className='account-kicker';
   const heading=state.scope==='guest'?(state.providers.google?'Sign in to your workspace':'Local workspace'):state.canImport?'Set up your private workspace':state.mode==='auth-unavailable'?'Connection unavailable':state.conflict?'Choose your backup':['checking-session','loading','syncing','signing-out'].includes(state.mode)?'Opening your workspace':'Google account & backup';
   brand.append(logo,kicker,el(entry||gate?'h1':'h3',heading));wrap.append(brand);
  }else wrap.append(el('h3','Google account & backup'));
  const status=el('p',copy[state.mode]||'Account status unavailable.');status.setAttribute('role','status');if(authCard)status.className='account-status-line';wrap.append(status);
  if(state.scope==='guest'){
   recovery=null;showRecovery=false;
   if(state.providers.google){
    wrap.append(el('p','Sign in or create your private workspace with Google. Keep your attendance and semester workspaces available across devices.'));
    wrap.append(button('Continue with Google',()=>bridge.signInGoogle(),true));
    const privacy=el('p','Existing guest records will not be uploaded automatically. You choose when to back them up.');privacy.className='account-auth-privacy';wrap.append(privacy);
   }else wrap.append(el('p','Guest records stay on this device. Google sign-in will appear when verified configuration is enabled.'));
   if(state.providers.state==='unavailable')wrap.append(button('Retry connection',()=>bridge.retry()));
  }else{
   if(state.canImport){
    wrap.append(el('p','Copy attendance, subjects, timetable, dates and all saved semesters into this private account. Basic profile is included; other fields and legacy grades stay on this device.'));
    wrap.append(button('Back up my existing attendance',confirmed('Copy existing attendance into this empty Google account? Local guest records remain unchanged.',()=>bridge.importGuest({confirmed:true})),true));
    if(state.canStartEmpty)wrap.append(button('Start empty account',confirmed('Create a separate empty Google workspace? The guest records stay on this device.',()=>bridge.importGuest({confirmed:true,blank:true}))));
    backupInput(wrap);
   }
   if(state.canLegacy){
    wrap.append(button(showRecovery?'Hide previous account recovery':'Recover previous attendance',async()=>{showRecovery=!showRecovery;recovery=null}));
    if(showRecovery){
     wrap.append(el('p','Previous College Buddy account recovery is read-only. Export the older attendance to a private file; import it separately into an empty Google account if you choose.'));
     wrap.append(button('Check previous account backup',async()=>{recovery=await bridge.legacyExport()}));
     if(recovery===null&&state.canLegacyVerify)
      wrap.append(button('Verify previous account for recovery only',confirmed('Verify your previous College Buddy account using its old GitHub sign-in solely to recover a private backup? Google remains the app sign-in; this does not transfer attendance.',()=>bridge.legacyVerify())));
     if(recovery!==null){
      if(!recovery.found)wrap.append(el('p','No attendance backup was found in the previous account.'));
      else{
       if(recovery.cloud)wrap.append(button('Download cloud backup · '+count(recovery.cloud)+' records',()=>download(recovery.cloud,'cloud')));
       if(recovery.local&&(!recovery.cloud||!equal(recovery.local,recovery.cloud)))wrap.append(button('Download '+(recovery.localDirty?'unsynced ':'')+'local draft · '+count(recovery.local)+' records',()=>download(recovery.local,'local')));
       if(recovery.localDirty&&recovery.cloud)wrap.append(el('p','Your earlier local draft and cloud copy may differ. Keep both files; choose the correct full backup explicitly.'));
      }
     }else wrap.append(el('p','If you no longer have the previous session, use its exported local backup. No old account will be changed.'));
    }
   }else{recovery=null;showRecovery=false}
   if(state.conflict){
    wrap.append(button('Keep this device’s version',confirmed('Replace cloud attendance with this device’s version? A private recovery copy of both versions stays on this device.',()=>bridge.resolve('keep-local'))));
    wrap.append(button('Use cloud version',confirmed('Replace displayed account attendance with the cloud version? A private recovery copy of both versions stays on this device.',()=>bridge.resolve('use-cloud'))));
   }
   if(state.mode==='auth-unavailable')wrap.append(button('Open local guest workspace',()=>bridge.openLocalGuest()));
   if(state.mode!=='signing-out')wrap.append(button('Retry connection',()=>bridge.retry()));
   wrap.append(button('Sign out',async()=>{if(state.dirty&&!confirm('Keep the unsynced attendance draft privately on this device and sign out?'))return;await bridge.signOut({keepPending:state.dirty})}));
  }
  if(error){const err=el('p',error);err.className='account-error';err.setAttribute('role','alert');wrap.append(err)}
  container.replaceChildren(wrap);
 }
 return model=>{state=model;render()};
}
