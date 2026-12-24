import config from './config.mjs';
import {AccountBridge,checkConfig} from './account-bridge.mjs';
import {mountAccountSettings} from './account-settings.mjs';
// Main classic script's lexical bindings are local to this page, not another app or frame.
let configured=false;
try{configured=checkConfig(config)}catch{}
if(configured)accountSwitch({scope:'locked',payload:null,editable:false});
const bridge=new AccountBridge({
 config:configured?config:{releaseEnabled:false}, storage:localStorage,
 validate:validState,upgrade:upgradeState,fresh,
 readGuest:readGuestSafely,writeGuest:()=>{throw Error('Guest writes use the existing local journal')},
 switchView:accountSwitch,onStatus:accountStatus,allowOfflineGuest:()=>{try{return !new URL(location.href).searchParams.has('code')&&!localStorage.getItem('college-buddy:auth-session:v1')}catch{return false}}
});
connectAccount(bridge,mountAccountSettings);
if(configured){
 bridge.start().catch(()=>{accountSwitch({scope:'locked',payload:null,editable:false});accountStatus({scope:'locked',mode:'auth-unavailable',providers:{state:'unavailable',github:false}})});
 globalThis.addEventListener('online',()=>{if(bridge.scope!=='guest')bridge.retry().catch(()=>{});else bridge.refreshProviders().catch(()=>{})});
 globalThis.addEventListener('pagehide',()=>bridge.close());globalThis.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
}else accountStatus({scope:'guest',mode:'not-configured',providers:{state:'not-configured',github:false}});
