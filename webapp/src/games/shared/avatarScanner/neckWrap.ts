import {MathUtils,Vector3} from 'three'
import {anatomicalSection} from './anatomicalSection'
import type {NeckFit} from './outline'
import type {RegisteredView} from './headVolume'

const {smoothstep,clamp,lerp}=MathUtils
const rows=12,cols=48
const median=(values:number[])=>values.sort((a,b)=>a-b)[values.length>>1]

// One texel per ~1.1 mm on the measured cylinder. The 122,880-character
// RGB8 field leaves room for the mesh metadata within the 200k GLB limit.
const width=320,height=96
export function decodeNeckAtlas(encoded?:string){
 if(typeof encoded!=='string'||encoded.length!==width*height*4)return
 let rgb:string
 try{rgb=atob(encoded)}catch{return}
 if(rgb.length!==width*height*3)return
 const data=new Uint8Array(width*height*4)
 for(let i=0,j=0;i<rgb.length;i+=3,j+=4){
  data[j]=rgb.charCodeAt(i);data[j+1]=rgb.charCodeAt(i+1);data[j+2]=rgb.charCodeAt(i+2);data[j+3]=255
 }
 return {data,width,height}
}

// Both the skull and the wearable collar meet this periodic field at
// the same eye-relative height. Turn zero is +Z, one quarter is +X.
export function sampleNeck(wrap:number[],atlas:ReturnType<typeof decodeNeckAtlas>,turn:number,v:number,rgb:number[]){
 const W=atlas?.width??cols,H=atlas?.height??rows,stride=atlas?4:3,src=atlas?.data??wrap
 const x=(turn-Math.floor(turn))*W%W,y=clamp(v,0,1)*(H-1)
 const i=Math.floor(x),j=Math.min(H-2,Math.floor(y))
 const a=(j*W+i)*stride,b=(j*W+(i+1)%W)*stride,step=W*stride
 for(let ch=0;ch<3;ch++){
  const top=lerp(src[a+ch],src[b+ch],x-i)
  const below=lerp(src[a+step+ch],src[b+step+ch],x-i)
  rgb[ch]=lerp(top,below,y-j)
 }
}

// Reject the jaw and keep the sampled foreground close to exposed skin, even
// when looking through the same pixel from the other side of the neck.
function read(view:RegisteredView,x:number,y:number,skin:number[]){
 const p=view.frame.sample(x,y)
 if(!p)return
 if(view.face){
  const j=Math.floor(y)
  if(x>view.face[0][j]-3&&x<view.face[1][j]+3)return
 }
 const light=(p[0]+p[1]+p[2])/(skin[0]+skin[1]+skin[2]+1)
 if(light<.65||light>1.4||Math.hypot(p[0]-light*skin[0],p[1]-light*skin[1],p[2]-light*skin[2])>34)return
 return p
}

// Shift the mid-neck only. Keep the two ends inside the skull and collar.
export function neckSetbackFactor(y:number){
 return smoothstep(y,-153,-110)*(1-smoothstep(y,-82,-46))
}

// Three skin-only observations along the exposed neck, in millimetres below
// the eye line. Keep old scans and invalid optional GLB extras on the scalar fit.
const levels=[86,102,118]
export function neckDepthAt(contour:number[]|undefined,depth:number,y:number){
 if(!Array.isArray(contour)||contour.length!==3||
    contour.findIndex(v=>!Number.isFinite(v)||v<.84||v>1.16)!==-1)return depth
 const t=clamp((-y-levels[0])/16,0,2),k=Math.min(1,Math.floor(t))
 return lerp(contour[k],contour[k+1],smoothstep(t-k,0,1))
}

export function neckWidthAt(contour:number[],y:number){
 return anatomicalSection(contour,(-y-82)/29)
}

