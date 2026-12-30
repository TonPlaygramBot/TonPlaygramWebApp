import {scanEars} from './earFit'
import {Matrix3,Vector3,MathUtils} from 'three'
import {makeSurface,oval,type Point,type Surface} from './portrait'
import topology from './topology'
import {mapHead} from './headVolume'
import {scanOutline,outline,type Outline} from './outline'
import type {BodyMatch} from './photoBody'
import type {RearObliqueInput} from './rearOblique'
import {neutralPose} from './neutralPose'
import {blendViews,fitRear} from './blendViews'
import {profileRotation,type PhotoRotations} from './inspectionCamera'
export type Photo={image:HTMLCanvasElement,points:Point[],index:number}
export type ScanSummary={
 angles:number[],pixels:number[],blend:{left:number,right:number},depthChange:number,rear?:boolean,rotations?:PhotoRotations
 rearProfiles?:{registered:number;scalpSupports:number;neckContributors:number},
 profiles?:{angles:number[],indices:number[],blend:{left:number,right:number},earUpdated:string[]},
 indices?:number[],neckViews?:Record<'front'|'left'|'right'|'rear',boolean>
}
export type MultiSurface=Surface & {scan?:ScanSummary,bodyMatch?:BodyMatch}
const {clamp,radToDeg,smoothstep,lerp}=MathUtils
const template=topology.base.map(([x,y,z])=>new Vector3(x*10,(y-2.66)*10,(z+2.43)*10))
const neighbors=Array.from({length:468},()=>new Set<number>())
for(let t=0;t<topology.faces.length;t+=3){
 for(let j=0;j<3;j++){
  const a=topology.faces[t+j],b=topology.faces[t+(j+1)%3]
  neighbors[a].add(b);neighbors[b].add(a)
 }
}
// More weight for stable anchors. Mouth and silhouette move with expression and yaw.
const anchors=new Set([33,133,263,362,6,168,195,197,5,4,1,64,294,98,327,151,9,10,234,454,127,356,152,172,397,116,345,50,280,205,425,70,300,61,291])
const rim=new Set(oval)
const sub=(p:Vector3,q:Vector3)=>p.clone().sub(q)
const obs=(photo:Photo)=>photo.points.slice(0,468).map(k=>new Vector3(k.x*photo.image.width,-k.y*photo.image.height,0))
type Pose={u:Vector3,v:Vector3,w:Vector3,s:number,origin:Vector3,center:Vector3,yaw:number,roll:number,pitch:number,error:number}
function project(pose:Pose,pt:Vector3){
 const q=sub(pt,pose.center)
 return new Vector3(q.dot(pose.u),q.dot(pose.v),0).multiplyScalar(pose.s).add(pose.origin)
}
// Robust weak-perspective pose from 2D observations. The fitted cameras are
// independent of phone resolution, crop, distance and small amounts of roll.
export function fitCamera(shape:Vector3[],obs:Vector3[]){
 const base:number[]=shape.map((v,i)=>anchors.has(i)?3.6:rim.has(i)?.32:v.y< -48&&Math.abs(v.x)<34?.46:1)
 const weights=base.slice(),quality=base.slice(),errors=new Float64Array(468)
 const inlierMM=4.2,rounds=5
 let pose!:Pose
 for(let round=0;round<rounds;round++){
  const center=new Vector3(),origin=new Vector3()
  let sum=0
  for(let i=0;i<468;i++){
   const g=weights[i];sum+=g;center.addScaledVector(shape[i],g);origin.addScaledVector(obs[i],g)
  }
  center.divideScalar(sum);origin.divideScalar(sum)
  let xx=0,yy=0,zz=0,xy=0,xz=0,yz=0
  const u=new Vector3(),v=new Vector3()
  for(let i=0;i<468;i++){
   const q=sub(shape[i],center),m=sub(obs[i],origin),g=weights[i]
   xx+=q.x*q.x*g;yy+=q.y*q.y*g;zz+=q.z*q.z*g
   xy+=q.x*q.y*g;xz+=q.x*q.z*g;yz+=q.y*q.z*g
   u.addScaledVector(q,g*m.x);v.addScaledVector(q,g*m.y)
  }
  const inv=new Matrix3().set(xx,xy,xz,xy,yy,yz,xz,yz,zz).invert()
  u.applyMatrix3(inv);v.applyMatrix3(inv)
  const w=u.clone().cross(v).normalize()
  u.normalize();v.normalize()
  u.add(v.clone().cross(w)).normalize();v.crossVectors(w,u).normalize()
  let ab=0,aa=0
  for(let i=0;i<468;i++){
   const p=sub(shape[i],center),r=sub(obs[i],origin),x=p.dot(u),y=p.dot(v)
   ab+=weights[i]*(r.x*x+r.y*y);aa+=weights[i]*(x*x+y*y)
  }
  const s=ab/aa
  if(!(s>.05)||w.z<=.12)throw Error('Turn slightly toward the camera so both eyes are visible.')
  const yaw=radToDeg(Math.atan2(-w.x,w.z))
  // Yaw, then pitch, then roll (ZXY). Projected X also tilts with
  // yaw × pitch. Projected Y contains only roll scaled by cos(pitch).
  const roll=radToDeg(Math.atan2(-u.y,v.y))
  const pitch=radToDeg(Math.asin(clamp(w.y,-1,1)))
  pose={u,v,w,s,origin,center,yaw,roll,pitch,error:0}
  let err=0,total=0,inliers=0
  for(let i=0;i<468;i++){
   const e=project(pose,shape[i]).distanceTo(obs[i])/s
   errors[i]=e
   if(e<=inlierMM)inliers++
   err+=quality[i]*e*e
   total+=quality[i]
  }
  pose.error=Math.sqrt(err/total)
  if(round===rounds-1)break
  // Once most landmarks agree, a few misplaced anchors must not
  // rotate the entire profile. Fade only the last two solves, using
  // a conservative 12–18 mm band to retain facial relief. Score
  // the full photo with the original robust weights for rejection.
  const support=round<2?0:smoothstep(inliers/468,.75,.90)
  for(let i=0;i<468;i++){
   quality[i]=base[i]*Math.min(1,inlierMM/Math.max(errors[i],.001))
   weights[i]=quality[i]*(1-.9*support*smoothstep(errors[i],12,18))
  }
 }
 return pose
}
export function measure(input:Photo){
 const {image,points,index}=input,n=index+1
 if(points.length<468||points.slice(0,468).some(p=>![p.x,p.y,p.z].every(Number.isFinite)))throw Error('View '+n+' needs a clearer portrait.')
 const observations=obs(input)
 const size=observations[10].distanceTo(observations[152])
 if(size<168)throw Error('Move closer for view '+n+' so facial details are clear.')
 if([10,152,1,33,263,61,291,9].some(i=>points[i].x<.008||points[i].x>.992||points[i].y<.008||points[i].y>.992))
  throw Error('View '+n+' cuts off part of your face. Include your forehead, eyes and chin.')
 const camera=fitCamera(template,observations)
 const {yaw,pitch,roll}=camera
 if(Math.abs(roll)>22||Math.abs(pitch)>28)throw Error('For view '+n+', keep your head upright and the camera at eye level.')
 if(Math.abs(yaw)>64)throw Error('Turn slightly toward the camera in view '+n+' so both eyes are visible.')
 if(camera.error>13)throw Error('View '+n+' is unclear. Try again in even lighting.')
 return {...input,observations,yaw,camera,pixels:Math.round(size)}
}
export type Measured=ReturnType<typeof measure>
export type Calibrated=Measured & {direction:'front'|'left'|'right';extra?:boolean}
export function classify(pictures:Photo[]){
 if(pictures.length!==3)throw Error('Use one front portrait, or a front portrait with both side views.')
 const sorted=pictures.map(measure).sort((a,b)=>a.yaw-b.yaw)
 const [left,front,right]=sorted
 const frontal=sorted.filter(q=>Math.abs(q.yaw)<=12)
 if(!frontal.length)throw Error('Include one view looking straight at the camera.')
 if(left.yaw> -19||right.yaw<19){
  if(left.yaw> -19&&right.yaw<19)throw Error('The angles are too similar. Turn 30–45° in opposite directions for the two side views.')
  const direction=left.yaw> -19?'left':'right'
  const pair=sorted.filter(v=>v!==frontal[0]&&(left.yaw> -19?v!==right:v!==left))
  throw Error('Replace view '+(pair[0].index+1)+' with a 30–45° turn toward the '+direction+' side of the image.')
 }
 if(Math.abs(front.yaw)>12)throw Error('Look straight at the camera for the front view.')
 return {left,front,right}
}
function normals(shape:Vector3[]){
 const output=shape.map(()=>new Vector3())
 for(let i=0;i<topology.faces.length;i+=3){
  const a=topology.faces[i],b=topology.faces[i+1],c=topology.faces[i+2]
  const n=sub(shape[b],shape[a]).cross(sub(shape[c],shape[a]))
  for(const k of [a,b,c])output[k].add(n)
 }
 return output.map(n=>n.normalize())
}
function median(values:number[]){
 values.sort((a,b)=>a-b)
 const mid=values.length>>1
 return (values[mid]+values[(values.length-1)>>1])/2
}

