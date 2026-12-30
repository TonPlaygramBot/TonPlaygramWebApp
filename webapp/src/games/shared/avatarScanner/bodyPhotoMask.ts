import {wallGradient} from './wallGradient'
import type {BodyMask} from './bodySilhouette'
const median=(a:number[])=>a.slice().sort((x,y)=>x-y)[a.length>>1]
// Remove only tiny isolated colour-threshold specks. Keep any substantive
// extra silhouette intact so the independent quality review rejects it.
export function discardSensorSpecks(mask:Uint8Array,w:number,h:number){
 if(mask.length!==w*h||w<1||h<1)return
 const visited=new Uint8Array(mask.length),queue=new Int32Array(mask.length),specks:number[]=[]
 let foreground=0,largest=0,other=0
 for(let i=0;i<mask.length;i++){
  if(!mask[i]||visited[i])continue
  let start=0,end=1;queue[0]=i;visited[i]=1
  while(start<end){const v=queue[start++],x=v%w,y=Math.floor(v/w)
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    const a=x+dx,b=y+dy;if(a<0||a>=w||b<0||b>=h)continue
    const j=b*w+a;if(mask[j]&&!visited[j]){visited[j]=1;queue[end++]=j}
   }
  }
  foreground+=end
  if(end<=12){for(let j=0;j<end;j++)specks.push(queue[j])}
  else if(end>largest){other+=largest;largest=end}
  else other+=end
 }
 // 0.2% total noise limit and no other substantive component.
 if(largest&&other===0&&specks.length<=Math.max(1,foreground*.002))for(const i of specks)mask[i]=0
}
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
 discardSensorSpecks(mask,w,h)
 return {width:w,height:h,data:mask}
}