// Eye-relative millimetres at 55, 65, ... 155 mm down. Guide from
// horizontal sections of Wolf3D_Head on the bundled Ready Player Me
// body, rounded and softened at the chin (the jaw is a separate mesh).
// The neck narrows below the ears, then slopes back over the shoulders.
const halfWidth=[52,56,54,52,51,50,50,53,56,61,67]
const nape=[71,76,76,75,76,78,82,86,91,97,103]
const throat=[35,35,35,35,36,36,36,33,31,30,31]
function section(samples:readonly number[],down:number){
 return anatomicalSection(samples,(down-55)/10)
}

// Project the same surface when baking both photo fields and when
// remeshing the exposed part of a collar. Angles keep the original UVs.
export function neckPoint(out:Vector3,s:number,c:number,y:number,width:number,depth:number,setback:number){
 const d=-y,attach=smoothstep(d,46,60)
 const rear=smoothstep(-c,0,1)
 // A noisy side crop must not push the upper nape through the skull.
 const gain=attach*lerp(1,smoothstep(d,74,108),rear)*(1-smoothstep(d,116,151))
 const front=section(throat,d),back=section(nape,d)
 // The measured setback acts at the throat and flanks. Soften it
 // posteriorly where it would add a second bulge to the cervical curve.
 const shift=neckSetbackFactor(y)*setback*gain*(1-.68*rear)
 const z=lerp(-back,front,.5+.5*c)+53*(depth-1)*c*gain-shift
 // Paired neck muscles run from below the ears towards the collarbones.
 // Broaden only the rear quadrants into the upper trapezius.
 const t=smoothstep(d,65,155)
 const ridge=1.5*(1-smoothstep(Math.abs(c-lerp(-.12,.82,t)),0,.3))
 const flare=10*smoothstep(-c,0,.65)*smoothstep(d,110,160)
 const radius=section(halfWidth,d)*(1+(width-1)*smoothstep(d,60,95))+ridge+flare
 return out.set(lerp(45,radius,attach)*s,y,lerp(-14+49*c,z,attach))
}

// The skull and neck overlap below the ears. Invert the same non-circular
// sections used by the photo bake to continue texels across that joint.
// Cache one symmetric half of each atlas row, only while building a head.
export function neckProjection(fit:NeckFit){
 const half=cols/2,angles=new Float32Array(height*(half+1)),centre=new Float32Array(height)
 const p=new Vector3()
 for(let j=0;j<height;j++){
  const y=-46-107*j/(height-1)
  const w=neckWidthAt(fit.contour,y),d=neckDepthAt(fit.depthContour,fit.depth??1,y)
  const offset=fit.setback??0
  centre[j]=neckPoint(p,1,0,y,w,d,offset).z
  for(let k=0;k<=half;k++){
   const a=k*Math.PI/half
   neckPoint(p,Math.sin(a),Math.cos(a),y,w,d,offset)
   angles[j*(half+1)+k]=Math.atan2(p.x,p.z-centre[j])
  }
 }
 function turn(j:number,x:number,z:number){
  const a=Math.atan2(Math.abs(x),z-centre[j]),base=j*(half+1)
  let lo=0,hi=half
  while(hi-lo>1){
   const k=(hi+lo)>>1
   if(angles[base+k]<a)lo=k
   else hi=k
  }
  const start=angles[base+lo]
  return (lo+(a-start)/(angles[base+hi]-start))/cols
 }
 return (x:number,y:number,z:number)=>{
  const v=clamp((-46-y)/107,0,1)*(height-1),j=Math.min(height-2,Math.floor(v))
  return (x<0?-1:1)*lerp(turn(j,x,z),turn(j+1,x,z),v-j)
 }
}

// The worn collar tapers and tilts at the mastoid. A radial, horizontal
// normal leaves a line under each ear even if the photo texels match.
// Take centered differences at the collar's angular and vertical spacing.
export function neckSurfaceNormal(fit:NeckFit){
 const a=new Vector3(),b=new Vector3(),delta=2*Math.PI/cols
 const at=(p:Vector3,angle:number,y:number)=>neckPoint(p,Math.sin(angle),Math.cos(angle),y,
  neckWidthAt(fit.contour,y),neckDepthAt(fit.depthContour,fit.depth??1,y),fit.setback??0)
 return (out:Vector3,turn:number,height:number)=>{
  const angle=turn*Math.PI*2,y=clamp(height,-145,-60)
  const step=lerp(8,14,smoothstep(y,-88,-75))
  out.subVectors(at(a,angle+delta,y),at(b,angle-delta,y))
  return out.cross(at(a,angle,y+step).sub(at(b,angle,y-step))).normalize()
 }
}

