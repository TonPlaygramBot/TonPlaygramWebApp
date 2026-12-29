import { MathUtils, Vector3 } from 'three'
import { oval, type Outline } from './outline'
import {wrapNeck} from './neckWrap'
import { scalpGrid, type Surface, type RearRegistration } from './portrait'
import type { Measured } from './multiView'

const {clamp,lerp,smoothstep}=MathUtils
type Grid=ReturnType<typeof scalpGrid>
export type RegisteredView={frame:Outline, u:Vector3,v:Vector3,w:Vector3, x:number,y:number, sx:number,sy:number,
  face?:[Float32Array,Float32Array],rim?:{x:number,y:number}[]}
type View=RegisteredView
export type Plane={axis:Vector3,limit:number}
export type Shell={pos:number[],paint:Uint8ClampedArray,views:number,error:number[]}

// In the calibrated views the projected facial oval belongs to the portrait.
// Exclude its entire span, with a margin, to avoid printing eyebrows or eyes
// on the side of the head. Coordinates here refer to the bounded mask only.
function camera(view:Measured,frame:Outline):View{
 const {u,v,w,origin,center,s}=view.camera
 const kx=frame.w/view.image.width,ky=frame.h/view.image.height
 const lo=new Float32Array(frame.h).fill(frame.w),hi=new Float32Array(frame.h)
 for(let k=0;k<oval.length;k++){
  const a=view.points[oval[k]],b=view.points[oval[(k+1)%oval.length]]
  const start=Math.max(0,Math.floor(frame.h*Math.min(a.y,b.y)))
  const end=Math.min(frame.h-1,Math.ceil(frame.h*Math.max(a.y,b.y)))
  for(let j=start;j<=end;j++){
   const x=frame.w*lerp(a.x,b.x,clamp((j/frame.h-a.y)/(b.y-a.y||1),0,1))
   lo[j]=Math.min(x,lo[j]);hi[j]=Math.max(x,hi[j])
  }
 }
 return {frame,u,v,w,x:(origin.x-center.dot(u)*s)*kx,y:(center.dot(v)*s-origin.y)*ky,
  sx:s*kx,sy:s*ky,face:[lo,hi],rim:oval.map(i=>({x:view.points[i].x*frame.w,y:view.points[i].y*frame.h}))}
}

// There are no facial landmarks behind the head. Register that silhouette
// by its own crown and median breadth, using the frontal fit for scale.
function behind(frame:Outline,reg:RearRegistration,top:number,breadth:number):View{
 const scale=reg.width*frame.w/breadth
 return {frame,u:new Vector3(-1,0,0),v:new Vector3(0,1,0),w:new Vector3(0,0,-1),
  x:reg.cx*frame.w,y:reg.top*frame.h+top*scale,sx:scale,sy:scale}
}

// Each observed outline supplies supporting planes in head space. Cut the
// samples off above the ears. Ignore clipped rows and isolated flyaways.
function support(view:View){
 const {frame,u,v,x,y,sx,sy}=view,edge:number[]=[]
 for(let j=3;j<Math.min(frame.h-2,y-4*sy);j++){
  const span=frame.span(x,j)
  if(!span||span.width<10*sx||span.width>235*sx)continue
  edge.push((span.l-x)/sx,(y-j)/sy,(span.r-x)/sx,(y-j)/sy)
 }
 if(edge.length<4*55*sy)return []
 const planes:Plane[]=[]
 for(let i=-10;i<=10;i++){
  const angle=i*Math.PI/21,a=Math.sin(angle),b=Math.cos(angle)
  const samples:number[]=[]
  for(let j=0;j<edge.length;j+=2)samples.push(edge[j]*a+edge[j+1]*b)
  samples.sort((p,q)=>q-p)
  const limit=samples[2]
  if(limit>55&&limit<160)planes.push({axis:u.clone().multiplyScalar(a).addScaledVector(v,b),limit})
 }
 return planes.length>=15?planes:[]
}

function projected(p:number[],i:number,n:Vector3){
 return p[i]*n.x+p[i+1]*n.y+p[i+2]*n.z
}
function extent(p:number[],n:Vector3){
 let far=-Infinity
 for(let i=0;i<p.length;i+=3)if(p[i+1]>0)far=Math.max(far,projected(p,i,n))
 return far
}

function consistentPlanes(pos:number[],planes:Plane[]){
 return planes.filter(p=>Math.abs(p.limit-extent(pos,p.axis))<=27)
}

// Constrain the update on the actual two triangles per UV cell, including
// the duplicated meridian. Degenerate triangles at the pole have no normal.
function preservesWinding(base:number[],next:number[],C:number,R:number){
 const edge=new Vector3(),other=new Vector3(),origin=new Vector3()
 const n0=new Vector3(),n1=new Vector3()
 function normal(p:number[],a:number,b:number,c:number,n:Vector3){
  origin.fromArray(p,a)
  return n.crossVectors(edge.fromArray(p,b).sub(origin),other.fromArray(p,c).sub(origin))
 }
 function valid(a:number,b:number,c:number){
  normal(base,a,b,c,n0)
  return n0.lengthSq()<1e-10||n0.dot(normal(next,a,b,c,n1))>.05*n0.lengthSq()
 }
 for(let j=0;j<R;j++)for(let k=0;k<C;k++){
  const a=3*(j*(C+1)+k),b=a+3*(C+1)
  if(!valid(a,a+3,b)||!valid(a+3,b+3,b))return false
 }
 return true
}

