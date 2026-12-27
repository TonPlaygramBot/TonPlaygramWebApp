import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { SnowSledFrame, SnowSledVisual } from './contracts';
export type SnowRiderVisual = {group: THREE.Object3D;update?(frame:SnowSledFrame,steering:number,dt:number):void;dispose():void;standing?:ReadonlyMap<string,THREE.Quaternion>;motion?:ReturnType<typeof import('./SnowRecoverySportsPose').authoredRecoveryPose>;seated?:()=>void};
type Options={sledUrl:string;loadRider:(signal:AbortSignal)=>Promise<SnowRiderVisual>};
export function disposeSnowObject(root:THREE.Object3D) {
  const geo=new Set<THREE.BufferGeometry>(),mat=new Set<THREE.Material>(),tex=new Set<THREE.Texture>(),skeletons=new Set<THREE.Skeleton>();
  root.traverse(object=>{
    const mesh=object as THREE.Mesh;
    if(!mesh.isMesh)return;
    geo.add(mesh.geometry);
    for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
      mat.add(m);
      for(const value of Object.values(m))if((value as THREE.Texture)?.isTexture)tex.add(value as THREE.Texture);
    }
    const skin=object as THREE.SkinnedMesh;if(skin.isSkinnedMesh)skeletons.add(skin.skeleton);
  });
  for(const s of skeletons)s.dispose();for(const m of mat)m.dispose();for(const t of tex)t.dispose();for(const g of geo)g.dispose();root.removeFromParent();
}
/** Load the real authored sled and an approved winter rider. No primitive or empty-player fallback. */
export async function loadSnowSledVisual(signal:AbortSignal,options:Options):Promise<SnowSledVisual> {
  if(signal.aborted)throw new DOMException('Race closed','AbortError');
  let sled:THREE.Object3D|undefined,rider:SnowRiderVisual|undefined,dead=false;
  const local=new AbortController();const onAbort=()=>{dead=true;local.abort();};
  signal.addEventListener('abort',onAbort,{once:true});
  try {
    const loadSled=async()=>{
      const response=await fetch(options.sledUrl,{signal:local.signal});
      if(!response.ok)throw new Error('The sports sled asset is unavailable.');
      const bytes=await response.arrayBuffer();
      if(bytes.byteLength!==91856)throw new Error('Sports sled file size differs from the verified asset.');
      if(!globalThis.crypto?.subtle)throw new Error('A secure origin is required for sled asset verification.');
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('');
      if(digest!=='3f6ba56e03c8c9626f8632f20f49d6cffd357fbedb23ad323d4de73d23b79cdf')throw new Error('Sports sled differs from the verified geometry.');
      const model=await new GLTFLoader().parseAsync(bytes,'');
      if(dead||signal.aborted){disposeSnowObject(model.scene);throw new DOMException('Race closed','AbortError');}
      sled=model.scene;
      const bounds=new THREE.Box3().setFromObject(sled),size=bounds.getSize(new THREE.Vector3());
      if(size.x<.56||size.x>.65||size.z<1.23||size.z>1.35||size.y<.24||size.y>.34||Math.abs(bounds.min.y)>.03)throw new Error('The sled scale does not match the sports contact geometry.');
    };
    const loadPerson=async()=>{
      const candidate=await options.loadRider(local.signal);
      if(dead||signal.aborted){candidate.dispose();throw new DOMException('Race closed','AbortError');}
      rider=candidate;
    };
    await Promise.all([loadSled(),loadPerson()]);
    if(!sled||!rider||signal.aborted)throw new DOMException('Race closed','AbortError');
    const root=new THREE.Group();root.name='SnowSledRacingPlayer';root.add(sled,rider.group);
    const sourceSled=sled,sourceRider=rider;let disposed=false;
    return {group:root,launchSled:sourceSled,recoveryRider:sourceRider.group,recoveryStanding:sourceRider.standing,recoveryMotion:sourceRider.motion,recoverySeated:sourceRider.seated,update:sourceRider.update?(frame,steer,dt)=>sourceRider.update?.(frame,steer,dt):undefined,dispose(){if(disposed)return;disposed=true;sourceRider.dispose();disposeSnowObject(sourceSled);root.clear();root.removeFromParent();}};
  }catch(error){dead=true;local.abort();if(sled)disposeSnowObject(sled);rider?.dispose();throw error;}
  finally{signal.removeEventListener('abort',onAbort);}
}
