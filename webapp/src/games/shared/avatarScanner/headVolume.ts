import {earSetback} from './earFit'
import {observedHairConfidence} from './hairlineEvidence'
import {sourcePatch} from './sourcePatch'
import {anatomicalSection} from './anatomicalSection'
import { MathUtils, Vector3 } from 'three'
import { oval, type Outline } from './outline'
import {wrapNeck,photographicNeckSeed} from './neckWrap'
import {registerRearOblique,type RearObliqueInput} from './rearOblique'
import { scalpGrid, type Surface, type RearRegistration } from './portrait'
import type { Calibrated, MultiSurface } from './multiView'
import topology from './topology'

const {clamp,lerp,smoothstep}=MathUtils
type Grid=ReturnType<typeof scalpGrid>
export type RegisteredView={frame:Outline, u:Vector3,v:Vector3,w:Vector3, x:number,y:number, sx:number,sy:number,
  face?:[Float32Array,Float32Array],rim?:{x:number,y:number}[]}
type View=RegisteredView & {extra?:boolean;rearOblique?:boolean;detail?:ReturnType<typeof hairPatch>}
type Direction=Calibrated['direction']|'rear'
export type Plane={axis:Vector3,limit:number}
export type Shell={pos:number[],paint:Uint8ClampedArray,views:number,error:number[],profileViews?:number}