function neckRow(v:RegisteredView,h:number){
 const cx=v.x+v.sx*(v.u.y*h-17*v.u.z)
 const y=v.y-v.sy*(v.v.y*h-17*v.v.z)
 return {cx,y,span:v.frame.span(cx,y)}
}

// A horizontal image row cuts a rolled neck obliquely. Eliminate height
// from the two projection equations to get its actual X and Z supports.
function profile(v:RegisteredView,fit:NeckFit,skin:number[],widthBias=0){
 if(!v.face||Math.abs(v.w.x)<.32||v.v.y<.75)return
 const sign=Math.sign(v.w.x),ux=v.w.z/v.v.y,uz=Math.abs(v.w.x)/v.v.y
 const edges:{rx:number,edge:number}[]=[],centers:number[]=[]
 const bands:number[][]=levels.map(()=>[])
 for(let h=-82;h>=-124;h-=2){
  const {cx,y,span}=neckRow(v,h)
  if(!span)continue
  const near=sign>0?span.r:span.l,far=sign>0?span.l:span.r
  if(!read(v,near-sign*5*v.sx,y,skin))continue
  const edge=sign*(near-cx)/v.sx,rx=(55*neckWidthAt(fit.contour,h)+widthBias)*ux
  if(edge<Math.hypot(rx,35*uz)||edge>Math.hypot(rx,78*uz)+16*uz)continue
  if(h>=-110)edges.push({rx,edge})
  if(read(v,far+sign*5*v.sx,y,skin)){
   if(h>=-110)centers.push(sign*((near+far)/2-cx)/(v.sx*uz))
   // Full span cancels translation of the model in this view. No extrapolation
   // from a single edge when a chin or the shoulder hides the other one.
   const half=(span.r-span.l)/(2*v.sx)
   const depth=Math.sqrt(half*half-rx*rx)/uz
   if(depth>38&&depth<74)levels.forEach((level,i)=>{
    if(Math.abs(level+h)<=6)bands[i].push(depth)
   })
  }
 }
 if(edges.length<5)return
 // With the chin obscuring the far edge, only infer the displacement
 // that even the largest allowed neck depth cannot explain.
 const center=centers.length>=5?median(centers):undefined
 const shift=center??median(edges.map(({rx,edge})=>(edge-Math.hypot(rx,55*1.16*uz))/uz))
 return {sign,uz,edges,shift,center,bands}
}

// At a shallow turn, a millimetre of lateral error can cost several
// millimetres of depth. Recover the lateral radius independently from
// the registered rear and the nearly frontal shot at matching heights.
// Only correct a stable offset. Preserve the measured anatomical taper.
function crossCalibration(views:RegisteredView[],fit:NeckFit,skin:number[]){
 if(!fit.rear||views.length<4)return
 const front=views.find(v=>v.face&&v.w.z>.9&&Math.abs(v.w.x)<.22)
 const rear=views.find(v=>!v.face&&v.w.z<-.99)
 if(!front||!rear)return
 function radius(v:RegisteredView,h:number){
  const {cx,y,span}=neckRow(v,h)
  if(!span||Math.abs((span.l+span.r)/2-cx)>12*v.sx||
     !read(v,span.l+5*v.sx,y,skin)||!read(v,span.r-5*v.sx,y,skin))return
  const half=(span.r-span.l)*v.v.y/(2*v.sx)
  return Math.sqrt(half*half-(55*v.w.x)**2)/Math.abs(v.w.z)
 }
 const residuals:number[]=[]
 for(let h=-94;h>=-110;h-=2){
  const f=radius(front,h),r=radius(rear,h)
  if(!f||!r||Math.abs(f-r)>3)continue
  const bias=(f+r)/2-55*neckWidthAt(fit.contour,h)
  if(Math.abs(bias)<=6)residuals.push(bias)
 }
 if(residuals.length<5)return
 const bias=median(residuals)
 if(residuals.filter(d=>Math.abs(d-bias)<1.5).length<5)return
 const profiles=views.map(v=>profile(v,fit,skin,bias))
 function middle(sign:number){
  const band=profiles.find(p=>p?.sign===sign)?.bands[1]
  if(!band||band.length<5)return
  const value=median(band)
  if(band.filter(d=>Math.abs(d-value)<3).length>=5)return value
 }
 const l=middle(1),r=middle(-1)
 if(!l||!r||Math.abs(l-r)>4)return
 return {profiles,radius:(l+r)/2}
}

