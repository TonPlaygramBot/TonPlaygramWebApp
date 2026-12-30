import {BufferGeometry,Float32BufferAttribute,Mesh,MeshStandardMaterial,DoubleSide,Color,Vector3,type Object3D} from 'three'
import {oval} from './outline'
import {oralTopology} from './faceMesh'
import {oralFit,jawAngleFor,jawSkin,makeOralAnatomy,jawMeshTarget,type OralFit} from './oralAnatomy'

// These are bounded, estimated shape deformations of the person's scanned
// surface, not recovered facial musculature. We deliberately omit eye look,
// full eye closure and tongue/teeth-dependent consonants until contact is
// validated. Dental anatomy is estimated, not recovered from a neutral photo.
export const supportedFaceTargets=[
 'browInnerUp','browOuterUpLeft','browOuterUpRight','browDownLeft','browDownRight',
 'mouthSmileLeft','mouthSmileRight','mouthFrownLeft','mouthFrownRight',
 'eyeSquintLeft','eyeSquintRight',
 'viseme_PP','viseme_aa','viseme_E','viseme_ih','viseme_oh','viseme_ou','jawOpen',
] as const
type Target=typeof supportedFaceTargets[number]
export type ScannedFaceRigReport={targets:string[],oralCavity:boolean};

type Point={x:number,y:number}
type Influence={at:Point,rx:number,ry:number,dx:number,dy:number,dz:number}
const upper=[78,191,80,81,82,13,312,311,310,415,308]
const lower=[78,95,88,178,87,14,317,402,318,324,308]
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
const smooth=(v:number)=>{const t=clamp(v,0,1);return t*t*(3-2*t)}
function edgeDistance(x:number,y:number,a:Point,b:Point){
 const dx=b.x-a.x,dy=b.y-a.y,t=clamp(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1),0,1)
 return Math.hypot(x-a.x-t*dx,y-a.y-t*dy)
}
function falloff(r:number){return r>=1?0:(1-r*r)**3}

function mouthParts(g:BufferGeometry){
 const meta=oralTopology(g),idx=g.getIndex()
 if(!meta||!idx||meta.triangles.length!==idx.count/3)return null
 const cut:number[]=[],keep:number[]=[],vertices=new Set<number>()
 const edges=new Map<string,{a:number,b:number,count:number}>()
 const edge=(a:number,b:number)=>{const k=a<b?a+':'+b:b+':'+a,p=edges.get(k)
  if(p)p.count++;else edges.set(k,{a,b,count:1})}
 for(let i=0;i<idx.count;i+=3){
  const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2)
  if(!meta.triangles[i/3]){keep.push(a,b,c);continue}
  cut.push(a,b,c);vertices.add(a).add(b).add(c);edge(a,b);edge(b,c);edge(c,a)
 }
 if(cut.length<54||!keep.length)return null
 const rim=[...edges.values()].filter(e=>e.count===1)
 const degree=new Map<number,number>()
 for(const {a,b} of rim){degree.set(a,(degree.get(a)??0)+1);degree.set(b,(degree.get(b)??0)+1)}
 if(rim.length<20||[...degree.values()].some(v=>v!==2)||[...degree].some(([i])=>!keep.includes(i)))return null
 return {keep,cut,rim,inside:[...vertices]}
}