// Work in neutral head space (mm). Use the canonical human face as a guide
// for *differences* between landmarks, not as a target for every face. The
// median displacement of the one-ring preserves the natural nose, brow and
// jaw ridges even when a point on one of those ridges has to be rebuilt.
export function guidePortrait(points:Vector3[]){
 // makeSurface takes the depth origin and slope from 234 and 454. A
 // mistracked ear-side landmark then skews the *entire* nose-to-jaw plane.
 // Check each side against the lateral band, wider than a single ring so
 // that two adjacent missing rim points cannot dominate the estimate.
 // Compare the central depth to both lateral bands first, so common
 // drift cannot masquerade as a flat or exaggerated detector Z scale.
 const bands=[-1,1].map(sign=>template.flatMap((p,i)=>sign*p.x>55&&p.z<26?[i]:[]))
 const central=template.flatMap((p,i)=>p.z>60&&Math.abs(p.x)<32?[i]:[])
 const relief=(shape:Vector3[])=>{
  const depth=(ids:number[])=>median(ids.map(i=>shape[i].z))
  return depth(central)-(depth(bands[0])+depth(bands[1]))*.5
 }
 const restore=smoothstep(Math.abs(relief(points)/relief(template)-1),.20,.52)
 if(restore)points.forEach((p,i)=>{p.z=lerp(p.z,template[i].z,restore)})
 const drift=bands.map(ids=>{
  const d=median(ids.map(i=>points[i].z-template[i].z))
  return d*smoothstep(Math.abs(d),4,9)
 })
 if(drift[0]||drift[1]){
  const span=template[454].x-template[234].x
  points.forEach((p,i)=>{
   if(i!==234&&i!==454)p.z-=lerp(drift[0],drift[1],(template[i].x-template[234].x)/span)
  })
 }
 correctSpikes(points,1)
 repairFolds(points,template)
}

