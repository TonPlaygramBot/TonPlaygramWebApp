import {MathUtils} from 'three'

import type {RearRegistration} from './portrait'
import type {Photo} from './multiView'
import {matchPhotoBody} from './photoBody'
import {wallGradient} from './wallGradient'

export const oval=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109]

type RGB = [number,number,number]
export type NeckFit = {estimatedWidth?:boolean;width:number, contour:number[], rgb:RGB[], rear:boolean,
 wrap?:number[], atlas?:string, depth?:number, depthContour?:number[], setback?:number, views?:number}
export type CrownFit = {rise:number, rgb:RGB, strip:Uint8ClampedArray}
export const columns=512, rows=112
const {clamp,lerp}=MathUtils
const median=(a:number[])=>a.slice().sort((x,y)=>x-y)[a.length>>1]
const medianRGB=(a:RGB[])=>[0,1,2].map(i=>median(a.map(p=>p[i]))) as RGB
const distance=(a:RGB,b:RGB)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])

// A bounded, transient silhouette against a plain wall. The scan must be
// contiguous with the subject. Never put the rectangular photo into a GLB.
export function outline(image:HTMLCanvasElement){
 const scale=Math.min(1,640/Math.max(image.width,image.height))
 const w=Math.round(image.width*scale),h=Math.round(image.height*scale)
 if(Math.min(w,h)<140)return
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 const ctx=canvas.getContext('2d',{willReadFrequently:true})!
 ctx.drawImage(image,0,0,w,h)
 const data=ctx.getImageData(0,0,w,h).data
 canvas.width=canvas.height=1
 const rgb=(i:number):RGB=>[data[i],data[i+1],data[i+2]]
 const edge:RGB[]=[],alpha:number[]=[]
 for(let i=1;i<25;i++){
  for(const [x,y] of [[i/25,.012],[.012,i/32],[.988,i/32]]){
   const off=4*(Math.floor(y*h)*w+Math.floor(x*w))
   edge.push(rgb(off));alpha.push(data[off+3])
  }
 }
 const transparent=median(alpha)<48
 const gradient=transparent?undefined:wallGradient(data,w,h)
 const bg=medianRGB(edge),noise=transparent?0:gradient?.noise??median(edge.map(p=>distance(bg,p)))
 if(noise>31)return
 const cutoff=Math.max(24,2.6*noise+9)**2
 const mask=new Uint8Array(w*h)
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
  const j=4*i
  if(data[j+3]<=225)continue
  if(transparent||(gradient?gradient.distanceSq(x,y,j):
   (data[j]-bg[0])**2+(data[j+1]-bg[1])**2+(data[j+2]-bg[2])**2)>cutoff)mask[i]=1
 }
 const inside=(x:number,y:number)=>x>=1&&x<w-1&&y>=1&&y<h-1&&mask[Math.floor(y)*w+Math.floor(x)]===1
 const sample=(x:number,y:number)=>{
  if(!inside(x,y)||!inside(x-1,y)||!inside(x+1,y)||!inside(x,y-1)||!inside(x,y+1))return
  return rgb(4*(Math.floor(y)*w+Math.floor(x)))
 }
 // Require visible background on both sides. Reject a cropped head,
 // fragmented hair against clutter, or a second silhouette touching it.
 function span(x:number,y:number){
  if(!inside(x,y))return
  let l=x,r=x
  while(inside(l-1,y))l--
  while(inside(r+1,y))r++
  if(l<4||r>w-5||inside(l-3,y)||inside(r+3,y))return
  return {l,r,width:r-l}
 }
 return {w,h,inside,span,sample}
}
export type Outline=NonNullable<ReturnType<typeof outline>>

// Store a masked strip along the measured hairline. A ray continues the
// landmark meridian until it exits the foreground, stopping before the wall.
function crown(photo:Photo,frame:Outline,side?:{sign:number,fit:CrownFit}){
 const {w,h,inside,sample}=frame
 const rim=oval.map(i=>[photo.points[i].x*w,photo.points[i].y*h])
 const cx=(rim[8][0]+rim[28][0])/2,cy=(rim[8][1]+rim[28][1])/2
 const face=rim[18][1]-rim[0][1]
 const strip=side?.fit.strip??new Uint8ClampedArray(columns*rows*4),colors:RGB[]=[],heights:number[]=[]
 let valid=0
 for(let i=0;i<columns;i++){
  const u=(i+.5)*14/columns-7,k=Math.floor(u),a=rim[(k+36)%36],b=rim[(k+37)%36]
  // Only the near temple is observable in each oblique view.
  if(side&&(u*side.sign<2||u*side.sign>6.5))continue
  const x=lerp(a[0],b[0],u-k),y=lerp(a[1],b[1],u-k)
  const angle=Math.atan2(y-cy,x-cx),dx=Math.cos(angle),dy=Math.sin(angle)
  let reach=0
  while(reach<.53*face&&inside(x+reach*dx,y+reach*dy))reach++
  if(reach<5||reach>=.53*face||x+dx*(reach+4)<1||x+dx*(reach+4)>=w-1||
     y+dy*(reach+4)<1||inside(x+dx*(reach+4),y+dy*(reach+4)))continue
  if(Math.abs(u)<1.25)heights.push((cy-y-reach*dy)/face)
  valid++
  for(let j=0;j<rows;j++){
   const d=(reach-3)*j/(rows-1),p=sample(x+dx*d,y+dy*d)
   if(!p)continue
   const off=(j*columns+i)*4
   if(side){
    const data=side.fit.strip
    const t=data[off+3]?MathUtils.smoothstep(Math.abs(u),2,5):1
    for(let c=0;c<3;c++)data[off+c]=lerp(data[off+c],p[c],t)
    data[off+3]=255
    continue
   }
   strip.set(p,off);strip[off+3]=255
   if(Math.abs(u)<3&&j>.69*rows&&j<.9*rows&&j%6===0)colors.push(p)
  }
 }
 if(side)return
 // Bridge tiny gaps from a few unsupported rays. Only borrow samples
 // from adjacent valid meridians at the same height, never outside the mask.
 for(let j=0;j<rows;j++)for(let i=1;i<columns-1;i++){
  const k=4*(j*columns+i)
  if(strip[k+3]||!strip[k-1])continue
  for(let n=1;n<=6&&i+n<columns;n++){
   const end=k+4*n
   if(!strip[end+3])continue
   for(let x=0;x<n;x++)for(let c=0;c<4;c++)strip[k+x*4+c]=lerp(strip[k-4+c],strip[end+c],(x+1)/(n+1))
   break
  }
 }
 if(valid<columns*.52||heights.length<columns*.1||colors.length<32)return
 const rise=median(heights)- (cy-rim[0][1])/face
 if(!(rise>.06&&rise<.52))return
 return {rise:clamp(rise*178,30,86),rgb:medianRGB(colors),strip}
}

