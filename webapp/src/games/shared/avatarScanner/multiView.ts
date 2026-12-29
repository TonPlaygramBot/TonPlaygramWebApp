import {Matrix3,Vector3,MathUtils} from 'three'
import {makeSurface,oval,type Point,type Surface} from './portrait'
import topology from './topology'
import {blendViews} from './blendViews'
export type Photo={image:HTMLCanvasElement,points:Point[],index:number}
export type ScanSummary={angles:number[],pixels:number[],blend:{left:number,right:number},depthChange:number}
export type MultiSurface=Surface & {scan?:ScanSummary}
const {clamp,radToDeg}=MathUtils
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
 let weights=base.slice(),pose!:Pose
 for(let round=0;round<5;round++){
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
  if(!(s>.05)||w.z<=.12)throw Error('Përdor pamje treçerekëshe, ku duken të dy sytë.')
  const yaw=radToDeg(Math.atan2(-w.x,w.z))
  const roll=radToDeg(Math.atan2(v.x,u.x))
  const pitch=radToDeg(Math.asin(clamp(w.y,-1,1)))
  pose={u,v,w,s,origin,center,yaw,roll,pitch,error:0}
  let err=0
  weights=base.map((g,i)=>{
   const e=project(pose,shape[i]).distanceTo(obs[i])/s
   err+=weights[i]*e*e
   return g*Math.min(1,4.2/Math.max(e,.001))
  })
  pose.error=Math.sqrt(err/sum)
 }
 return pose
}
export function measure(input:Photo){
 const {image,points,index}=input,n=index+1
 if(points.length<468||points.slice(0,468).some(p=>![p.x,p.y,p.z].every(Number.isFinite)))throw Error('Fotoja '+n+' nuk ka një portret të qartë.')
 const observations=obs(input)
 const size=observations[10].distanceTo(observations[152])
 if(size<168)throw Error('Fotoja '+n+' është shumë nga larg. Afroje kamerën që të duken qartë tiparet.')
 if([10,152,1,33,263,61,291,9].some(i=>points[i].x<.008||points[i].x>.992||points[i].y<.008||points[i].y>.992))
  throw Error('Fytyra është prerë në foton '+n+'. Përfshi ballin, sytë dhe mjekrën.')
 const camera=fitCamera(template,observations)
 const {yaw,pitch,roll}=camera
 if(Math.abs(roll)>22||Math.abs(pitch)>28)throw Error('Te fotoja '+n+' mbaje kokën drejt dhe kamerën në nivelin e syve.')
 if(Math.abs(yaw)>64)throw Error('Te fotoja '+n+' kthehu pak drejt kamerës. Duhet të duken të dy sytë.')
 if(camera.error>13)throw Error('Fotoja '+n+' është e paqartë. Provo sërish me ndriçim të njëtrajtshëm.')
 return {...input,observations,yaw,camera,pixels:Math.round(size)}
}
export type Measured=ReturnType<typeof measure>
export function classify(pictures:Photo[]){
 if(pictures.length!==3)throw Error('Zgjidh tri foto për skanimin.')
 const sorted=pictures.map(measure).sort((a,b)=>a.yaw-b.yaw)
 const [left,front,right]=sorted
 const frontal=sorted.filter(q=>Math.abs(q.yaw)<=12)
 if(!frontal.length)throw Error('Mungon pamja nga përballë. Shiko drejt kamerës në njërën foto.')
 if(left.yaw> -19||right.yaw<19){
  if(left.yaw> -19&&right.yaw<19)throw Error('Këndet janë shumë të ngjashme. Në dy foto ktheje hundën 30–45° nga anë të kundërta.')
  const direction=left.yaw> -19?'majtas':'djathtas'
  const pair=sorted.filter(v=>v!==frontal[0]&&(left.yaw> -19?v!==right:v!==left))
  throw Error('Mungon pamja me hundën '+direction+' në ekran. Zëvendëso foton '+(pair[0].index+1)+' me një kënd 30–45°.')
 }
 if(Math.abs(front.yaw)>12)throw Error('Për pamjen qendrore shiko drejt kamerës.')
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
// Estimate depth by triangulating the corresponding visible vertices in the
// two registered side views. The frontal UVs and silhouette are kept stable.
export function refineDepth(shape:Vector3[],sides:Measured[]){
 const start=shape.map(p=>p.clone())
 const normal=normals(start)
 const cams=sides.map(v=>fitCamera(start,v.observations))
 for(let j=0;j<2;j++){
  if(cams[j].error>11||Math.abs(cams[j].yaw)<14||cams[j].yaw*sides[j].yaw<=0)
   throw Error('Fotoja '+(sides[j].index+1)+' nuk përputhet mirë me pamjen përballë. Provo të njëjtën shprehje në kënd 35°.')
 }
 let delta=shape.map((p,i)=>{
  // Regularized least squares in object space. Ignore the far silhouette.
  let top=0,bottom=.125
  for(let j=0;j<2;j++){
   const cam=cams[j],incidence=normal[i].dot(cam.w)
   const vis=clamp((incidence-.02)/.58,0,1)
   const measured=sides[j].observations[i]
   const res=sub(measured,project(cam,p)).divideScalar(cam.s)
   const weight=vis*Math.min(1,5/Math.max(res.length(),.001))
   const a=cam.u.z,b=cam.v.z
   top+=weight*(a*res.x+b*res.y)
   bottom+=weight*(a*a+b*b)
  }
  const amount=rim.has(i)?.42:1
  return clamp(top/bottom,-10,10)*amount
 })
 // Regularize displacements on the graph, retaining measured eye, nose and lip detail.
 const raw=delta.slice()
 for(let iteration=0;iteration<5;iteration++)delta=delta.map((d,i)=>{
  let average=0
  for(const n of neighbors[i])average+=delta[n]
  const a=anchors.has(i)?.44:.66
  return raw[i]*(1-a)+a*average/Math.max(1,neighbors[i].size)
 })
 for(let i=0;i<shape.length;i++)shape[i].z+=delta[i]
 return Math.sqrt(delta.reduce((a,b)=>a+b*b,0)/delta.length)
}
export function reconstruct(pictures:Photo[],progress:(value:string)=>void=()=>{}):MultiSurface{
 const {front,left,right}=classify(pictures)
 const s:MultiSurface=makeSurface(front.image,front.points)
 try{
  const depthChange=refineDepth(s.points,[left,right])
  progress('Po bashkoj detajet nga të tria fotot…')
  const blend=blendViews(s,front.points,[left,right])
  if(!(blend.left>.001&&blend.right>.001))throw Error('Njëra anë nuk duket mjaftueshëm. Provo në kënd 35° me të dy sytë të dukshëm.')
  s.scan={angles:[left,front,right].map(i=>Math.round(i.yaw)),pixels:[left.pixels,front.pixels,right.pixels],blend,depthChange}
  return s
 }catch(error){s.face.dispose();throw error}
}
