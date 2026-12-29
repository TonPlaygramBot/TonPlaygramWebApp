import {MathUtils,Vector3} from 'three'
import type {NeckFit} from './outline'
import type {RegisteredView} from './headVolume'

const {smoothstep,clamp,lerp}=MathUtils
const rows=12,cols=48
const median=(values:number[])=>values.sort((a,b)=>a-b)[values.length>>1]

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

function widthAt(fit:NeckFit,y:number){
 const t=clamp((-y-82)/29,0,2),k=Math.min(1,Math.floor(t))
 return lerp(fit.contour[k],fit.contour[k+1],t-k)
}

// A horizontal image row cuts a rolled neck obliquely. Eliminate height
// from the two projection equations to get its actual X and Z supports.
function profile(v:RegisteredView,fit:NeckFit,skin:number[]){
 if(!v.face||Math.abs(v.w.x)<.32||v.v.y<.75)return
 const sign=Math.sign(v.w.x),ux=v.w.z/v.v.y,uz=Math.abs(v.w.x)/v.v.y
 const edges:{rx:number,edge:number}[]=[],centers:number[]=[]
 const bands:number[][]=levels.map(()=>[])
 for(let h=-82;h>=-124;h-=2){
  const cx=v.x+v.sx*(v.u.y*h-17*v.u.z)
  const y=v.y-v.sy*(v.v.y*h-17*v.v.z)
  const span=v.frame.span(cx,y)
  if(!span)continue
  const near=sign>0?span.r:span.l,far=sign>0?span.l:span.r
  if(!read(v,near-sign*5*v.sx,y,skin))continue
  const edge=sign*(near-cx)/v.sx,rx=55*widthAt(fit,h)*ux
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

function fitProfiles(views:RegisteredView[],fit:NeckFit,skin:number[]){
 const profiles=views.map(v=>profile(v,fit,skin))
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
 const depth=clamp(lerp(prior,measured,confidence*(samples.length>1?.66:.35)),.84,1.16)
 // Register each exposed side to its own edge. Do not store camera
 // corrections in the model or let one photo offset the other.
 const offsets=profiles.map(p=>{
  if(!p)return 0
  const residual=p.edges.map(({rx,edge})=>edge-setback*p.uz-Math.hypot(rx,55*depth*p.uz))
  return p.sign*clamp(median(residual),-10,10)
 })
 // Fit taper only when opposite views agree on at least two sections.
 // The shared depth stays the size prior so changes cannot translate the neck.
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
  const mean=seen.reduce((s,v)=>s+v,0)/seen.length
  depthContour=sections.map(d=>clamp(depth+clamp(((d??mean)-mean)*.7,-4,4)/55,.84,1.16))
 }
 return {depth,setback,offsets,depthContour}
}

// All projections are in the same eye-relative coordinates as the skull.
// Only the small cylindrical colour field goes into the saved model. The
// input canvases, masks and camera transforms stay local to reconstruction.
export function wrapNeck(fit:NeckFit,views:RegisteredView[],skin:number[]){
 const {depth,setback,offsets,depthContour}=fitProfiles(views,fit,skin)
 const raw=new Float32Array(rows*cols*4)
 const evidence=views.map(()=>new Float32Array(raw.length))
 const counts=views.map(()=>0)
 const p=new Vector3()
 for(let i=0;i<cols;i++){
  const a=2*Math.PI*i/cols,s=Math.sin(a),c=Math.cos(a)
  for(let j=0;j<rows;j++){
   const y=-46-107*j/(rows-1),offset=(j*cols+i)*4
   const width=widthAt(fit,y),factor=neckSetbackFactor(y)
   p.set(55*width*s,y,-17-setback*factor+55*neckDepthAt(depthContour,depth,y)*c)
   for(let n=0;n<views.length;n++){
    const v=views[n],facing=v.w.x*s+v.w.z*c
    if(facing<=.18)continue
    const shift=offsets[n]*factor*smoothstep(s*Math.sign(v.w.x),0,.8)
    const x=v.x+v.sx*(p.dot(v.u)+shift),py=v.y-v.sy*p.dot(v.v)
    const weight=smoothstep(facing,.18,.9)**2
    let hits=0
    for(const dy of [-2,0,2])for(const dx of [-2,0,2]){
     const q=read(v,x+dx*v.sx,py+dy*v.sy,skin)
     if(!q)continue
     for(let ch=0;ch<3;ch++)evidence[n][offset+ch]+=q[ch]*weight
     evidence[n][offset+3]+=weight
     hits++
    }
    if(hits>=5&&weight>.06)counts[n]++
   }
  }
 }
 const useful=counts.filter(n=>n>=6).length
 if(!useful)return
 // A frame with an isolated skin-coloured pixel on the collar must
 // contribute nothing, even when other frames supply a good fit.
 for(let n=0;n<views.length;n++)if(counts[n]>=6){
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
 return {wrap,depth,setback,views:useful,...(depthContour?{depthContour}:{})}
}