// In the calibrated views the projected facial oval belongs to the portrait.
// Exclude its entire span, with a margin, to avoid printing eyebrows or eyes
// on the side of the head. Coordinates here refer to the bounded mask only.
function camera(view:Calibrated,frame:Outline):View{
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
  // For steep profiles the projected eye-origin falls near/outside the forehead; use
  // an interior cranial seed without changing the registered measurement origin.
  const strong=!!(view.extra||view.rearOblique)&&Math.abs(view.w.x)>.68
  const anchor=strong?x-45*sx*u.z:x
  const span=frame.span(anchor,j)
  if(!span||span.width<10*sx||span.width>(strong?275:235)*sx)continue
  edge.push((span.l-x)/sx,(y-j)/sy,(span.r-x)/sx,(y-j)/sy)
 }
 if(edge.length<4*55*sy)return []
 const planes:Plane[]=[]
 for(let i=-20;i<=20;i++){
  const angle=i*Math.PI/41,a=Math.sin(angle),b=Math.cos(angle)
  const samples:number[]=[]
  for(let j=0;j<edge.length;j+=2)samples.push(edge[j]*a+edge[j+1]*b)
  samples.sort((p,q)=>q-p)
  const limit=samples[Math.max(2,Math.floor(samples.length*.008))]
  if(limit>55&&limit<160)planes.push({axis:u.clone().multiplyScalar(a).addScaledVector(v,b),limit})
 }
 return planes.length>=((view.extra||view.rearOblique)&&Math.abs(view.w.x)>.68?27:29)?planes:[]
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
 const offsets=new Float32Array(pos.length),stride=3*(C+1)
 // A contour is reliable along the tangent, not deep inside the skull.
 // Limit its influence to roughly the maximum allowed displacement.
 const band=18
 let best=pos,last=initial
 for(let iter=0;iter<4;iter++){
  const support=planes.map(p=>extent(best,p.axis))
  for(let j=1;j<R;j++)for(let k=0;k<=C;k++){
   const i=3*(j*(C+1)+k)
   const freedom=smoothstep(j/R,0,.16)*smoothstep(pos[i+1],-4,32)
   if(!freedom)continue
   let x=0,y=0,z=0,total=.16,peak=0
   for(let p=0;p<planes.length;p++){
    const {axis,limit}=planes[p]
    const gap=support[p]-projected(best,i,axis)
    if(gap>=band)continue
    const w=1-smoothstep(gap,0,band)
    peak=Math.max(peak,w)
    const shift=w*(limit-support[p])
    x+=axis.x*shift;y+=axis.y*shift;z+=axis.z*shift;total+=w
   }
   // Keep the strongest confidence after averaging. Even at the crown,
   // the only observation of a vertex may be a grazing side view.
   const scale=freedom*.75*peak/total
   x=x*scale+best[i]-pos[i];y=y*scale+best[i+1]-pos[i+1];z=z*scale+best[i+2]-pos[i+2]
   const bound=16/Math.max(16,Math.hypot(x,y,z))
   offsets[i]=bound*x;offsets[i+1]=bound*y;offsets[i+2]=bound*z
  }
  // Diffuse only the correction, never the measured scalp. Both copies
  // of the UV seam use the same neighbours. The face and pole stay fixed.
  const next=pos.slice()
  for(let j=1;j<R;j++)for(let k=0;k<=C;k++){
   const i=j*stride+3*k
   const left=k===0?3*(C-1):-3,right=k===C?-3*(C-1):3
   const weight=.8*smoothstep(pos[i+1],0,32)
   for(let n=i;n<i+3;n++){
    const mean=.25*(offsets[n+left]+offsets[n+right]+offsets[n-stride]+offsets[n+stride])
    next[n]+=lerp(offsets[n],mean,weight)
   }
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

// A convex hull fitted to the crown cannot follow the inward curve between
// the ear and nape. Sample the actual projected rear boundary at several
// heights instead. Measurements are in eye-relative mm. Only the sagittal
// depth is free, so neither the frontal nor the rear elevation can change.
type SkullGrid=Pick<Grid,'C'|'R'|'pos'>
const heights=[-65,-50,-35,-20,-5,10,25]
function profileBands(view:View,pos:number[]){
 const {w,u,v,frame,x,y,sx,sy}=view
 if(!view.face||Math.abs(w.x)<.35||v.y<.82||Math.abs(u.z)<.3)return
 const sign=Math.sign(w.x)
 const bins=heights.map(()=>({extent:-Infinity,height:0}))
 // Project onto a row passing through the middle of the skull. This
 // accounts for a camera roll and pitch without misreading them as taper.
 const levels=heights.map(h=>v.y*h-55*v.z)
 for(let i=0;i<pos.length;i+=3){
  if(pos[i+2]>-12)continue
  const h=projected(pos,i,v),edge=sign*projected(pos,i,u)
  for(let k=0;k<levels.length;k++)if(Math.abs(h-levels[k])<4&&edge>bins[k].extent){
   bins[k]={extent:edge,height:h}
  }
 }
 const samples=bins.map(({extent,height})=>{
  if(!Number.isFinite(extent))return
  const row=y-height*sy,mid=x+sx*(height*u.y-55*w.x)/v.y
  const observed:number[]=[]
  for(let j=-3;j<=3;j++){
   const span=frame.span(mid,row+j*sy)
   if(!span)continue
   const edge=sign>0?span.r:span.l
   const support=sign*(edge-x)/sx
   if(Math.abs(support-extent)<=14&&span.width>=74*sx&&span.width<=238*sx)observed.push(support)
  }
  if(observed.length<5)return
  observed.sort((a,b)=>a-b)
  if(observed[observed.length-2]-observed[1]>8)return
  return observed[observed.length>>1]-extent
 })
 return {samples,sign,confidence:Math.abs(w.x)}
}

export function fitNape(grid:SkullGrid,views:View[]){
 const {pos,C,R}=grid
 const profiles=views.map(v=>profileBands(v,pos))
 // Prefer the registered stronger profile for each band, but only
 // where bilateral evidence agrees. If two same-side views disagree
 // substantially, that band lacks reliable shape evidence.
 const best=(sign:number,i:number)=>{
  const candidates=profiles.filter(p=>p?.sign===sign&&p.samples[i]!==undefined).sort((a,b)=>b!.confidence-a!.confidence)
  if(!candidates.length)return undefined
  const first=candidates[0]!,sample=first.samples[i]!
  const coherent=candidates.filter(p=>Math.abs(p!.samples[i]!-sample)<=6)
  if(candidates.length>1&&coherent.length===1)return undefined
  const total=coherent.reduce((n,p)=>n+p!.confidence,0)
  return coherent.reduce((n,p)=>n+p!.confidence*p!.samples[i]!,0)/total
 }
 const paired=heights.map((_,i)=>{
  const l=best(1,i),r=best(-1,i)
  return l!==undefined&&r!==undefined&&Math.abs(l-r)<6?(l+r)*.5:undefined
 })
 if(paired.filter(v=>v!==undefined).length<3)return pos
 // Spread coherent measurements over neighbouring bands. Never pull the
 // skull out to a single noisy point on the silhouette or an isolated ear.
 const valid=paired.map((d,i)=>{
  if(d===undefined)return 0
  const l=paired[i-1],r=paired[i+1]
  if(l===undefined&&r===undefined)return 0
  return clamp(.5*d+.25*((l??d)+(r??d)),-8,8)
 })
 // Soften discontinuities at missing or clipped rows. A 15 mm gap between
 // two otherwise good samples must not become a dent behind the ear.
 const shifts=valid.map((d,i)=>(
  (valid[i-2]??valid[0])+4*(valid[i-1]??d)+6*d+
  4*(valid[i+1]??d)+(valid[i+2]??valid[valid.length-1])
 )/16)
 const candidate=pos.slice()
 for(let j=1;j<=R;j++)for(let k=0;k<=C;k++){
  const i=3*(j*(C+1)+k),y=pos[i+1],z=pos[i+2]
  const influence=smoothstep(-z,15,60)*smoothstep(y,-70,-35)*(1-smoothstep(y,0,32))
  if(!influence)continue
  candidate[i+2]-=influence*anatomicalSection(shifts,(y-heights[0])/15)
 }
 for(let attempt=0;attempt<4;attempt++){
  if(preservesWinding(pos,candidate,C,R))return candidate
  for(let i=2;i<pos.length;i+=3)candidate[i]=.5*(candidate[i]+pos[i])
 }
 return pos
}


// Local measured surface regularization at the occiput. The fitted upper
// hull can move while the last ring/pole is fixed, producing an artificial
// transverse crease. Fit a tangent plane to neighbouring 4 mm spatial
// samples, not to UV ring density. Only Z changes and only in the posterior
// region; the measured frontal width, height and portrait seam stay fixed.
export function regularizeOcciput(grid:SkullGrid){
 const {C,R,pos}=grid,stride=C+1,cell=4,radius=18
 const key=(x:number,y:number)=>Math.floor(x/cell)+':'+Math.floor(y/cell)
 const bins=new Map<string,{x:number,y:number,z:number,count:number}>()
 for(let row=Math.floor(R*.6);row<=R;row++)for(let col=0;col<(row===R?1:C);col++){
  const i=3*(row*stride+col),x=pos[i],y=pos[i+1],z=pos[i+2]
  if(z>-48)continue
  const k=key(x,y),b=bins.get(k)
  if(b){b.x+=x;b.y+=y;b.z+=z;b.count++}else bins.set(k,{x,y,z,count:1})
 }
 const samples=[...bins.values()].map(b=>({x:b.x/b.count,y:b.y/b.count,z:b.z/b.count}))
 if(samples.length<40)return pos
 const candidate=pos.slice()
 for(let row=Math.floor(R*.62);row<=R;row++)for(let col=0;col<=C;col++){
  const i=3*(row*stride+col),x=pos[i],y=pos[i+1],z=pos[i+2]
  const fade=smoothstep(row/R,.62,.80)*smoothstep(-z,48,78)
  if(!fade)continue
  let w=0,mx=0,my=0,mz=0,xx=0,xy=0,yy=0,xz=0,yz=0
  for(const p of samples){
   const a=p.x-x,b=p.y-y,d=a*a+b*b
   if(d>=radius*radius)continue
   const q=(1-d/(radius*radius))**2
   w+=q;mx+=q*a;my+=q*b;mz+=q*p.z;xx+=q*a*a;xy+=q*a*b;yy+=q*b*b;xz+=q*a*p.z;yz+=q*b*p.z
  }
  if(w<2)continue
  mx/=w;my/=w;mz/=w
  xx=xx/w-mx*mx;xy=xy/w-mx*my;yy=yy/w-my*my;xz=xz/w-mx*mz;yz=yz/w-my*mz
  const det=xx*yy-xy*xy
  if(det<1e-4)continue
  const ax=(xz*yy-yz*xy)/det,ay=(yz*xx-xz*xy)/det,estimate=mz-ax*mx-ay*my
  if(Number.isFinite(estimate))candidate[i+2]+=clamp(estimate-z,-4,4)*fade*.85
 }
 // UV seam and rear pole must remain one watertight geometric position.
 for(let row=0;row<=R;row++){
  const begin=3*row*stride
  candidate[begin+3*C+2]=candidate[begin+2]
 }
 const pole=3*R*stride
 for(let col=1;col<=C;col++)candidate[pole+col*3+2]=candidate[pole+2]
 if(!preservesWinding(pos,candidate,C,R))return pos
 return candidate
}

// A silhouette constrains the width but not the angle where the portrait
// meets the skull. Continue its tangent around the temples and jaw, then
// return to the independently fitted hull.
export function fitTemples({pos,C,R}:SkullGrid,points:Vector3[]){
 const normals=points.map(()=>new Vector3())
 const d=new Vector3(),n=new Vector3(),anchor=new Vector3()
 for(let i=0;i<topology.faces.length;i+=3){
  const a=topology.faces[i],b=topology.faces[i+1],c=topology.faces[i+2]
  n.subVectors(points[b],points[a]).cross(d.subVectors(points[c],points[a]))
  normals[a].add(n);normals[b].add(n);normals[c].add(n)
 }
 for(const v of normals)v.normalize()
 const candidate=pos.slice(),stride=3*(C+1),end=Math.floor(.4*R)
 for(let col=1;col<C;col++){
  const u=col*oval.length/C,k=Math.floor(u),h=Math.min(u,oval.length-u)
  const jaw=smoothstep(h,8,10)
  const weight=smoothstep(h,.5,2)
  if(!weight)continue
  n.copy(normals[oval[k]]).lerp(normals[oval[(k+1)%oval.length]],u-k).normalize()
  anchor.fromArray(pos,3*col)
  // Cubic Hermite along the surface normal. At the face the normal
  // displacement and slope vanish. At the second control ring they
  // match the photographed hull, including its change of direction.
  const offset=(row:number)=>d.fromArray(pos,3*col+row*stride).sub(anchor).dot(n)
  const height=offset(end),slope=(offset(end+1)-offset(end-1))*end*.5
  for(let row=1;row<end;row++){
   const i=3*col+row*stride,t=row/end
   const target=t*t*((3-2*t)*height+(t-1)*slope)
   d.fromArray(pos,i).sub(anchor)
   const projected=d.dot(n)
   const brow=6*Math.tanh((target-projected)/6)
   // A long continuation would inflate the chin and extend into the neck.
   // Use the local tangent just inside the jaw. Measure distance from the
   // rim in mm because scalp grid cells widen towards the chin.
   const lower=-3.5*Math.tanh(projected/3.5)*(1-smoothstep(d.length(),3,20))
   const shift=weight*lerp(brow,lower,jaw)
   d.fromArray(pos,i).addScaledVector(n,shift).toArray(candidate,i)
  }
 }
 for(let pass=0;pass<4;pass++){
  if(preservesWinding(pos,candidate,C,R))return candidate
  for(let i=0;i<pos.length;i++)candidate[i]=lerp(pos[i],candidate[i],.5)
 }
 return pos
}

// Register the visible sideburn and jaw strip to the actual near-side
// landmarks. A global weak-perspective fit can miss the ear by several
// pixels. Project *displacements* from the measured rim instead. Stop
// just in front of the cartilage, which has its own mesh and colour.
function sideStrip(grid:Grid,pos:number[],views:View[],ears:Surface['ears']){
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
  const fit=u<18?ears?.left:ears?.right
  // Stop at the front of this ear, accounting for its fitted setback.
  // Keep a narrow margin for an uncertain or hidden ear.
  let stop=.083
  if(fit?.oblique&&ear){
   const cheek=oval.indexOf(u<18?454:234)*C/oval.length
   const front=-earSetback(fit,pos[3*cheek+2])+.41*fit.breadth
   const stride=3*(C+1)
   for(let row=1;row<=grid.R*.32;row++){
    const at=row*stride+lo+2
    if(lerp(pos[at],pos[at+3],col%1)<front)break
    stop=Math.max(stop,row/grid.R)
   }
  }
  return {view,dx,dy,weight,limit:lerp(.28,stop,ear),chin:view.rim[18].y-6*view.sy}
 })
}

