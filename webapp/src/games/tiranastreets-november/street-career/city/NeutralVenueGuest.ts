import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {guestAtVisit,type VenueGuest} from './venueGuestPolicy.mjs';
import {humanoidBones} from '../humanoidRig.mjs';
import {createNeutralVenueFlag,type NeutralVenueFlag} from './neutralVenueFlag.mjs';
import {mountNeutralGuestPlacard,type NeutralGuestPlacard} from './neutralGuestPlacard.mjs';
import {mountNeutralGuestAccessories,type NeutralGuestAccessories} from './neutralGuestAccessories.mjs';

function disposeModel(root:T.Object3D) {
 const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(),textures=new Set<T.Texture>(),skins=new Set<T.Skeleton>();
 root.traverse(o=>{if(o instanceof T.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){materials.add(m);for(const value of Object.values(m))if(value instanceof T.Texture)textures.add(value);}if(o instanceof T.SkinnedMesh)skins.add(o.skeleton);}});
 for(const s of skins)s.dispose();for(const t of textures){t.dispose();const data=t.source.data;if(typeof ImageBitmap!=='undefined'&&data instanceof ImageBitmap)data.close();}
 for(const m of materials)m.dispose();for(const g of geometries)g.dispose();root.removeFromParent();
}
export function verifyGuestModel(model:T.Object3D,asset:VenueGuest) {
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
 private readonly flagTextureOverride?:T.Texture;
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
 constructor(seed:number,flagTextureOverride?:T.Texture){this.asset=guestAtVisit(seed);this.flagTextureOverride=flagTextureOverride;this.group.name='Neutral leisure guest';this.group.visible=false;}
 update(allowed:boolean,anchor:{x:number;y:number;z:number}|null,time:number,calmMotion:boolean) {
  this.allowed=allowed&&anchor!==null&&!this.dead;
  this.group.visible=this.allowed&&!!this.model;
  if(!this.allowed||!anchor){this.abort?.abort();this.abort=undefined;return;}
  this.group.position.set(anchor.x,anchor.y,anchor.z);
  this.group.rotation.y=.28;
  if(!this.model&&!this.abort&&!this.failed)void this.load();
  if(this.model){
   const phase=calmMotion?0:time*.7;
   if(this.chest&&this.chestRest)this.chest.quaternion.copy(this.chestRest).multiply(this.angle.setFromAxisAngle(this.xAxis,.012*Math.sin(phase*1.7)));
   if(this.head&&this.headRest)this.head.quaternion.copy(this.headRest).multiply(this.angle.setFromAxisAngle(this.yAxis,.035*Math.sin(phase)));
   this.venueFlag?.update(time,calmMotion);
   this.accessories?.update(time,calmMotion);
   this.placard?.update(time,calmMotion);
  }
 }
 private async load(){
  const abort=new AbortController();this.abort=abort;
  const timeout=setTimeout(()=>{this.failed=true;abort.abort();},12000);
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
   const box=new T.Box3().setFromObject(decoded),size=box.getSize(new T.Vector3());
   if(!(size.y>1.6&&size.y<2.1))throw Error('Guest scale mismatch');
   const center=box.getCenter(new T.Vector3()),scale=(this.asset.height??1.76)/size.y;
   this.normalizer=new T.Group();this.normalizer.scale.setScalar(scale);
   this.normalizer.position.set(-center.x*scale,-box.min.y*scale,-center.z*scale);
   this.normalizer.add(decoded);this.group.add(this.normalizer);this.model=decoded;decoded=undefined;
   const bones=humanoidBones(this.model);this.chest=bones.get('spine1');this.head=bones.get('head');
   this.chestRest=this.chest?.quaternion.clone();this.headRest=this.head?.quaternion.clone();
   this.venueFlag=createNeutralVenueFlag(this.model,this.group,this.asset.url,this.flagTextureOverride)??undefined;
   this.accessories=mountNeutralGuestAccessories(this.model,this.asset.id);
   this.placard=mountNeutralGuestPlacard(this.model,this.asset.id);
   this.model.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=false;o.receiveShadow=true;}});
   this.group.visible=this.allowed;
  }catch{if(!abort.signal.aborted&&!this.dead)this.failed=true;}
  finally{if(decoded)disposeModel(decoded);clearTimeout(timeout);if(this.abort===abort)this.abort=undefined;}
 }
 dispose(){this.dead=true;this.abort?.abort();this.abort=undefined;this.venueFlag?.dispose();this.venueFlag=undefined;this.accessories?.dispose();this.accessories=undefined;this.placard?.dispose();this.placard=undefined;if(this.model)disposeModel(this.model);this.model=undefined;this.group.clear();this.group.removeFromParent();}
}
