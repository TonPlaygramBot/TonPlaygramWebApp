import type {Outline} from './outline'
import {wallGradient} from './wallGradient'
import { oval, sheet, type Point, type RearFit, type Surface } from './portrait'
import topology from './topology'
const {base,faces}=topology

export type SideView = {image: HTMLCanvasElement, points: Point[], yaw: number}
type P = {x: number, y: number, z: number}
const clamp = (x:number, lo:number, hi:number) => Math.max(lo, Math.min(x,hi))
function smooth(lo:number, hi:number, x:number) {
 const v = clamp((x-lo)/(hi-lo),0,1)
 return v*v*(3-2*v)
}
const area = (a:P,b:P,c:P) => (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
const dist = (a:P,b:P) => Math.hypot(a.x-b.x,a.y-b.y)
const border = new Set(oval)
const mix = (a:number,b:number,f:number) => a+(b-a)*f

// Scale-invariant geometric support on the visible side. Keep the original
// eyes, brows and lips, which can move between shots even with the same pose.
function mask(i:number, sign:number){
 const [x,y] = base[i], flank = -x*sign
 if (border.has(i)) return 0
 const eye = 1-smooth(1.7,2.7,Math.hypot((flank-3.4)*.82, (y-3.18)*1.35))
 const mouth = 1-smooth(2.8,4.25,Math.hypot(flank, (y+4.35)*1.55))
 return smooth(1.55,5.8,flank)*(1-eye)*(1-mouth)
}

// A coarse visibility pass rejects surface fragments hidden behind the nose
// or another part of the face. Smaller landmark z is nearer the camera.
function visibility(pts:P[],w:number,h:number,faceHeight:number) {
 const k = Math.min(1,320/Math.max(w,h)), W=Math.ceil(k*w), H=Math.ceil(k*h)
 const z = new Float32Array(W*H).fill(Infinity)
 const scaled = pts.map(p=>({x:p.x*k,y:p.y*k,z:p.z}))
 for(let i=0;i<faces.length;i+=3){
  const a=scaled[faces[i]], b=scaled[faces[i+1]], c=scaled[faces[i+2]], d=area(a,b,c)
  if(d>=-.01)continue
  const x0=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x))), x1=Math.min(W-1,Math.max(a.x,b.x,c.x))
  const y0=Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y))), y1=Math.min(H-1,Math.max(a.y,b.y,c.y))
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const u=((x-a.x)*(c.y-a.y)-(y-a.y)*(c.x-a.x))/d
   const v=((y-a.y)*(b.x-a.x)-(x-a.x)*(b.y-a.y))/d
   if(u<0 || v<0 || u+v>1)continue
   const j=y*W+x
   z[j]=Math.min(z[j],a.z+u*(b.z-a.z)+v*(c.z-a.z))
  }
 }
 return (x:number,y:number,depth:number)=>{
  const nearest=z[Math.min(H-1,Math.round(y*k))*W+Math.min(W-1,Math.round(x*k))]
  return 1-smooth(.015,.04,(depth-nearest)/faceHeight)
 }
}

function crop(view:SideView) {
 const {image,points}=view
 const raw=points.slice(0,468).map(p=>({x:p.x*image.width-.5,y:p.y*image.height-.5,z:p.z*image.width}))
 const xs=raw.map(p=>p.x),ys=raw.map(p=>p.y)
 const x=Math.max(0,Math.floor(Math.min(...xs))-1),y=Math.max(0,Math.floor(Math.min(...ys))-1)
 const w=Math.min(image.width,Math.ceil(Math.max(...xs))+2)-x
 const h=Math.min(image.height,Math.ceil(Math.max(...ys))+2)-y
 if(w<3||h<3)return null
 return {
  points:raw.map(p=>({x:p.x-x,y:p.y-y,z:p.z})),w,h,x,y,
  pixels:image.getContext('2d',{willReadFrequently:true})!.getImageData(x,y,w,h).data,
 }
}