function fitProfiles(views:RegisteredView[],fit:NeckFit,skin:number[]){
 const calibration=crossCalibration(views,fit,skin)
 const profiles=calibration?.profiles??views.map(v=>profile(v,fit,skin))
 // A single off-centre or tilted photo must not move the whole neck.
 const left=profiles.find(p=>p?.sign===1),right=profiles.find(p=>p?.sign===-1)
 const displacement=left&&right?clamp(Math.min(left.shift,right.shift),0,16):0
 // With only one edge, depth and position are ambiguous. Keep the
 // complete observation for projection but temper its effect on both
 // radii and the centreline between the two fixed attachment rings.
 const confidence=profiles.some(p=>p&&p.center===undefined)?.4:1
 const setback=Math.min(8,confidence*displacement)
 const samples:number[]=[]
 for(const p of profiles){
  if(!p)continue
  const center=p.center??displacement
  const estimates=p.edges.map(({rx,edge})=>Math.sqrt((edge-center*p.uz)**2-rx**2)/p.uz)
   .filter(d=>d>35&&d<78)
  if(estimates.length>=5)samples.push(median(estimates)/55)
 }
 const prior=Math.sqrt(fit.width)
 const measured=samples.length?samples.reduce((a,b)=>a+b,0)/samples.length:prior
 let depth=clamp(lerp(prior,measured,confidence*(samples.length>1?.66:.35)),.84,1.16)
 let projected=55*depth
 if(calibration){
  // The fitted surface is not a 55 mm cylinder. Invert the actual
  // mid-neck section, including its asymmetric setback and depth gain.
  const point=new Vector3()
  const radius=(d:number)=>{
   const at=(c:number)=>neckPoint(point,0,c,-levels[1],1,d,setback).z
   return (at(1)-at(-1))/2
  }
  const base=radius(1),gain=(radius(1.16)-base)/.16
  depth=clamp(lerp(prior,1+(calibration.radius-base)/gain,.86),.84,1.16)
  projected=radius(depth)
 }
 // Register each exposed side to its own edge. Do not store camera
 // corrections in the model or let one photo offset the other.
 const offsets=profiles.map(p=>{
  if(!p)return 0
  const residual=p.edges.map(({rx,edge})=>edge-setback*p.uz-Math.hypot(rx,projected*p.uz))
  return p.sign*clamp(median(residual),-10,10)
 })
 // Fit taper only when opposite views agree on at least two sections.
 // Keep the measured middle fixed when four views support it.
 const sections=levels.map((_,i)=>{
  const a=left?.bands[i],b=right?.bands[i]
  if(!a||!b||a.length<4||b.length<4)return
  const l=median(a),r=median(b)
  if(Math.abs(l-r)>6)return
  return (l+r)/2
 })
 const seen=sections.filter((d):d is number=>d!==undefined)
 let depthContour:number[]|undefined
 if(seen.length>=2&&Math.max(...seen)-Math.min(...seen)>.75){
  const mean=calibration?.radius??seen.reduce((s,v)=>s+v,0)/seen.length
  depthContour=sections.map(d=>clamp(depth+clamp(((d??mean)-mean)*.7,-4,4)/55,.84,1.16))
 }
 return {depth,setback,offsets,depthContour}
}