// The 640px silhouette is for registration. Read just the photographed
// region the camera sees most directly, once per accepted view. Limit the
// rear and each oblique to 1.5 MiB each and the hairline to 0.75 MiB.
function hairPatch(view:RegisteredView,image:HTMLCanvasElement,direction:Direction,rise?:number){
 const {frame,rim,sx,sy,w}=view
 const kx=image.width/frame.w,ky=image.height/frame.h
 if(Math.min(kx,ky)<1.25)return
 let patch
 if(direction==='rear'){
  // The rear registration maps eye level to view.y. Include the nape
  // and leave the side of the skull to the angled cameras.
  patch=sourcePatch(image,view.x*kx,(view.y-27*sy)*ky,154*sx*kx,202*sy*ky)
 }else if(direction==='front'){
  if(!rise||!rim)return
  const hairline=rim[0]
  patch=sourcePatch(image,(hairline.x+view.u.y*rise*sx*.5)*kx,
   (hairline.y-view.v.y*rise*sy*.5)*ky,148*sx*kx,Math.min(384,(rise+36)*sy*ky))
 }else{
  if(!rim||Math.abs(w.x)<=.27)return
  const cheek=rim[w.x>0?8:28]
  patch=sourcePatch(image,(cheek.x+Math.sign(w.x)*sx*21)*kx,(cheek.y-sy*10)*ky,112*sx*kx,208*sy*ky)
 }
 if(patch)return {patch,kx,ky,direction}
}