// Estimate a smoothly varying correction field from corresponding skin
// patches. Restrict it to low frequencies so pores and stubble survive.
function balance(dst:P[], src:P[], target:Uint8ClampedArray, pixels:Uint8ClampedArray,
                 size:number,w:number,h:number,sign:number,foreground:(x:number,y:number)=>boolean) {
 const samples:{x:number,y:number,delta:number[]}[]=[]
 function neighborhood(img:Uint8ClampedArray,p:P,W:number,H:number,max:number){
  const rgb=[0,0,0], step=Math.max(1,Math.round(max*.005))
  for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++){
   const i=(clamp(Math.round(p.y)+j*step,0,H-1)*W+clamp(Math.round(p.x)+k*step,0,W-1))*4
   for(let c=0;c<3;c++)rgb[c]+=img[i+c]/25
  }
  return rgb
 }
 for(let i=0;i<468;i++){
  if(mask(i,sign)<.22||!foreground(src[i].x,src[i].y))continue
  const a=neighborhood(target,dst[i],size,size,size), b=neighborhood(pixels,src[i],w,h,h)
  const delta=a.map((v,c)=>v-b[c])
  if(delta.every(v=>Math.abs(v)<95))samples.push({x:dst[i].x,y:dst[i].y,delta})
 }
 const radius2=(size*.128)**2
 return dst.map(p=>{
  let sum=.002
  const rgb=[0,0,0]
  for(const q of samples){
   const f=Math.exp(-((p.x-q.x)**2+(p.y-q.y)**2)/radius2)
   sum+=f
   for(let c=0;c<3;c++)rgb[c]+=f*q.delta[c]
  }
  return rgb.map(v=>clamp(.88*v/sum,-49,49))
 })
}