function correctSpikes(points:Vector3[],tolerance:number){
 const offsets=points.map((p,i)=>sub(p,template[i]))
 for(let i=0;i<points.length;i++){
  const ring=Array.from(neighbors[i])
  // A contour only has a half-ring. Include its neighbours' neighbours
  // for the displacement vote, but retain the local sampling distance.
  const support=rim.has(i)?Array.from(new Set(ring.flatMap(j=>[j,...neighbors[j]]))).filter(j=>j!==i):ring
  const typical=(axis:'x'|'y'|'z')=>median(support.map(j=>offsets[j][axis]))
  const local=new Vector3(typical('x'),typical('y'),typical('z'))
  const spacing=median(ring.map(j=>template[i].distanceTo(template[j])))
  const limit=tolerance*Math.max(2.5,.38*spacing)
  const weight=smoothstep(offsets[i].distanceTo(local),limit,limit*2)
  if(weight)points[i].lerp(local.add(template[i]),weight)
 }
}

// Fix gross outliers before makeSurface expands the temple UVs or uses
// the cheek anchors to set depth. Map the same correction back into the
// original photo, inverting neutralPose. Never resample valid landmarks.
export function guideMeasurements(front:Measured,aligned:Vector3[]){
 const {camera,image}=front
 const mm=aligned.map(p=>p.clone().divideScalar(camera.s))
 correctSpikes(mm,1.6)
 return mm.map((p,i)=>{
  const shift=p.multiplyScalar(camera.s).sub(aligned[i]),q=front.points[i]
  if(shift.lengthSq()<1e-8)return q
  aligned[i].add(shift)
  return {x:q.x+shift.dot(camera.u)/image.width,y:q.y-shift.dot(camera.v)/image.height,z:q.z-shift.dot(camera.w)/image.width}
 })
}

