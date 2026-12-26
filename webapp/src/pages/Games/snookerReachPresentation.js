import * as THREE from 'three';
import { createCueReachEquipment } from './shared/cueReachEquipment.ts';
import { cueStrokeIsClear } from './shared/cueShotClearance.js';

// Visual equipment only. A geometric adult-reach proxy is used until the
// optional Snooker character has a verified rig/hand-contact integration.
// Dimensions below are design estimates in metres, not a rulebook tolerance.
const NORMAL_REACH_M = .85;
const REST_MAX_M = 2.65;
const EXTENSION_MAX_M = 1.48;
const SUPPORT_BACK_M = [.32, .36, .40];
const HEAD = {footY:-.046, cradleY:.018, socketY:-.010, maxX:.06715, maxY:.055, maxZ:.008};
const UP = new THREE.Vector3(0,1,0);
const isVector = p => p && [p.x,p.y,p.z].every(Number.isFinite);
const finite = n => Number.isFinite(n);
function segment(mesh,a,b,radius) {
 const d=b.clone().sub(a);
 mesh.position.copy(a).addScaledVector(d,.5);
 mesh.quaternion.setFromUnitVectors(UP,d.clone().normalize());
 mesh.scale.set(radius,d.length(),radius);
}
// Standard shortest distance between finite segments (degenerate supported).
function segmentDistanceSq(a,b,c,d) {
 const u=b.clone().sub(a), v=d.clone().sub(c), w=a.clone().sub(c);
 const aa=u.dot(u), bb=u.dot(v), cc=v.dot(v), dd=u.dot(w), ee=v.dot(w);
 const D=aa*cc-bb*bb, eps=1e-12;
 if(aa<eps && cc<eps)return a.distanceToSquared(c);
 if(aa<eps)return a.distanceToSquared(c.clone().addScaledVector(v,THREE.MathUtils.clamp(ee/cc,0,1)));
 if(cc<eps)return c.distanceToSquared(a.clone().addScaledVector(u,THREE.MathUtils.clamp(-dd/aa,0,1)));
 let sN,sD=D,tN,tD=D;
 if(D<eps){sN=0;sD=1;tN=ee;tD=cc}
 else {sN=bb*ee-cc*dd;tN=aa*ee-bb*dd;
   if(sN<0){sN=0;tN=ee;tD=cc}
   else if(sN>sD){sN=sD;tN=ee+bb;tD=cc}}
 if(tN<0){tN=0;if(-dd<0)sN=0;else if(-dd>aa)sN=sD;else{sN=-dd;sD=aa}}
 else if(tN>tD){tN=tD;if(-dd+bb<0)sN=0;else if(-dd+bb>aa)sN=sD;else{sN=-dd+bb;sD=aa}}
 const s=Math.abs(sN)<eps?0:sN/sD,t=Math.abs(tN)<eps?0:tN/tD;
 return w.addScaledVector(u,s).addScaledVector(v,-t).lengthSq();
}
function safeBox(box) {
 return box && isVector(box.min)&&isVector(box.max)&&['x','y','z'].every(k=>box.min[k]<=box.max[k]);
}
function clearStaticSegment(a,b,r,obstacles,clothY) {
 if(a.distanceToSquared(b)<1e-10) return false;
 // Broad phase only: a constant-radius segment cannot hit any expanded
 // box or sphere outside its own padded AABB. The existing exact shared
 // slab/capsule check still decides every remaining candidate.
 const x0=Math.min(a.x,b.x)-r,x1=Math.max(a.x,b.x)+r;
 const y0=Math.min(a.y,b.y)-r,y1=Math.max(a.y,b.y)+r;
 const z0=Math.min(a.z,b.z)-r,z1=Math.max(a.z,b.z)+r;
 const boxes=obstacles.boxes.filter(k=>k.max.x>=x0&&k.min.x<=x1&&k.max.y>=y0&&k.min.y<=y1&&k.max.z>=z0&&k.min.z<=z1);
 const balls=obstacles.balls.filter(k=>k.x+k.radius>=x0&&k.x-k.radius<=x1&&k.y+k.radius>=y0&&k.y-k.radius<=y1&&k.z+k.radius>=z0&&k.z-k.radius<=z1);
 return cueStrokeIsClear({tip:a,back:b}, {balls,boxes,clothY,tipRadius:r,buttRadius:r});
}
function minRearDistance(p,f,w,l) {
 const x=Math.abs(f.x)>1e-9?(f.x>0?p.x+w/2:w/2-p.x)/Math.abs(f.x):Infinity;
 const z=Math.abs(f.z)>1e-9?(f.z>0?p.z+l/2:l/2-p.z)/Math.abs(f.z):Infinity;
 return Math.min(x,z);
}
function headEnvelope(center,sx,sy,sz,forward,side) {
 const dx=Math.abs(side.x)*HEAD.maxX*sx+Math.abs(forward.x)*HEAD.maxZ*sz;
 const dz=Math.abs(side.z)*HEAD.maxX*sx+Math.abs(forward.z)*HEAD.maxZ*sz;
 return new THREE.Box3(new THREE.Vector3(center.x-dx,center.y+HEAD.footY*sy,center.z-dz),
  new THREE.Vector3(center.x+dx,center.y+HEAD.maxY*sy,center.z+dz));
}
function sphereClearBox(b,ball) {
 const p=new THREE.Vector3(ball.x,ball.y,ball.z);
 return b.distanceToPoint(p)>=ball.radius;
}
function realShaftRadius(distance,dimensions) {
 const {cueBodyLength,tipRadius,tipShaftRadius,joinRadius,buttShaftRadius,tipLead,frontLength,rearShaftLength}=dimensions;
 const t=Math.max(0,distance-tipLead);
 if(distance<tipLead)return Math.max(tipRadius,tipShaftRadius);
 if(t<frontLength)return THREE.MathUtils.lerp(tipShaftRadius,joinRadius,t/Math.max(frontLength,1e-9));
 if(t<frontLength+rearShaftLength)return THREE.MathUtils.lerp(joinRadius,buttShaftRadius,(t-frontLength)/Math.max(rearShaftLength,1e-9));
 return t<=cueBodyLength?buttShaftRadius:dimensions.buttCapRadius;
}
// A conservative swept cue envelope, including the actual tapered shaft, is
// used only to avoid the new rest touching the existing cue. Never fed back
// into solveCue / aiming / ball collisions / hit timing.
function restClearsCue(a,b,r,solution,axis,dimensions,extension) {
 const pull=Math.max(solution.idle??0,solution.pull??0),follow=Math.max(0,solution.follow??0);
 const length=solution.tip.distanceTo(solution.back),parts=14;
 for(let i=0;i<parts;i++){
  const lo=length*i/parts, hi=length*(i+1)/parts;
  const ar=solution.tip.clone().addScaledVector(axis,follow-lo);
  const br=solution.tip.clone().addScaledVector(axis,-pull-hi);
  const radius=Math.max(realShaftRadius(lo,dimensions),realShaftRadius(hi,dimensions));
  if(segmentDistanceSq(a,b,ar,br)<(r+radius)**2)return false;
 }
 if(extension>0){
  const ar=solution.back.clone().addScaledVector(axis,follow-dimensions.buttCapRadius*.45);
  const br=solution.back.clone().addScaledVector(axis,-pull-extension-dimensions.buttCapRadius*.45);
  if(segmentDistanceSq(a,b,ar,br)<(r+dimensions.buttCapRadius*1.35)**2)return false;
 }
 return true;
}