function project(view:SideView, dst:P[], size:number, target:Uint8ClampedArray, detail:number,frame?:Outline) {
 const side=crop(view)
 if(!side)return 0
 const {points:src,w,h,pixels}=side
 const faceHeight=dist(src[152],src[10]), scale=faceHeight/dist(dst[152],dst[10])
 const sign=Math.sign(view.yaw), visible=visibility(src,w,h,faceHeight)
 // The landmarks and the mask have independent crops and resolutions.
 // Check the projected texel itself, including holes *inside* an otherwise
 // usable triangle. A uniform image supplies no silhouette information.
 const scaleX=(frame?.w??0)/view.image.width,scaleY=(frame?.h??0)/view.image.height
 const masked=frame&&[1,50,280,116,345,151,205,425].filter(i=>
  frame.inside(view.points[i].x*frame.w,view.points[i].y*frame.h)).length>=3
 const foreground=(x:number,y:number)=>!masked||
  !!frame.sample((x+side.x+.5)*scaleX,(y+side.y+.5)*scaleY)
 const offset=balance(dst,src,target,pixels,size,w,h,sign,foreground)
 // Only lift the feathered cheek edge where the near view has foreground
 // on both sides of the oval. Otherwise keep the wall-safe frontal padding.
 const flank=src.map((_,i)=>{
  const [x,y]=base[i]
  const across=-sign*x
  if(!frame||across<2.8)return 0
  const cheek=smooth(4.6,6.2,across)*smooth(-8.8,-6,y)*(1-smooth(5,7,y))
  // The near jaw turns in below the mouth. The front view is foreshortened
  // there, especially under a beard. Keep the lips and centre of the chin
  // frontal and only borrow detail if there is room below the jaw in-frame.
  const jaw=smooth(2.8,4.7,across)*smooth(-9.2,-8.05,y)*(1-smooth(-6.5,-5,y))
  if(!cheek&&!jaw)return 0
  const p=view.points[i],px=p.x*frame.w,py=p.y*frame.h
  const margin=Math.max(3,faceHeight*frame.h/view.image.height*.022)
  if(!frame.sample(px,py)||!frame.sample(px-sign*margin,py))return 0
  return jaw>cheek&&frame.sample(px,py+.65*margin)?jaw:cheek
 })
 const weights=src.map((_,i)=>Math.max(mask(i,sign),flank[i]))
 const quality=(.56+.44*smooth(.3,1,faceHeight/detail))*(.62+.38*smooth(10,32,Math.abs(view.yaw)))
 let contributed=0
 for(let i=0;i<faces.length;i+=3) {
  const a=faces[i],b=faces[i+1],c=faces[i+2]
  if(weights[a]+weights[b]+weights[c]===0)continue
  const A=dst[a],B=dst[b],C=dst[c],d=area(A,B,C)
  const U=src[a],V=src[b],W=src[c],sd=area(U,V,W)
  if(d>=-.25||sd>=-.25)continue
  // Reject folded or highly stretched triangles using the singular-value
  // ratio of the source UV Jacobian and normalized projected area.
  const j00=(V.x-U.x)*(C.y-A.y)-(W.x-U.x)*(B.y-A.y)
  const j01=(W.x-U.x)*(B.x-A.x)-(V.x-U.x)*(C.x-A.x)
  const j10=(V.y-U.y)*(C.y-A.y)-(W.y-U.y)*(B.y-A.y)
  const j11=(W.y-U.y)*(B.x-A.x)-(V.y-U.y)*(C.x-A.x)
  const condition=2*d*sd/(j00*j00+j01*j01+j10*j10+j11*j11)
  const expansion=sd/(d*scale*scale)
  const confidence=quality*smooth(.16,.68,expansion)
  const inner=smooth(.075,.34,condition)*(1-smooth(8,23,expansion))
  const outer=smooth(.01,.09,condition)*(1-smooth(36,64,expansion))
  if(!(confidence*outer>.001))continue
  const l=Math.max(0,Math.ceil(Math.min(A.x,B.x,C.x))),r=Math.min(size-1,Math.max(A.x,B.x,C.x))
  const t=Math.max(0,Math.ceil(Math.min(A.y,B.y,C.y))),bottom=Math.min(size-1,Math.max(A.y,B.y,C.y))
  for(let y=t;y<=bottom;y++)for(let x=l;x<=r;x++){
   const u=((x-A.x)*(C.y-A.y)-(y-A.y)*(C.x-A.x))/d
   const v=((y-A.y)*(B.x-A.x)-(x-A.x)*(B.y-A.y))/d, f=1-u-v
   if(u<0||v<0||f<0)continue
   const sx=U.x*f+V.x*u+W.x*v,sy=U.y*f+V.y*u+W.y*v
   if(sx<0||sy<0||sx>=w-1||sy>=h-1||!foreground(sx,sy))continue
   // Interpolate support per fragment. A single unsupported corner must
   // not produce a triangular patch of frontal shading at the temple.
   const lateral=flank[a]*f+flank[b]*u+flank[c]*v
   const alpha=(weights[a]*f+weights[b]*u+weights[c]*v)*confidence*mix(inner,outer,lateral)*
    mix(.9,.98,lateral)*visible(sx,sy,U.z*f+V.z*u+W.z*v)
   if(alpha<.001)continue
   const xx=Math.floor(sx),yy=Math.floor(sy),tx=sx-xx,ty=sy-yy,k=(yy*w+xx)*4,j=(y*size+x)*4
   const line=w*4
   if(pixels[k+3]<230||pixels[k+7]<230||pixels[k+line+3]<230||pixels[k+line+7]<230)continue
   let red=0,green=0,blue=0
   for(let ch=0;ch<3;ch++){
    const id=k+ch
    const sample=mix(mix(pixels[id],pixels[id+4],tx),mix(pixels[id+line],pixels[id+line+4],tx),ty)
    const delta=sample+(offset[a][ch]*f+offset[b][ch]*u+offset[c][ch]*v)*(1-.85*lateral)-target[j+ch]
    if(ch===0)red=delta
    else if(ch===1)green=delta
    else blue=delta
   }
   // De-emphasize severe local mismatches such as a strand of hair.
   // At the masked rim the frontal colour is deliberately faded to skin.
   // A dark sideburn or beard can legitimately differ from that prior.
   const weight=alpha*(1-(.92-.87*lateral)*smooth(76*76,148*148,(red*red+green*green+blue*blue)/3))
   target[j]+=red*weight;target[j+1]+=green*weight;target[j+2]+=blue*weight
   contributed+=weight
  }
 }
 return contributed
}