// Relax the upper skull towards the visual hull. The face border is locked
// and displacement is smooth over a band, so neither seams nor independent
// bumps at individual sampled rays are introduced. Never move a vertex by
// more than 16 model millimetres. Reject a pass that made the fit worse.
export function fitShell({C,R,pos}:Pick<Grid,'C'|'R'|'pos'>,observations:Plane[]){
 const planes=consistentPlanes(pos,observations)
 if(planes.length<12)return
 const score=(p:number[])=>planes.reduce((sum,q)=>sum+Math.abs(q.limit-extent(p,q.axis)),0)/planes.length
 const initial=score(pos)
 let best=pos,last=initial
 for(let iter=0;iter<4;iter++){
  const support=planes.map(p=>extent(best,p.axis))
  const next=best.slice()
  for(let j=1;j<R;j++)for(let k=0;k<=C;k++){
   const i=3*(j*(C+1)+k)
   const freedom=smoothstep(j/R,0,.16)*smoothstep(pos[i+1],-4,32)
   if(!freedom)continue
   let x=0,y=0,z=0,total=.16
   for(let p=0;p<planes.length;p++){
    const {axis,limit}=planes[p]
    const gap=support[p]-projected(best,i,axis)
    if(gap>34)continue
    const w=1-smoothstep(gap,0,34)
    const shift=w*(limit-support[p])
    x+=axis.x*shift;y+=axis.y*shift;z+=axis.z*shift;total+=w
   }
   const scale=freedom*.75/total
   x=x*scale+best[i]-pos[i];y=y*scale+best[i+1]-pos[i+1];z=z*scale+best[i+2]-pos[i+2]
   const bound=16/Math.max(16,Math.hypot(x,y,z))
   next[i]=pos[i]+bound*x;next[i+1]=pos[i+1]+bound*y;next[i+2]=pos[i+2]+bound*z
  }
  let retries=0
  while(!preservesWinding(pos,next,C,R)){
   if(++retries>5)return {pos:best,error:[initial,last]}
   for(let i=0;i<next.length;i++)next[i]=(next[i]+best[i])*.5
  }
  const error=score(next)
  if(!(error<last))break
  best=next;last=error
 }
 return {pos:best,error:[initial,last]}
}

// Register the visible sideburn and jaw strip to the actual near-side
// landmarks. A global weak-perspective fit can miss the ear by several
// pixels. Project *displacements* from the measured rim instead. Stop
// just in front of the cartilage, which has its own mesh and colour.
function sideStrip(grid:Grid,pos:number[],views:View[]){
 const {C}=grid
 const left=views.find(v=>v.rim&&v.w.x>.27)
 const right=views.find(v=>v.rim&&v.w.x<-.27)
 const origin=new Vector3(),next=new Vector3()
 return Array.from({length:1024},(_,i)=>{
  const u=i*36/1023,k=Math.floor(u),h=Math.min(u,36-u)
  const view=u<18?left:right
  if(!view?.rim||h<=3||h>=15)return
  const a=view.rim[k],b=view.rim[k+1],frac=u-k
  const col=i*C/1023,lo=Math.floor(col)*3
  origin.fromArray(pos,lo).lerp(next.fromArray(pos,lo+3),col%1)
  const dx=lerp(a.x,b.x,frac)-view.sx*origin.dot(view.u)-view.x
  const dy=lerp(a.y,b.y,frac)+view.sy*origin.dot(view.v)-view.y
  const residual=Math.hypot(dx/view.sx,dy/view.sy)
  const weight=smoothstep(h,3,5)*(1-smoothstep(h,13,15))*(1-smoothstep(residual,8,18))
  if(!weight)return
  const ear=smoothstep(h,5,7)*(1-smoothstep(h,10,12))
  return {view,dx,dy,weight,limit:lerp(.28,.083,ear)}
 })
}

