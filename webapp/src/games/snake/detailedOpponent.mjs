import * as THREE from 'three';
import { createArenaCivilianReservation, listArenaCharacters } from '../../config/arenaCivilianCharacters.mjs';
import { createSnakeHumanInteraction } from '../../utils/snakeHumanInteraction.ts';

import { compactSeatedTextures, planSeatedDetails } from '../shared/seatedDetailBudget.mjs';
import { correctCasualWomanDepth } from '../shared/casualWomanMaterialDepth.mjs';

const SLUG='snake', ROLE='board-local-opponent', ID='neutral-detail-male-v1';
const receipts = {
  [ID]: () => import('../shared/humanRigProfiles/neutral-detail-male-ab894360.rig.json'),
  'neutral-detail-female-v1': () => import('../shared/humanRigProfiles/neutral-detail-female-7540d6ed.rig.json'),
  'neutral-detail-athletic-v1': () => import('../shared/humanRigProfiles/neutral-detail-athletic-ac27945a.rig.json')
};
export function snakeOpponentPlan(count) {
  const admitted = listArenaCharacters(SLUG, ROLE);
  return planSeatedDetails(Object.keys(receipts).map(id => admitted.find(p => p.id === id)), count);
}

// Verify bind axes before any chair scaling or IK. These actors have the
// same semantic layout, but distinct arm lengths, leg proportions and binds.
export async function prepareSnakeSeat(root, profile, count) {
  if (count > 1) {
    const [{bindVerifiedHumanRig}, {default: manifest}] = await Promise.all([
      import('../shared/humanRuntimeRig.mjs'), receipts[profile.id]()
    ]);
    const mapping = bindVerifiedHumanRig(root, manifest, profile.sha256);
    if (mapping.jointCount !== profile.joints) throw Error('Incomplete seated rig');
    if (profile.id === 'neutral-detail-female-v1' && !correctCasualWomanDepth(root)) throw Error('Invalid material layout');
    await compactSeatedTextures(root, count);
  }
  if (!polishSnakeDetailedLashes(root)) throw Error('Detailed lash material unavailable');
}
export function snakeDetailedOpponentProfile() { return snakeOpponentPlan(1)[0]; }

