const copy={
 'sign-in-required':'Sign in required',
 'checking-session':'Checking your Google account…','not-configured':'Google sign-in is unavailable.',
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
 let state=null,busy=false,error='',recovery=null,showRecovery=false,keyboardAction='';
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
 const button=(title,fn,primary=false)=>{const isGoogle=title==='Continue with Google',b=el('button',isGoogle&&busy?'Connecting to Google…':title);b.type='button';b.className='btn '+(primary?'primary':'subtle');b.disabled=busy;b.dataset.accountAction=title==='Hide previous account recovery'||title==='Recover previous attendance'?'previous-recovery':title;
  if(isGoogle){const mark=el('span');mark.innerHTML='<svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5a14.5 14.5 0 0 1 9.8 3.8l7.3-7.1A24 24 0 0 0 2.6 13.3l8.4 6.5A14 14 0 0 1 24 9.5z"/><path fill="#4285F4" d="M46.8 24.5c0-1.4-.1-2.8-.4-4.2H24v8.5h12.9a11 11 0 0 1-4.8 7.3l7.7 6C44.3 38 46.8 32 46.8 24.5z"/><path fill="#FBBC05" d="M11 28.3a14.3 14.3 0 0 1 0-8.6l-8.4-6.5a24 24 0 0 0 0 21.6z"/><path fill="#34A853" d="M24 48c6.5 0 12-2.1 16-5.9l-7.7-6a14.5 14.5 0 0 1-21.3-7.8l-8.4 6.5A24 24 0 0 0 24 48z"/></svg>';mark.className='account-google-mark';mark.setAttribute('aria-hidden','true');b.prepend(mark);b.classList.add('account-google-cta');b.setAttribute('aria-busy',String(busy));}
  b.addEventListener('click',async event=>{if(busy)return;keyboardAction=event.detail===0&&document.activeElement===b?b.dataset.accountAction:'';busy=true;error='';render();try{await fn()}catch(e){error=e?.message||'Unable to complete this action'}finally{busy=false;render();keyboardAction=''}});return b};
 const confirmed=(message,fn)=>async()=>{if(confirm(message))await fn()};
 function download(payload,label){
  const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
  const a=el('a');a.href=url;a.download='attendwise-previous-'+label+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function backupInput(wrap){
  const label=el('label','Import a private attendance backup');const input=el('input');input.type='file';input.accept='.json,application/json';input.disabled=busy;label.append(input);
  input.addEventListener('change',async()=>{
   const file=input.files[0],generation=bridge.generation;if(!file||busy)return;
   busy=true;error='';try{
    if(file.size>5*1024*1024)throw Error('Backup file is too large');
    const source=JSON.parse(await file.text());
    if(generation!==bridge.generation)throw Error('Google account changed; select the backup again');
    if(!bridge.validate(source,true))throw Error('Backup contains invalid data, duplicate or empty class IDs, invalid recorded class IDs, invalid weekly class days or times, missing subject IDs, or impossible calendar dates. Original kept; no attendance was copied.');
    const projected=bridge.project(source),total=count(projected);
    if(!confirm('Copy '+total+' attendance records from this file into your empty Google account? Existing records in the file and on this device stay unchanged.'))return;
    if(generation!==bridge.generation)throw Error('Google account changed');
    await bridge.importData(source,{confirmed:true});
   }catch(e){error=e?.message||'Backup could not be read'}finally{busy=false;render()}
  });wrap.append(label);
 }
 function render(){
  if(!state||!container.isConnected)return;
  const active=document.activeElement,focusKey=keyboardAction||(container.contains(active)&&active.matches('button[data-account-action]')?active.dataset.accountAction:'');
  const group=(title,kind)=>{const section=el('section');section.className='account-section '+kind;section.append(el(entry||gate?'h2':'h4',title));return section};
  const entry=!!container.closest('.account-entry'),gate=!!container.closest('.account-gate'),authCard=gate;
  const wrap=el('section');wrap.className='card account-card'+(authCard?' account-auth-card':'');
  if(authCard){
   const brand=el('div');brand.className='account-auth-brand';const logo=el('img');logo.src='./icon.svg?v=7';logo.alt='';logo.width=68;logo.height=68;
   const kicker=el('span','AttendWise');kicker.className='account-kicker';
   const heading=state.mode==='sign-in-required'?'Sign in to your workspace':state.canImport?'Set up your private workspace':state.mode==='auth-unavailable'?'Connection unavailable':state.conflict?'Choose your backup':['checking-session','loading','syncing','signing-out'].includes(state.mode)?'Opening your workspace':'Google account & backup';
   const byline=el('span','Run by Parvizul');byline.className='account-byline';brand.append(logo,kicker,byline,el(entry||gate?'h1':'h3',heading));wrap.append(brand);
  }else wrap.append(el(entry?'h1':'h3','Google account & backup'));
  const statusBox=el('div');statusBox.className='account-status-box';statusBox.dataset.mode=state.mode;
  const dot=el('span');dot.className='account-status-dot';dot.setAttribute('aria-hidden','true');
  const status=el('p',copy[state.mode]||'Account status unavailable.');status.setAttribute('role','status');statusBox.append(dot,status);wrap.append(statusBox);
  if(state.mode==='sign-in-required'){
   recovery=null;showRecovery=false;
   if(state.providers.google){
    const intro=el('p','Attendance, timetable and semesters, together in your private workspace.');intro.className='account-intro';wrap.append(intro);
    wrap.append(button('Continue with Google',()=>bridge.signInGoogle(),true));
    const privacy=el('p','Google sign-in is required. Existing device records stay here until you choose to import them.');privacy.className='account-auth-privacy account-privacy-note';wrap.append(privacy);
   }else wrap.append(el('p','Google sign-in is currently unavailable. Existing attendance remains protected.'));
   if(state.providers.state==='unavailable')wrap.append(button('Retry connection',()=>bridge.retry()));
  }else{
   if(state.signedIn&&state.accountEmail){const identity=el('div');identity.className='account-identity';const caption=el('span','Google account');caption.className='account-identity-caption';const email=el('p',state.accountEmail);email.className='account-identity-email';identity.append(caption,email);wrap.append(identity)}
   if(state.canImport){
    const setup=group('Set up your attendance','account-setup');
    setup.append(el('p','Copy attendance, subjects, timetable, dates and all saved semesters into this private account. Basic profile is included; other fields and legacy grades stay on this device.'));
    const actions=el('div');actions.className='account-action-grid';
    actions.append(button('Back up my existing attendance',confirmed('Copy existing attendance into this empty Google account? Verify the account above is yours. Previous device records remain unchanged.',()=>bridge.importGuest({confirmed:true})),true));
    if(state.canStartEmpty)actions.append(button('Start empty account',confirmed('Create a separate empty Google workspace? The guest records stay on this device.',()=>bridge.importGuest({confirmed:true,blank:true}))));
    setup.append(actions);backupInput(setup);wrap.append(setup);
   }
   if(state.conflict){
    const conflict=group('Resolve backup conflict','account-conflict');
    conflict.append(button('Keep this device’s version',confirmed('Replace cloud attendance with this device’s version? A private recovery copy of both versions stays on this device.',()=>bridge.resolve('keep-local'))));
    conflict.append(button('Use cloud version',confirmed('Replace displayed account attendance with the cloud version? A private recovery copy of both versions stays on this device.',()=>bridge.resolve('use-cloud'))));wrap.append(conflict);
   }
   if(state.canLegacy){
    const backups=group('Previous attendance','account-backups');
    const toggle=el('button');toggle.type='button';toggle.className='btn subtle';toggle.dataset.accountAction='previous-recovery';
    const recoveryPanel=el('div');recoveryPanel.id='account-recovery-panel';recoveryPanel.className='account-recovery-panel';
    toggle.setAttribute('aria-controls',recoveryPanel.id);backups.append(toggle,recoveryPanel);wrap.append(backups);
    function updateDisclosure(){
     toggle.textContent=showRecovery?'Hide previous account recovery':'Recover previous attendance';toggle.disabled=busy;
     toggle.setAttribute('aria-expanded',String(showRecovery));recoveryPanel.hidden=!showRecovery;recoveryPanel.replaceChildren();
     if(showRecovery){
      recoveryPanel.append(el('p','Previous attendance account recovery is read-only. Export the older attendance to a private file; import it separately into an empty Google account if you choose.'));
      recoveryPanel.append(button('Check previous account backup',async()=>{recovery=await bridge.legacyExport()}));
      if(recovery===null&&state.canLegacyVerify)
       recoveryPanel.append(button('Verify previous account for recovery only',confirmed('Verify your previous attendance account using its old GitHub sign-in solely to recover a private backup? Google remains the app sign-in; this does not transfer attendance.',()=>bridge.legacyVerify())));
      if(recovery!==null){
       if(!recovery.found)recoveryPanel.append(el('p','No attendance backup was found in the previous account.'));
       else{
        if(recovery.cloud)recoveryPanel.append(button('Download cloud backup · '+count(recovery.cloud)+' records',()=>download(recovery.cloud,'cloud')));
        if(recovery.local&&(!recovery.cloud||!equal(recovery.local,recovery.cloud)))recoveryPanel.append(button('Download '+(recovery.localDirty?'unsynced ':'')+'local draft · '+count(recovery.local)+' records',()=>download(recovery.local,'local')));
        if(recovery.localDirty&&recovery.cloud)recoveryPanel.append(el('p','Your earlier local draft and cloud copy may differ. Keep both files; choose the correct full backup explicitly.'));
       }
      }else recoveryPanel.append(el('p','If you no longer have the previous session, use its exported local backup. No old account will be changed.'));
     }
    }
    // A local disclosure changes only its own label, state and contents. Never
    // detach the button receiving native keyboard activation.
    toggle.addEventListener('click',()=>{if(busy||!toggle.isConnected||!state.canLegacy)return;showRecovery=!showRecovery;recovery=null;updateDisclosure()});updateDisclosure();
   }else{recovery=null;showRecovery=false}
   const session=group('Session & device data','account-session'),actions=el('div');actions.className='account-action-grid';
   if(state.signedIn)actions.append(button('Export previous device records',confirmed('Export the previous local attendance records as a private file without uploading or changing anything?',()=>download(bridge.localBackup(),'device'))));
   if(!['checking-session','loading','signing-out','signout-failed','syncing'].includes(state.mode))actions.append(button('Retry connection',()=>bridge.retry()));
   if(state.signedIn||state.canSignOut||state.mode==='signout-failed')actions.append(button('Sign out',async()=>{if(state.dirty&&!confirm('Keep the unsynced attendance draft privately on this device and sign out?'))return;await bridge.signOut({keepPending:state.dirty})}));
   if(actions.childElementCount){session.append(actions);wrap.append(session)}
  }
  if(error){const err=el('p',error);err.className='account-error';err.setAttribute('role','alert');wrap.append(err)}
  container.replaceChildren(wrap);
  if(focusKey&&!busy){const next=[...wrap.querySelectorAll('button[data-account-action]')].find(b=>!b.disabled&&b.dataset.accountAction===focusKey&&b.getClientRects().length);next?.focus({preventScroll:true})}
 }
 let renderedGeneration;
 return model=>{
  const generation=bridge.generation;
  // Repeated status notifications carry no new display state. A generation
  // change must still discard recovery state even if the labels match.
  if(state&&generation===renderedGeneration&&equal(state,model)&&container.firstElementChild?.classList.contains('account-card'))return;
  if(renderedGeneration!==undefined&&generation!==renderedGeneration){recovery=null;showRecovery=false;}
  state=model;renderedGeneration=generation;render();
 };
}