// Subdivision cannot fix an inverted parent. Compare signed area in each
// triangle's own tangent plane, including the nearly edge-on profile. Relax
// only offending triangles towards a common local offset. For a side-view
// proposal the reference is the accepted front, so XY never changes.
function repairFolds(points:Vector3[],reference:Vector3[]){
 const {faces}=topology
 const n=new Vector3(),edge=new Vector3(),base=new Vector3(),shift=new Vector3()
 for(let pass=0;pass<=8+points.length;pass++){
  let changed=false
  for(let t=0;t<faces.length;t+=3){
   const a=faces[t],b=faces[t+1],c=faces[t+2]
   base.subVectors(template[b],template[a]).cross(edge.subVectors(template[c],template[a]))
   n.subVectors(points[b],points[a]).cross(edge.subVectors(points[c],points[a]))
   if(n.dot(base)>=.08*base.lengthSq())continue
   if(pass>=8&&points[a].equals(reference[a])&&points[b].equals(reference[b])&&points[c].equals(reference[c]))continue
   shift.set(0,0,0)
   // After eight passes reset the remaining invalid triangles to the
   // validated reference. Each such reset restores at least one vertex.
   if(pass<8){
    for(const i of [a,b,c])shift.add(edge.subVectors(points[i],reference[i]))
    shift.divideScalar(3)
   }
   for(const i of [a,b,c])points[i].copy(reference[i]).add(shift)
   changed=true
  }
  if(!changed)return
 }
}

// Estimate depth by triangulating the corresponding visible vertices in the
// two registered side views. The frontal UVs and silhouette are kept stable.
export function refineDepth(shape:Vector3[],sides:Measured[],registration?:Map<Measured,Pose>){
 const normal=normals(shape)
 let cams=sides.slice(0,2).map(v=>fitCamera(shape,v.observations))
 for(let j=0;j<2;j++){
  if(cams[j].error>11||Math.abs(cams[j].yaw)<14||cams[j].yaw*sides[j].yaw<=0)
   throw Error('View '+(sides[j].index+1)+' does not align with the front. Keep the same expression and turn about 35°.')
 }
 // Stronger additional views contribute to actual depth only if the independent
 // pose solution agrees with the supplied direction and passes a stricter gate.
 const base=sides.slice(0,2)
 for(const view of sides.slice(2,4)){
  try{const camera=fitCamera(shape,view.observations)
   if(camera.error<=8&&camera.yaw*view.yaw>0&&Math.abs(camera.yaw)>=40){base.push(view);cams.push(camera)}
  }catch{}
 }
 sides=base
 // The first pose can absorb part of a broad cheek or jaw displacement.
 // Refit once after triangulation. Both passes solve from the same front
 // shape so their priors and depth bounds never accumulate.
 let delta=shape.map(()=>0)
 for(let pass=0;pass<2;pass++){
  const next=depthOffsets(shape,sides,cams,normal,pass)
  const trial=shape.map((p,i)=>p.clone().setZ(p.z+next[i]))
  repairFolds(trial,shape)
  for(let i=0;i<trial.length;i++)next[i]=trial[i].z-shape[i].z
  let fitted:Pose[]
  try{fitted=sides.map(v=>fitCamera(trial,v.observations))}
  catch{break} // Keep the last valid shape when the pose becomes unstable.
  if(fitted.some((v,j)=>v.error>cams[j].error+(j>=2?.35:0)||v.yaw*cams[j].yaw<=0||Math.abs(v.yaw)<14))break
  delta=next
  cams=fitted
  // Register the outline, ears and neck with the coarse fit. Local relief
  // at the face rim must not move those independently observed silhouettes.
  if(!pass&&registration)sides.forEach((v,j)=>registration.set(v,fitted[j]))
 }
 for(let i=0;i<shape.length;i++)shape[i].z+=delta[i]
 return Math.sqrt(delta.reduce((a,b)=>a+b*b,0)/delta.length)
}