function oralCavity(g:BufferGeometry,parts:NonNullable<ReturnType<typeof mouthParts>>,width:number,depth=.105){
 const p=g.getAttribute('position'),points:number[]=[],colors:number[]=[],source:number[]=[],frontTint=new Color('#623237'),backTint=new Color('#251018'),back=new Map<number,number>(),front=new Map<number,number>()
 function copy(i:number,deep:boolean){
  const map=deep?back:front,known=map.get(i);if(known!==undefined)return known
  const n=source.length;map.set(i,n);source.push(i)
  points.push(p.getX(i),p.getY(i),p.getZ(i)-(deep?width*depth:0));const color=deep?backTint:frontTint;colors.push(color.r,color.g,color.b);return n
 }
 const triangles:number[]=[]
 for(let k=0;k<parts.cut.length;k+=3){
  const [a,b,c]=parts.cut.slice(k,k+3);triangles.push(copy(a,true),copy(b,true),copy(c,true))
 }
 for(const {a,b} of parts.rim){
  const x=copy(a,false),y=copy(b,false),u=copy(a,true),v=copy(b,true)
  triangles.push(x,y,v,x,v,u)
 }
 const geometry=new BufferGeometry()
 geometry.setAttribute('position',new Float32BufferAttribute(points,3));geometry.setAttribute('color',new Float32BufferAttribute(colors,3));geometry.setIndex(triangles);geometry.computeVertexNormals()
 const mesh=new Mesh(geometry,new MeshStandardMaterial({vertexColors:true,roughness:.94,side:DoubleSide}))
 mesh.name='OralCavity'
 return {mesh,source}
}