async function readBounded(response,signal,BYTES){
 if(!response.ok||!response.body){await response.body?.cancel().catch(()=>{});throw Error('Unavailable');}
 const declared=response.headers.get('Content-Length'),encoding=response.headers.get('Content-Encoding');
 if(declared!==null&&(!encoding||encoding==='identity')&&Number(declared)!==BYTES){await response.body.cancel().catch(()=>{});throw Error('Unexpected character size');}
 const bytes=new Uint8Array(BYTES),reader=response.body.getReader();let offset=0,complete=false;
 try{while(true){if(signal.aborted)throw Error('Cancelled');const {done,value}=await reader.read();if(done)break;
  if(!value||offset+value.byteLength>BYTES)throw Error('Unexpected character size');bytes.set(value,offset);offset+=value.byteLength;}
  if(offset!==BYTES)throw Error('Unexpected character size');complete=true;return bytes.buffer;
 }finally{if(!complete)await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export function discardSnakeDetailedModel(...models){
 const geometries=new Set(),materials=new Set(),textures=new Set(),skeletons=new Set(),images=new Set();
 for(const model of models){model?.traverse(o=>{
   if(o.isSkinnedMesh)skeletons.add(o.skeleton);if(!o.isMesh)return;
   geometries.add(o.geometry);for(const m of [o.material].flat()){if(!m)continue;materials.add(m);for(const t of Object.values(m))if(t?.isTexture)textures.add(t);}
 });model?.removeFromParent();}
 textures.forEach(t=>{if(typeof t.source?.data?.close==='function')images.add(t.source.data);t.dispose();});
 geometries.forEach(g=>g?.dispose());materials.forEach(m=>m.dispose());skeletons.forEach(s=>s.dispose());images.forEach(im=>im.close());
}
export function createSnakeDetailedOpponentLoader({seat=1,fetcher=(...args)=>fetch(...args),parse,reservation=createArenaCivilianReservation(SLUG,ROLE),discard=discardSnakeDetailedModel}){
 const expected = snakeOpponentPlan(seat)[seat-1];
 let closed=false,used=false,pending=false,controller;
 const cancel=()=>{closed=true;controller?.abort();reservation.close();};
 return {cancel,pending:()=>pending,used:()=>used,closed:()=>closed,
  async load({manualHigh=false,solo=false,saver=true}={}){
   if(closed||used||pending||!manualHigh||!solo||saver||!expected)return null;
   used=true;const profile=reservation.request(expected.id,{manualHigh:true,solo:true,batterySaver:false});
   if(profile!==expected){cancel();return null;}
   pending=true;controller=new AbortController();const signal=controller.signal;
   let model;const timeout=setTimeout(cancel,20000);
   try{const bytes=await readBounded(await fetcher(profile.url,{signal,credentials:'same-origin'}),signal,profile.bytes);
    if(closed||signal.aborted||!await reservation.verifyBytes(bytes))throw Error('Character verification failed');
    if(closed||signal.aborted)throw Error('Cancelled');
    model=await parse(bytes);
    if(closed||signal.aborted||!reservation.claim(model,'snake-local-ai-seat-'+seat))throw Error('Character rig unavailable');
    return model;
   }catch{if(model)discard(model);cancel();return null;}finally{clearTimeout(timeout);pending=false;}
  }};
}

// This is applied only to the SHA/rig-admitted, scene-owned root. The exact
// dark lash texture has genuine partial alpha; keep its map, opacity, blend,
// side and standard material. A matte response removes the tiny bright fringe
// measured in the actual arena close diagnostic, without touching hair/eyes.
export function polishSnakeDetailedLashes(root){
 const lash=root?.getObjectByName?.('Humaneyelashes01_export'),m=lash?.material;
 if(!lash?.isSkinnedMesh||m?.name!=='Human.eyelashes01'||!m.isMeshStandardMaterial||
    m.transparent!==true||m.side!==THREE.DoubleSide||!m.map?.isTexture||m.roughness!==.5)return false;
 m.roughness=1;m.needsUpdate=true;return true;
}

const V=()=>new THREE.Vector3(), Q=()=>new THREE.Quaternion();
const point=b=>b.getWorldPosition(V());
function orient(b,c,target){
 const origin=point(b),from=point(c).sub(origin).normalize(),to=target.clone().sub(origin).normalize();
 const world=Q().setFromUnitVectors(from,to).multiply(b.getWorldQuaternion(Q()));
 b.quaternion.copy(b.parent.getWorldQuaternion(Q()).invert().multiply(world));b.updateWorldMatrix(false,true);
}
// Exact held neutral chair/dice contact fit. Call only for the verified source,
// chair-local coordinates and the procedural club chair/table dimensions.
export function fitSnakeDetailedOpponent(entry){
 const {actor,rig,interaction}=entry||{};
 if(!actor||!rig||!interaction?.arms?.right||!interaction?.arms?.left)return false;
 const planted=['right','left'].map(side=>({thigh:rig[side+'UpperLeg'],shin:rig[side+'LowerLeg'],foot:rig[side+'Foot']}));
 if(planted.some(p=>!p.thigh?.isBone||!p.shin?.isBone||!p.foot?.isBone))return false;
 for(const p of planted){p.ankle=point(p.foot);p.knee=point(p.shin);p.q=p.foot.getWorldQuaternion(Q());}
 actor.position.y+=.14;actor.position.z+=.06;actor.updateWorldMatrix(true,true);
 for(const p of planted){
  const hip=point(p.thigh),a=hip.distanceTo(point(p.shin)),b=point(p.shin).distanceTo(point(p.foot)),dir=p.ankle.clone().sub(hip);
  const d=THREE.MathUtils.clamp(dir.length(),Math.abs(a-b)+.00001,a+b-.00001);dir.normalize();
  const pole=p.knee.clone().sub(hip);pole.addScaledVector(dir,-pole.dot(dir)).normalize();
  const along=(a*a+d*d-b*b)/(2*d);orient(p.thigh,p.shin,hip.clone().addScaledVector(dir,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along))));
  orient(p.shin,p.foot,p.ankle);p.foot.quaternion.copy(p.foot.parent.getWorldQuaternion(Q()).invert().multiply(p.q));p.foot.updateWorldMatrix(false,true);
 }
 for(const side of ['right','left']){
  const shoulder=point(interaction.arms[side].upper),target=point(rig[side+'UpperLeg']).lerp(point(rig[side+'LowerLeg']),.66);
  const radial=point(interaction.arms[side==='right'?'left':'right'].upper).sub(shoulder).normalize();
  target.y+=side==='right'?.18:.20;target.addScaledVector(radial,.02);interaction.reach(side,target,interaction.orientation(side,radial,interaction.forward),false);
 }
 const rest=[...rig.saved.keys()].map(b=>[b,b.position.clone(),b.quaternion.clone()]);
 const reset=()=>{rest.forEach(([b,p,q])=>{b.position.copy(p);b.quaternion.copy(q)});actor.updateWorldMatrix(true,true);};
 interaction.dispose();reset();
 entry.interaction=createSnakeHumanInteraction(actor,{relaxArms:false});
 if(!entry.interaction)return false;
 entry.reset=reset;
 entry.diceHand.candidateClearance={pinchPad:.016,approach:.06,releaseLift:.07,releaseRetreat:.03,lateFingerCurl:.32};
 return true;
}
