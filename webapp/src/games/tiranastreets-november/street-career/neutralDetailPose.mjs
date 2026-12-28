import {createTableFingerBend} from '../../../pages/Games/shared/tableHandPose.js';
import * as T from 'three';
import {NEUTRAL_DETAIL_PROFILES,neutralCivilianPose,verifyNeutralDetailRig} from './neutralDetailRoster.mjs';
const clamp=T.MathUtils.clamp;
const targetAngle=s=>s<=.7?4+4.2*s:s<=1.4?6.94+2.8*(s-.7):s<=1.8?8.9+5.5*(s-1.4):11.1+5.5*(s-1.8);
export function neutralDetailTravel(animation,n,speed,travel,dt,discontinuity){
 if(discontinuity||!neutralCivilianPose(n,speed)||!(dt>0&&dt<=1/30)||speed<=.12||speed>=2.6)return travel;
 const blend=T.MathUtils.damp(animation.walkBlend,clamp(speed/.8,0,1),14,dt);
 return Number.isFinite(blend)?travel/Math.max(.5,blend):travel;
}
// Consolidate only exact, private palettes. Three updates each distinct
// skeleton once per render frame; the imported scene and other actors keep
// their own skeletons. Mesh bind matrices, morphs, geometry and materials stay.
export function shareNeutralSkeletonPalettes(model,source){
 const sourcePalettes=new Set(),privateBones=new Set(),meshes=[];
 source.traverse(o=>{if(o.isSkinnedMesh)sourcePalettes.add(o.skeleton);});
 model.traverse(o=>{if(o.isBone)privateBones.add(o);if(o.isSkinnedMesh)meshes.push(o);});
 const palettes=[],retired=new Set();
 for(const mesh of meshes){
  const s=mesh.skeleton;
  if(!s||sourcePalettes.has(s)||s.boneTexture||!s.bones.length||
     s.boneInverses.length!==s.bones.length||s.bones.some(b=>!privateBones.has(b)))continue;
  const existing=palettes.find(p=>p.bones.length===s.bones.length&&
    p.bones.every((b,i)=>b===s.bones[i]&&p.boneInverses[i].equals(s.boneInverses[i])));
  if(!existing){palettes.push(s);continue;}
  if(existing!==s){mesh.skeleton=existing;retired.add(s);}
 }
 const retained=new Set(meshes.map(m=>m.skeleton));
 for(const s of retired)if(!retained.has(s))s.dispose();
 return retained.size;
}

export class NeutralDetailPose{
 constructor(root,normalizer,model,bones,profile=NEUTRAL_DETAIL_PROFILES[0]){
  if(!verifyNeutralDetailRig(model,profile))throw Error('Pinned civilian rig mismatch');
  this.root=root;this.normalizer=normalizer;this.baseY=normalizer.position.y;this.shoe=model.getObjectByName(profile.shoe);this.proxy=profile.proxy;
  // All verified civilian walk clips omit finger tracks. Calibrate the
  // hinge axes from each hand once, before the first procedural pose.
  this.left=createTableFingerBend(bones,'left');
  this.right=createTableFingerBend(bones,'right');
  this.greeting={thumb:0,index:0,middle:0,ring:0,pinky:0,spread:0};
  this.bones=Array.from(bones.values());this.previous=new Map();this.tmp=new T.Vector3();this.quat=new T.Quaternion();
 }
 begin(dt){if(Number.isFinite(dt)&&dt>0)this.normalizer.position.y=this.baseY;}
 apply(n,speed,dt,animation){
  if(dt===0)return;
  if(!neutralCivilianPose(n,speed)||!(dt>0)){this.previous.clear();return;}
  if(animation){
   // Use distance-driven arm swing rather than a new wall clock. Allow
   // the right hand to open while waving and follow the same blend out.
   const swing=animation.calm?0:.12*animation.walkBlend*Math.cos(animation.walkPhase*2*Math.PI);
   this.left(.8+swing);
   const wave=clamp(animation.wave,0,1);
   if(wave>0){
    // The index extends first. The outer two fingers follow and stay
    // slightly relaxed even at the peak of the greeting.
    const hand=this.greeting,rest=.8-swing;
    hand.index=rest*(1-.94*T.MathUtils.smoothstep(wave,0,.76));
    hand.middle=rest*(1-.92*T.MathUtils.smoothstep(wave,.06,.82));
    hand.ring=rest*(1-.88*T.MathUtils.smoothstep(wave,.12,.92));
    hand.pinky=rest*(1-.82*T.MathUtils.smoothstep(wave,.18,1));
    hand.thumb=rest*(1-.75*T.MathUtils.smoothstep(wave,.06,.94));
    hand.spread=.65*T.MathUtils.smoothstep(wave,.25,.98);
    this.right(rest,hand);
   }else this.right(.8-swing);
  }
  if(dt>1/30){this.previous.clear();return;}
  const limit=targetAngle(speed)*Math.PI/180*Math.min(2,dt*60);
  for(const b of this.bones){const previous=this.previous.get(b);
   if(previous){const angle=previous.angleTo(b.quaternion);if(angle>limit){this.quat.copy(b.quaternion);b.quaternion.copy(previous).slerp(this.quat,limit/angle);}previous.copy(b.quaternion);}
   else this.previous.set(b,b.quaternion.clone());
  }
  // Visual datum matches the existing ordinary citizen +9mm root stance offset;
  // simulation root, terrain and collisions are never adjusted.
  const floor=this.root.position.y-.009;
  this.root.updateMatrixWorld(true);this.shoe.skeleton.update();
  let min=Infinity;for(const i of this.proxy){this.shoe.getVertexPosition(i,this.tmp).applyMatrix4(this.shoe.matrixWorld);min=Math.min(min,this.tmp.y);}
  const lift=Number.isFinite(min)?clamp(.010-(min-floor),0,.025):0;
  this.normalizer.position.y=this.baseY+lift/this.root.scale.y;
  this.root.updateMatrixWorld(true);
 }
}