// Follow the narrowing below the ears. Compare with the measured cheek
// tone to discard jacket, hair, beard, collar and background samples.
// Fit width and three colour bands only; a neck never changes rig length.
function neck(frame:Outline,cx:number,jaw:number,breadth:number,skin:number[],rear:boolean,exposed?:number[]):NeckFit|undefined{
 const bands:RGB[][]=[[],[],[]],sections:number[][]=[[],[],[]]
 const base=skin as RGB
 for(let i=0;i<21;i++){
  const y=jaw+(i/20-.5)*breadth*.24
  const span=frame.span(cx,y)
  if(!span||span.width<.44*breadth||span.width>.99*breadth||Math.abs((span.r+span.l)/2-cx)>.12*breadth)continue
  const samples:RGB[]=[]
  let left=false,right=false
  for(let j=1;j<20;j++){
   const p=frame.sample(lerp(span.l,span.r,j/20),y)
   if(!p||distance(p,base)>81||Math.abs((p[0]-p[2])-(base[0]-base[2]))>39)continue
   samples.push(p)
   if(j<=4)left=true
   if(j>=16)right=true
  }
  if(samples.length<5)continue
  const band=Math.floor(i/7)
  bands[band].push(...samples)
  sections[band].push(span.width)
  if(left&&right&&i>=10)exposed?.push(span.width)
 }
 const all=bands.flat(),widths=sections.flat()
 // A jaw alone can be skin-coloured and narrow. Require exposed skin
 // below it before reporting a successful neck scan.
 if(sections[2].length<3||widths.length<5||all.length<45)return
 const width=clamp(median(widths)/breadth/.74,.84,1.16)
 const contour=sections.map(row=>row.length>=3?clamp(median(row)/breadth/.74,Math.max(.84,width-.08),Math.min(1.16,width+.08)):width)
 return {width,contour,
  rgb:bands.map(a=>medianRGB(a.length>=10?a:all)),rear}
}
function nape(frame:Outline,skin:number[],reg?:RearRegistration){
 if(reg){
  const width=frame.w*reg.width
  return neck(frame,frame.w*reg.cx,frame.h*reg.top+1.34*width,width,skin,true)
 }
 const {w,h,span}=frame,cx=Math.floor(w/2)
 let top=0
 while(top<h*.4&&(span(cx,top)?.width??0)<.24*w)top++
 const widths=[]
 for(let i=0;i<14;i++){
  const row=span(cx,top+h*(.17+i*.015))
  if(row)widths.push(row.width)
 }
 if(widths.length<9)return
 const width=median(widths)
 return neck(frame,cx,top+1.34*width,width,skin,true)
}
export function scanOutline(front:Photo&{camera?:{yaw:number,roll:number,pitch:number}},skin:number[],back?:HTMLCanvasElement,sides?:{left:Photo,right:Photo},
 frames?:Map<HTMLCanvasElement,Outline>,registration?:RearRegistration){
 const read=(image:HTMLCanvasElement)=>{
  const frame=outline(image)
  if(frame)frames?.set(image,frame)
  return frame
 }
 const frame=read(front.image),p=front.points
 const exposed:number[]=[]
 const jaw=frame&&neck(frame,frame.w*(p[234].x+p[454].x)/2,p[152].y*frame.h,
  (p[454].x-p[234].x)*frame.w,skin,false,exposed)
 const bodyMatch=frame&&jaw&&front.camera&&matchPhotoBody(frame,p,exposed,front.camera)
 const fit=frame&&crown(front,frame)
 if(sides){
  for(const sign of [-1,1]){
   const view=sign===1?sides.left:sides.right,oblique=read(view.image)
   if(fit&&oblique)crown(view,oblique,{sign,fit})
  }
 }
 const rear=back&&read(back)
 const backFit=rear&&nape(rear,skin,registration)
 if(backFit&&jaw){
  // The neck is observed from both sides. A beard can only widen the
  // frontal span, so give the unobstructed nape a little more weight.
  backFit.width=lerp(backFit.width,jaw.width,.35)
  backFit.contour=backFit.contour.map((n,i)=>lerp(n,jaw.contour[i],.35))
 }
 return {crown:fit,neck:backFit||jaw,...(bodyMatch&&{bodyMatch})}
}
