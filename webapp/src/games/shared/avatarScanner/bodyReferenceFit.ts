// Bounded, clothed torso fit from the two generated full-body panels.
// This is projected silhouette fitting, not anatomy/height estimation.
import {MathUtils,Box3,Vector3,SkinnedMesh,type Object3D} from 'three'
import {photoBounds,bodyReferencePanels} from './photoLayout'
import {bodyPhotoMask} from './bodyPhotoMask'
import type {BodyMask} from './bodySilhouette'
const stations=[.36,.42,.46] as const
export type TorsoReference={spans:[number,number,number];source:'generated-front-back'}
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
 const masks:BodyMask[]=[]
 try{
  for(const i of bodyReferencePanels(layout)){
   const {x,y,w,h}=photoBounds(src.width,src.height,layout,i)
   const canvas=document.createElement('canvas')
   const inset=2
   canvas.width=w-2*inset;canvas.height=h-2*inset
   try{
    const ctx=canvas.getContext('2d',{willReadFrequently:true})!
    ctx.drawImage(src,x+inset,y+inset,canvas.width,canvas.height,0,0,canvas.width,canvas.height)
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
    const mask=bodyPhotoMask(pixels.data,canvas.width,canvas.height)
    pixels.data.fill(0)
    if(!mask)return null
    masks.push(mask)
   }finally{canvas.width=canvas.height=1}
  }
  const fit=combineTorso(masks[0],masks[1])
  return fit
 }finally{masks.forEach(m=>m.data.fill(0));src.width=src.height=1}
}
const joint=(name:string)=>name.toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^mixamorig\d*/,'')
export type BodyFitReport={applied:boolean;estimated:boolean;before?:(number|null)[];after?:(number|null)[];target?:number[];release:()=>void}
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
 if(supported.filter(Boolean).length<2)return none
 const ratios=spans.map((v,k)=>supported[k]?MathUtils.clamp(reference.spans[k]/v,.88,1.12):1)
 const geo=old.clone(),pos=geo.getAttribute('position')
 for(let i=0;i<pos.count;i++){
  const x=coords[3*i],y=coords[3*i+1],z=coords[3*i+2],s=(box.max.y-y)/height
  if(s<=.29||s>=.54||!strength[i])continue
  const factor=s<=stations[0]?MathUtils.lerp(1,ratios[0],MathUtils.smoothstep(s,.29,stations[0])):s<=stations[1]?MathUtils.lerp(ratios[0],ratios[1],MathUtils.smoothstep(s,stations[0],stations[1])):s<=stations[2]?MathUtils.lerp(ratios[1],ratios[2],MathUtils.smoothstep(s,stations[1],stations[2])):MathUtils.lerp(ratios[2],1,MathUtils.smoothstep(s,stations[2],.54))
  point.set(center+(x-center)*(1+(factor-1)*strength[i]),y,z).applyMatrix4(inv);pos.setXYZ(i,point.x,point.y,point.z)
 }
 pos.needsUpdate=true;geo.deleteAttribute('normal');geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere()
 m.geometry=geo
 return {applied:true,estimated:true,before:spans.map((v,i)=>supported[i]?v:null),target:[...reference.spans],after:groups.map((ids,i)=>supported[i]?width(ids,pos):null),release(){if(m.geometry===geo)m.geometry=old;geo.dispose()}}
}