// Bilinear sampling in the mask's pixel-centre coordinates. A fragment
// beside a jaw, transparent cutout or collar needs four valid taps.
function sampleSkin(view:RegisteredView,x:number,y:number,skin:number[],out:number[]){
 const i=Math.floor(x-.5),j=Math.floor(y-.5),u=x-.5-i,v=y-.5-j
 const a=read(view,i,j,skin),b=read(view,i+1,j,skin)
 if(!a||!b)return false
 const c=read(view,i,j+1,skin),d=read(view,i+1,j+1,skin)
 if(!c||!d)return false
 for(let k=0;k<3;k++)out[k]=lerp(lerp(a[k],b[k],u),lerp(c[k],d[k],u),v)
 return true
}

// A beard can extend past the measured jaw. In the narrow strip immediately
// below it, favour another camera with a clear view of the skin. Follow the
// photographed contour, including camera roll, rather than a fixed UV row.
function jawClearance(view:RegisteredView,x:number,y:number){
 if(!view.face)return 1
 const [lo,hi]=view.face
 for(let d=2;d<=10;d+=2){
  const row=Math.floor(y-d*view.sy)
  if(row<0)break
  const margin=d*view.sx*.5
  if(lo[row]<=hi[row] && x>=lo[row]-margin && x<=hi[row]+margin)
   return smoothstep(d,2,12)
 }
 return 1
}

// Keep both layers clear of the ear, beard and fabric. The low-resolution
// field is the fallback at exactly those edges, so a coloured tap left in
// that field can reappear even when the detailed atlas rejects it.
function earClearance(s:number,y:number){
 return 1-smoothstep(Math.abs(s),.74,.96)*(1-smoothstep(-y,52,82))
}
function skinClearance(view:RegisteredView,x:number,py:number,y:number,skin:number[]){
 const jaw=jawClearance(view,x,py)
 if(!jaw||y>=-115)return jaw
 let edge=0
 if(read(view,x,py+3*view.sy,skin))edge=read(view,x,py+6*view.sy,skin)?1:.55
 return jaw*lerp(1,edge,smoothstep(-y,115,127))
}