function offsetFor(g:BufferGeometry,name:Target,allowOpen:boolean,fit:OralFit|null,scalp?:BufferGeometry){
 const attr=g.getAttribute('position'),idx=g.getIndex()
 if(!attr||attr.itemSize!==3||attr.count<468||attr.count>16000||!idx||idx.count%3)return null
 if(!Array.from(attr.array).every(Number.isFinite))return null
 const point=(i:number)=>({x:attr.getX(i),y:attr.getY(i)})
 const width=Math.abs(attr.getX(454)-attr.getX(234))
 if(!Number.isFinite(width)||width<80||width>240)return null
 const outer=oval.map(point),mouth=point(13),m0=(point(78).x+point(308).x)/2,mw=(point(308).x-point(78).x)/2
 if(mw<width*.07||mw>width*.28)return null
 const influences:Influence[]=[]
 const add=(i:number,rx:number,ry:number,dx:number,dy:number,dz:number)=>influences.push({at:point(i),rx:rx*width,ry:ry*width,dx:dx*width,dy:dy*width,dz:dz*width})
 // Subject left = anatomical left, canonical positive X.
 const left=name.endsWith('Left'),side=left?1:-1
 if(name==='browInnerUp'){
  for(const i of [55,285])add(i,.105,.13,0,.014,.001)
 }else if(name.startsWith('browOuterUp')){
  for(const i of left?[334,300]:[105,70])add(i,.12,.15,0,.014,0)
 }else if(name.startsWith('browDown')){
  for(const i of left?[285,295]:[55,65])add(i,.11,.115,-side*.006,-.012,0)
 }else if(name.startsWith('mouthSmile')){
  add(left?291:61,.19,.15,.012*side,.021,.003);add(left?425:205,.18,.16,0,.007,.003)
 }else if(name.startsWith('mouthFrown')){
  add(left?291:61,.16,.14,-.004*side,-.014,.001)
 }else if(name.startsWith('eyeSquint')){
  const [a,b]=left?[386,374]:[159,145],u=point(a),l=point(b),y=(u.y+l.y)/2
  add(a,.11,.065,0,.22*(y-u.y)/width,0);add(b,.11,.065,0,.22*(y-l.y)/width,0)
 }
 const speech=name.startsWith('viseme_')||name==='jawOpen'
 const angle=fit?jawAngleFor(name):0
 if(name==='jawOpen'&&!angle)return null
 if(speech&&!allowOpen&&name!=='viseme_PP')return null
 // Aperture targets use the actual sampled inner-lip midline from both
 // curves; positive/negative displacement never crosses the opposite lip.
 const midline=upper.map((i,k)=>({x:(point(i).x+point(lower[k]).x)*.5,y:(point(i).y+point(lower[k]).y)*.5}))
 if(speech&&midline.some((p,i)=>i>0&&p.x<=midline[i-1].x))return null
 const centerY=(x:number)=>{
  for(let k=1;k<midline.length;k++)if(x<=midline[k].x){
   const a=midline[k-1],b=midline[k];return a.y+(b.y-a.y)*clamp((x-a.x)/(b.x-a.x),0,1)
  }
  return midline[midline.length-1].y
 }
 const parameters:Partial<Record<Target,[number,number,number]>>={
  viseme_PP:[-.94,-.02,.002],
  viseme_aa:[.075,0,0],viseme_E:[.044,.15,0],viseme_ih:[.027,.08,0],
  viseme_oh:[.052,-.24,.014],viseme_ou:[.026,-.35,.021],jawOpen:[.075,0,0]
 }
 const output=new Float32Array(attr.count*3)
 for(let i=0;i<attr.count;i++){
  const x=attr.getX(i),y=attr.getY(i)
  let rim=Infinity
  for(let j=0;j<outer.length;j++)rim=Math.min(rim,edgeDistance(x,y,outer[j],outer[(j+1)%outer.length]))
  const taper=smooth((rim-width*.018)/(width*.075));if(!taper&&!angle)continue
  let dx=0,dy=0,dz=0
  for(const c of influences){
   const w=falloff(Math.hypot((x-c.at.x)/c.rx,(y-c.at.y)/c.ry))
   dx+=c.dx*w;dy+=c.dy*w;dz+=c.dz*w
  }
  if(speech){
   const [aperture,round,protrude]=parameters[name]!,q=(x-m0)/mw
   const d=y-centerY(x),local=falloff(Math.abs(d)/(width*.14))*falloff(Math.abs(q)/1.35)
   const openWeight=Math.pow(Math.max(0,1-q*q),.8)*falloff(Math.abs(d)/(width*(d<0?.25:.14)))
   // The lower lip takes a larger share of the aperture; upper lip
   // displacement stays small and local. Chin/scalp weld remains fixed.
   dx+=(x-m0)*round*local
   if(aperture<0)dy+=d*aperture*local
   else if(angle){dy+=Math.sign(d)*width*(d<0?.016:.020)*openWeight}
   else dy+=Math.sign(d)*width*aperture*(d<0?.77:.23)*openWeight
   dz+=width*protrude*local
  }
  output[3*i]=clamp(dx,-width*.04,width*.04)*taper
  const jaw=fit&&angle?jawSkin(fit,x,y,attr.getZ(i),angle):[0,0]
  output[3*i+1]=clamp(dy,-width*.07,width*.025)*taper+jaw[0]
  output[3*i+2]=clamp(dz,-width*.025,width*.025)*taper+jaw[1]
 }
 // Every target is checked on BOTH exterior surfaces. The same
 // conservative factor scales the dental and cavity motion.
 let factor=1
 const scalpAttr=scalp?.getAttribute('position'),scalpDelta=angle&&fit&&scalpAttr?new Float32Array(scalpAttr.count*3):null
 if(scalpDelta&&scalpAttr&&fit)for(let i=0;i<scalpAttr.count;i++){
  const [dy,dz]=jawSkin(fit,scalpAttr.getX(i),scalpAttr.getY(i),scalpAttr.getZ(i),angle)
  scalpDelta[3*i+1]=dy;scalpDelta[3*i+2]=dz
 }
 const a=new Vector3(),b=new Vector3(),c=new Vector3(),n=new Vector3(),m=new Vector3(),r=new Vector3(),d=new Vector3()
 function safe(geo:BufferGeometry,delta:Float32Array,s:number){
  const p=geo.getAttribute('position'),indices=geo.getIndex()
  if(!p||!indices||indices.count%3)return false
  const read=(v:Vector3,i:number,t=0)=>v.fromBufferAttribute(p,i).addScaledVector(d.fromArray(delta,i*3),t)
  for(let i=0;i<indices.count;i+=3){
   const ia=indices.getX(i),ib=indices.getX(i+1),ic=indices.getX(i+2)
   read(a,ia);read(b,ib);read(c,ic);n.subVectors(b,a).cross(r.subVectors(c,a))
   const base=n.lengthSq();if(base<1e-10)continue
   read(a,ia,s);read(b,ib,s);read(c,ic,s);m.subVectors(b,a).cross(r.subVectors(c,a))
   if(m.dot(n)<(name==='viseme_PP'&&fit? .10:.35)*base)return false
  }
  return true
 }
 const valid=(k:number)=>safe(g,output,k)&&(!scalpDelta||!scalp||safe(scalp,scalpDelta,k))
 if(angle&&!valid(1)){
  // Search within the verified monotone neighborhood rather than abruptly
  // halving a safe target; recheck intermediate interpolation poses.
  let lo=0,hi=1
  for(let i=0;i<7;i++){const mid=(lo+hi)/2;if(valid(mid)&&valid(mid*.5))lo=mid;else hi=mid}
  factor=lo
 }else while(factor>=1/64&&!valid(factor))factor*=.5
 if(factor<1/64||!output.some(v=>Math.abs(v*factor)>.12))return null
 for(let i=0;i<output.length;i++)output[i]*=factor
 if(scalpDelta)for(let i=0;i<scalpDelta.length;i++)scalpDelta[i]*=factor
 if(speech&&name!=='viseme_PP'&&output[13*3+1]-output[14*3+1]<1.0)return null
 return {delta:output,angle,scale:factor,scalpDelta}

}

