// Local, scale-normalized visual measurements from four clothed silhouette
// views. These are projected edges (not anatomical joint landmarks).
import {BODY_DIRECTIONS,reviewBodySilhouettes,type BodyDirection,type BodyMasks,type BodyMask} from './bodySilhouette'
export const DENSE_STATIONS=Array.from({length:128},(_,i)=>.025+i*.95/127)
export type DenseStation={at:number;outer:number|null;central:number|null;segments:number|null;edges:number;boundary:number[]}
export type DensePair={at:number;width:number|null;depth:number|null}
export type DenseReference={views:Record<BodyDirection,DenseStation[]>;paired:DensePair[];contourPoints:number;pairedWidths:number;pairedDepths:number}
const median=(v:number[])=>{const a=[...v].sort((a,b)=>a-b);return(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2}
const stable=(a:number[],threshold=.032)=>a.length>=3&&Math.max(...a)-Math.min(...a)<=threshold
function empty():DenseStation[]{return DENSE_STATIONS.map(at=>({at,outer:null,central:null,segments:null,edges:0,boundary:[]}))}
function denseView(mask:BodyMask,usable:boolean):DenseStation[]{
 if(!usable)return empty()
 const {width:w,height:h,data}=mask
 let top=h,bottom=-1,l=w,r=-1
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[y*w+x]){top=Math.min(top,y);bottom=Math.max(bottom,y);l=Math.min(l,x);r=Math.max(r,x)}
 const H=bottom-top+1,c=Math.round((l+r)/2)
 if(H<160)return empty()
 return DENSE_STATIONS.map(at=>{
  const y=top+Math.round((H-1)*at),rad=Math.max(1,Math.round(H*.005))
  const widths:number[]=[],centers:number[]=[],counts:number[]=[],central:number[]=[],boundaries:number[][]=[]
  for(let j=Math.max(top,y-rad);j<=Math.min(bottom,y+rad);j++){
   const runs:[number,number][]=[]
   for(let x=l;x<=r;x++){if(!data[j*w+x])continue
    const a=x;while(x<r&&data[j*w+x+1])x++
    runs.push([a,x])
   }
   if(!runs.length||runs.length>3)continue
   const left=runs[0][0],right=runs[runs.length-1][1]
   widths.push((right-left+1)/H);centers.push((left+right)/(2*H));counts.push(runs.length);boundaries.push(runs.flatMap(run=>run.map(x=>(x-c)/H)))
   // Only a separate central torso run with limbs both sides provides
   // torso-only width; never confuse combined arms with torso width.
   if(runs.length===3&&runs[1][0]<=c&&runs[1][1]>=c){
    const a=runs[1],v=(a[1]-a[0]+1)/H
    if(v>=.10&&v<=.32)central.push(v)
   }
  }
  if(!stable(widths)||!stable(centers,.025)||counts.some(n=>n!==counts[0]))return {at,outer:null,central:null,segments:null,edges:0,boundary:[]}
  const boundary=Array.from({length:2*counts[0]},(_,i)=>median(boundaries.map(row=>row[i])))
  return {at,outer:median(widths),central:stable(central)?median(central):null,segments:counts[0],edges:boundary.length,boundary}
 })
}
function pair(a:number|null,b:number|null){return a!==null&&b!==null&&Math.abs(a-b)<=Math.max(.015,(a+b)*.055)?(a+b)/2:null}
export function reviewDenseReference(masks:BodyMasks):DenseReference{
 const quality=reviewBodySilhouettes(masks)
 const views=Object.fromEntries(BODY_DIRECTIONS.map(d=>[d,masks[d]?denseView(masks[d]!,quality.views[d].status==='usable'):empty()])) as Record<BodyDirection,DenseStation[]>
 const paired=DENSE_STATIONS.map((at,i)=>{
  const f=views.front[i],b=views.back[i],l=views.left[i],r=views.right[i]
  // Front/back only measure torso-specific widths when the arms are separate.
  const width=pair(f.central,b.central)
  // For side projections the central silhouette may include hidden arms;
  // accept only one continuous coherent side contour and a bounded depth.
  const raw=l.segments===1&&r.segments===1?pair(l.outer,r.outer):null
  const depth=raw!==null&&raw>=.055&&raw<=.30?raw:null
  return {at,width,depth}
 })
 return {views,paired,contourPoints:BODY_DIRECTIONS.reduce((n,d)=>n+views[d].reduce((m,s)=>m+s.edges,0),0),
  pairedWidths:paired.filter(s=>s.width!==null).length,pairedDepths:paired.filter(s=>s.depth!==null).length}
}
// Median body garment color evidence, not automatic semantic clothing segmentation.
// Samples are interior foreground positions; excluded skin/head and hands by
// rejecting off-center garment regions. Pixels and mask are never retained.
export type GarmentEvidence={torso:[number,number,number]|null;legs:[number,number,number]|null;shoes:[number,number,number]|null;sampleCount:number}
export function garmentEvidence(rgba:Uint8ClampedArray,mask:BodyMask):GarmentEvidence{
 const {width:w,height:h,data}=mask
 const none={torso:null,legs:null,shoes:null,sampleCount:0}
 if(rgba.length!==w*h*4||data.length!==w*h)return none
 let t=h,b=-1,l=w,r=-1
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[y*w+x]){t=Math.min(t,y);b=Math.max(b,y);l=Math.min(l,x);r=Math.max(r,x)}
 const H=b-t+1,c=(l+r)/2;if(H<128||l<2||r>=w-2||t<2||b>=h-2)return none
 let sampleCount=0
 const region=(lo:number,hi:number):[number,number,number]|null=>{
  const samples:number[][]=[[],[],[]]
  for(let row=0;row<16;row++){
   const y=Math.round(t+(lo+(hi-lo)*(row+.5)/16)*(H-1))
   for(let col=0;col<16;col++){
    const x=Math.round(c+(col-7.5)*H*.011)
    if(x<2||x>=w-2||y<2||y>=h-2||!data[y*w+x]||!data[y*w+x-2]||!data[y*w+x+2]||!data[(y-2)*w+x]||!data[(y+2)*w+x])continue
    const i=4*(y*w+x);for(let k=0;k<3;k++)samples[k].push(rgba[i+k]);sampleCount++
   }
  }
  return samples[0].length>=24?samples.map(v=>Math.round(median(v))) as [number,number,number]:null
 }
 const torso=region(.24,.50),legs=region(.63,.89),shoes=region(.94,.98)
 return {torso,legs,shoes,sampleCount}
}
