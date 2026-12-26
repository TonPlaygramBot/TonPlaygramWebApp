import { createSeatedOpponentLoader } from '../shared/seatedOpponentLoader.mjs';
import * as THREE from 'three';
import { createArenaCivilianReservation } from '../../config/arenaCivilianCharacters.mjs';
import { createSnakeHumanInteraction } from '../../utils/snakeHumanInteraction.ts';

import { compactSeatedTextures } from '../shared/seatedDetailBudget.mjs';
import { seatedCitizenRoster, prepareSeatedCitizen } from '../shared/seatedCitizenRoster.mjs';

const SLUG='snake', ROLE='board-local-opponent';
export function snakeOpponentPlan(count, random) {
  return seatedCitizenRoster(SLUG, count, random);
}

export async function prepareSnakeSeat(root, profile, count) {
  await prepareSeatedCitizen(root, profile);
  await compactSeatedTextures(root, count);
  if (!polishSnakeDetailedLashes(root)) throw Error('Detailed lash material unavailable');
}
export function snakeDetailedOpponentProfile() { return snakeOpponentPlan(1)[0]; }

export function discardSnakeDetailedModel(...models){
 const geometries=new Set(),materials=new Set(),textures=new Set(),skeletons=new Set(),images=new Set();
 for(const model of models){model?.traverse(o=>{
   if(o.isSkinnedMesh)skeletons.add(o.skeleton);if(!o.isMesh)return;
   geometries.add(o.geometry);for(const m of [o.material].flat()){if(!m)continue;materials.add(m);for(const t of Object.values(m))if(t?.isTexture)textures.add(t);}
 });model?.removeFromParent();}
 textures.forEach(t=>{if(typeof t.source?.data?.close==='function')images.add(t.source.data);t.dispose();});
 geometries.forEach(g=>g?.dispose());materials.forEach(m=>m.dispose());skeletons.forEach(s=>s.dispose());images.forEach(im=>im.close());
}
export function createSnakeDetailedOpponentLoader({seat=1,profile,fetcher=(...args)=>fetch(...args),parse,reservation=createArenaCivilianReservation(SLUG,ROLE),discard=discardSnakeDetailedModel}){
 // The shared loader checks object identity against the slug's reservation.
 const expected = Number.isInteger(seat) && seat >= 1 && seat <= 3
   ? profile ?? snakeOpponentPlan(seat)[seat-1] : null;
 return createSeatedOpponentLoader({ expected, actorId:'snake-local-ai-seat-'+seat, reservation, fetcher, parse, discard });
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