export function resolveSnookerReachPlacement({solution,cueBall,tableW,tableL,clothY,unitsPerMetre,dimensions,boxes,balls,preferLeftGrip=false}) {
 const u=unitsPerMetre;
 if(solution?.blocked||!isVector(solution?.tip)||!isVector(solution?.back)||!isVector(cueBall)||
   ![tableW,tableL,u,clothY].every(finite)||[tableW,tableL,u].some(x=>x<=0)||
   !dimensions||!Object.values(dimensions).every(x=>finite(x)&&x>0)||
   ![solution.pull,solution.idle,solution.follow].every(x=>finite(x)&&x>=0)||
   !Array.isArray(boxes)||!boxes.length||boxes.some(b=>!safeBox(b))||
   !Array.isArray(balls)||balls.some(b=>!isVector(b)||!finite(b.radius)||b.radius<=0))return null;
 if(Math.abs(cueBall.x)>tableW/2||Math.abs(cueBall.z)>tableL/2)return null;
 const axis=solution.tip.clone().sub(solution.back).normalize();
 if(!isVector(axis)||axis.lengthSq()<.99)return null;
 const flat=axis.clone().setY(0), horizontal=flat.length();
 if(horizontal<.85||axis.y>.001)return null;
 const forward=flat.normalize(),side=new THREE.Vector3(forward.z,0,-forward.x);
 const rearDistance=minRearDistance(cueBall,forward,tableW,tableL);
 if(!finite(rearDistance)||rearDistance<=NORMAL_REACH_M*u)return null;
 // Bring the existing cue butt toward the reachable edge; do not stretch
 // the shaft, change the cue tip or extend physics. A truly longer cue is
 // a separate item; suppress beyond this bounded telescopic model.
 const baseReach=(solution.tip.distanceTo(solution.back)+dimensions.buttCapRadius*.45)*horizontal;
 const cueBallBack=(cueBall.clone().sub(solution.tip).dot(forward));
 const wantedRear=rearDistance-Math.max(.22*u,Math.max(solution.pull,solution.idle)*horizontal+.065*u);
 const needed=(wantedRear-cueBallBack-baseReach)/horizontal;
 const extension=needed>.045*u?Math.max(.14*u,needed):0;
 if(extension>EXTENSION_MAX_M*u)return null;

 const obstacles={boxes,balls};
 if(extension>0){
  const near=solution.back.clone().addScaledVector(axis,solution.follow-dimensions.buttCapRadius*.45);
  const far=solution.back.clone().addScaledVector(axis,-Math.max(solution.pull,solution.idle)-extension-dimensions.buttCapRadius*.45-.015*u);
  if(!clearStaticSegment(near,far,dimensions.buttCapRadius*1.35,obstacles,clothY))return null;
 }
 const ballRearDistance=cueBall.clone().sub(solution.tip).dot(forward);
 const railTop=boxes.reduce((m,b)=>Math.max(m,b.max.y),clothY);
 const footH=.004*u, sx=.74*u, sz=.74*u;
 for(const backM of SUPPORT_BACK_M) {
  // From immutable contact pose: independent of the sliding rendered cue.
  const t=(backM*u-ballRearDistance)/horizontal;
  if(t<Math.max(solution.pull,solution.idle)+dimensions.tipLead+.015*u||
     t+solution.follow>=solution.tip.distanceTo(solution.back)-.04*u)continue;
  const support=solution.tip.clone().addScaledVector(axis,-t);
  const shaftRadius=realShaftRadius(t+solution.follow,dimensions);
  // Authored cross-head notch: leave 1.5mm under a tapered shaft at its
  // largest radius during the entire stroke. X/Z proportions stay stable.
  const sy=(support.y-clothY-footH-shaftRadius-.0015*u)/(HEAD.cradleY-HEAD.footY);
  if(sy<.13*u||sy>1.25*u)continue;
  const headCenter=support.clone();headCenter.y=clothY+footH-HEAD.footY*sy;
  const headBox=headEnvelope(headCenter,sx,sy,sz,forward,side);
  const footOverhang=.013*sx;
  headBox.min.x-=footOverhang;headBox.max.x+=footOverhang;
  headBox.min.z-=footOverhang;headBox.max.z+=footOverhang;
  headBox.min.y=clothY;
  // Keep both feet over unambiguous cloth, away from cushions and mouths.
  const edge=.10*u;
  if(headBox.min.x<-tableW/2+edge||headBox.max.x>tableW/2-edge||
     headBox.min.z<-tableL/2+edge||headBox.max.z>tableL/2-edge||
     balls.some(b=>!sphereClearBox(headBox,b))||
     boxes.some(b=>b.max.x>=headBox.min.x&&b.min.x<=headBox.max.x&&b.max.y>=headBox.min.y&&b.min.y<=headBox.max.y&&b.max.z>=headBox.min.z&&b.min.z<=headBox.max.z))continue;
  const socket=headCenter.clone().addScaledVector(UP,HEAD.socketY*sy);
  // Positive side is the bridge hand of the two right-handed rigs.
  // Search that side first. Every candidate must still clear the cue,
  // rails and balls. Keep the original order for tables without players.
  const offsets = preferLeftGrip
   ? [.18,.27,.40,.48,-.18,-.27,-.40,-.48]
   : [-.18,.18,-.27,.27,-.40,.40,-.48,.48];
  for(const lateral of offsets) {
   const handle=cueBall.clone().addScaledVector(forward,-rearDistance-.18*u).addScaledVector(side,lateral*u);
   handle.y=Math.max(clothY+.125*u,railTop+.04*u);
   const length=handle.distanceTo(socket);
   if(length>REST_MAX_M*u||length<.35*u)continue;
   const poleR=.0065*u, socketR=.0065*u;
   // Brass collar intentionally touches the head socket; taper the wooden
   // shaft near the cross head. Check the shaft and collar separately.
   const restAxis=socket.clone().sub(handle).normalize();
   const collarBack=socket.clone().addScaledVector(restAxis,-.035*u);
   const transition=handle.clone().lerp(collarBack,.82);
   if(!clearStaticSegment(handle,transition,poleR,obstacles,clothY)||
      !clearStaticSegment(transition,collarBack,poleR,obstacles,clothY)||
      !clearStaticSegment(collarBack,socket,socketR,obstacles,clothY)||
      !restClearsCue(handle,transition,poleR,solution,axis,dimensions,extension)||
      !restClearsCue(transition,collarBack,poleR,solution,axis,dimensions,extension)||
      !restClearsCue(collarBack,socket,socketR,solution,axis,dimensions,extension))continue;
   return {extension,axis,forward,side,headCenter,headBox,headScale:new THREE.Vector3(sx,sy,sz),support,footH,shaftRadius,handle,socket,collarBack,poleR,socketR,restGrip:handle.clone().addScaledVector(restAxis,.18*u),restDirection:restAxis,rearDistance};
  }
 }
 return null;
}

