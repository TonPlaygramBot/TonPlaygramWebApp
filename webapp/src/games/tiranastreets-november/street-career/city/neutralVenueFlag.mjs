import * as T from 'three';
import {humanoidBones,solveHumanoidLimb} from '../humanoidRig.mjs';

export const FLAG_ART='/assets/tirana-streets/flags/al.svg';
export const FLAG_WIDTH=1.68, FLAG_HEIGHT=1.2, FLAG_COLS=24, FLAG_ROWS=16;
const POLE_BOTTOM=-1.05, POLE_TOP=1.44;
// Exact per-model hand-local offsets measured against the bundled skin triangles.
// The existing 22-joint hands have no finger bones. This is a fitted relaxed carry
// pose, not an independently animated finger curl or a general grasp solver.
export const VENUE_FLAG_PROFILES=Object.freeze({
  '/assets/tirana-streets/population/venue-guests/agron.glb':Object.freeze({side:'right',wrist:[-.34,1.30,.23],grip:[.062,.127,0],radius:.012}),
  '/assets/tirana-streets/population/venue-guests/arben.glb':Object.freeze({side:'left',wrist:[.33,1.28,.20],grip:[-.058,.175,0],radius:.012})
});
const step=FLAG_WIDTH/FLAG_COLS;
// Integrate an inextensible horizontal cloth strip for every row. The fixed
// hoist edge cannot wave away from the pole. Smoothly advected harmonics move
// across the cloth; a low-frequency gust and separate hem flutter avoid rigid
// translation. The small transverse sag is bounded. One indexed/double-sided
// cloth mesh, no physics bodies, no per-frame object allocations.
export function createNeutralFlagGeometry(){
 const cols=FLAG_COLS,rows=FLAG_ROWS,verts=(cols+1)*(rows+1);
 const data=new Float32Array(verts*3),uv=new Float32Array(verts*2),index=new Uint16Array(cols*rows*6);
 for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){const n=r*(cols+1)+c;uv[2*n]=c/cols;uv[2*n+1]=1-r/rows;}
 let n=0;for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const a=r*(cols+1)+c,b=a+1,d=a+cols+1,e=d+1;index[n++]=a;index[n++]=d;index[n++]=b;index[n++]=b;index[n++]=d;index[n++]=e;}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(data,3).setUsage(T.DynamicDrawUsage));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(new T.BufferAttribute(index,1));
 updateNeutralFlagGeometry(g,0,1,.012,true);
 // Safe radius throughout gust cycle; no per-frame box/sphere rebuild.
 g.boundingSphere=new T.Sphere(new T.Vector3(0,.8,0),2.1);
 return g;
}
export function updateNeutralFlagGeometry(g,time,direction,poleRadius,calm=false){
 const pos=g.attributes.position,arr=pos.array,sec=calm?0:(Number.isFinite(time)?time:0);
 const gust=.62+.16*Math.sin(sec*.63)+.10*Math.sin(sec*.27+1.2);
 const cols=FLAG_COLS,rows=FLAG_ROWS;
 for(let r=0;r<=rows;r++){
  const v=r/rows;let x=poleRadius,z=0;
  for(let c=0;c<=cols;c++){
   const u=c/cols;
   if(c){
    const m=(c-.5)/cols;
    const envelope=.25+.75*m;
    const angle=.28+envelope*gust*(.69*Math.sin(10*m-3.4*sec+v*1.24)+.28*Math.sin(19*m-6.1*sec-v*2.1))
      +.12*m*m*Math.sin(31*m-8.5*sec+v*4);
    x+=step*Math.cos(angle);z+=step*Math.sin(angle);
   }
   const n=3*(r*(cols+1)+c);
   arr[n]=direction*x;arr[n+1]=POLE_TOP-.035-v*FLAG_HEIGHT-u*u*(.075+.021*Math.sin(sec*1.7-u*4+v*1.4));arr[n+2]=z;
  }
 }
 pos.needsUpdate=true;g.computeVertexNormals();
}
const AXIS_X=new T.Vector3(1,0,0),AXIS_Y=new T.Vector3(0,0,1),AXIS_Z=new T.Vector3(0,-1,0);
const WRIST_Q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(AXIS_X,AXIS_Y,AXIS_Z));
export class NeutralVenueFlag {
 constructor(model,guestGroup,profile,textureOverride){
  this.model=model;this.guestGroup=guestGroup;this.profile=profile;this.group=new T.Group();this.group.name='Neutral leisure flag';this.group.visible=false;
  this.bones=humanoidBones(model);this.upper=this.bones.get(profile.side+'arm');this.lower=this.bones.get(profile.side+'forearm');this.hand=this.bones.get(profile.side+'hand');
  if(!this.upper||!this.lower||!this.hand||!this.hand.parent)throw Error('Neutral flag arm');
  this.upperRest=this.upper.quaternion.clone();this.lowerRest=this.lower.quaternion.clone();this.handRest=this.hand.quaternion.clone();
  this.direction=profile.side==='right'?-1:1;this.target=new T.Vector3();this.position=new T.Vector3();this.profileGrip=new T.Vector3(...profile.grip);
  this.worldQ=new T.Quaternion();this.parentQ=new T.Quaternion();this.scale=new T.Vector3();this.solved=false;this.dead=false;this.ready=false;
  model.updateWorldMatrix(true,false);model.getWorldScale(this.scale);const rootScale=guestGroup.getWorldScale(new T.Vector3());this.radius=profile.radius*this.scale.x/rootScale.x;
  this.rod=new T.Mesh(new T.CylinderGeometry(this.radius,this.radius,POLE_TOP-POLE_BOTTOM,12,1),new T.MeshStandardMaterial({color:0xaab0b5,metalness:.65,roughness:.39}));
  this.rod.position.y=(POLE_TOP+POLE_BOTTOM)*.5;this.rod.name='Flag pole';
  this.clothGeometry=createNeutralFlagGeometry();
  this.clothMaterial=new T.MeshStandardMaterial({color:0xffffff,side:T.DoubleSide,metalness:0,roughness:.94});
  this.cloth=new T.Mesh(this.clothGeometry,this.clothMaterial);this.cloth.name='Albanian fabric';this.cloth.receiveShadow=true;
  this.group.add(this.rod,this.cloth);guestGroup.add(this.group);
  if(textureOverride){this.useTexture(textureOverride);}
  else if(typeof Image!=='undefined'&&typeof document!=='undefined'){
   const image=new Image();
   image.onload=()=>{if(this.dead)return;const canvas=document.createElement('canvas');canvas.width=980;canvas.height=700;const ctx=canvas.getContext('2d');if(!ctx)return;ctx.drawImage(image,0,0,980,700);this.useTexture(new T.CanvasTexture(canvas));};
   image.src=FLAG_ART;
  }
 }
 useTexture(texture){
  if(this.dead){texture.dispose();return;}this.texture=texture;texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;this.clothMaterial.map=texture;this.clothMaterial.needsUpdate=true;this.ready=true;
 }
 update(time,calm=false){
  if(this.dead||!this.ready)return false;
  this.upper.quaternion.copy(this.upperRest);this.lower.quaternion.copy(this.lowerRest);this.hand.quaternion.copy(this.handRest);
  this.model.updateWorldMatrix(true,true);
  this.target.set(...this.profile.wrist);this.model.localToWorld(this.target);
  if(!solveHumanoidLimb(this.model,this.bones,this.profile.side,this.target,false)){this.group.visible=false;return false;}
  this.guestGroup.getWorldQuaternion(this.worldQ);this.worldQ.multiply(WRIST_Q);
  this.hand.parent.getWorldQuaternion(this.parentQ);this.hand.quaternion.copy(this.parentQ.invert().multiply(this.worldQ)).normalize();this.hand.updateWorldMatrix(true,true);
  // Pole center follows the hand's calibrated palm-local point; pole remains
  // upright in guest-local presentation space, independent of camera/weather.
  this.position.copy(this.profileGrip);this.hand.localToWorld(this.position);this.guestGroup.worldToLocal(this.position);
  this.group.position.copy(this.position);this.group.visible=true;this.solved=true;
  updateNeutralFlagGeometry(this.clothGeometry,time,this.direction,this.radius,calm);return true;
 }
 dispose(){
  if(this.dead)return;this.dead=true;
  this.upper.quaternion.copy(this.upperRest);this.lower.quaternion.copy(this.lowerRest);this.hand.quaternion.copy(this.handRest);
  this.group.removeFromParent();this.rod.geometry.dispose();this.rod.material.dispose();this.clothGeometry.dispose();this.clothMaterial.dispose();this.texture?.dispose();this.group.clear();
 }
}
export function createNeutralVenueFlag(model,guestGroup,assetUrl,textureOverride){
 const profile=VENUE_FLAG_PROFILES[assetUrl];return profile?new NeutralVenueFlag(model,guestGroup,profile,textureOverride):null;
}
