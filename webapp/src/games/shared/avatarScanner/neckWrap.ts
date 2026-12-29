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

// The near edge of an oblique view is usually clear of the chin. Invert
// that support radius of an ellipse, discarding ill-conditioned projections
// and rows where the silhouette runs into a shoulder or a raised collar.
function depthFromProfiles(views:RegisteredView[],width:number,skin:number[]){
 const samples:number[]=[]
 for(const v of views){
  if(!v.face||Math.abs(v.u.z)<.4||Math.abs(v.u.y)>.22)continue
  const estimates:number[]=[]
  for(let j=0;j<15;j++){
   const h=-96-j*2
   const cx=v.x+v.sx*(v.u.y*h-17*v.u.z)
   const y=v.y-v.sy*(v.v.y*h-17*v.v.z)
   const span=v.frame.span(cx,y)
   if(!span)continue
   const sign=Math.sign(v.w.x),edge=sign>0?span.r:span.l
   if(!read(v,edge-sign*5*v.sx,y,skin))continue
   const radius=(edge-cx)/v.sx
   const d=Math.sqrt(radius**2-(55*width*v.u.x)**2)/Math.abs(v.u.z)
   if(d>35&&d<78)estimates.push(d/55)
  }
  if(estimates.length>=5)samples.push(median(estimates))
 }
 const prior=Math.sqrt(width)
 return samples.length?clamp(lerp(prior,median(samples),samples.length>1?.66:.35),.84,1.16):prior
}

// All projections are in the same eye-relative coordinates as the skull.
// Only the small cylindrical colour field goes into the saved model. The
// input canvases, masks and camera transforms stay local to reconstruction.
export function wrapNeck(fit:NeckFit,views:RegisteredView[],skin:number[]){
 const depth=depthFromProfiles(views,fit.width,skin)
 const raw=new Float32Array(rows*cols*4)
 const evidence=views.map(()=>new Float32Array(raw.length))
 const counts=views.map(()=>0)
 const p=new Vector3()
 for(let i=0;i<cols;i++){
  const a=2*Math.PI*i/cols,s=Math.sin(a),c=Math.cos(a)
  for(let j=0;j<rows;j++){
   const y=-46-107*j/(rows-1),offset=(j*cols+i)*4
   const t=clamp((-y-82)/29,0,2),k=Math.min(1,Math.floor(t))
   const width=lerp(fit.contour[k],fit.contour[k+1],t-k)
   p.set(55*width*s,y,-17+55*depth*c)
   for(let n=0;n<views.length;n++){
    const v=views[n],facing=v.w.x*s+v.w.z*c
    if(facing<=.18)continue
    const x=v.x+v.sx*p.dot(v.u),py=v.y-v.sy*p.dot(v.v)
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
 return {wrap,depth,views:useful}
}
