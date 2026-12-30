import * as T from 'three';
import {humanoidBones,solveHumanoidLimb} from '../humanoidRig.mjs';

export const FLAG_ART='/assets/tirana-streets/flags/al.svg';
export const BACA_BANNER_ART='/assets/tirana-streets/population/venue-guests/props/baca-banner.png';
export const FLAG_WIDTH=1.68, FLAG_HEIGHT=1.2, FLAG_COLS=24, FLAG_ROWS=16;
const POLE_BOTTOM=-1.05, POLE_TOP=1.44;
const DEFAULT_CLOTH=Object.freeze({width:FLAG_WIDTH,height:FLAG_HEIGHT,top:POLE_TOP});
// Exact per-model hand-local offsets measured against the bundled skin triangles.
// The existing 22-joint hands have no finger bones. This is a fitted relaxed carry
// pose, not an independently animated finger curl or a general grasp solver.
export const VENUE_FLAG_PROFILES=Object.freeze({
  '/assets/tirana-streets/population/venue-guests/agron.glb':Object.freeze({side:'right',grip:[.0655,.12775,0],radius:.0148,support:{side:'left',grip:[-.0667,.133,0]},twoHandWave:true,direction:1,cloth:{width:2.10,height:1.50,top:2.58},bottom:-.29}),
  '/assets/tirana-streets/population/venue-guests/arben.glb':Object.freeze({side:'right',grip:[.058,.175,0],radius:.012,support:{side:'left',grip:[-.0609,.180,0]},twoHandWave:true,holdDepth:.47,direction:1,cloth:{width:FLAG_WIDTH,height:FLAG_HEIGHT,top:2.20},bottom:-.29}),
  '/assets/tirana-streets/population/venue-guests/baca.glb':Object.freeze({side:'right',grip:[.04465,.179,0],radius:.0161,support:{side:'left',grip:[-.0425,.1751,0]},twoHandWave:true,holdDepth:.47,direction:1,art:BACA_BANNER_ART,cloth:{width:2.10,height:1.40,top:2.40},bottom:-.29}),
  '/assets/tirana-streets/population/venue-guests/ani.glb':Object.freeze({side:'right',grip:[.0685,.196,0],radius:.0111,placard:true,support:{side:'left',grip:[-.067,.193,0]},top:1.57,bottom:-1.12})
});

