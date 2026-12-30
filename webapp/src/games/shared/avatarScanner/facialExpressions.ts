import {BufferGeometry,Float32BufferAttribute,Mesh,Vector3,type Object3D} from 'three'
import {oval} from './outline'

// A bounded preview rig for the scanner's existing MediaPipe-indexed
// portrait. These are estimated expressions, not expressions scanned from
// a person. Do not stretch a closed-mouth texture into a fabricated oral
// cavity or deform the independently fitted ears, scalp or neck.
export const expressionNames=['Neutral','Soft smile','Raised brows','Focused brows','Soft squint'] as const
export type FacialExpression=typeof expressionNames[number]
type Shape=Exclude<FacialExpression,'Neutral'>
type Point2={x:number,y:number}
type Influence={at:Point2,rx:number,ry:number,dx:number,dy:number,dz:number}
function distanceToSegment(x:number,y:number,a:Point2,b:Point2){
 const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1)))
 return Math.hypot(x-a.x-t*dx,y-a.y-t*dy)
}
function smooth(x:number){const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t)}
// C2 compact falloff with zero displacement outside the local region.
function bump(r:number){if(r>=1)return 0;const x=1-r*r;return x*x*x}
const clamp=(value:number,max:number)=>Math.max(-max,Math.min(max,value))

export function expressionOffsets(geometry:BufferGeometry,expression:Shape):Float32Array|null{
 const attr=geometry.getAttribute('position'),idx=geometry.getIndex()
 if(!attr||attr.itemSize!==3||attr.count<468||!idx||idx.count%3!==0||attr.count>16000)return null
 const point=(i:number)=>({x:attr.getX(i),y:attr.getY(i)})
 const left=point(234),right=point(454),mouth=point(13)
 const width=Math.hypot(left.x-right.x,left.y-right.y)
 if(!Number.isFinite(width)||width<80||width>240)return null // scanner coordinates are millimetres
 if(!Array.from(attr.array).every(Number.isFinite))return null
 const outer=oval.map(point),influences:Influence[]=[]
 const add=(index:number,rx:number,ry:number,dx:number,dy:number,dz:number)=>
  influences.push({at:point(index),rx:rx*width,ry:ry*width,dx:dx*width,dy:dy*width,dz:dz*width})
 if(expression==='Soft smile'){
  for(const i of [61,291]){
   const sign=Math.sign(point(i).x-mouth.x)
   add(i,.20,.16,.014*sign,.023,.003)
  }
  for(const i of [205,425])add(i,.19,.17,0,.008,.004)
 }else if(expression==='Raised brows'){
  for(const i of [70,105,334,300])add(i,.12,.15,0,.012,0)
 }else if(expression==='Focused brows'){
  const mid=(point(168).x+point(6).x)/2
  for(const i of [55,285,65,295])add(i,.12,.12,Math.sign(mid-point(i).x)*.008,-.008,0)
 }else{
  // Modest narrowing only. Real blinks require dedicated lid surfaces and
  // eye textures; no simulation of closing an unmodelled eyelid.
  for(const [upper,lower] of [[159,145],[386,374]]){
   const u=point(upper),l=point(lower)
   const center={x:(u.x+l.x)/2,y:(u.y+l.y)/2}
   for(const [i,p] of [[upper,u],[lower,l]] as const){
    add(i,.11,.078,0,(center.y-p.y)/width*.27,0)
   }
  }
 }
 const deltas=new Float32Array(attr.count*3)
 for(let i=0;i<attr.count;i++){
  const x=attr.getX(i),y=attr.getY(i)
  let rim=Infinity
  for(let j=0;j<outer.length;j++)rim=Math.min(rim,distanceToSegment(x,y,outer[j],outer[(j+1)%outer.length]))
  // Exact outer boundary and a soft collar near it stay stationary: this
  // preserves the scalp weld even for a very narrow or broad face.
  const taper=smooth((rim-.018*width)/(.075*width))
  if(taper===0)continue
  let dx=0,dy=0,dz=0
  for(const c of influences){
   const r=Math.hypot((x-c.at.x)/c.rx,(y-c.at.y)/c.ry),w=bump(r)
   dx+=c.dx*w;dy+=c.dy*w;dz+=c.dz*w
  }
  deltas[3*i]=clamp(dx,.026*width)*taper
  deltas[3*i+1]=clamp(dy,.030*width)*taper
  deltas[3*i+2]=clamp(dz,.010*width)*taper
 }
 // Prevent inverted or collapsed triangles; validate against each actual
 // source scan, not just a canonical head. Reduce the entire expression
 // uniformly when a near-coincident lip or eyelid needs more clearance.
 const a=new Vector3(),b=new Vector3(),c=new Vector3(),n=new Vector3(),m=new Vector3()
 const p=new Vector3(),q=new Vector3(),r=new Vector3(),d=new Vector3()
 const read=(v:Vector3,i:number,scale=0)=>v.fromBufferAttribute(attr,i).addScaledVector(d.fromArray(deltas,3*i),scale)
 const safe=(scale:number)=>{
  for(let i=0;i<idx.count;i+=3){
   const ia=idx.getX(i),ib=idx.getX(i+1),ic=idx.getX(i+2)
   if(ia<0||ib<0||ic<0||ia>=attr.count||ib>=attr.count||ic>=attr.count)return false
   read(a,ia);read(b,ib);read(c,ic);n.subVectors(b,a).cross(r.subVectors(c,a))
   const base=n.lengthSq()
   if(base<1e-10)continue
   read(p,ia,scale);read(q,ib,scale);read(r,ic,scale);m.subVectors(q,p).cross(r.sub(p))
   if(m.dot(n)<base*.30)return false
  }
  return true
 }
 let scale=1
 while(scale>1/64&&!safe(scale))scale*=.5
 if(!safe(scale))return null
 if(scale!==1)for(let i=0;i<deltas.length;i++)deltas[i]*=scale
 return deltas
}