// Bake calibrated photo detail at texel resolution before the masks are
// released. Use the lower-frequency fit only where visibility drops off.
function bakeAtlas(fit:NeckFit,profile:ReturnType<typeof fitProfiles>,views:RegisteredView[],
                   counts:number[],skin:number[],wrap:number[]){
 const {depth,setback,offsets,depthContour}=profile
 const pixels=new Uint8ClampedArray(width*height*3),p=new Vector3()
 const observed=new Uint8Array(width*height)
 const sample=[0,0,0],coarse=[0,0,0]
 for(let j=0;j<height;j++){
  const v=j/(height-1),y=-46-107*v,factor=neckSetbackFactor(y)
  const w=neckWidthAt(fit.contour,y),d=neckDepthAt(depthContour,depth,y)
  for(let i=0;i<width;i++){
   const u=i/width,a=u*2*Math.PI,s=Math.sin(a),c=Math.cos(a)
   const ear=earClearance(s,y)
   if(ear)neckPoint(p,s,c,y,w,d,setback)
   let r=0,g=0,b=0,total=0,coverage=0
   for(let n=0;ear&&n<views.length;n++){
    if(counts[n]<6)continue
    const view=views[n],facing=view.w.x*s+view.w.z*c
    if(facing<=.12)continue
    const shift=offsets[n]*factor*smoothstep(s*Math.sign(view.w.x),0,.8)
    const x=view.x+view.sx*(p.dot(view.u)+shift),py=view.y-view.sy*p.dot(view.v)
    if(!sampleSkin(view,x,py,skin,sample))continue
    // A 30° turn sees the side at 0.5 incidence. Preserve that sample
    // fully when it is the only view and use incidence to resolve overlap.
    // Feather the lower edge before an antialiased collar reaches the bake.
    const visible=smoothstep(facing,.12,.47)*skinClearance(view,x,py,y,skin)
    const weight=visible*facing*facing
    coverage+=visible
    r+=weight*sample[0];g+=weight*sample[1];b+=weight*sample[2];total+=weight
   }
   sampleNeck(wrap,undefined,u,v,coarse)
   // Ear lobes pass a skin colour test. Taper detail only in their
   // footprint so the separately modelled ear casts a single shadow.
   const k=(j*width+i)*3,detail=total?ear*Math.min(1,coverage)/total:0
   if(detail)observed[j*width+i]=1
   pixels[k]=coarse[0]+(r-total*coarse[0])*detail
   pixels[k+1]=coarse[1]+(g-total*coarse[1])*detail
   pixels[k+2]=coarse[2]+(b-total*coarse[2])*detail
  }
 }
 // A few skin-coloured taps between beard hairs can pass the jaw mask.
 // Fade isolated islands to the measured band, without blurring coherent
 // photo detail. The two ends of the row touch at the front of the neck.
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const index=j*width+i
  if(!observed[index])continue
  let neighbours=0
  for(let y=Math.max(0,j-1);y<=Math.min(height-1,j+1);y++){
   const row=y*width
   neighbours+=observed[row+(i+width-1)%width]+observed[row+i]+observed[row+(i+1)%width]
  }
  if(neighbours>=8)continue
  const confidence=smoothstep(neighbours,2,8)
  sampleNeck(wrap,undefined,i/width,j/(height-1),coarse)
  for(let ch=0;ch<3;ch++){
   const k=3*index+ch
   pixels[k]=lerp(coarse[ch],pixels[k],confidence)
  }
 }
 // An inferred neck can have missing strips between separately registered
 // views. Harmonize broad vertical colour transitions without removing
 // the original fine photographic pores and stubble.
 if(fit.estimatedWidth){
  const source=pixels.slice()
  for(let j=0;j<height;j++)for(let i=0;i<width;i++)for(let ch=0;ch<3;ch++){
   const at=(row:number)=>source[3*(Math.max(0,Math.min(height-1,row))*width+i)+ch]
   let narrow=0,broad=0
   for(let d=-1;d<=1;d++)narrow+=at(j+d)/3
   for(let d=-6;d<=6;d++)broad+=at(j+d)/13
   const k=3*(j*width+i)+ch
   pixels[k]=clamp(source[k]+.72*(broad-narrow),0,255)
  }
 }
 let bytes=''
 for(let i=0;i<pixels.length;i+=4096)bytes+=String.fromCharCode(...pixels.subarray(i,i+4096))
 return btoa(bytes)
}

