import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {createArenaCivilianReservation} from '../../../config/arenaCivilianCharacters.mjs';
// Dedicated to an exclusively-owned parsed detail actor; never use on shared base/cached objects.
const retired=new WeakSet();
function disposeOwnedDetailedActor(model){
 if(!model||retired.has(model))return;
 retired.add(model);
 const geometries=new Set(),materials=new Set(),textures=new Set(),skeletons=new Set(),images=new Set();
 model.traverse(o=>{
  if(o.isSkinnedMesh)skeletons.add(o.skeleton);
  if(!o.isMesh)return;
  geometries.add(o.geometry);
  for(const m of Array.isArray(o.material)?o.material:[o.material]){
   materials.add(m);
   for(const t of Object.values(m))if(t?.isTexture)textures.add(t);
  }
 });
 model.removeFromParent();
 for(const t of textures){const image=t.source?.data;if(typeof image?.close==='function')images.add(image);t.dispose();}
 for(const g of geometries)g.dispose();
 for(const m of materials)m.dispose();
 for(const s of skeletons)s.dispose();
 for(const image of images)image.close();
}
export const TEXAS_CITIZEN=Object.freeze({
 id:'neutral-detail-male-v1',url:'/assets/tirana-streets/population/neutral-detail-male-ab894360.glb',
 sha256:'ab894360132bf7eccfec4b2471242a8080cf91b14e0ec1bbcdbe542751061dc0',bytes:7974196,
 theme:Object.freeze({id:'neutral-detail-male-v1',model:'chess',build:1,preserveMaterials:true})
});
// Only an independently validated local human + AI two-seat geometry. No wallet,
// rules, chip stack, player identities or online bindings are changed.
export function texasCitizenSeatEligible({localAi,players,defaultFit,renderer,environment=globalThis.navigator}={}){
 if(localAi!==true||defaultFit!==true||!Array.isArray(players)||players.length!==2||
    players[0]?.isHuman!==true||players[0]?.isOnlineRemote===true||
    players[1]?.isHuman!==false||players[1]?.isOnlineRemote===true)return false;
 if(!renderer?.capabilities?.isWebGL2||renderer.capabilities.maxTextureSize<4096||environment?.connection?.saveData===true)return false;
 if(Number.isFinite(environment?.deviceMemory)&&environment.deviceMemory<4)return false;
 if(Number.isFinite(environment?.hardwareConcurrency)&&environment.hardwareConcurrency<4)return false;
 return true;
}
async function readExact(response,expected,signal){
 if(!response.ok||!response.body){await response.body?.cancel().catch(()=>{});throw Error('Seat source unavailable');}
 const declared=response.headers.get('Content-Length'),encoding=response.headers.get('Content-Encoding');
 if(declared!==null&&(!encoding||encoding==='identity')&&Number(declared)!==expected){await response.body.cancel().catch(()=>{});throw Error('Seat source size mismatch');}
 const bytes=new Uint8Array(expected),reader=response.body.getReader();let offset=0,complete=false;
 try{while(true){if(signal.aborted)throw Error('Cancelled');const {done,value}=await reader.read();if(done)break;
  if(!value||offset+value.byteLength>expected)throw Error('Seat source size mismatch');
  bytes.set(value,offset);offset+=value.byteLength;
 }if(offset!==expected)throw Error('Seat source size mismatch');complete=true;return bytes.buffer;}
 finally{if(!complete)await reader.cancel().catch(()=>{});reader.releaseLock();}
}
const exact=p=>p?.id===TEXAS_CITIZEN.id&&p.url===TEXAS_CITIZEN.url&&p.sha256===TEXAS_CITIZEN.sha256&&p.bytes===TEXAS_CITIZEN.bytes;
export function createTexasCitizenLease({
 reservation=createArenaCivilianReservation('texasholdem','board-local-opponent'),
 fetcher=(...args)=>fetch(...args),parse=bytes=>new GLTFLoader().parseAsync(bytes,'').then(g=>g.scene),
 discard=disposeOwnedDetailedActor,timeoutMs=20000
}={}){
 let used=false,closed=false,source=null,actor=null,controller;
 function release(){
  // Source+clone share immutable geometry and textures. A single owned
  // envelope deduplicates resource disposal, including decoded images.
  if(!source&&!actor)return;const owner=new THREE.Group();
  if(source)owner.add(source);if(actor&&actor!==source)owner.add(actor);
  source=actor=null;discard(owner);owner.clear();
 }
 function close(){if(closed)return;closed=true;controller?.abort();reservation.close();release();}
 // GLTF decoding cannot itself be cancelled. Return the lease immediately
 // on close and retire any later parsed source without resurrecting an AI.
 function parseAbortable(bytes,signal){
  return new Promise((resolve,reject)=>{
   let settled=false;
   const abort=()=>{if(settled)return;settled=true;reject(Error('Cancelled'));};
   if(signal.aborted){abort();return;}
   signal.addEventListener('abort',abort,{once:true});
   Promise.resolve().then(()=>parse(bytes)).then(model=>{
    signal.removeEventListener('abort',abort);
    if(settled){discard(model);return;}
    settled=true;resolve(model);
   },error=>{signal.removeEventListener('abort',abort);if(!settled){settled=true;reject(error);}});
  });
 }
 return Object.freeze({
  async load(allowed){
   if(closed||used||allowed!==true)return null;used=true;
   const profile=reservation.request(TEXAS_CITIZEN.id,{manualHigh:true,solo:true,batterySaver:false});
   if(!exact(profile)){close();return null;}
   controller=new AbortController();const signal=controller.signal,timeout=setTimeout(close,timeoutMs);
   try{const response=await fetcher(profile.url,{signal,credentials:'same-origin'});const bytes=await readExact(response,profile.bytes,signal);
    if(closed||signal.aborted||!await reservation.verifyBytes(bytes))throw Error('Seat source verification failed');
    if(closed||signal.aborted)throw Error('Cancelled');
    const model=await parseAbortable(bytes,signal);if(closed||signal.aborted){discard(model);return null;}
    source=model;if(!reservation.claim(model,'texas-local-ai-seat'))throw Error('Seat rig unavailable');return source;
   }catch{close();return null;}finally{clearTimeout(timeout);}
  },
  adopt(root){if(closed||!source||actor||!root)return false;actor=root;return true;},
  close,
  active:()=>!!source&&!closed,
  used:()=>used
 });
}
