import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {bikeFor} from './shared/bikeCatalog.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {alignVehicle} from '../tirana-east/terrainTransforms';
import {disposeWeaponResources} from './weaponModelResources';
import {prepareModelWheels,collectRollingWheels,rollWheels,type RollingWheel} from './rollingWheels';
type Rider={id:string;x:number;z:number;heading:number;speed?:number;bikeType?:string;model?:string;motion?:string;forceVehicle?:string};
const DETAIL = new Set(['city-bicycle','street-motorcycle']);
const SCOOTER='city-scooter',SCOOTER_MOBILE=SCOOTER+'-mobile',SCOOTER_DETAIL=SCOOTER+'-detail';
const replacements=new Set([SCOOTER_MOBILE,SCOOTER_DETAIL]);
const SCOOTER_DETAIL_CAP=4; // A nearby high-detail mesh, not a fleet-wide replacement.
const SCOOTER_NEAR=34,SCOOTER_KEEP=40;
// The detailed scooter is an authored replacement with precisely the original
// metre envelope and two existing wheel centers. Invalid assets fail over to
// the original instead of displaying a wrong scale or wheel rig.
function validScooterDetail(scene:T.Group,rigs:RollingWheel[]){
 scene.updateMatrixWorld(true);
 const actual=rigs.map(r=>r.pivot.getWorldPosition(new T.Vector3())).sort((a,b)=>a.z-b.z);
 const box=new T.Box3().setFromObject(scene,true),eps=.001;
 return actual.every((p,i)=>Math.abs(p.x)<eps&&Math.abs(p.y-.29)<eps&&Math.abs(p.z-(i===0?-.66:.66))<eps)&&
  rigs.every(r=>Math.abs(r.radius-.32)<eps&&r.axis.distanceTo(new T.Vector3(1,0,0))<eps)&&
  box.min.distanceTo(new T.Vector3(-.472,-.03,-.98))<eps&&
  box.max.distanceTo(new T.Vector3(.472,1.302,.98))<eps;
}
/** Shared wheel geometry with a lightweight fallback for battery mode. */
export class BikeVisuals{
 readonly group=new T.Group();readonly errors=new Map<string,string>();
 private sources=new Map<string,T.Group>();private actors=new Map<string,T.Group>();
 private wheels=new Map<string,RollingWheel[]>();
 private pending=new Set<string>();private dead=false;
 constructor(){this.group.name='Tirana:five-bicycle-and-motorcycle-types';}
 has(id:string){return this.actors.has(id);}
 getRoot(id:string){return this.actors.get(id);}
 owns(a:Rider){return !!bikeFor(a);}
 private async load(id:string,url:string,authored=false){
  this.pending.add(id);
  try{const {scene}=await new GLTFLoader().loadAsync(url);if(this.dead){disposeWeaponResources([scene]);return;}
   if (authored) {
    const rigs=collectRollingWheels(scene);
    if (rigs.length!==2 || (replacements.has(id)&&!validScooterDetail(scene,rigs))) {
     disposeWeaponResources([scene]);throw Error('Detailed mobility model needs two wheel pivots');
    }
   } else prepareModelWheels(scene,id);
   // The scooter and motorcycle exports place their axle below the tire
   // radius. Raise the complete model so the rubber does not enter the road.
   scene.userData.groundOffset=Math.max(0,-new T.Box3().setFromObject(scene).min.y);
   scene.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=true;o.receiveShadow=true;}});this.sources.set(id,scene);
  }catch(e){if(!this.dead)this.errors.set(id,String(e));}finally{this.pending.delete(id);}
 }
 update(entries:readonly Rider[],viewer:{x:number;z:number},dt:number,battery=false,scooterRiderReady=false){
  if(this.dead)return;
  const selected=entries.filter(e=>bikeFor(e)&&Math.hypot(e.x-viewer.x,e.z-viewer.z)<(battery?110:190))
   .sort((a,b)=>Math.hypot(a.x-viewer.x,a.z-viewer.z)-Math.hypot(b.x-viewer.x,b.z-viewer.z)).slice(0,battery?20:48);
  const detailedScooters=new Set(battery||!scooterRiderReady?[]:selected.filter(e=>bikeFor(e)?.id===SCOOTER&&
   Math.hypot(e.x-viewer.x,e.z-viewer.z)<(this.actors.get(e.id)?.userData.bikeAsset===SCOOTER_DETAIL?SCOOTER_KEEP:SCOOTER_NEAR))
   .slice(0,SCOOTER_DETAIL_CAP).map(e=>e.id));
  const keep=new Set(selected.map(e=>e.id));for(const [id,root]of this.actors)if(!keep.has(id)){root.removeFromParent();this.actors.delete(id);this.wheels.delete(id);}
  for(const e of selected){
   const asset=bikeFor(e)!,detail=asset.id+'-detail';
   const wantDetail=DETAIL.has(asset.id)&&!battery;
   let key=wantDetail&&!this.errors.has(detail)?detail:asset.id;
   if(asset.id===SCOOTER&&scooterRiderReady&&!this.errors.has(SCOOTER_MOBILE)){
    // The replacement's mobile geometry is cheaper than the original.
    // Load it first; the high model shares its exact rider contacts.
    key=SCOOTER_MOBILE;
    if(detailedScooters.has(e.id)&&!this.errors.has(SCOOTER_DETAIL)){
     if(this.sources.has(SCOOTER_DETAIL))key=SCOOTER_DETAIL;
     else if(this.sources.has(SCOOTER_MOBILE)&&this.pending.size<2&&!this.pending.has(SCOOTER_DETAIL))
       void this.load(SCOOTER_DETAIL,asset.url.replace(/\.glb$/,'-detail.glb'),true);
    }
   }
   const source=this.sources.get(key);
   if(!source){
    if(this.pending.size<2&&!this.pending.has(key)&&!this.errors.has(key))
      void this.load(key,key===SCOOTER_MOBILE?asset.url.replace(/\.glb$/,'-mobile.glb'):
        key===detail?asset.url.replace(/\.glb$/,'-detail.glb'):asset.url,key===detail||key===SCOOTER_MOBILE);
    // A model which has already rendered (e.g. original fallback while the
    // verified rider loads) stays visible and moving until the new source is ready.
    const previousActor=asset.id===SCOOTER?this.actors.get(e.id):undefined;
    if(!previousActor)continue;
    key=previousActor.userData.bikeAsset;
   }
   const readySource=this.sources.get(key);
   if(!readySource)continue;
   let root=this.actors.get(e.id);
   const switching=root&&root.userData.bikeAsset!==key;
   const previous=asset.id===SCOOTER&&switching&&root&&
    (root.userData.bikeAsset===SCOOTER||replacements.has(root.userData.bikeAsset))?{
     position:root.position.clone(),placed:root.userData.placed,
     angles:this.wheels.get(e.id)?.map(w=>w.angle)??[]
   }:undefined;
   if(switching&&root){root.removeFromParent();this.actors.delete(e.id);this.wheels.delete(e.id);root=undefined;}
   if(!root){
    root=readySource.clone(true);root.name=`bike-${e.id}`;root.userData.placed=false;root.userData.bikeAsset=key;
    this.actors.set(e.id,root);const rigs=collectRollingWheels(root);this.wheels.set(e.id,rigs);this.group.add(root);
    if(previous){
      root.position.copy(previous.position);root.userData.placed=previous.placed;
      rigs.forEach((w,i)=>{w.angle=previous.angles[i]??0;w.pivot.quaternion.setFromAxisAngle(w.axis,w.angle).multiply(w.rest);});
    }
   }
   // NPC snapshots can retain a speed hint while stopped. Actual displacement
   // also gives the right direction when reversing, instead of spinning in place.
   const speed=root.userData.placed&&dt>0?((e.x-root.position.x)*-Math.sin(e.heading)+(e.z-root.position.z)*-Math.cos(e.heading))/dt:0;
   root.position.set(e.x,groundHeight(e.x,e.z)+.03+(readySource.userData.groundOffset||0),e.z);root.rotation.set(0,e.heading+Math.PI,0);alignVehicle(root,e.heading+Math.PI);root.userData.placed=true;

   if(Math.abs(speed)<80)rollWheels(this.wheels.get(e.id)!,speed,dt);
  }
 }
 dispose(){this.dead=true;this.group.removeFromParent();this.actors.clear();this.wheels.clear();disposeWeaponResources([...this.sources.values()]);this.sources.clear();}
}