// Only refine a pixel if all four taps pass the original foreground
// test. Fade the crop border and reject partial transparency.
function hairSample({frame,detail}:View,x:number,y:number){
 const axial=detail?.direction==='front'||detail?.direction==='rear'
 const patch=detail?.patch
 const px=detail?x*detail.kx-detail.patch.x-.5:0,py=detail?y*detail.ky-detail.patch.y-.5:0
 if(axial&&patch&&(px<=0||py<=0||px>=patch.width-1||py>=patch.height-1))return frame.sample(x,y)
 const i=Math.floor(x-.5),j=Math.floor(y-.5)
 const a=frame.sample(i,j),b=frame.sample(i+1,j),c=frame.sample(i,j+1),d=frame.sample(i+1,j+1)
 if(!a||!b||!c||!d)return frame.sample(x,y)
 const fine=detail&&detail.patch(x*detail.kx,y*detail.ky)
 let weight=0
 if(fine&&patch){
  weight=smoothstep(Math.min(px,py,patch.width-1-px,patch.height-1-py),0,12)
  if(weight===1)return fine
 }
 if(axial){
  const base=frame.sample(x,y)
  if(!fine||!base)return base
  return [lerp(base[0],fine[0],weight),lerp(base[1],fine[1],weight),lerp(base[2],fine[2],weight)]
 }
 const u=x-i-.5,v=y-j-.5,rgb=[]
 for(let k=0;k<3;k++){
  const base=lerp(lerp(a[k],b[k],u),lerp(c[k],d[k],u),v)
  rgb.push(fine?lerp(base,fine[k],weight):base)
 }
 return rgb
}

