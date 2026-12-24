// Personal attendance sync. Transport is injected; the backend must enforce owner RLS.
// This module is not enabled in the live app until Google OAuth and cross-account tests pass.
const clone = x => JSON.parse(JSON.stringify(x));
export class AttendanceSync {
  constructor({accountId, storage, transport, validate, onChange=()=>{},keyPrefix='college-buddy:cloud:v1:',validateAccountId=id=>/^[0-9a-f-]{36}$/i.test(id)}) {
    if (!validateAccountId(accountId)) throw Error('Invalid account');
    this.accountId=accountId; this.storage=storage; this.transport=transport;
    this.validate=validate; this.onChange=onChange;
    this.key=keyPrefix+accountId; this.current=null; this.conflict=null;
    this.mode='loading'; this.queue=Promise.resolve(); this.closed=false; this.generation=0;
    let raw=storage.getItem(this.key);
    if(raw!==null){let v=JSON.parse(raw);if(!this.goodLocal(v))throw Error('Account-local data invalid; retain it for export');this.current=v}
  }
  goodLocal(r){return r&&Number.isSafeInteger(r.revision)&&r.revision>=0&&typeof r.dirty==='boolean'&&this.validate(r.payload)}
  goodRemote(r){return r&&r.user_id===this.accountId&&Number.isSafeInteger(r.revision)&&r.revision>0&&this.validate(r.payload)}
  notify(mode){this.mode=mode;this.onChange({mode,payload:this.current?clone(this.current.payload):null,conflict:!!this.conflict})}
  persist(){if(this.current)this.storage.setItem(this.key,JSON.stringify(this.current))}
  setCurrent(payload,revision,dirty){if(!this.validate(payload))throw Error('Invalid attendance data');const next={payload:clone(payload),revision,dirty};this.storage.setItem(this.key,JSON.stringify(next));this.current=next}
  enqueue(fn){const call=this.queue.then(()=>{if(!this.closed)return fn()});this.queue=call.catch(()=>{});return call}
  async initialize(){return this.enqueue(()=>this.reconcile())}
  importGuest(payload){if(this.closed||this.current||this.mode!=='empty')throw Error('Cannot overwrite existing account records');this.setCurrent(payload,0,true);this.generation++;this.notify('local-changes');return this.enqueue(()=>this.reconcile())}
  edit(payload){if(!this.current||this.closed)throw Error('Account not ready');this.setCurrent(payload,this.current.revision,true);this.generation++;this.notify(this.conflict?'conflict':'local-changes');return this.enqueue(()=>this.reconcile())}
  sync(){return this.enqueue(()=>this.reconcile())}
  async reconcile(){
    if(this.closed)return;
    if(this.conflict){this.notify('conflict');return}
    this.notify('syncing');
    try{
      const remote=await this.transport.read(this.accountId);if(this.closed)return;
      if(remote&&!this.goodRemote(remote))throw Error('Unexpected cloud record; no data applied');
      if(!this.current){if(!remote){this.notify('empty');return}this.setCurrent(remote.payload,remote.revision,false);this.notify('synced');return}
      let local=this.current;
      if(!remote&&local.revision>0){this.conflict={remote:null};this.notify('conflict');return}
      if(remote&&remote.revision!==local.revision){
        if(local.dirty||remote.revision<local.revision){this.conflict={remote:clone(remote)};this.notify('conflict');return}
        this.setCurrent(remote.payload,remote.revision,false);this.notify('synced');return;
      }
      if(!local.dirty){this.notify('synced');return}
      const generation=this.generation,base=local.revision,payload=clone(local.payload);
      const ack=base===0?await this.transport.create(this.accountId,payload):await this.transport.cas(this.accountId,base,payload);
      if(this.closed)return;
      if(!ack){const newer=await this.transport.read(this.accountId);if(this.closed)return;if(newer&&!this.goodRemote(newer))throw Error('Unexpected conflict record');this.conflict={remote:newer?clone(newer):null};this.notify('conflict');return}
      if(!this.goodRemote(ack)||ack.revision!==base+1)throw Error('Unexpected write acknowledgement');
      const changed=this.generation!==generation;
      this.setCurrent(changed?this.current.payload:ack.payload,ack.revision,changed);
      this.notify(changed?'local-changes':'synced');
      if(changed)await this.reconcile();
    }catch(e){if(!this.closed)this.notify('offline-or-error');return}
  }
  resolve(preference){
    if(!this.conflict||!['keep-local','use-cloud'].includes(preference))throw Error('No conflict selection');
    return this.enqueue(async()=>{
      const newer=await this.transport.read(this.accountId);
      if(this.closed)return;
      if(newer&&!this.goodRemote(newer))throw Error('Unexpected cloud record');
      const old=this.conflict.remote;
      if((newer?.revision??0)!==(old?.revision??0)){this.conflict={remote:newer?clone(newer):null};this.notify('conflict');return}
      // Retain a private account-scoped recovery copy before applying user choice.
      this.storage.setItem(this.key+':conflict-recovery',JSON.stringify({local:this.current,remote:newer,at:new Date().toISOString()}));
      if(preference==='use-cloud'){
        if(!newer)throw Error('Cloud copy is missing; local data was kept');
        this.setCurrent(newer.payload,newer.revision,false);
      }else this.setCurrent(this.current.payload,newer?.revision??0,true);
      this.conflict=null;this.generation++;await this.reconcile();
    })
  }
  close(){this.closed=true;this.notify('signed-out')}
}

export function supabaseTransport(client){
  const table=()=>client.from('college_buddy_state');
  const selected='user_id,revision,payload';
  const check=({data,error})=>{if(error)throw error;return data??null};
  return {
    async read(id){return check(await table().select(selected).eq('user_id',id).maybeSingle())},
    async create(id,payload){const r=await table().insert({user_id:id,revision:1,payload}).select(selected).maybeSingle();if(r.error?.code==='23505')return null;return check(r)},
    async cas(id,revision,payload){return check(await table().update({revision:revision+1,payload}).eq('user_id',id).eq('revision',revision).select(selected).maybeSingle())}
  };
}
export function watchOwnAttendance(client,controller){
  const id=controller.accountId;
  const channel=client.channel('college-buddy-own-state-'+id).on('postgres_changes',{event:'*',schema:'public',table:'college_buddy_state',filter:'user_id=eq.'+id},()=>{controller.sync().catch(()=>{})}).subscribe(status=>{if(status==='SUBSCRIBED')controller.sync().catch(()=>{})});
  return ()=>client.removeChannel(channel);
}
