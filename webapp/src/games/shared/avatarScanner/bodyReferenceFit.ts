// Bounded, clothed torso fit from the two generated full-body panels.
// This is projected silhouette fitting, not anatomy/height estimation.
import {MathUtils,Box3,Vector3,SkinnedMesh,type Object3D} from 'three'
import {photoBounds,bodyReferencePanels} from './photoLayout'
import {bodyPhotoMask} from './bodyPhotoMask'
import type {BodyMask,BodyMasks} from './bodySilhouette'
import {reviewDenseReference,garmentEvidence,type DenseReference,type GarmentEvidence} from './denseReference'
import {fusePoseCaptures,type PoseCaptures,type PoseReference} from './bodyPoseEvidence'
const stations=[.36,.42,.46] as const
export type TorsoReference={spans:[number,number,number];source:'generated-front-back';dense?:DenseReference;garments?:GarmentEvidence[];pose?:PoseReference}
const median=(a:number[])=>{const s=[...a].sort((a,b)=>a-b);return(s[Math.floor((s.length-1)/2)]+s[Math.floor(s.length/2)])/2}
export function projectedTorso(mask:BodyMask):[number,number,number]|null{
 const {width:w,height:h,data}=mask
 if(w<128||h<128||w>2048||h>2048||data.length!==w*h)return null
 let t=h,b=-1,l=w,r=-1
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[y*w+x]){t=Math.min(t,y);b=Math.max(b,y);l=Math.min(l,x);r=Math.max(r,x)}
 const H=b-t+1,c=Math.round((l+r)/2)
 if(H<160||t<2||b>h-3||l<2||r>w-3)return null
 const result=stations.map(station=>{
  const y=t+Math.round((H-1)*station),radius=Math.max(2,Math.round(H*.01)),values:number[]=[]
  for(let j=y-radius;j<=y+radius;j++){
   if(!data[j*w+c])continue
   let a=c,z=c
   while(a>0&&data[j*w+a-1])a--
   while(z<w-1&&data[j*w+z+1])z++
   // Need separate arms/gaps on both sides of the central torso.
   if(a-l<2||r-z<2)continue
   let left=false,right=false
   for(let k=l;k<a-1;k++)if(data[j*w+k])left=true
   for(let k=z+2;k<=r;k++)if(data[j*w+k])right=true
   if(!left||!right)continue
   values.push((z-a+1)/H)
  }
  if(values.length<Math.ceil((radius*2+1)*.65)||Math.max(...values)-Math.min(...values)>.045)return NaN
  return median(values)
 })
 return result.every(v=>Number.isFinite(v)&&v>=.10&&v<=.29)?result as [number,number,number]:null
}
export function combineTorso(front:BodyMask,back:BodyMask):TorsoReference|null{
 const a=projectedTorso(front),b=projectedTorso(back)
 if(!a||!b||a.some((v,i)=>Math.abs(v-b[i])>Math.max(.015,v*.10)))return null
 return {spans:a.map((v,i)=>(v+b[i])/2) as [number,number,number],source:'generated-front-back'}
}
export async function referenceFromSheet(file:Blob,layout:'aiSheet'|'aiSheetExtended'|'aiSheetComplete'='aiSheet'):Promise<TorsoReference|null>{
 const {decodePhoto}=await import('./scan')
 const src=await decodePhoto(file,4096)
 const masks:BodyMask[]=[],denseMasks:BodyMasks={},garments:GarmentEvidence[]=[],poses:PoseCaptures={}
 let poseSession:Awaited<ReturnType<typeof import('./poseScanner').localPoseSession>>|undefined
 try{
  if(layout==='aiSheetComplete')try{poseSession=await (await import('./poseScanner')).localPoseSession()}catch{}
  const indices=layout==='aiSheetComplete'?[8,10,9,11]:bodyReferencePanels(layout)
  const directions=['front','back','left','right'] as const
  for(const [j,i] of indices.entries()){
   const {x,y,w,h}=photoBounds(src.width,src.height,layout,i)
   const canvas=document.createElement('canvas')
   const inset=2,scale=Math.min(1,640/Math.max(w-2*inset,h-2*inset))
   canvas.width=Math.round((w-2*inset)*scale);canvas.height=Math.round((h-2*inset)*scale)
   try{
    const ctx=canvas.getContext('2d',{willReadFrequently:true})!
    ctx.drawImage(src,x+inset,y+inset,w-2*inset,h-2*inset,0,0,canvas.width,canvas.height)
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
    const mask=bodyPhotoMask(pixels.data,canvas.width,canvas.height)
    if(mask){denseMasks[directions[j]]=mask;masks.push(mask);garments.push(garmentEvidence(pixels.data,mask));if(poseSession)try{poses[directions[j]]=poseSession.detect(canvas,mask)}catch{poseSession.close();poseSession=undefined}}
    pixels.data.fill(0)
    if(!mask&&j<2)return null
   }finally{canvas.width=canvas.height=1}
  }
  const dense=reviewDenseReference(denseMasks)
  let fit=combineTorso(masks[0],masks[1])
  if(!fit&&dense.pairedWidths>=6){
   const nearest=stations.map(at=>{
    const v=dense.paired.filter(q=>q.width!==null&&Math.abs(q.at-at)<.028).map(q=>q.width!)
    return v.length>=2?median(v):NaN
   })
   if(nearest.every(v=>Number.isFinite(v)&&v>=.10&&v<=.29))fit={source:'generated-front-back',spans:nearest as [number,number,number]}
  }
  if(!fit)return null
  return {...fit,dense,garments,pose:fusePoseCaptures(poses)}
 }finally{poseSession?.close();masks.forEach(m=>m.data.fill(0));src.width=src.height=1}
}
const joint=(name:string)=>name.toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^mixamorig\d*/,'')
export type BodyFitReport={applied:boolean;estimated:boolean;before?:(number|null)[];after?:(number|null)[];target?:number[];denseApplied?:{width:number;depth:number;contourPoints:number;strength:number};release:()=>void}
// Operate on the owned actor only. Leave all bone transforms, weights, neck,
// shoulders and limbs intact; modify only well-supported torso vertices.
export function fitAvatarTorso(actor:Object3D,reference:TorsoReference|null):BodyFitReport{
 const none={applied:false,estimated:true,release:()=>{}}
 if(!reference||reference.source!=='generated-front-back'||reference.spans.length!==3||reference.spans.some(v=>!Number.isFinite(v)||v<.1||v>.29))return none
 actor.updateMatrixWorld(true)
 const box=new Box3().setFromObject(actor,true),height=box.max.y-box.min.y
 if(!(height>1.3&&height<2.3))return none
 const center=box.getCenter(new Vector3()).x
 let body:SkinnedMesh|undefined
 actor.traverseVisible(node=>{const m=node as SkinnedMesh;if(m.isSkinnedMesh&&!Array.isArray(m.material)&&m.material.name==='model'&&m.geometry.getAttribute('skinWeight')){if(!body||m.geometry.getAttribute('position').count>body.geometry.getAttribute('position').count)body=m}})
 if(!body)return none
 const m=body as SkinnedMesh,old=m.geometry,p=old.getAttribute('position'),skin=old.getAttribute('skinIndex'),weights=old.getAttribute('skinWeight')
 if(!old.morphTargetsRelative&&old.morphAttributes.position?.length)return none
 if(!skin||!weights||p.count!==skin.count||p.count!==weights.count)return none
 const allowed=new Set(m.skeleton.bones.flatMap((b,i)=>/^(hips|spine|spine1|spine2)$/.test(joint(b.name))?[i]:[]))
 if(allowed.size!==4)return none
 const world=m.matrixWorld.clone(),inv=world.clone().invert(),point=new Vector3(),coords=new Float32Array(p.count*3),strength=new Float32Array(p.count)
 const groups=stations.map(()=>[] as number[])
 for(let i=0;i<p.count;i++){
  point.fromBufferAttribute(p,i).applyMatrix4(world);coords.set([point.x,point.y,point.z],i*3)
  let w=0;for(let j=0;j<4;j++)if(allowed.has(skin.getComponent(i,j)))w+=weights.getComponent(i,j)
  strength[i]=MathUtils.smoothstep(w,.68,.98)
  const fraction=(box.max.y-point.y)/height
  if(strength[i]>.8)stations.forEach((s,k)=>{if(Math.abs(fraction-s)<.014)groups[k].push(i)})
 }
 const width=(ids:number[],attr:typeof p)=>{if(ids.length<30)return NaN;const xs=ids.map(i=>point.fromBufferAttribute(attr,i).applyMatrix4(world).x).sort((a,b)=>a-b);const n=xs.length;return(xs[Math.floor(n*.985)]-xs[Math.ceil(n*.015)])/height}
 const spans=groups.map(ids=>width(ids,p))
 const supported=spans.map(v=>Number.isFinite(v)&&v>=.1&&v<=.4)
 const ratios=spans.map((v,k)=>supported[k]?MathUtils.clamp(reference.spans[k]/v,.88,1.12):1)
 const torso=reference.pose?.torsoRange
 const dense=reference.dense?.paired?.slice(0,128).filter(v=>Number.isFinite(v.at)&&v.at>.30&&v.at<.53&&(!torso||v.at>=torso[0]&&v.at<=torso[1])&&(v.width===null||Number.isFinite(v.width)&&v.width>=.10&&v.width<=.32)&&(v.depth===null||Number.isFinite(v.depth)&&v.depth>=.055&&v.depth<=.30))??[]
 // Only use stations where the model itself has a locally supported torso band.
 // Independent side contours add depth only if both side views agree.
 const measured=dense.map(v=>{
  const ids:number[]=[]
  for(let i=0;i<p.count;i++)if(strength[i]>.8&&Math.abs((box.max.y-coords[3*i+1])/height-v.at)<.018)ids.push(i)
  if(ids.length<30)return {at:v.at,x:null,z:null}
  const xs=ids.map(i=>coords[3*i]).sort((a,b)=>a-b),zs=ids.map(i=>coords[3*i+2]).sort((a,b)=>a-b),n=ids.length
  const span=(a:number[])=>(a[Math.floor(n*.985)]-a[Math.ceil(n*.015)])/height
  const wx=span(xs),dz=span(zs)
  return {at:v.at,x:v.width!==null&&wx>.10&&wx<.4?MathUtils.clamp(v.width/wx,.88,1.12):null,z:v.depth!==null&&dz>.055&&dz<.34?MathUtils.clamp(v.depth/dz,.90,1.10):null}
 })
 const counts={x:measured.filter(q=>q.x!==null).length,z:measured.filter(q=>q.z!==null).length}
 const density=(k:'x'|'z')=>counts[k]
 if(supported.filter(Boolean).length<2&&counts.x<6&&counts.z<6)return none
 const denseFactor=(at:number,k:'x'|'z')=>{
  if(density(k)<6)return null
  let total=0,weight=0
  for(const q of measured){const d=Math.abs(q.at-at),v=q[k]
   if(v===null||d>.045)continue
   const w=1-d/.045;total+=w*v;weight+=w
  }
  if(weight<.45)return null
  const edge=MathUtils.smoothstep(at,.29,.34)*(1-MathUtils.smoothstep(at,.48,.54))
  return 1+(total/weight-1)*edge
 }
 const depthCenter=box.getCenter(new Vector3()).z
 const geo=old.clone(),pos=geo.getAttribute('position')
 for(let i=0;i<pos.count;i++){
  const x=coords[3*i],y=coords[3*i+1],z=coords[3*i+2],s=(box.max.y-y)/height
  if(s<=.29||s>=.54||!strength[i])continue
  const factor=s<=stations[0]?MathUtils.lerp(1,ratios[0],MathUtils.smoothstep(s,.29,stations[0])):s<=stations[1]?MathUtils.lerp(ratios[0],ratios[1],MathUtils.smoothstep(s,stations[0],stations[1])):s<=stations[2]?MathUtils.lerp(ratios[1],ratios[2],MathUtils.smoothstep(s,stations[1],stations[2])):MathUtils.lerp(ratios[2],1,MathUtils.smoothstep(s,stations[2],.54))
  const denseX=denseFactor(s,'x')??factor,denseZ=denseFactor(s,'z')??1
  point.set(center+(x-center)*(1+(denseX-1)*strength[i]),y,depthCenter+(z-depthCenter)*(1+(denseZ-1)*strength[i])).applyMatrix4(inv);pos.setXYZ(i,point.x,point.y,point.z)
 }
 // A measured contour is not permission to fold garment triangles.
 // Validate every changed indexed triangle in original mesh space.
 const idx=old.index,triCount=idx?.count??p.count
 const a=new Vector3(),b=new Vector3(),c=new Vector3(),beforeNormal=new Vector3(),afterNormal=new Vector3()
 const normal=(attr:typeof p,i:number,j:number,k:number,out:Vector3)=>out.crossVectors(b.fromBufferAttribute(attr,j).sub(a.fromBufferAttribute(attr,i)),c.fromBufferAttribute(attr,k).sub(a))
 const validWinding=()=>{
  for(let t=0;t+2<triCount;t+=3){
   const i=idx?idx.getX(t):t,j=idx?idx.getX(t+1):t+1,k=idx?idx.getX(t+2):t+2
   if(!strength[i]&&!strength[j]&&!strength[k])continue
   normal(p,i,j,k,beforeNormal);const n=beforeNormal.lengthSq()
   if(n>1e-14){normal(pos,i,j,k,afterNormal);if(beforeNormal.dot(afterNormal)<.08*n)return false}
  }
  return true
 }
 let appliedStrength=1
 while(!validWinding()){
  if(appliedStrength<=.125){geo.dispose();return none}
  appliedStrength*=.5
  for(let i=0;i<pos.count;i++)pos.setXYZ(i,(pos.getX(i)+p.getX(i))/2,(pos.getY(i)+p.getY(i))/2,(pos.getZ(i)+p.getZ(i))/2)
 }
 pos.needsUpdate=true;geo.deleteAttribute('normal');geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere()
 m.geometry=geo
 return {applied:true,estimated:true,denseApplied:{width:density('x')>=6?density('x'):0,depth:density('z')>=6?density('z'):0,contourPoints:reference.dense?.contourPoints??0,strength:appliedStrength},before:spans.map((v,i)=>supported[i]?v:null),target:[...reference.spans],after:groups.map((ids,i)=>supported[i]?width(ids,pos):null),release(){if(m.geometry===geo)m.geometry=old;geo.dispose()}}
}
