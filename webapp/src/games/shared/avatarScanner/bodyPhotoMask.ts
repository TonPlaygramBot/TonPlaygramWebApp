import {wallGradient} from './wallGradient'
import type {BodyMask} from './bodySilhouette'
const median=(a:number[])=>a.slice().sort((x,y)=>x-y)[a.length>>1]
// Local, bounded plain-background segmentation. A complex background is
// deliberately rejected; this is a capture-quality tool, not an AI scan.
export function bodyPhotoMask(rgba:Uint8ClampedArray,w:number,h:number):BodyMask|null{
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<64||h<128||w>640||h>640||rgba.length!==w*h*4)return null
 const border:number[]=[]
 for(let i=1;i<32;i++){
  const x=Math.round(i*(w-1)/32),y=Math.round(i*(h-1)/32)
  border.push(x, (h-1)*w+x,y*w,y*w+w-1)
 }
 const alpha=border.map(i=>rgba[i*4+3])
 const cutout=alpha.filter(a=>a<32).length>=.96*alpha.length
 if(!cutout&&alpha.some(a=>a<245))return null
 const mask=new Uint8Array(w*h)
 if(cutout){
  for(let i=0;i<mask.length;i++)mask[i]=rgba[i*4+3]>=128?1:0
  return {width:w,height:h,data:mask}
 }
 const wall=wallGradient(rgba,w,h)
 const color=[0,1,2].map(c=>median(border.map(i=>rgba[i*4+c])))
 const distance=(i:number)=>{
  if(wall)return Math.sqrt(wall.distanceSq(i%w,Math.floor(i/w),i*4))
  return Math.hypot(rgba[i*4]-color[0],rgba[i*4+1]-color[1],rgba[i*4+2]-color[2])
 }
 const errors=border.map(distance)
 const noise=median(errors)
 // All sides must resemble the same wall, including the bottom margin.
 if(noise>13||errors.filter(e=>e>30).length>errors.length*.10)return null
 const threshold=Math.max(28,noise*3+14)
 for(let i=0;i<mask.length;i++)mask[i]=distance(i)>threshold?1:0
 return {width:w,height:h,data:mask}
}
