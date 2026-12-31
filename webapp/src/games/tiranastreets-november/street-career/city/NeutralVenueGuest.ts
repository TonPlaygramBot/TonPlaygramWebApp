import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {ANDREA_WEST_COURT,guestAtVisit,westCourtVisit,type VenueGuest} from './venueGuestPolicy.mjs';
import {humanoidBones,HumanoidLegPose} from '../humanoidRig.mjs';
import {createNeutralVenueFlag,type NeutralVenueFlag} from './neutralVenueFlag.mjs';
import {mountNeutralGuestPlacard,type NeutralGuestPlacard} from './neutralGuestPlacard.mjs';
import {mountNeutralGuestAccessories,type NeutralGuestAccessories} from './neutralGuestAccessories.mjs';
import {mountNeutralIrisWardrobe,type NeutralIrisWardrobe} from './neutralIrisWardrobe.mjs';

function disposeModel(root:T.Object3D) {
 const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(),textures=new Set<T.Texture>(),skins=new Set<T.Skeleton>();
 root.traverse(o=>{if(o instanceof T.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){materials.add(m);for(const value of Object.values(m))if(value instanceof T.Texture)textures.add(value);}if(o instanceof T.SkinnedMesh)skins.add(o.skeleton);}});
 for(const s of skins)s.dispose();for(const t of textures){t.dispose();const data=t.source.data;if(typeof ImageBitmap!=='undefined'&&data instanceof ImageBitmap)data.close();}
 for(const m of materials)m.dispose();for(const g of geometries)g.dispose();root.removeFromParent();
}
export function verifyGuestModel(model:T.Object3D,asset:VenueGuest) {
 if(asset===ANDREA_WEST_COURT){
  // This exact reviewed asset has 5 skinned body pieces and 8 rigid,
  // head-bone-attached anatomical meshes; do not relax the generic guest gate.
  const bones=humanoidBones(model),head=bones.get('head');
  if(!head||!['hips','spine1','leftarm','rightarm','leftleg','rightleg'].every(n=>bones.has(n)))return false;
  let draws=0,skins=0,headPieces=0,triangles=0,valid=true;
  model.traverse(o=>{if(!(o instanceof T.Mesh))return;
   draws++;const g=o.geometry;const count=g.index?.count??0;triangles+=count/3;
   if(!count||count%3||!g.attributes.position||!g.attributes.normal)valid=false;
   if(o instanceof T.SkinnedMesh){skins++;if(o.skeleton.bones.length!==52||!g.attributes.skinWeight||!g.attributes.skinIndex||!o.skeleton.bones.includes(head))valid=false;}
   else{let parent=o.parent;while(parent&&parent!==head)parent=parent.parent;if(parent!==head)valid=false;headPieces++;}
  });
  return valid&&draws===13&&skins===5&&headPieces===8&&triangles===asset.triangles;
 }
 let draws=0,valid=true;model.traverse(o=>{if(o instanceof T.Mesh){draws++;if(!(o instanceof T.SkinnedMesh)||o.skeleton.bones.length!==asset.joints||!o.geometry.attributes.skinWeight||!o.geometry.attributes.skinIndex||(o.geometry.index?.count??0)!==asset.triangles*3)valid=false;}});
 return valid&&draws===1&&['hips','spine1','head','leftarm','rightarm','leftleg','rightleg'].every(n=>humanoidBones(model).has(n));
}
/** An optional presentation-only guest for the existing leisure site.
 * No NPC ID, collision, state, progression, target, or network participation.
 * One local asset per visit; do not add this cast to the combat/traffic roster. */
