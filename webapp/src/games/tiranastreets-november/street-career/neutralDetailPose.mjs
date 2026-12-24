import * as T from 'three';
import {neutralCivilianPose,verifyNeutralDetailRig} from './neutralDetailRoster.mjs';
const PROXY=Object.freeze([1059,1061,1060,1069,1131,1121,1026,1058,1125,1155,194,1067,1130,1119,1023,1123,1154,1019,1016,1128]);
const clamp=T.MathUtils.clamp;
const targetAngle=s=>s<=.7?4+4.2*s:s<=1.4?6.94+2.8*(s-.7):s<=1.8?8.9+5.5*(s-1.4):11.1+5.5*(s-1.8);
export function neutralDetailTravel(animation,n,speed,travel,dt,discontinuity){
 if(discontinuity||!neutralCivilianPose(n,speed)||!(dt>0&&dt<=1/30)||speed<=.12||speed>=2.6)return travel;
 const blend=T.MathUtils.damp(animation.walkBlend,clamp(speed/.8,0,1),14,dt);
 return Number.isFinite(blend)?travel/Math.max(.5,blend):travel;
}
export class NeutralDetailPose{
 constructor(root,normalizer,model,bones){
  if(!verifyNeutralDetailRig(model))throw Error('Pinned civilian rig mismatch');
  this.root=root;this.normalizer=normalizer;this.baseY=normalizer.position.y;this.shoe=model.getObjectByName('Humanshoes02_export');
  this.bones=Array.from(bones.values());this.previous=new Map();this.tmp=new T.Vector3();this.quat=new T.Quaternion();
 }
 begin(dt){if(Number.isFinite(dt)&&dt>0)this.normalizer.position.y=this.baseY;}
 apply(n,speed,dt){
  if(dt===0)return;
  if(!neutralCivilianPose(n,speed)||!(dt>0&&dt<=1/30)){this.previous.clear();return;}
  const limit=targetAngle(speed)*Math.PI/180*Math.min(2,dt*60);
  for(const b of this.bones){const previous=this.previous.get(b);
   if(previous){const angle=previous.angleTo(b.quaternion);if(angle>limit){this.quat.copy(b.quaternion);b.quaternion.copy(previous).slerp(this.quat,limit/angle);}previous.copy(b.quaternion);}
   else this.previous.set(b,b.quaternion.clone());
  }
  // Visual datum matches the existing ordinary citizen +9mm root stance offset;
  // simulation root, terrain and collisions are never adjusted.
  const floor=this.root.position.y-.009;
  this.root.updateMatrixWorld(true);this.shoe.skeleton.update();
  let min=Infinity;for(const i of PROXY){this.shoe.getVertexPosition(i,this.tmp).applyMatrix4(this.shoe.matrixWorld);min=Math.min(min,this.tmp.y);}
  const lift=Number.isFinite(min)?clamp(.010-(min-floor),0,.025):0;
  this.normalizer.position.y=this.baseY+lift/this.root.scale.y;
  this.root.updateMatrixWorld(true);
 }
}