// Texture filtering can cross the facial oval at a grazing angle. Continue
// the final measured cheek a few texels into the unused atlas border so
// mipmaps do not introduce a skin-coloured stripe through the sideburn.
function padCheek(a:P,b:P,size:number,data:Uint8ClampedArray){
 const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)
 if(len<1)return
 const nx=dy/len,ny=-dx/len,margin=Math.ceil(size*.012)
 for(let s=0;s<=len;s+=.5){
  const x=a.x+dx*s/len,y=a.y+dy*s/len
  const sx=clamp(Math.round(x-nx*1.5),0,size-1),sy=clamp(Math.round(y-ny*1.5),0,size-1)
  const src=4*(sy*size+sx)
  for(let d=.5;d<margin;d+=.5){
   const i=Math.round(x+nx*d),j=Math.round(y+ny*d)
   if(i<0||i>=size||j<0||j>=size)break
   const target=4*(j*size+i)
   for(let ch=0;ch<3;ch++)data[target+ch]=data[src+ch]
  }
 }
}

/** Map lateral photographs into the front atlas in place. Return effective
 * overlay fractions by nose direction on screen, normalized over the face. */
export function blendViews(surface:Surface,front:Point[],sides:SideView[],frames?:Map<HTMLCanvasElement,Outline>){
 const contribution={left:0,right:0}
 if(!sides.length||front.length<468)return contribution
 const canvas=surface.face.image as HTMLCanvasElement,size=canvas.width
 const ctx=canvas.getContext('2d',{willReadFrequently:true})!
 const img=ctx.getImageData(0,0,size,size)
 const dst=front.slice(0,468).map((p,i)=>({x:surface.uv[2*i]*size-.5,y:(1-surface.uv[2*i+1])*size-.5,z:p.z}))
 const coverage=Math.abs(oval.reduce((acc,i,k)=>{
  const a=dst[i],b=dst[oval[(k+1)%oval.length]]
  return acc+a.x*b.y-b.x*a.y
 },0))*.5
 if(coverage<1)return contribution
 for(const view of sides) {
  if(view.points.length<468 || !Number.isFinite(view.yaw)||!view.yaw)continue
  const key=view.yaw<0?'left':'right'
  if(contribution[key])continue
  contribution[key]=project(view,dst,size,img.data,surface.detail,frames?.get(view.image))/coverage
 }
 if(!contribution.left&&!contribution.right)return contribution
 // Match the scalp junction to the newly blended cheek tones without
 // sampling outside the fitted oval or retaining the original photos.
 for(let k=0;k<oval.length;k++){
  const i=oval[k], n=Math.min(k,oval.length-k)
  if(n<4||n>15)continue
  if(!(k>18?contribution.right:contribution.left))continue
  const a=dst[i],b=dst[1]
  const segment=Math.min(k,35-k)
  if(segment>=4&&segment<15)padCheek(a,dst[oval[k+1]],size,img.data)
  const x=Math.round(mix(a.x,b.x,.034)),y=Math.round(mix(a.y,b.y,.034)),step=Math.max(1,Math.round(size*.003))
  for(let ch=0;ch<3;ch++) {
   let mean=0
   for(let j=-2;j<=2;j++)for(let t=-2;t<=2;t++){
    mean+=img.data[((y+j*step)*size+x+t*step)*4+ch]/25
   }
   surface.rim[k][ch]=mix(surface.rim[k][ch],mean,.52)
  }
 }
 ctx.putImageData(img,0,0)
 surface.face.needsUpdate=true
 return contribution
}