// The input canvases, masks and camera transforms stay local to reconstruction.
export function wrapNeck(fit:NeckFit,views:RegisteredView[],skin:number[],onContributor?:(index:number)=>void){
 const profile=fitProfiles(views,fit,skin)
 const {depth,setback,offsets,depthContour}=profile
 const raw=new Float32Array(rows*cols*4)
 const evidence=views.map(()=>new Float32Array(raw.length))
 const counts=views.map(()=>0)
 const p=new Vector3()
 for(let i=0;i<cols;i++){
  const a=2*Math.PI*i/cols,s=Math.sin(a),c=Math.cos(a)
  for(let j=0;j<rows;j++){
   const y=-46-107*j/(rows-1),offset=(j*cols+i)*4
   const ear=earClearance(s,y)
   if(!ear)continue
   const width=neckWidthAt(fit.contour,y),factor=neckSetbackFactor(y)
   neckPoint(p,s,c,y,width,neckDepthAt(depthContour,depth,y),setback)
   for(let n=0;n<views.length;n++){
    const v=views[n],facing=v.w.x*s+v.w.z*c
    if(facing<=.18)continue
    const shift=offsets[n]*factor*smoothstep(s*Math.sign(v.w.x),0,.8)
    const x=v.x+v.sx*(p.dot(v.u)+shift),py=v.y-v.sy*p.dot(v.v)
    const incidence=smoothstep(facing,.18,.9)**2
    let hits=0
    for(const dy of [-2,0,2])for(const dx of [-2,0,2]){
     const tx=x+dx*v.sx,ty=py+dy*v.sy
     const q=read(v,tx,ty,skin)
     if(!q)continue
     // One coarse tap can spread over several millimetres. Only use it
     // when it has support beyond the antialiased edge of the mask.
     const tapY=y+dx*v.u.y-dy*v.v.y
     const weight=incidence*smoothstep(ear*skinClearance(v,tx,ty,tapY,skin),.2,.85)
     if(!weight)continue
     for(let ch=0;ch<3;ch++)evidence[n][offset+ch]+=q[ch]*weight
     evidence[n][offset+3]+=weight
     hits++
    }
    if(hits<5)evidence[n].fill(0,offset,offset+4)
    else if(incidence>.06)counts[n]++
   }
  }
 }
 const useful=counts.filter(n=>n>=6).length
 if(!useful)return
 // A frame with an isolated skin-coloured pixel on the collar must
 // contribute nothing, even when other frames supply a good fit.
 for(let n=0;n<views.length;n++)if(counts[n]>=6){
  onContributor?.(n)
  for(let i=0;i<raw.length;i++)raw[i]+=evidence[n][i]
 }
 const wrap:number[]=[]
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const sums=[0,0,0,0]
  // Use periodic neighbours across the front meridian. Fall back to
  // the measured band when the collar or head hides this part of the neck.
  for(let y=Math.max(0,j-1);y<=Math.min(rows-1,j+1);y++)for(let dx=-1;dx<=1;dx++){
   const index=4*(y*cols+(i+dx+cols)%cols)
   const weight=(dx===0?2:1)*(j===y?2:1)
   for(let k=0;k<4;k++)sums[k]+=weight*raw[index+k]
  }
  const band=clamp((j-3)*.33,0,2),k=Math.min(1,Math.floor(band))
  for(let ch=0;ch<3;ch++){
   const tone=lerp(fit.rgb[k][ch],fit.rgb[k+1][ch],band-k)
   wrap.push(Math.round((sums[ch]+tone*3)/(sums[3]+3)))
  }
 }
 const atlas=bakeAtlas(fit,profile,views,counts,skin,wrap)
 return {wrap,atlas,depth,setback,views:useful,...(depthContour?{depthContour}:{})}
}

// If the outline cannot measure a width (for example, a beard hides the
// jaw), still build a photographic neck texture from supported exposed
// skin. Width and depth remain estimated; derive the fallback colour bands
// from the neck itself, not the cheek, and keep the original face as a
// conservative cap on colour drift.
export function photographicNeckSeed(views:RegisteredView[],skin:number[]):NeckFit|undefined{
 if(views.length<3)return
 const bands: number[][][]=[],p=new Vector3()
 const used=new Set<number>()
 for(const height of [-84,-107,-132]){
  const colors:number[][]=[]
  for(const offset of [-4,0,4])for(let i=0;i<24;i++){
   const a=i*Math.PI/12,s=Math.sin(a),c=Math.cos(a)
   neckPoint(p,s,c,height+offset,1,1,0)
   for(let n=0;n<views.length;n++){
    const view=views[n],facing=view.w.x*s+view.w.z*c
    if(facing<.58)continue
    const x=view.x+view.sx*p.dot(view.u),y=view.y-view.sy*p.dot(view.v)
    if(jawClearance(view,x,y)<.8||skinClearance(view,x,y,height+offset,skin)<.6)continue
    const rgb=[0,0,0]
    if(!sampleSkin(view,x,y,skin,rgb))continue
    colors.push(rgb);used.add(n)
   }
  }
  bands.push(colors)
 }
 if(used.size<3||bands.filter(a=>a.length>=16).length<2)return
 const all=bands.flat()
 const rgb=bands.map(colors=>[0,1,2].map(i=>Math.round(clamp(median((colors.length>=16?colors:all).map(v=>v[i])),skin[i]-30,skin[i]+30))) as [number,number,number])
 return {estimatedWidth:true,width:1,contour:[1,1,1],rgb,rear:views.some(v=>v.w.z<-.7)}
}