/** Install only on a newly created scanner head, before GLB persistence.
 * A reloaded head already has its portable dictionary; leave it unchanged. */
export function installScannedFacialRig(head:Object3D):ScannedFaceRigReport{
 const face=head.getObjectByName('Portrait') as Mesh|undefined
 if(!face?.isMesh)return {targets:[],oralCavity:false}
 if(face.morphTargetDictionary&&Object.keys(face.morphTargetDictionary).length)
  return {targets:Object.keys(face.morphTargetDictionary),oralCavity:!!head.getObjectByName('OralCavity')}
 const original=face.geometry,attr=original.getAttribute('position')
 if(!attr||attr.count<468)return {targets:[],oralCavity:false}
 const width=Math.abs(attr.getX(454)-attr.getX(234))
 if(!Number.isFinite(width)||width<80||width>240||!Array.from(attr.array).every(Number.isFinite))return {targets:[],oralCavity:false}
 const lipGap=upper.map((i,k)=>attr.getY(i)-attr.getY(lower[k]))
 const lipValid=lipGap.every(g=>Number.isFinite(g)&&g>=0&&g<width*.07)
 const parts=lipValid?mouthParts(original):null,g=original.clone()
 if(parts)g.setIndex(parts.keep)
 const scalp=head.getObjectByName('Scalp') as Mesh|undefined
 const scalpGeometry=scalp?.isMesh?scalp.geometry:undefined,sp=scalpGeometry?.getAttribute('position')
 const coord=(x:number,y:number,z:number)=>[x,y,z].map(v=>v.toFixed(4)).join(',')
 const seamKeys=new Set<string>()
 if(sp)for(let i=0;i<sp.count;i++)seamKeys.add(coord(sp.getX(i),sp.getY(i),sp.getZ(i)))
 // Never move an isolated facial rim: the matching scalp must be present.
 const welded=!!sp&&oval.every(i=>seamKeys.has(coord(attr.getX(i),attr.getY(i),attr.getZ(i))))
 const fit=parts&&welded?oralFit(original):null
 const position:Float32BufferAttribute[]=[],cavity=parts?oralCavity(original,parts,width,fit? .20:.105):null
 const anatomy=fit?makeOralAnatomy(fit):null
 const inside:Float32BufferAttribute[]=[],scalpTargets:Float32BufferAttribute[]=[],lowerTargets:Float32BufferAttribute[]=[],tongueTargets:Float32BufferAttribute[]=[]
 // Keep detailed head exports within the existing 400k accessor budget.
 const accessorCount=(geometry:BufferGeometry)=>Object.values(geometry.attributes).reduce((sum,a)=>sum+a.count,geometry.index?.count??0)
 let used=0
 head.traverse(n=>{const mesh=n as Mesh;if(mesh.isMesh)used+=accessorCount(mesh.geometry)})
 if(cavity)used+=accessorCount(cavity.mesh.geometry)
 if(anatomy)for(const mesh of Object.values(anatomy))used+=accessorCount(mesh.geometry)
 const perTarget=attr.count+(cavity?.source.length??0)
 const ordered:Target[]=['viseme_PP','viseme_aa','viseme_E','viseme_ih','viseme_oh','viseme_ou','jawOpen',
  'mouthSmileLeft','mouthSmileRight','browInnerUp','browDownLeft','browDownRight',
  'eyeSquintLeft','eyeSquintRight','browOuterUpLeft','browOuterUpRight','mouthFrownLeft','mouthFrownRight']
 for(const name of ordered){
  const built=offsetFor(g,name,!!cavity,fit,scalpGeometry);if(!built)continue
  const {delta,angle,scale,scalpDelta}=built
  const cost=perTarget+(scalpDelta?scalpDelta.length/3:0)+(angle&&anatomy?(anatomy.lower.geometry.getAttribute('position').count+anatomy.tongue.geometry.getAttribute('position').count):0)
  if(used+cost>375000)continue
  used+=cost
  const target=new Float32BufferAttribute(delta,3);target.name=name;position.push(target)
  if(cavity){
   const a=new Float32Array(cavity.source.length*3)
   cavity.source.forEach((i,j)=>a.set(delta.subarray(3*i,3*i+3),j*3))
   const b=new Float32BufferAttribute(a,3);b.name=name;inside.push(b)
  }
  if(scalpDelta){const t=new Float32BufferAttribute(scalpDelta,3);t.name=name;scalpTargets.push(t)}
  if(angle&&fit&&anatomy){
   lowerTargets.push(jawMeshTarget(anatomy.lower,fit,angle,scale,name))
   tongueTargets.push(jawMeshTarget(anatomy.tongue,fit,angle,scale,name))
  }
 }
 const discardAnatomy=()=>{if(anatomy)for(const m of Object.values(anatomy)){m.geometry.dispose();m.material.dispose()}}
 if(!position.length){g.dispose();cavity?.mesh.geometry.dispose();cavity?.mesh.material.dispose();discardAnatomy();return {targets:[],oralCavity:false}}
 g.morphAttributes.position=position;g.morphTargetsRelative=true
 face.geometry=g;face.updateMorphTargets()
 original.dispose()
 if(cavity){
  cavity.mesh.geometry.morphAttributes.position=inside;cavity.mesh.geometry.morphTargetsRelative=true;cavity.mesh.updateMorphTargets()
  face.parent!.add(cavity.mesh)
 }
 if(scalpGeometry&&scalp&&scalpTargets.length){scalpGeometry.morphAttributes.position=scalpTargets;scalpGeometry.morphTargetsRelative=true;scalp.updateMorphTargets()}
 if(anatomy&&lowerTargets.length){
  anatomy.lower.geometry.morphAttributes.position=lowerTargets;anatomy.lower.geometry.morphTargetsRelative=true;anatomy.lower.updateMorphTargets()
  anatomy.tongue.geometry.morphAttributes.position=tongueTargets;anatomy.tongue.geometry.morphTargetsRelative=true;anatomy.tongue.updateMorphTargets()
  face.parent!.add(anatomy.upper,anatomy.lower,anatomy.tongue)
 }else discardAnatomy()

 return {targets:position.map(a=>a.name),oralCavity:!!cavity}
}
