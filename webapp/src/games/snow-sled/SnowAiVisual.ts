import {resolveSnowRiderLean} from './snowRiderLean';
import * as THREE from 'three';
import {clone as skeletonClone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {bindSnowRiderPose} from './winter-rider-pose.mjs';
import riderPose from './winter-rider-pose.json';
import type {SnowSledVisual} from './contracts';

const jacket='Snow · insulated jacket original garment derivative';
const helmet='Snow · helmet satin shell';
const enamel='SLED · enamel Ice Blue';
export type SnowAiVisual=SnowSledVisual&{readonly ownedMaterials:number;readonly ownedSkeletons:number};
/** One authorized rider/sled source. Geometry, image maps and unchanged
 * materials remain shared with the source owner; every skinned opponent
 * has independent bones/skeleton and only exact named clothing/enamel tints.
 * These are colour variants of the same source identity, not new people. */
export function cloneSnowAiVisual(source:SnowSledVisual,id:string,color:number):SnowAiVisual{
 if(source.group.name!=='SnowSledRacingPlayer'||source.group.children.length!==2)throw new Error('Verified winter actor source unavailable');
 const sourceBones=new Set<THREE.Bone>(),sourceSkeletons=new Set<THREE.Skeleton>();
 source.group.traverse(o=>{if((o as THREE.Bone).isBone)sourceBones.add(o as THREE.Bone);if((o as THREE.SkinnedMesh).isSkinnedMesh)sourceSkeletons.add((o as THREE.SkinnedMesh).skeleton);});
 const group=skeletonClone(source.group);group.name=`Snow Sled AI · ${id}`;
 const skeletons=new Set<THREE.Skeleton>(),materials=new Map<THREE.Material,THREE.Material>();
 const tintNames=new Set<string>();let disposed=false;
 const dispose=()=>{if(disposed)return;disposed=true;group.removeFromParent();for(const skeleton of skeletons)skeleton.dispose();for(const m of materials.values())m.dispose();group.clear();};
 try{
  group.traverse(o=>{
   const skin=o as THREE.SkinnedMesh;if(skin.isSkinnedMesh){
    if(sourceSkeletons.has(skin.skeleton)||skin.skeleton.bones.some(b=>sourceBones.has(b)))throw new Error('Snow opponent shares source bones');
    skeletons.add(skin.skeleton);
   }
   const mesh=o as THREE.Mesh;if(!mesh.isMesh)return;
   const swap=(m:THREE.Material)=>{
    if(m.name!==jacket&&m.name!==helmet&&m.name!==enamel)return m;
    if(!(m as THREE.MeshStandardMaterial).isMeshStandardMaterial)throw new Error('Winter tint material is not PBR');
    let result=materials.get(m);
    if(!result){const next=(m as THREE.MeshStandardMaterial).clone();next.color.setHex(color);if(m.name===helmet)next.color.multiplyScalar(.32);next.name=`${m.name} · local AI ${id}`;result=next;materials.set(m,next);tintNames.add(m.name);}
    return result;
   };
   mesh.material=Array.isArray(mesh.material)?mesh.material.map(swap):swap(mesh.material);
  });
  if(tintNames.size!==3||skeletons.size===0)throw new Error('Winter rider/sled exact colour variant bindings missing');
  const posed=bindSnowRiderPose(group.children[1],riderPose);
  return {group,ownedMaterials:materials.size,ownedSkeletons:skeletons.size,update(frame,steer){posed.update(resolveSnowRiderLean(frame,steer));},dispose};
 }catch(error){dispose();throw error;}
}