// Bake camera-facing samples onto the fitted UV grid while the masks exist.
// Nothing here runs in the game's render loop. The raw frames are discarded.
function projectHair(grid:Grid,pos:number[],views:View[]){
 const {C,R}=grid
 const w=1024,h=512,paint=new Uint8ClampedArray(w*h*4)
 // Blend by smooth grid normals. Per-triangle normals stamp angular patches
 // into the colour atlas, especially where two camera projections meet.
 const du=new Vector3(),dv=new Vector3(),normal=new Vector3(),p=new Vector3()
 const normals=new Float32Array(pos.length)
 const strip=sideStrip(grid,pos,views)
 const stride=3*(C+1)
 for(let r=0;r<=R;r++)for(let c=0;c<=C;c++){
  const k=r*stride+3*c
  du.fromArray(pos,c===C?k-3*(C-1):k+3).sub(p.fromArray(pos,c===0?k+3*(C-1):k-3))
  dv.fromArray(pos,r===R?k:k+stride).sub(p.fromArray(pos,r===0?k:k-stride))
  normal.crossVectors(du,dv).normalize().toArray(normals,k)
 }
 for(let j=0;j<h-1;j++){
  const v=j/(h-1),row=v*R,r=Math.floor(row),fy=row-r
  for(let i=0;i<w;i++){
   const a=i*C/(w-1),c=Math.min(C-1,Math.floor(a)),fx=a-c
   const k=3*(r*(C+1)+c),b=k+3*(C+1)
   const side=strip[i]
   if(!side&&Math.max(pos[k+1],pos[k+4],pos[b+1],pos[b+4])< -96)continue
   for(let n=0;n<3;n++){
    const l=pos[k+n],m=pos[k+n+3],o=pos[b+n],q=pos[b+n+3]
    p.setComponent(n,lerp(lerp(l,m,fx),lerp(o,q,fx),fy))
    normal.setComponent(n,lerp(lerp(normals[k+n],normals[k+n+3],fx),
     lerp(normals[b+n],normals[b+n+3],fx),fy))
   }
   normal.normalize()
   // Continue around the mastoid and down the nape. Do not project
   // through the underside of the jaw or onto the portrait seam.
   const rear=smoothstep(-p.z,10,64)
   const blend=smoothstep(p.y,-60-36*rear,-26-31*rear)*smoothstep(v,.012,.088)
   const off=4*(j*w+i)
   if(side&&v<side.limit){
    const {view,dx,dy,weight,limit}=side
    const fade=1-smoothstep(v,limit*.45,limit)
    const x=view.x+view.sx*p.dot(view.u)+dx*fade,y=view.y-view.sy*p.dot(view.v)+dy*fade
    const sample=view.frame.sample(x,y)
    if(sample){
     paint[off]=sample[0];paint[off+1]=sample[1];paint[off+2]=sample[2]
     paint[off+3]=232*weight*fade
    }
   }
   if(!blend||paint[off+3]>=228)continue
   let red=0,green=0,blue=0,sum=0
   for(const view of views){
    const incidence=normal.dot(view.w)
    if(incidence<=.10)continue
    // The physical ears are rendered separately. Under the ear only
    // accept a back view, never a copy of the photographed ear.
    const temple=view.face?smoothstep(p.y,-2,17):1-smoothstep(Math.abs(p.x),64,79)*(1-smoothstep(p.y,-1,18))
    if(!temple)continue
    const x=view.x+view.sx*p.dot(view.u),y=view.y-view.sy*p.dot(view.v)
    const row=Math.floor(y)
    // Feather the edges of each camera's contribution in model units.
    const gap=view.face?Math.max(view.face[0][row]-x,x-view.face[1][row]):Infinity
    if(!(gap>3))continue
    const color=view.frame.sample(x,y)
    if(!color)continue
    const margin=Math.max(3,5*view.sx)
    const inside=view.frame.inside
    const inset=inside(x-margin,y)&&inside(x+margin,y)&&inside(x,y-margin)&&inside(x,y+margin)
    const weight=temple*smoothstep(incidence,.10,.82)*smoothstep(gap,3,3+12*view.sx)*(inset?1:.13)
    red+=color[0]*weight;green+=color[1]*weight;blue+=color[2]*weight;sum+=weight
   }
   if(!sum)continue
   const alpha=blend*249*smoothstep(sum,0,.46)*(1-paint[off+3]/255)
   const total=paint[off+3]+alpha
   if(total>0){
    paint[off]=lerp(paint[off],red/sum,alpha/total)
    paint[off+1]=lerp(paint[off+1],green/sum,alpha/total)
    paint[off+2]=lerp(paint[off+2],blue/sum,alpha/total)
    paint[off+3]=total
   }
  }
 }
 return paint
}

export function mapHead(surface:Surface,photos:Measured[],frames:Map<HTMLCanvasElement,Outline>,rear?:HTMLCanvasElement):Shell|undefined{
 const grid=scalpGrid(surface,'photo')
 const views:View[]=[],registered:View[]=[],planes:Plane[]=[]
 function add(view?:View){
  if(!view)return
  registered.push(view)
  const fitted=consistentPlanes(grid.pos,support(view))
  // A misregistered camera must not paint over a sound fit from other views.
  if(fitted.length>=12){views.push(view);planes.push(...fitted)}
 }
 for(const photo of photos){
  const frame=frames.get(photo.image)
  if(frame)add(camera(photo,frame))
 }
 const back=rear&&frames.get(rear)
 const reg=surface.rear?.registration
 const top=surface.crown?surface.points[10].y+surface.crown.rise:113*grid.rise
 if(back&&reg)add(behind(back,reg,top,164*grid.rearWidth))
 if(surface.neck)Object.assign(surface.neck,wrapNeck(surface.neck,registered,surface.skin))
 if(!surface.crown&&!reg)return
 const fit=fitShell(grid,planes)
 if(!fit)return
 return {...fit,views:views.length,paint:projectHair(grid,fit.pos,views)}
}