// A rear view has no face landmarks. Estimate the crown and the silhouette
// against a plain background, excluding the neck, shoulders and image border.
// Retain only small, masked color samples in normalized head coordinates.
export function fitRear(image:HTMLCanvasElement):RearFit{
 const retry='Center the back of your head against a plain, contrasting background. Include the full outline from crown to neck.'
 const scale=Math.min(1,448/Math.max(image.width,image.height))
 const w=Math.round(image.width*scale),h=Math.round(image.height*scale)
 if(Math.min(w,h)<140)throw Error(retry)
 const canvas=sheet(w,h),ctx=canvas.getContext('2d',{willReadFrequently:true})!
 ctx.drawImage(image,0,0,w,h)
 const data=ctx.getImageData(0,0,w,h).data
 canvas.width=canvas.height=1
 const at=(x:number,y:number)=>4*(Math.round(y)*w+Math.round(x))
 const median=(a:number[])=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)]
 const border:number[]=[]
 for(let i=1;i<=18;i++){
  border.push(at(w*i/19,h*.018),at(w*.018,h*i/28),at(w*.982,h*i/28))
 }
 const [red,green,blue,alpha]=[0,1,2,3].map(c=>median(border.map(p=>data[p+c])))
 // A cutout's transparent RGB channels are undefined. In particular, dark
 // or black hair must not be classified as background by its red channel.
 const distance=(p:number)=>alpha<48?data[p+3]:Math.hypot(data[p]-red,data[p+1]-green,data[p+2]-blue)
 const gradient=alpha<48?undefined:wallGradient(data,w,h)
 const noise=gradient?.noise??median(border.map(distance))
 if(noise>50)throw Error(retry)
 const threshold=Math.max(26,noise*2.1+12)
 const mask=new Uint8Array(w*h)
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
  if(data[4*i+3]<=220)continue
  if(gradient?gradient.distanceSq(x,y,4*i)>threshold**2:distance(4*i)>threshold)mask[i]=1
 }

 // Find the horizontal span containing the optical center. Small gaps
 // within hair are OK for locating the contour, never for texture sampling.
 const spans:number[]=[],centers:number[]=[]
 const reach=(y:number,step:number,axis:number)=>{
  let edge=Math.round(axis)
  for(let x=edge;x>=0&&x<w;x+=step){
   if(mask[y*w+x])edge=x
   if(Math.abs(x-edge)>.028*w)break
  }
  return edge
 }
 function trace(axis:number){
  for(let y=0;y<h;y++){
   const l=reach(y,-1,axis),r=reach(y,1,axis)
   spans[y]=r-l;centers[y]=(r+l)/2
  }
 }
 const measure=(crown:number,a:number,b:number)=>{
  if(crown<h*.01||crown>h*.39)throw Error(retry)
  const start=crown+Math.round(a),end=crown+Math.round(b)
  const width=median(spans.slice(start,end))
  if(width<Math.max(100,.32*w,.32*h)||width>.965*w)throw Error(retry)
  const cx=median(centers.slice(start,end))
  if(Math.abs(cx-w/2)>.15*w||cx-.5*width<2||cx+.5*width>w-3)throw Error(retry)
  return {width,cx}
 }
 trace(w/2)
 const first=spans.findIndex((v,y)=>v>.15*w&&spans[y+3]>.15*w&&spans[y+6]>.15*w)
 const seed=measure(first,.18*h,.42*h)
 // A mildly offset subject's crown can lie entirely to one side of the
 // optical center. Retrace from the head center and measure a head-relative
 // band so extra padding in a collage won't move the hairline down the skull.
 trace(seed.cx)
 const crown=spans.findIndex((v,y)=>v>.08*seed.width&&spans[y+3]>.14*seed.width&&spans[y+6]>.14*seed.width)
 const {width,cx}=measure(crown,.38*seed.width,.69*seed.width)
 // The contour should broaden from a rounded crown before tapering at the neck.
 const neck=spans.findIndex((v,y)=>y>crown+.68*width&&v<.72*width&&spans[y+3]<.72*width)
 const height=neck<0?width*1.16:Math.min(width*1.32,neck-crown+width*.09)
 if(height<width*.88||crown+height>h||spans[crown+2]>.88*width)throw Error(retry)
 const size=96,field=new Uint8ClampedArray(size*size*4)
 let samples=0
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const u=i/(size-1)-.5,v=j/(size-1)-.5
  const weight=1-smooth(.31,.46,Math.hypot(u,v))
  if(!weight)continue
  const x=Math.round(cx+u*width),y=Math.round(crown+(.5+v)*height)
  let r=0,g=0,b=0,n=0
  // The whole filter footprint must be foreground.
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   const k=(y+dy)*w+x+dx
   if(!mask[k])continue
   n++;r+=data[4*k];g+=data[4*k+1];b+=data[4*k+2]
  }
  if(n!==9)continue
  const k=(j*size+i)*4
  field[k]=r/n;field[k+1]=g/n;field[k+2]=b/n;field[k+3]=weight*255
  samples++
 }
 if(samples<size*size*.48)throw Error(retry)
 // All rear consumers must use the same transform as the masked field.
 // Aspect is measured in pixels, not in normalized (possibly non-square) UVs.
 const registration={cx:cx/w,top:crown/h,width:width/w,height:height/h,aspect:width/height}
 return {size,field,breadth:clamp(registration.aspect/.84,.91,1.09),registration}
}
