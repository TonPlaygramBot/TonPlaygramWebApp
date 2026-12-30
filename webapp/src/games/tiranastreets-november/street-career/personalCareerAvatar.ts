import type {Group} from 'three';
import {avatarScope,readAvatar} from '../../shared/avatarScanner/storage';
import {rememberCareerTorsoFit} from '../../shared/avatarScanner/torsoFitProfile';

export type CareerHead={head:Group;scope:string;body?:string;dispose:()=>void};

// Opening the local store can span several long main-thread tasks during
// city startup. This watchdog is for a stalled database, not for GLB decode.
const PROFILE_WATCHDOG_MS=5000;

// The route already reads the private record to warm the correct PUBLIC
// model. Hand that one request to this tab's renderer once, then drop it.
// Never put the Blob or a private key in the public asset cache.
let warming:{scope:string;record:ReturnType<typeof readAvatar>;clear:()=>void}|undefined;
export function warmCareerProfile(scope:string,signal:AbortSignal){
  if(signal.aborted||scope!==avatarScope())return Promise.resolve(null);
  warming?.clear();
  const record=readAvatar(scope).catch(()=>null);
  const clear=()=>{
    signal.removeEventListener('abort',clear);
    if(warming?.record===record)warming=undefined;
  };
  warming={scope,record,clear};
  signal.addEventListener('abort',clear,{once:true});
  return record;
}

// Only the small IndexedDB lookup decides which rig to request. Texture
// decoding runs alongside the city load and may finish after the first frame.
export async function beginCareerAvatar(closed:()=>boolean,ready:(result:CareerHead)=>void){
  const scope=avatarScope();
  if(!scope)return;
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    const pending=warming;
    pending?.clear();
    const saved=await Promise.race([
      pending?.scope===scope?pending.record:readAvatar(scope),
      new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),PROFILE_WATCHDOG_MS);})
    ]);
    if(saved?.enabled!==true||closed()||scope!==avatarScope())return;
    const {body,outfit,blob,torsoFit}=saved;
    void import('../../shared/avatarScanner/headModel').then(async api=>{
      if(closed()||scope!==avatarScope())return;
      const head=await api.parseHead(blob);
      const dispose=()=>api.disposeHead(head);
      if(closed()||scope!==avatarScope()){dispose();return;}
      rememberCareerTorsoFit(head,torsoFit,body??'turi');
      ready({head,scope,body,dispose});
    }).catch(()=>{ /* Keep the verified rig's original head if decoding fails. */ });
    return {body,outfit};
  }catch{
    return; // An unavailable private store must not block Career.
  }finally{
    clearTimeout(timer);
  }
}