function depthOffsets(start:Vector3[],sides:Measured[],cams:Pose[],normal:Vector3[],pass:number){
 const evidence=start.map((p,i)=>{
  let top=0,bottom=0,profile=0,firstDepth=0,chin=0,paired=0,visible=0
  const baseDepth=[NaN,NaN],baseSupport=[0,0]
  for(let j=0;j<cams.length;j++){
   const cam=cams[j],incidence=normal[i].dot(cam.w)
   if(incidence<=.02){if(j<2)chin=paired=0;continue}
   const res=sub(sides[j].observations[i],project(cam,p)).divideScalar(cam.s)
   const a=cam.u.z,b=cam.v.z
   // A change in depth can only move this point parallel to (a,b).
   // Disagreement across that axis indicates landmark drift or expression.
   const across=Math.abs(b*res.x-a*res.y)/Math.hypot(a,b)
   let support=clamp((incidence-.02)/.58,0,1)*(1-smoothstep(across,2,8))
    *(1-smoothstep(res.length(),9,18))
   if(j<2&&support>.18)visible++
   // Under the mouth both views can see the chin. Require agreement
   // on depth and a small error perpendicular to the projected depth.
   const along=a*res.x+b*res.y,power=a*a+b*b,depth=along/power
   if(j<2){baseDepth[j]=depth;baseSupport[j]=support}
   if(j>=2){
    const side=cam.yaw*cams[0].yaw>0?0:1
    // The stronger same-side observation must agree with a visible base
    // camera; do not amplify a self-occluded or inconsistent landmark.
    if(baseSupport[side]<.08||!Number.isFinite(baseDepth[side]))continue
    support*=.55*(1-smoothstep(Math.abs(depth-baseDepth[side]),2,7))
    if(support<=.01)continue
   }else if(!j){
    firstDepth=depth;paired=support
    chin=support*smoothstep(-p.y,78,98)
   }else {
    const discrepancy=Math.abs(depth-firstDepth)
    chin*=support*(1-smoothstep(discrepancy,2,6))
    paired*=support*(1-smoothstep(discrepancy,.65,3.5))
   }
   const weight=support*Math.min(1,5/Math.max(res.length(),.001))
   top+=weight*along
   bottom+=weight*power
   // Let only the near camera strengthen an individual temple, cheek or
   // jaw measurement in the coarse pass.
   profile=Math.max(profile,support*smoothstep(Math.sign(p.x)*cam.w.x,.22,.5)*smoothstep(Math.abs(p.x),36,61))
  }
  profile=Math.max(profile,chin)
  const prior=lerp(.125,.032,profile)
  const amount=rim.has(i)?lerp(.42,.95,profile):1
  const bound=pass?lerp(10,14,profile):10
  const raw=clamp(top/(bottom+prior),-bound,bound)*amount
  const smooth=lerp(anchors.has(i)?.44:.66,.34,profile)
  // Give a single well exposed profile less influence than two aligned
  // views. Two disagreeing views must not receive the single-view bonus.
  const confidence=visible===1 ? .7*smoothstep(bottom,.19,.38) : paired
  return {raw,smooth,confidence,target:amount*clamp(top/(bottom+.008),-bound,bound)}
 })
 // Estimate detector jitter in mm across the face. A genuine local
 // feature affects few rings. If most rings disagree by over a millimetre,
 // retain the original regularization for the whole refinement pass.
 const local=pass?evidence.map((_,i)=>median(Array.from(neighbors[i],j=>evidence[j].raw))):undefined
 const detail=local?1-smoothstep(median(evidence.map(({raw},i)=>Math.abs(raw-local[i]))),.55,1.1):0
 // A spurious rim detection can line up with the depth axis. Only
 // trust large displacements if at least one adjacent vertex agrees.
 const supported=evidence.map(({raw,confidence,target},i)=>{
  if(local&&detail){
   // A real ridge displaces a neighbourhood in the same direction.
   // Estimate relief and dispersion in mm against the unchanged first
   // estimates. Tighten noisy regions instead of sharpening detector jitter.
   const agreement=local[i]*Math.sign(raw)
   const noise=median(Array.from(neighbors[i],j=>Math.abs(evidence[j].raw-local[i])))
   const coherent=smoothstep(agreement,.45,1.7)
   const trust=detail*coherent*confidence*(1-smoothstep(noise,.65,1.65))
   raw=lerp(raw,target,trust)
   const reject=detail*(1-coherent)*smoothstep(noise,.45,1.3)
   evidence[i].smooth=lerp(lerp(evidence[i].smooth,.85,reject),.22,trust)
  }
  let match=0
  for(const j of neighbors[i])match=Math.max(match,evidence[j].raw*Math.sign(raw))
  return raw*(1-smoothstep(Math.abs(raw)-2*match,2,5))
 })
 // Regularize displacements on the graph, retaining measured eye, nose and lip detail.
 let delta=supported
 for(let iteration=0;iteration<5;iteration++)delta=evidence.map(({smooth},i)=>{
  let average=0
  for(const n of neighbors[i])average+=delta[n]
  return lerp(supported[i],average/Math.max(1,neighbors[i].size),smooth)
 })
 return delta
}
export function reconstruct(pictures:Photo[],progress:(value:string)=>void=()=>{},rear?:HTMLCanvasElement,profiles:Photo[]=[],rearObliques:RearObliqueInput[]=[]):MultiSurface{
 const triple=pictures.length===1?undefined:classify(pictures)
 const front=triple?.front??measure(pictures[0])
 let extra:Measured[]=[]
 if(profiles.length){
  if(!triple||profiles.length!==2)throw Error('Add exactly two extra profiles to the standard head views.')
  extra=profiles.map(measure).sort((a,b)=>a.yaw-b.yaw)
  if(extra[0].yaw> -44||extra[1].yaw<44||extra[0].yaw>triple.left.yaw-8||extra[1].yaw<triple.right.yaw+8)
   throw Error('Extra profiles must show opposite, stronger 55–60° turns with both eyes visible.')
 }
 if(Math.abs(front.yaw)>12)throw Error('Look straight at the camera for the front view.')
 const aligned=neutralPose(front.points,front.image.width,front.image.height,front.camera)
 const corrected=guideMeasurements(front,aligned)
 const s:MultiSurface=makeSurface(front.image,corrected,aligned,!!triple)
 try{
  guidePortrait(s.points)
  const registration=new Map<Measured,Pose>()
  if(triple){
   const {left,right}=triple
   const depthChange=refineDepth(s.points,[left,right,...extra],registration)
   s.scan={angles:[left,front,right].map(i=>Math.round(i.yaw)),pixels:[left.pixels,front.pixels,right.pixels],blend:{left:0,right:0},depthChange}
  }else{
   progress('Estimating profiles from the front portrait…')
   // No invented camera observations or triangulation from duplicate views.
   s.scan={angles:[Math.round(front.yaw)],pixels:[front.pixels],blend:{left:0,right:0},depthChange:0}
  }
  // Keep the input panel numbers alongside the sorted poses. These transient
  // diagnostics never enter the saved neck fit or head metadata.
  s.scan.indices=triple?[triple.left.index,front.index,triple.right.index]:[front.index]
  s.scan.neckViews={front:false,left:false,right:false,rear:false}
  if(rear){
   progress('Fitting the back of the head…')
   s.rear=fitRear(rear)
   s.scan.rear=true
  }
  progress('Checking the hairline and neck…')
  const frames=new Map<HTMLCanvasElement,Outline>()
  Object.assign(s,scanOutline(front,s.skin,rear,triple,frames,s.rear?.registration))
  if(triple){
   const {left,right}=triple
   progress('Blending details from all three face views…')
   const blend=blendViews(s,corrected,[left,right],frames)
   if(!(blend.left>.001&&blend.right>.001))throw Error('One side is too hard to see. Turn about 35° and keep both eyes visible.')
   s.scan.blend=blend
  }
  for(const p of extra){const frame=outline(p.image);if(frame)frames.set(p.image,frame)}
  const fitOutline=s.crown||s.rear||s.neck
  const calibrated:Calibrated[]=[]
  if(fitOutline||triple){
   if(fitOutline)progress('Mapping the shape and texture of your head…')
   const views=triple?[front,triple.left,triple.right]:[front]
   let reference=front.camera
   for(const view of views){
    // Refit to the assembled face. Even without a usable hair silhouette,
    // both photographed directions are still available for inspection.
    let camera:Pose|undefined
    try{camera=registration.get(view)??fitCamera(s.points,view.observations)}catch{ /* keep the validated input pose */ }
    if(camera)calibrated.push({...view,camera,direction:view===front?'front':view===triple?.left?'left':'right'})
    if(view===front&&camera&&camera.error<=11)reference=camera
    if(triple&&view!==front){
     const pose=camera&&camera.yaw*view.yaw>0&&camera.error<=11?camera:view.camera
     const rotations:PhotoRotations=s.scan.rotations??={}
     rotations[view===triple.left?'Left':'Right']=profileRotation(pose,reference,view.camera,front.camera)
    }
   }
  }
  s.ears=scanEars(front,s.skin,triple,calibrated)
  if(extra.length){
   const additional:Calibrated[]=[]
   for(const view of extra){
    let camera:Pose|undefined
    try{camera=fitCamera(s.points,view.observations)}catch{}
    if(camera&&camera.error<=8&&camera.yaw*view.yaw>0&&Math.abs(camera.yaw)>=40&&frames.has(view.image))additional.push({...view,camera,direction:view.yaw<0?'left':'right',extra:true})
   }
   if(additional.length!==2)throw Error('The extra profiles do not align with the front. Try clearer 55–60° views.')
   const profileBlend=blendViews(s,corrected,additional,frames)
   const baseFront=calibrated.find(c=>c.direction==='front')
   const moreEars=scanEars(front,s.skin,{left:additional[0],right:additional[1]},baseFront?[baseFront,...additional]:undefined)
   const earUpdated:string[]=[]
   for(const side of ['left','right'] as const){
    const candidate=moreEars[side],existing=s.ears?.[side]
    if(candidate?.oblique&&candidate.detail&&(!existing?.detail||(!existing.registered&&candidate.registered))){s.ears![side]=candidate;earUpdated.push(side)}
   }
   s.scan.profiles={angles:additional.map(v=>Math.round(v.camera.yaw)),indices:additional.map(v=>v.index),blend:profileBlend,earUpdated}
   calibrated.push(...additional)
  }
  if(fitOutline)s.shell=mapHead(s,calibrated,frames,rear,rearObliques)
  return s
 }catch(error){s.face.dispose();throw error}
}