export class NeutralVenueGuest {
 readonly group=new T.Group();
 private readonly asset:VenueGuest;
 private abort?:AbortController;
 private model?:T.Object3D;
 private venueFlag?:NeutralVenueFlag;
 private accessories?:NeutralGuestAccessories|null;
 private placard?:NeutralGuestPlacard|null;
 private irisWardrobe?:NeutralIrisWardrobe|null;
 private readonly flagTextureOverride?:T.Texture;
 private readonly facing:number;
 private readonly decorations:boolean|'march';
 private normalizer?:T.Group;
 private chest?:T.Bone;
 private head?:T.Bone;
 private chestRest?:T.Quaternion;
 private headRest?:T.Quaternion;
 private dead=false;
 private failed=false;
 private allowed=false;
 private readonly angle=new T.Quaternion();
 private readonly yAxis=new T.Vector3(0,1,0);
 private readonly xAxis=new T.Vector3(1,0,0);
 private leisureLegPose?:HumanoidLegPose;
 private leisureYaw?:number;
 private leisureFacing?:number;
 constructor(seed:number,flagTextureOverride?:T.Texture,assetOverride?:VenueGuest,facing=.28,decorations:boolean|'march'=true){this.facing=facing;this.decorations=decorations;this.asset=assetOverride??guestAtVisit(seed);this.flagTextureOverride=flagTextureOverride;this.group.name='Neutral leisure guest';this.group.visible=false;if(decorations!=='march'&&this.asset!==ANDREA_WEST_COURT)this.group.userData.civicDialogueGuestId=this.asset.id;}
 update(allowed:boolean,anchor:{x:number;y:number;z:number}|null,time:number,calmMotion:boolean,conversationRole?:'speaker'|'listener') {
  this.allowed=allowed&&anchor!==null&&!this.dead&&!(this.asset===ANDREA_WEST_COURT&&this.decorations==='march');
  this.group.visible=this.allowed&&!!this.model;
  if(!this.allowed||!anchor){this.abort?.abort();return;}
  this.group.position.set(anchor.x,anchor.y,anchor.z);
  this.group.rotation.y=this.facing;
  if(!this.model&&!this.abort&&!this.failed)void this.load();
  if(this.model){
   const phase=calmMotion?0:time*.7;
   if(this.chest&&this.chestRest)this.chest.quaternion.copy(this.chestRest).multiply(this.angle.setFromAxisAngle(this.xAxis,.012*Math.sin(phase*1.7)));
   if(this.head&&this.headRest){
    this.head.quaternion.copy(this.headRest).multiply(this.angle.setFromAxisAngle(this.yAxis,.035*Math.sin(phase)));
    const role=this.decorations==='march'?conversationRole:this.group.userData.civicDialogueRole;
    if((role==='speaker'||role==='listener')&&!calmMotion)this.head.quaternion.multiply(this.angle.setFromAxisAngle(this.xAxis,(role==='speaker'?.035:.017)*Math.sin(time*(role==='speaker'?1.6:.85))));
   }
   // March props are solved after the moving torso and before arm IK.
   if(this.decorations==='march')return;
   this.venueFlag?.update(time,calmMotion);
   this.accessories?.update(time,calmMotion);
   this.placard?.update(time,calmMotion);
  }
 }
 /** At leisure, face the actual companion, not a hard-coded east/west
  * heading. The walking layer may override this while the group moves. */
 faceLeisurePartner(yaw:number){
  if(this.decorations==='march'||!Number.isFinite(yaw))return;
  this.leisureFacing=yaw;this.group.rotation.y=yaw;
 }
 /** Only the square's peaceful display calls this; never the march pose. */
 poseLeisureWalk(phase:number,speed:number,heading:number,dt:number){
  if(!this.model||!this.group.visible||this.decorations==='march')return;
  const moving=speed>0,targetYaw=moving?heading:(this.leisureFacing??this.facing);
  const yaw=this.leisureYaw??this.group.rotation.y;
  const turn=Math.atan2(Math.sin(targetYaw-yaw),Math.cos(targetYaw-yaw));
  const limit=Math.max(0,Math.min(dt,.1))*5;
  this.leisureYaw=yaw+T.MathUtils.clamp(turn,-limit,limit);
  this.group.rotation.y=this.leisureYaw;
  if(!moving){this.leisureLegPose?.reset();return;}
  this.leisureLegPose??=new HumanoidLegPose(this.group,humanoidBones(this.model));
  this.leisureLegPose.update(phase,T.MathUtils.clamp(speed/.72*2.35,0,2.35));
 }
 settlePlacard(time:number,calm:boolean){
  this.placard?.update(time,calm);
 }
 poseMarchFlag(time:number,calm:boolean,handsFree:boolean){
  if(!this.venueFlag)return false;
  if(handsFree){
   // Slightly stagger the bearers without integrating a separate clock.
   const offset=this.asset.id==='venue-guest-3' ? .61 : this.asset.id==='venue-guest-9' ? -.39 : 0;
   return this.venueFlag.update(time+offset,calm);
  }
  this.venueFlag.release();
  return false;
 }
 get ready(){return !!this.model&&!this.dead&&!this.failed;}
 private async load(){
  const abort=new AbortController();this.abort=abort;
  const timeout=setTimeout(()=>{if(!abort.signal.aborted){this.failed=true;abort.abort();}},12000);
  let decoded:T.Object3D|undefined;
  try{
   const response=await fetch(this.asset.url,{signal:abort.signal,credentials:'omit'});
   if(!response.ok||Number(response.headers.get('content-length')||0)>this.asset.bytes)throw Error('Guest transfer');
   const reader=response.body?.getReader();
   let bytes:ArrayBuffer;
   if(reader){
    bytes=new ArrayBuffer(this.asset.bytes);const target=new Uint8Array(bytes);let at=0;
    try{for(;;){const chunk=await reader.read();if(chunk.done)break;if(at+chunk.value.byteLength>target.length){await reader.cancel();throw Error('Guest byte budget');}target.set(chunk.value,at);at+=chunk.value.byteLength;}if(at!==target.length)throw Error('Guest truncated');}
    finally{reader.releaseLock();}
   }else bytes=await response.arrayBuffer();
   if(bytes.byteLength!==this.asset.bytes||!globalThis.crypto?.subtle)throw Error('Guest byte budget');
   const digest=await crypto.subtle.digest('SHA-256',bytes);
   if(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')!==this.asset.sha256)throw Error('Guest source integrity');
   if(abort.signal.aborted||this.dead||!this.allowed)return;
   decoded=(await new GLTFLoader().parseAsync(bytes,'' )).scene;
   if(abort.signal.aborted||this.dead||!this.allowed)return;
   if(!verifyGuestModel(decoded,this.asset))throw Error('Guest rig mismatch');
   if(!this.decorations || this.decorations==='march' && this.asset.url.endsWith('-duo.glb')){
    let mapsValid=false;
    decoded.traverse(o=>{if(o instanceof T.SkinnedMesh&&o.material instanceof T.MeshStandardMaterial){
     const dim=(t:T.Texture|null,side:number)=>{
      const image=t?.image as {width?:number;height?:number}|undefined;
      return image?.width===side && image.height===side;
     };
     mapsValid=!!(dim(o.material.map,1536)&&dim(o.material.normalMap,512)&&dim(o.material.roughnessMap,512)&&dim(o.material.metalnessMap,512));
    }});
    if(!mapsValid)throw Error('Pair texture integrity/budget mismatch');
   }
   const box=new T.Box3().setFromObject(decoded),size=box.getSize(new T.Vector3());
   if(!(size.y>1.6&&size.y<2.1))throw Error('Guest scale mismatch');
   const center=box.getCenter(new T.Vector3()),scale=(this.asset.height??1.76)/size.y;
   this.normalizer=new T.Group();this.normalizer.scale.setScalar(scale);
   this.normalizer.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);
   this.normalizer.add(decoded);this.group.add(this.normalizer);this.model=decoded;decoded=undefined;
   const bones=humanoidBones(this.model);this.chest=bones.get('spine1');this.head=bones.get('head');
   this.chestRest=this.chest?.quaternion.clone();this.headRest=this.head?.quaternion.clone();
   if(this.asset!==ANDREA_WEST_COURT&&(this.decorations===true || (this.decorations==='march' &&
       (this.asset.id==='venue-guest-1'||this.asset.id==='venue-guest-3'||this.asset.id==='venue-guest-9')))){
    this.venueFlag=createNeutralVenueFlag(this.model,this.group,this.asset.url,this.flagTextureOverride)??undefined;
   }
   if(this.decorations===true&&this.asset!==ANDREA_WEST_COURT)this.accessories=mountNeutralGuestAccessories(this.model,this.asset.id);
   if(this.decorations&&this.asset!==ANDREA_WEST_COURT)this.placard=mountNeutralGuestPlacard(this.model,this.asset.id);
   if(this.decorations && this.asset.id==='venue-guest-7'){
    this.irisWardrobe=mountNeutralIrisWardrobe(this.model,this.asset.id);
    if(!this.irisWardrobe){
     this.accessories?.dispose();this.accessories=undefined;
     this.placard?.dispose();this.placard=undefined;
     this.venueFlag?.dispose();this.venueFlag=undefined;
     disposeModel(this.model);this.model=undefined;
     this.normalizer?.removeFromParent();this.normalizer=undefined;
     throw Error('Guest wardrobe fit mismatch');
    }
   }
   this.model.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=false;o.receiveShadow=true;}});
   this.group.visible=this.allowed;if(this.decorations!=='march'&&this.asset!==ANDREA_WEST_COURT)this.group.userData.civicDialogueReady=true;
  }catch{if(!abort.signal.aborted&&!this.dead)this.failed=true;}
  finally{if(decoded)disposeModel(decoded);clearTimeout(timeout);if(this.abort===abort)this.abort=undefined;}
 }
 dispose(){this.dead=true;delete this.group.userData.civicDialogueReady;delete this.group.userData.civicDialogueRole;this.abort?.abort();this.abort=undefined;this.irisWardrobe?.dispose();this.irisWardrobe=undefined;this.venueFlag?.dispose();this.venueFlag=undefined;this.accessories?.dispose();this.accessories=undefined;this.placard?.dispose();this.placard=undefined;if(this.model)disposeModel(this.model);this.model=undefined;this.group.clear();this.group.removeFromParent();}
}