// Bake camera-facing samples onto the fitted UV grid while the masks exist.
// Nothing here runs in the game's render loop. The raw frames are discarded.
function projectHair(grid:Grid,pos:number[],views:View[],ears:Surface['ears'],skin:number[],hair?:number[]){
 const {C,R}=grid
 const w=1024,h=512,paint=new Uint8ClampedArray(w*h*4)
 // Blend by smooth grid normals. Per-triangle normals stamp angular patches
 // into the colour atlas, especially where two camera projections meet.
 const du=new Vector3(),dv=new Vector3(),normal=new Vector3(),p=new Vector3()
 const normals=new Float32Array(pos.length)
 const strip=sideStrip(grid,pos,views,ears)
 const axialRear=views.find(view=>!view.face&&!view.rearOblique&&view.w.z<-.96)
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
   if(side&&v<side.limit&&p.y> -105){
    const {view,dx,dy,weight,limit}=side
    const fade=1-smoothstep(v,limit*.45,limit)
    const x=view.x+view.sx*p.dot(view.u)+dx*fade,y=view.y-view.sy*p.dot(view.v)+dy*fade
    const sample=y<side.chin?hairSample(view,x,y):undefined
    if(sample){
     paint[off]=sample[0];paint[off+1]=sample[1];paint[off+2]=sample[2]
     // Feather the last millimetres of the side photo into the neck.
     // Its lower crop can cut diagonally across a bearded jaw.
     paint[off+3]=232*weight*fade*smoothstep(p.y,-105,-99)*smoothstep((side.chin-y)/view.sy,0,4)
    }
   }
   if(!blend||paint[off+3]>=228)continue
   // The axial back photo actually observes the occiput. Oblique views
   // at these pixels mostly see grazing hair or hidden skin; averaging
   // them creates stretched bands near the UV pole. Prefer the axial
   // photo only inside its central foreground, feathered at the sides.
   const rearWeight=axialRear?smoothstep(-p.z,55,90)*(1-smoothstep(Math.abs(p.x),36,62))*
    Math.max(smoothstep(-normal.z,.38,.82),smoothstep(v,.73,.92))*smoothstep(p.y,-78,-52):0
   const rearSample=rearWeight>.01&&axialRear?hairSample(axialRear,
    axialRear.x+axialRear.sx*p.dot(axialRear.u),axialRear.y-axialRear.sy*p.dot(axialRear.v)):undefined
   if(rearSample&&rearWeight>.995){paint[off]=rearSample[0];paint[off+1]=rearSample[1];paint[off+2]=rearSample[2];paint[off+3]=Math.max(paint[off+3],249*blend);continue}
   let red=0,green=0,blue=0,sum=0
   for(const view of views){
    const incidence=normal.dot(view.w)
    if(incidence<=.10)continue
    // Continue the temple down to the top of the measured ear. In the
    // rear photo the helix overlaps the skull outline. Feather in the
    // adjacent hair just inside that outline instead of duplicating it.
    const ear=p.x>0?ears?.left:ears?.right
    const top=ear?.oblique?clamp(ear.centerY+ear.height*.5+1,1,11):2
    const temple=ear?.oblique?smoothstep(p.y,top-4,top+6):smoothstep(p.y,0,13)
    const lateral=(1-temple)*smoothstep(Math.abs(p.x),60,77)
    const behind=view.face?0:lateral*smoothstep(-p.z,24,55)
    const clear=view.face?temple:1-lateral+behind
    if(!clear)continue
    const insetX=view.face?0:smoothstep(Math.abs(p.x),49,74)*8*(1-smoothstep(p.y,2,30))
    // The upper helix and the hair above it may project onto the same
    // pixels. Continue only the hair down to the separate ear geometry.
    const insetY=view.face&&ear?.oblique?8*smoothstep(Math.abs(p.x),58,74)*(1-smoothstep(p.y,top,top+21)):0
    const x=view.x+view.sx*(p.dot(view.u)+Math.sign(p.x)*insetX),y=view.y-view.sy*(p.dot(view.v)+insetY)
    const row=Math.floor(y)
    // Feather the edges of each camera's contribution in model units.
    const gap=view.face?Math.max(view.face[0][row]-x,x-view.face[1][row]):Infinity
    if(!(gap>3))continue
    const axial=view.detail?.direction==='rear'||view.detail?.direction==='front'
    const color=axial||view.rim&&Math.abs(p.x)>48&&p.y<68&&p.z> -40?
     hairSample(view,x,y):view.frame.sample(x,y)
    if(!color)continue
    // A rear oblique may see the ear through the hair silhouette. Discard
    // skin-like taps here; the separate fitted ear and neck own those colours.
    if(view.rearOblique){const light=(color[0]+color[1]+color[2])/(skin[0]+skin[1]+skin[2]+1);if(light>.48&&light<1.5&&Math.hypot(color[0]-light*skin[0],color[1]-light*skin[1],color[2]-light*skin[2])<55)continue}
    // At grazing incidence, a single rear texel would be magnified into a
    // streak across the mastoid. Filter a small foreground-only footprint.
    const filter=behind*(1-smoothstep(incidence,.38,.76))
    let r=color[0],g=color[1],b=color[2]
    if(filter>.02){
     let count=1
     for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      if(!i&&!j)continue
      const tap=view.frame.sample(x+i*view.sx*1.9,y+j*view.sy*1.9)
      if(!tap)continue
      r+=tap[0];g+=tap[1];b+=tap[2];count++
     }
     r=lerp(color[0],r/count,filter);g=lerp(color[1],g/count,filter);b=lerp(color[2],b/count,filter)
    }
    const margin=Math.max(3,5*view.sx)
    const inside=view.frame.inside
    const inset=inside(x-margin,y)&&inside(x+margin,y)&&inside(x,y-margin)&&inside(x,y+margin)
    // Steep profiles can place the helix above the predicted ear. Keep extra
    // paint on the crown until a measured ear mask authorizes the mastoid.
    // Lower rear obliques may contribute actual hair only well behind
    // the helix; never project a skin-like duplicate ear onto the skull.
    const lowerHair=hair&&view.rearOblique?observedHairConfidence(color,hair,skin)*
     smoothstep(-p.z,41,68)*smoothstep(p.y,-68,-52)*(1-smoothstep(Math.abs(p.x),56,76)):0
    const safeExtra=view.rearOblique?Math.max(lowerHair,smoothstep(p.y,20,40)*smoothstep(-p.z,32,58)):view.extra?smoothstep(p.y,30,48):1
    const weight=safeExtra*clear*smoothstep(incidence,.10,.82-.29*behind)*smoothstep(gap,3,3+12*view.sx)*(inset?1:.13)
    red+=r*weight;green+=g*weight;blue+=b*weight;sum+=weight
   }
   if(!sum&&!rearSample)continue
   if(rearSample){
    const prior=sum>0?sum:1
    if(sum>0){red=lerp(red/sum,rearSample[0],rearWeight)*prior;green=lerp(green/sum,rearSample[1],rearWeight)*prior;blue=lerp(blue/sum,rearSample[2],rearWeight)*prior}
    else {red=rearSample[0]*prior;green=rearSample[1]*prior;blue=rearSample[2]*prior}
    sum=prior
   }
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

