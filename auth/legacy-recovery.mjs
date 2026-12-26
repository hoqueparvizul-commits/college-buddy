// Old Supabase/GitHub workspace may be exported, never edited by v18.
// This recovery helper is loaded only after explicit request inside a verified Google account.
import oldConfig from './legacy-config.mjs';
import {bootOfficialClient,checkConfig,SITE_URL,cloudValidator} from './account-bridge.mjs?v=37';
const UID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function legacyRecovery({validate,upgrade,storage,clientFactory=bootOfficialClient,allowLegacyOAuth=false}){
 let client;
 const getClient=async()=>{if(!checkConfig(oldConfig))throw Error('Previous account recovery configuration unavailable');return client??=await clientFactory(oldConfig)};
 return {
  async export(){
   const c=await getClient();const r=await c.auth.getSession();if(r.error)throw Error('Could not restore the previous account session');
   if(!r.data.session)return null;
   const v=await c.auth.getUser(),uid=v.data?.user?.id;
   if(v.error||!UID.test(uid??'')||uid!==r.data.session.user.id||v.data.user.is_anonymous)throw Error('Previous account identity could not be verified');
   const read=await c.from('college_buddy_state').select('user_id,revision,payload').eq('user_id',uid).maybeSingle();
   if(read.error)throw Error('Could not read your previous private account');
   const valid=cloudValidator(validate,upgrade),row=read.data;
   if(row&&(row.user_id!==uid||!Number.isSafeInteger(row.revision)||row.revision<1||!valid(row.payload)))throw Error('Previous account backup is invalid');
   const raw=storage.getItem('college-buddy:cloud:v1:'+uid);let local=null;
   if(raw!==null){
    const parsed=JSON.parse(raw);
    if(!parsed||!Number.isSafeInteger(parsed.revision)||parsed.revision<0||typeof parsed.dirty!=='boolean'||!valid(parsed.payload))throw Error('Previous local draft is invalid; it was not changed');
    local=parsed;
   }
   // Never silently prefer one branch of divergent history. Export options separately.
   return {found:!!(row||local),cloud:row?.payload??null,local:local?.payload??null,localDirty:!!local?.dirty,localRevision:local?.revision??null,cloudRevision:row?.revision??null};
  },
  async verifyExisting(){
   if(!allowLegacyOAuth)throw Error('Previous-account recovery sign-in is not enabled. Import an exported attendance backup instead.');
   const c=await getClient();
   const {error}=await c.auth.signInWithOAuth({provider:'github',options:{redirectTo:SITE_URL}});
   if(error)throw Error('Previous account verification failed');
  },
  allowLegacyOAuth
 };
}