/** Owns one mutually exclusive visit. A pair is hidden at the parent level until
 * both members have decoded, and no second fetch begins before the first passes
 * integrity and rig checks. The only pose difference is a calm facing direction.
 */
export class NeutralVenueVisit {
 readonly group=new T.Group();
 private readonly actors:NeutralVenueGuest[];
 readonly count:number;
 readonly meetsFriends:boolean;
 readonly ids:readonly string[];
 constructor(seed:number){
  const assets=westCourtVisit(seed);
  this.ids=assets.map(a=>a.id);
  this.count=assets.length;
  this.meetsFriends=this.count===1 && assets[0].url.endsWith('/arber.glb');
  this.actors=assets.map((asset,i)=>new NeutralVenueGuest(seed,undefined,asset,
   assets.length===2?(i===0?Math.PI/2:-Math.PI/2):.28,assets.length===1));
  this.group.name='Neutral leisure visit';
  this.group.visible=false;
  this.actors.forEach(actor=>this.group.add(actor.group));
 }
 update(allowed:boolean,anchors:readonly {x:number;y:number;z:number}[]|null,time:number,calmMotion:boolean){
  const valid=allowed&&anchors?.length===this.count;
  this.group.visible=false;
  if(!valid||!anchors){this.actors.forEach(actor=>actor.update(false,null,time,calmMotion));return;}
  this.actors.forEach((actor,i)=>actor.update(i===0||this.actors.slice(0,i).every(a=>a.ready),anchors[i],time+(this.count===2?i*11:0),calmMotion,this.count===2?(Math.floor(time/11)%2===i?'speaker':'listener'):undefined));
  this.group.visible=this.actors.every(actor=>actor.ready&&actor.group.visible);
  if(this.group.visible&&this.count===2){
   this.actors.forEach((actor,i)=>{const a=anchors[i],b=anchors[1-i];actor.faceLeisurePartner(Math.atan2(b.x-a.x,b.z-a.z));});
  }
 }
 poseLeisureWalk(phase:number,speed:number,heading:number,dt:number){
  this.actors.forEach((actor,i)=>actor.poseLeisureWalk(phase+i*Math.PI/4,speed,heading,dt));
 }
 dispose(){this.actors.forEach(actor=>actor.dispose());this.group.clear();this.group.removeFromParent();}
}