// Exact-value memo accepts fresh equivalent solve objects without repeating
// 198 rail-box scans, candidate placements or allocating a new scene asset.
function reachKey(solution,cueBall,tableW,tableL,clothY,balls) {
 let key=[solution.tip.x,solution.tip.y,solution.tip.z,solution.back.x,solution.back.y,solution.back.z,
  solution.pull,solution.idle,solution.follow,cueBall.x,cueBall.y,cueBall.z,tableW,tableL,clothY,balls.length].join('|');
 for(const b of balls)key+='|'+b.x+'|'+b.y+'|'+b.z+'|'+b.radius;
 return key;
}
function hitsSightBox(eye,target,box) {
 if(box.containsPoint(eye))return true;
 if(eye.distanceToSquared(target)<1e-10)return false;
 const direction=target.clone().sub(eye),dist=direction.length();
 const p=new THREE.Ray(eye,direction.multiplyScalar(1/dist)).intersectBox(box,new THREE.Vector3());
 return !!p&&eye.distanceToSquared(p)<dist*dist;
}
export function createSnookerReachPresentation({table,cueStick,cueTipLocal,cueButtLocal,dimensions,unitScale}) {
 let equipment=null,lastKey=null,lastBoxes=null,plan=null,lastStrokeSolution=null;
 let restRemoved=false,extensionRemoved=false;
 const hide=()=>{if(equipment)equipment.group.visible=false};
 const hideAndReset=()=>{hide();lastKey=null;lastBoxes=null;plan=null;lastStrokeSolution=null;restRemoved=false;extensionRemoved=false};
 const pose = ({solution,cueBall,tableW,tableL,clothY,boxes,balls,eye,aimTarget,eyeTarget,
  followingThrough=false,preferLeftGrip=false}) => {
  if(!solution||!cueStick.visible||!isVector(solution.tip)||!isVector(solution.back)||
     !isVector(cueBall)||!Array.isArray(balls)){
   hideAndReset();return null
  }
  if(followingThrough){
   // Never re-place a rest against a moving ball layout. Keep the exact
   // pre-impact rest and rear extension until the original animation ends.
   if(lastStrokeSolution!==solution||!plan){hide();return null}
  } else {
   const key=reachKey(solution,cueBall,tableW,tableL,clothY,balls)+(preferLeftGrip?'|left':'');
   if(key!==lastKey||lastBoxes!==boxes){
    plan=resolveSnookerReachPlacement({solution,cueBall,tableW,tableL,clothY,unitsPerMetre:unitScale,dimensions,boxes,balls,preferLeftGrip});
    lastKey=key;lastBoxes=boxes;
   }
   lastStrokeSolution=solution;
   restRemoved=false;extensionRemoved=false;
  }
  if(!plan){hide();return null}
  const u=unitScale;
  const cueBack=cueButtLocal.clone().applyQuaternion(cueStick.quaternion).add(cueStick.position);
  const liveTip=cueTipLocal.clone().applyQuaternion(cueStick.quaternion).add(cueStick.position);
  const near=cueBack.clone().addScaledVector(plan.axis,-dimensions.buttCapRadius*.45);
  const far=near.clone().addScaledVector(plan.axis,-plan.extension);
  const farEnd=far.clone().addScaledVector(plan.axis,-.015*u);
  let restVisible=!restRemoved,extensionVisible=plan.extension>0&&!extensionRemoved;
  if(followingThrough){
   // Remove only an at-risk prop early, with a small visual safety margin.
   // Moving balls remain controlled by the exact original solver.
   const safety=.018*u,headBox=plan.headBox.clone().expandByScalar(safety);
   const extRadius=dimensions.buttCapRadius*1.35+safety;
   for(const b of balls){
    if(!isVector(b)||!finite(b.radius)){restVisible=extensionVisible=false;break}
    const point=new THREE.Vector3(b.x,b.y,b.z);
    if(headBox.distanceToPoint(point)<b.radius||
      segmentDistanceSq(point,point,plan.handle,plan.socket)<(b.radius+plan.socketR+safety)**2)restVisible=false;
    if(extensionVisible&&segmentDistanceSq(point,point,near,farEnd)<(b.radius+extRadius)**2)extensionVisible=false;
   }
   // Once removed to avoid a moving ball, do not pop back during the stroke.
   restRemoved=!restVisible;
   extensionRemoved=!extensionVisible&&plan.extension>0;
  }
  // Check the actual ball, moving leather tip and visible aiming endpoint.
  // No change to the original camera, line geometry or control targets.
  if(isVector(eye)){
   const headBox=plan.headBox.clone().expandByScalar(.012*u);
   const poleR=plan.poleR+.012*u,extR=dimensions.buttCapRadius*1.35+.012*u;
   const targets=[isVector(eyeTarget)?eyeTarget:cueBall,liveTip];
   if(isVector(aimTarget))targets.push(aimTarget);
   for(const target of targets){
    if(restVisible&&(hitsSightBox(eye,target,headBox)||segmentDistanceSq(eye,target,plan.handle,plan.socket)<poleR**2))restVisible=false;
    if(extensionVisible&&segmentDistanceSq(eye,target,near,farEnd)<extR**2)extensionVisible=false;
   }
  }
  if(!restVisible&&!extensionVisible){hide();return null}
  if(!equipment){equipment=createCueReachEquipment();table.add(equipment.group)}
  equipment.group.visible=true;
  equipment.rest.visible=restVisible;
  equipment.extension.visible=extensionVisible;
  if(extensionVisible){
   // The only overlap is the mechanical collar enclosing the existing
   // cue's rear cap. The visible leather tip and shaft are never modified.
   const sleeveEnd=far.clone().lerp(near,.62);
   const r=dimensions.buttCapRadius;
   const a=(mesh,center,len,radius)=>segment(mesh,center.clone().addScaledVector(plan.axis,-len/2),center.clone().addScaledVector(plan.axis,len/2),radius);
   segment(equipment.extensionShaft,far,sleeveEnd,r*1.18);
   segment(equipment.extensionInner,sleeveEnd.clone().addScaledVector(plan.axis,-.02*u),near,r*.90);
   a(equipment.extensionLock,sleeveEnd,.026*u,r*1.30);
   a(equipment.extensionFrontCollar,near,.014*u,r*1.20);
   a(equipment.extensionRearCollar,far,.010*u,r*1.20);
   a(equipment.extensionCap,far.clone().addScaledVector(plan.axis,-.008*u),.010*u,r*1.16);
  }
  if(restVisible){
   equipment.restHead.position.copy(plan.headCenter);
   equipment.restHead.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(plan.side,UP,plan.forward));
   equipment.restHead.scale.copy(plan.headScale);
   equipment.restFeet.forEach((f,i)=>{
    f.position.copy(plan.headCenter).addScaledVector(plan.side,(i===0?-1:1)*.052*plan.headScale.x);
    f.position.y=clothY+plan.footH/2;f.quaternion.identity();
    f.scale.set(.012*plan.headScale.x,plan.footH,.011*plan.headScale.z);
   });
   segment(equipment.restPole,plan.handle,plan.socket,plan.poleR);
   segment(equipment.restSocket,plan.collarBack,plan.socket,plan.socketR);
  }
  return {restGrip:restVisible?plan.restGrip.clone():null,restDirection:restVisible?plan.restDirection.clone():null,
    extensionRear:extensionVisible?far:null};
 };
 return {pose,hide:hideAndReset,dispose(){
  hideAndReset();if(!equipment)return;
  const mats=new Set(),geos=new Set(),textures=new Set();
  equipment.group.traverse(o=>{if(o.geometry)geos.add(o.geometry);if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])mats.add(m)});
  for(const m of mats){for(const value of Object.values(m))if(value?.isTexture)textures.add(value);m.dispose()}
  geos.forEach(g=>g.dispose());textures.forEach(t=>t.dispose());equipment.group.removeFromParent();equipment=null;
 }};
}