// Integrate an inextensible horizontal cloth strip for every row. The fixed
// hoist edge cannot wave away from the pole. Smoothly advected harmonics move
// across the cloth; a low-frequency gust and separate hem flutter avoid rigid
// translation. Each strip retains its length through folds. One indexed/double-sided
// cloth mesh, no physics bodies, no per-frame object allocations.
export function createNeutralFlagGeometry(spec=DEFAULT_CLOTH){
 const cols=FLAG_COLS,rows=FLAG_ROWS,verts=(cols+1)*(rows+1);
 const data=new Float32Array(verts*3),uv=new Float32Array(verts*2),index=new Uint16Array(cols*rows*6);
 for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){const n=r*(cols+1)+c;uv[2*n]=c/cols;uv[2*n+1]=1-r/rows;}
 let n=0;for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const a=r*(cols+1)+c,b=a+1,d=a+cols+1,e=d+1;index[n++]=a;index[n++]=d;index[n++]=b;index[n++]=b;index[n++]=d;index[n++]=e;}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(data,3).setUsage(T.DynamicDrawUsage));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(new T.BufferAttribute(index,1));
 updateNeutralFlagGeometry(g,0,1,.012,true,spec);
 // Safe radius throughout gust cycle; no per-frame box/sphere rebuild.
 g.boundingSphere=new T.Sphere(new T.Vector3(0,spec.top-spec.height*.5,0),Math.hypot(spec.width+.05,spec.height*.5+.035+spec.width*.4));
 return g;
}
export function updateNeutralFlagGeometry(g,time,direction,poleRadius,calm=false,spec=DEFAULT_CLOTH){
 const pos=g.attributes.position,a=pos.array,sec=calm?0:(Number.isFinite(time)?time:0);
 const cols=FLAG_COLS,rows=FLAG_ROWS,step=spec.width/cols,stride=(cols+1)*3;
 for(let r=0;r<=rows;r++){
  const i=r*stride;
  a[i]=direction*poleRadius;
  a[i+1]=spec.top-.035-spec.height*r/rows;
  a[i+2]=0;
 }
 // Wind reaches the fly later than the hoist. In a lull the cloth turns
 // into deep pleats instead of simply shrinking the banner artwork.
 for(let c=1;c<=cols;c++){
  const u=(c-.5)/cols,t=sec-u*.86;
  const slack=calm ? .08 : .5-.5*Math.cos(.416*t+.087*Math.sin(.68*t)+.042*Math.sin(.94*t));
  const wind=1-slack;
  const swing=calm ? 0 : poleSwing(t);
  const fold=17*u+.21*Math.sin(1.32*t);
  const billow=10*u-3.52*t;
  const ripple=25*u-6.74*t;
  const amplitude=(.21+.79*u)*wind;
  const bend=.08+.050*swing;
  const drop=.024+slack*(.15+.38*u);
  for(let r=0;r<=rows;r++){
   const v=r/rows,i=r*stride+c*3;
   const pleat=1.455*slack*Math.sin(1.75*Math.sin(fold+.19*v));
   const flutter=amplitude*(.51*Math.sin(billow+1.16*v)+.17*u*Math.sin(ripple-2*v));
   const azimuth=bend+pleat+flutter;
   // Spend the same strip length on vertical sag, depth and outward
   // extension. The first column stays attached even on a tilted pole.
   const pitch=drop+.065*amplitude*Math.sin(billow+.84*v);
   const horizontal=step*Math.cos(pitch);
   a[i]=a[i-3]+direction*horizontal*Math.cos(azimuth);
   a[i+1]=a[i-2]-step*Math.sin(pitch);
   a[i+2]=a[i-1]+horizontal*Math.sin(azimuth);
  }
 }
 pos.needsUpdate=true;g.computeVertexNormals();
}
const WORLD_UP=new T.Vector3(0,1,0),WORLD_FORWARD=new T.Vector3(0,0,1);
const AXIS_X=new T.Vector3(1,0,0),AXIS_Y=new T.Vector3(0,0,1),AXIS_Z=new T.Vector3(0,-1,0);
const WRIST_Q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(AXIS_X,AXIS_Y,AXIS_Z));
// Tall white placard: two separately centered vertical stacks, exactly the
// requested text, no background event, target selection or simulation behavior.
export const ANI_PLACARD=Object.freeze({width:.48,height:1.20,offsetX:.22,offsetY:.89,text:['DORËHIQU','RESIGN']});
export function aniPlacardCanvas(canvas){
 canvas.width=512;canvas.height=1280;
 const ctx=canvas.getContext('2d');if(!ctx)return null;
 ctx.fillStyle='#fffdf8';ctx.fillRect(0,0,512,1280);
 ctx.fillStyle='#151515';ctx.font='bold 112px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 ANI_PLACARD.text.forEach((word,i)=>{
  const glyphs=Array.from(word),pitch=1136/glyphs.length;
  glyphs.forEach((letter,j)=>ctx.fillText(letter,128+256*i,72+pitch*(j+.5),210));
 });
 return canvas;
}
function resetHand(state){
 state.upper.quaternion.copy(state.upperRest);state.lower.quaternion.copy(state.lowerRest);state.hand.quaternion.copy(state.handRest);
}
// Vary the pace and reach of each sweep. Both the grip and the cloth use
// the same phase, so the fabric can lag the pole as it changes direction.
export function poleSwing(t){
 return Math.sin(t*1.65+.45*Math.sin(t*.71))*(.86+.14*Math.cos(t*.53));
}
export class NeutralVenueFlag {
 constructor(model,guestGroup,profile,textureOverride){
  this.model=model;this.guestGroup=guestGroup;this.profile=profile;this.group=new T.Group();this.group.name='Neutral leisure flag';this.group.visible=false;
  this.bones=humanoidBones(model);this.upper=this.bones.get(profile.side+'arm');this.lower=this.bones.get(profile.side+'forearm');this.hand=this.bones.get(profile.side+'hand');
  if(!this.upper||!this.lower||!this.hand||!this.hand.parent)throw Error('Neutral flag arm');
  this.upperRest=this.upper.quaternion.clone();this.lowerRest=this.lower.quaternion.clone();this.handRest=this.hand.quaternion.clone();
  if(profile.support){
   const side=profile.support.side,upper=this.bones.get(side+'arm'),lower=this.bones.get(side+'forearm'),hand=this.bones.get(side+'hand');
   if(!upper||!lower||!hand||!hand.parent)throw Error('Missing support arm');
   this.support={side,upper,lower,hand,upperRest:upper.quaternion.clone(),lowerRest:lower.quaternion.clone(),handRest:hand.quaternion.clone(),grip:new T.Vector3(...profile.support.grip)};
   this.supportPosition=new T.Vector3();
  }
  this.clothSpec=profile.cloth??DEFAULT_CLOTH;this.poleBottom=profile.bottom??POLE_BOTTOM;this.poleTop=profile.top??this.clothSpec.top;
  this.direction=profile.direction??(profile.side==='right'?-1:1);this.target=new T.Vector3();this.position=new T.Vector3();this.profileGrip=new T.Vector3(...profile.grip);
  this.worldQ=new T.Quaternion();this.parentQ=new T.Quaternion();this.scale=new T.Vector3();
  this.carryQ=new T.Quaternion();this.poseQ=new T.Quaternion();this.yawQ=new T.Quaternion();this.wristScratch=new T.Vector3();this.offsetScratch=new T.Vector3();this.anchorScratch=new T.Vector3();this.shaftAxis=new T.Vector3();this.solved=false;this.dead=false;this.ready=false;
  model.updateWorldMatrix(true,false);model.getWorldScale(this.scale);const rootScale=guestGroup.getWorldScale(new T.Vector3());this.radius=profile.radius*this.scale.x/rootScale.x;
  this.rod=new T.Mesh(new T.CylinderGeometry(this.radius,this.radius,this.poleTop-this.poleBottom,12,1),new T.MeshStandardMaterial(profile.placard?{color:0xc4a47b,metalness:0,roughness:.87}:{color:0xaab0b5,metalness:.65,roughness:.39}));
  this.rod.position.y=(this.poleTop+this.poleBottom)*.5;this.rod.name=profile.placard?'Light wooden sign staff':'Flag pole';
  this.clothMaterial=new T.MeshStandardMaterial({color:0xffffff,side:profile.placard?T.FrontSide:T.DoubleSide,metalness:0,roughness:.94});
  if(profile.placard){
   const spec=ANI_PLACARD;
   this.clothGeometry=new T.PlaneGeometry(spec.width,spec.height);
   this.boardBack=new T.Mesh(new T.BoxGeometry(spec.width,spec.height,.012),new T.MeshStandardMaterial({color:0xfffdf8,roughness:.88}));
   this.boardBack.position.set(spec.offsetX,spec.offsetY,this.radius-.005);
   this.cloth=new T.Mesh(this.clothGeometry,this.clothMaterial);this.cloth.position.set(spec.offsetX,spec.offsetY,this.radius+.002);this.cloth.name='Tall neutral placard';
   this.group.add(this.boardBack);
  }else{
   this.clothGeometry=createNeutralFlagGeometry(this.clothSpec);
   this.cloth=new T.Mesh(this.clothGeometry,this.clothMaterial);this.cloth.name='Albanian fabric';this.cloth.receiveShadow=true;
  }
  this.group.add(this.rod,this.cloth);guestGroup.add(this.group);
  if(textureOverride){this.useTexture(textureOverride);}
  else if(profile.placard&&typeof document!=='undefined'){
   const canvas=aniPlacardCanvas(document.createElement('canvas'));if(canvas)this.useTexture(new T.CanvasTexture(canvas));
  }
  else if(typeof Image!=='undefined'&&typeof document!=='undefined'){
   const image=new Image();
   image.onload=()=>{if(this.dead)return;
    if(profile.art){const texture=new T.Texture(image);texture.needsUpdate=true;this.useTexture(texture);return;}
    const canvas=document.createElement('canvas');canvas.width=980;canvas.height=700;const ctx=canvas.getContext('2d');if(!ctx)return;ctx.drawImage(image,0,0,980,700);this.useTexture(new T.CanvasTexture(canvas));};
   image.src=profile.art??FLAG_ART;
  }
 }
 useTexture(texture){
  if(this.dead){texture.dispose();return;}this.texture=texture;texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;this.clothMaterial.map=texture;this.clothMaterial.needsUpdate=true;this.ready=true;
 }
 poseHand(state,wrist,yaw=0){
  this.target.copy(wrist);this.model.localToWorld(this.target);
  if(!solveHumanoidLimb(this.model,this.bones,state.side??this.profile.side,this.target,false))return false;
  this.guestGroup.getWorldQuaternion(this.worldQ);this.worldQ.multiply(this.carryQ).multiply(this.yawQ.setFromAxisAngle(WORLD_UP,yaw)).multiply(WRIST_Q);
  state.hand.parent.getWorldQuaternion(this.parentQ);state.hand.quaternion.copy(this.parentQ.invert().multiply(this.worldQ)).normalize();state.hand.updateWorldMatrix(true,true);
  // Reject clamped targets rather than making a prop detach from a hand.
  state.hand.getWorldPosition(this.position);
  return this.position.distanceTo(this.target)<.001;
 }
 wristForShaft(anchor,grip,yaw,below=0){
  this.poseQ.copy(this.carryQ).multiply(this.yawQ.setFromAxisAngle(WORLD_UP,yaw)).multiply(WRIST_Q);
  this.offsetScratch.copy(grip).applyQuaternion(this.poseQ);
  return this.wristScratch.set(0,-below,0).applyQuaternion(this.carryQ).add(anchor).sub(this.offsetScratch);
 }
 // Hand control back to the march pose while keeping the loaded prop for reuse.
 release(){
  resetHand(this);if(this.support)resetHand(this.support);
  this.group.visible=false;this.solved=false;
 }
 hideFailed(){this.release();return false;}
 update(time,calm=false){
  if(this.dead||!this.ready)return false;
  resetHand(this);if(this.support)resetHand(this.support);
  this.model.updateWorldMatrix(true,true);
  const t=calm?0:(Number.isFinite(time)?time:0);
  this.carryQ.identity();
  if(this.support){
   let primaryYaw,secondaryYaw,spacing;
   if(this.profile.placard){
    const lift=.5*(1-Math.cos(t*.52)),heldHigh=T.MathUtils.smoothstep(lift,.72,1);
    this.anchorScratch.set(.12+.008*heldHigh*Math.sin(t*2.1),1.33+.105*lift+.004*heldHigh*Math.sin(t*2.4),.49+.006*heldHigh*Math.sin(t*1.6));
    primaryYaw=.70;secondaryYaw=-.25;spacing=.18;
   }else{
    // The upper hand leads the swing. The lower hand follows the tilted
    // shaft through a shorter arc, keeping both wrists in reach mid-stride.
    const swing=poleSwing(t);
    const lift=.014*swing*swing+.010*Math.sin(t*1.3);
    this.anchorScratch.set(.135+.052*swing,1.365+lift,(this.profile.holdDepth??.39)+.006*Math.sin(t*1.1));
    this.carryQ.setFromAxisAngle(WORLD_FORWARD,-.085*swing);
    primaryYaw=.65;secondaryYaw=-.25;spacing=.18;
   }
   if(!this.poseHand(this,this.wristForShaft(this.anchorScratch,this.profileGrip,primaryYaw),primaryYaw))return this.hideFailed();
   if(!this.poseHand(this.support,this.wristForShaft(this.anchorScratch,this.support.grip,secondaryYaw,spacing),secondaryYaw))return this.hideFailed();
   this.position.copy(this.profileGrip);this.hand.localToWorld(this.position);this.guestGroup.worldToLocal(this.position);
   this.supportPosition.copy(this.support.grip);this.support.hand.localToWorld(this.supportPosition);this.guestGroup.worldToLocal(this.supportPosition);
   this.supportPosition.sub(this.position);this.shaftAxis.copy(WORLD_UP).applyQuaternion(this.carryQ);
   // The second palm must remain on the same shaft even when tilted.
   this.supportPosition.addScaledVector(this.shaftAxis,-this.supportPosition.dot(this.shaftAxis));
   if(this.supportPosition.length()>.001)return this.hideFailed();
  }else{
   this.wristScratch.set(...this.profile.wrist);
   if(this.profile.singleHandWave){
    this.wristScratch.x+=.025*Math.sin(t*.93);this.wristScratch.y+=.018*Math.sin(t*.70);
    this.carryQ.setFromAxisAngle(WORLD_FORWARD,.075*Math.sin(t*.98));
   }
   if(!this.poseHand(this,this.wristScratch))return this.hideFailed();
   this.position.copy(this.profileGrip);this.hand.localToWorld(this.position);this.guestGroup.worldToLocal(this.position);
  }
  this.group.position.copy(this.position);this.group.quaternion.copy(this.carryQ);this.group.visible=true;this.solved=true;
  if(!this.profile.placard)updateNeutralFlagGeometry(this.clothGeometry,time,this.direction,this.radius,calm,this.clothSpec);
  return true;
 }
 dispose(){
  if(this.dead)return;this.dead=true;this.release();
  this.group.removeFromParent();this.rod.geometry.dispose();this.rod.material.dispose();this.clothGeometry.dispose();this.clothMaterial.dispose();this.boardBack?.geometry.dispose();this.boardBack?.material.dispose();this.texture?.dispose();this.group.clear();
 }
}
export function createNeutralVenueFlag(model,guestGroup,assetUrl,textureOverride){
 const profile=VENUE_FLAG_PROFILES[assetUrl];return profile?new NeutralVenueFlag(model,guestGroup,profile,textureOverride):null;
}