export type FacialPreview={set:(expression:FacialExpression,strength:number)=>void;dispose:()=>void}
// The scene owns a clone of the model, but the portrait buffers are shared
// with the scan that will be exported. Clone only this geometry. The neutral
// photographed head, persisted GLB, textures and its original normals stay
// unchanged, including after switching views or revisiting the inspector.
export function facialPreview(model:Object3D):FacialPreview|null{
 const found=model.getObjectByName('Portrait') as Mesh|undefined
 if(!found?.isMesh)return null
 // New scans and GLBs already carry named targets. Use their actual
 // dictionary rather than replacing geometry or overwriting speech weights.
 const names:Record<Shape,string[]>={
  'Soft smile':['mouthSmileLeft','mouthSmileRight'],
  'Raised brows':['browInnerUp','browOuterUpLeft','browOuterUpRight'],
  'Focused brows':['browDownLeft','browDownRight'],
  'Soft squint':['eyeSquintLeft','eyeSquintRight']
 }
 if(found.morphTargetDictionary&&Object.keys(found.morphTargetDictionary).length){
  const tracked=Object.values(names).flat(),mouth=model.getObjectByName('OralCavity') as Mesh|undefined
  const surfaces=mouth?.isMesh?[found,mouth]:[found]
  let done=false
  const weight=(name:string,value:number)=>{for(const m of surfaces){const i=m.morphTargetDictionary?.[name],weights=m.morphTargetInfluences;if(i!==undefined&&weights)weights[i]=value}}
  const clear=()=>{for(const name of tracked)weight(name,0)}
  return {set(e,strength){
   if(done)return;clear();if(e==='Neutral')return
   for(const name of names[e])weight(name,Number.isFinite(strength)?Math.min(1,Math.max(0,strength)):0)
  },dispose(){if(done)return;clear();done=true}}
 }
 const original=found.geometry,geometry=original.clone()
 let disposed=false,prepared=false
 const shapeIndices=new Map<Shape,number>()
 function prepare(){
  if(prepared)return
  prepared=true
  const positions:Float32BufferAttribute[]=[],normals:Float32BufferAttribute[]=[]
  const base=geometry.clone();base.computeVertexNormals()
  const baseNormals=base.getAttribute('normal')
  for(const expression of expressionNames.slice(1) as Shape[]){
   const delta=expressionOffsets(original,expression)
   if(!delta)continue
   const pose=base.clone(),attr=pose.getAttribute('position')
   for(let i=0;i<attr.count;i++)attr.setXYZ(i,attr.getX(i)+delta[3*i],attr.getY(i)+delta[3*i+1],attr.getZ(i)+delta[3*i+2])
   pose.computeVertexNormals()
   const normal=pose.getAttribute('normal'),dn=new Float32Array(normal.count*3)
   for(let i=0;i<normal.count;i++){
    dn[3*i]=normal.getX(i)-baseNormals.getX(i)
    dn[3*i+1]=normal.getY(i)-baseNormals.getY(i)
    dn[3*i+2]=normal.getZ(i)-baseNormals.getZ(i)
   }
   const positionTarget=new Float32BufferAttribute(delta,3);positionTarget.name=expression
   const normalTarget=new Float32BufferAttribute(dn,3);normalTarget.name=expression
   shapeIndices.set(expression,positions.length);positions.push(positionTarget);normals.push(normalTarget)
   pose.dispose()
  }
  base.dispose()
  geometry.morphAttributes.position=positions;geometry.morphAttributes.normal=normals
  geometry.morphTargetsRelative=true
  found!.geometry=geometry
  found!.updateMorphTargets()
 }
 return {
  set(expression,strength){
   if(disposed)return
   if(expression!=='Neutral')prepare()
   if(!prepared)return
   const weights=found!.morphTargetInfluences
   if(!weights)return
   weights.fill(0)
   if(expression==='Neutral')return
   const index=shapeIndices.get(expression)
   if(index!==undefined)weights[index]=Number.isFinite(strength)?Math.min(1,Math.max(0,strength)):0
  },
  dispose(){
   if(disposed)return
   disposed=true
   if(prepared){found!.geometry=original;found!.updateMorphTargets()}
   geometry.dispose()
  }
 }
}
