import config from './firebase-config.mjs';
import {FirebaseBridge} from './firebase-bridge.mjs?v=54';
import {configured} from './firebase-adapter.mjs?v=54';
import {mountGoogleAccountSettings} from './google-account-settings.mjs?v=47';
import {legacyRecovery} from './legacy-recovery.mjs?v=37';
import legacyOptions from './legacy-recovery-config.mjs';
let enabled=false;try{enabled=configured(config)}catch{}
accountSwitch({scope:'locked',payload:null,editable:false});
const legacy=legacyRecovery({validate:validState,upgrade:upgradeState,storage:localStorage,allowLegacyOAuth:legacyOptions.allowLegacyOAuth===true});
const bridge=new FirebaseBridge({
 config:enabled?config:{releaseEnabled:false},storage:localStorage,
 validate:validState,upgrade:upgradeState,fresh,readGuest:readGuestSafely,
 switchView:accountSwitch,onStatus:accountStatus,legacy
});
connectAccount(bridge,mountGoogleAccountSettings);
if(enabled){
 bridge.start().catch(()=>{accountSwitch({scope:'locked',payload:null,editable:false});accountStatus({scope:'locked',mode:'auth-unavailable',providers:{state:'unavailable',google:false}})});
 globalThis.addEventListener('online',()=>{bridge.retry().catch(()=>{})});
 globalThis.addEventListener('pagehide',()=>bridge.close());globalThis.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
}else bridge.start().catch(()=>{});