export function mapHead(surface:MultiSurface,photos:Calibrated[],frames:Map<HTMLCanvasElement,Outline>,rear?:HTMLCanvasElement,rearObliques:RearObliqueInput[]=[]):Shell|undefined{
 const grid=scalpGrid(surface,'photo')
 const views:View[]=[],registered:(View & {direction:Direction})[]=[],planes:Plane[]=[]
 let profileViews=0,rearRegistered=0,rearSupports=0,rearNeck=0
 function add(view:View,direction:Direction,image?:HTMLCanvasElement,extra=false){
  view.extra=extra
  registered.push({...view,direction})
  const fitted=consistentPlanes(grid.pos,support(view))
  // A misregistered camera must not paint over a sound fit from other views.
  if(fitted.length>=12){
   if(image)view.detail=hairPatch(view,image,direction,surface.crown?.rise)
   views.push(view);planes.push(...fitted);if(extra)profileViews++;if(view.rearOblique)rearSupports++
  }
 }
 for(const photo of photos){
  const frame=frames.get(photo.image)
  if(frame)add(camera(photo,frame),photo.direction,photo.image,photo.extra)
 }
 const back=rear&&frames.get(rear)
 const reg=surface.rear?.registration
 const top=surface.crown?surface.points[10].y+surface.crown.rise:113*grid.rise
 if(back&&reg)add(behind(back,reg,top,164*grid.rearWidth),'rear',rear)
 for(const input of rearObliques){
  const camera=registerRearOblique(input,grid.pos)
  if(camera){rearRegistered++;add({...camera,rearOblique:true},'rear',input.image)}
 }
 // A missing dimension fit must not discard reliable photographic skin.
 // Use neutral dimensions only as a seed; require multiple actual camera
 // contributions before retaining a detailed neck texture.
 const original=surface.neck
 const seed=original??((rearRegistered||profileViews)?photographicNeckSeed(registered,surface.skin):undefined)
 const contributors:number[]=[]
 if(seed){
  const texture=wrapNeck(seed,registered,surface.skin,i=>contributors.push(i))
  if(original||(texture?.atlas&&contributors.length>=3)){
   surface.neck=Object.assign(seed,texture)
   for(const i of contributors){if(surface.scan?.neckViews)surface.scan.neckViews[registered[i].direction]=true;if(registered[i].rearOblique)rearNeck++}
  }
 }
 if(rearObliques.length&&surface.scan)surface.scan.rearProfiles={registered:rearRegistered,scalpSupports:rearSupports,neckContributors:rearNeck}
 if(!surface.crown&&!reg)return
 const fit=fitShell(grid,planes)
 if(!fit)return
 const fittedNape=fitNape({...grid,pos:fit.pos},views)
 const observed=consistentPlanes(grid.pos,planes)
 const score=(positions:number[])=>observed.reduce((sum,plane)=>sum+Math.abs(plane.limit-extent(positions,plane.axis)),0)/observed.length
 const smoothed=reg&&views.length>=3?regularizeOcciput({...grid,pos:fittedNape}):fittedNape
 // Shape smoothing must not discard the measured camera fit. A sub-mm
 // tolerance allows suppression of visually sharp grid artifacts.
 const nape=score(smoothed)<=score(fittedNape)+.20?smoothed:fittedNape
 const pos=views.some(v=>v.rim&&Math.abs(v.w.x)>.27)?fitTemples({...grid,pos:nape},surface.points):nape
 return {...fit,error:[fit.error[0],score(pos)],pos,views:views.length,profileViews,paint:projectHair(grid,pos,views,surface.ears,surface.skin,surface.crown?.rgb)}
}
