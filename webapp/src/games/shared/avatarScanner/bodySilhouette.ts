// Offline review of four full-body silhouette masks. This does not infer
// anatomy, verify identities/view direction, reconstruct geometry or fit rigs.
// Values are projected, clothed silhouette spans divided by apparent height.
// The caller must obtain masks and direction labels from consented captures.
// The result contains only aggregate measurements, never pixels or landmarks.
export const BODY_DIRECTIONS=['front','right','back','left'] as const
export type BodyDirection=typeof BODY_DIRECTIONS[number]
export type BodyMask={width:number,height:number,data:Uint8Array|Uint8ClampedArray}
export type BodyMasks=Partial<Record<BodyDirection,BodyMask>>

// Fixed fractional image-height stations, not detected anatomical landmarks.
// Use a small median band around each station to resist single-row artifacts.
export const BODY_STATIONS=[0.24,0.36,0.46,0.54] as const
export type BodyStation=typeof BODY_STATIONS[number]

type Reason='missing-view'|'invalid-mask'|'insufficient-resolution'|'empty-mask'|
 'clipped-outline'|'fragmented-outline'|'implausible-outline'|'ambiguous-band'|
 'inconsistent-opposite-views'
type Observation={status:'observed',ratio:number}|{status:'unseen',reason:Reason}|{status:'ambiguous',reason:Reason}
type StationReview={station:BodyStation,observation:Observation}
export type SilhouetteReview={
 status:'usable'|'missing'|'rejected',
 reason?:Reason,
 stations:StationReview[]
}
export type BodySilhouetteReview={
 views:Record<BodyDirection,SilhouetteReview>,
 stations:{station:BodyStation,width:Observation,depth:Observation}[],
 // Means only that all projected bands agree, not that a 360° scan succeeded.
 completeProjectionReview:boolean
}

const unseen=(reason:Reason):Observation=>({status:'unseen',reason})
const ambiguous=(reason:Reason):Observation=>({status:'ambiguous',reason})
function rejected(reason:Reason):SilhouetteReview{
 return {status:reason==='missing-view'?'missing':'rejected',reason,
  stations:BODY_STATIONS.map(station=>({station,observation:unseen(reason)}))}
}

function median(values:number[]){
 values.sort((a,b)=>a-b)
 return (values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2
}

function analyzeView(mask:BodyMask|undefined):SilhouetteReview{
 if(mask===undefined)return rejected('missing-view')
 if(!mask||typeof mask!=='object')return rejected('invalid-mask')
 const {width:w,height:h,data}=mask
 // Bound allocation and CPU work before attempting segmentation review.
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>2048||h>2048||
   w*h>2_097_152||!(data instanceof Uint8Array||data instanceof Uint8ClampedArray)||
   data.length!==w*h)return rejected('invalid-mask')
 const left=new Int32Array(h).fill(w),right=new Int32Array(h).fill(-1)
 const runs=new Uint16Array(h)
 let top=h,bottom=-1,minX=w,maxX=-1,count=0,first=-1,encoding=0
 for(let y=0;y<h;y++){
  let previous=false
  for(let x=0;x<w;x++){
   const index=y*w+x,value=data[index]
   if(value!==0){
    if((value!==1&&value!==255)||(encoding&&encoding!==value))return rejected('invalid-mask')
    encoding=value
    if(first<0)first=index
    count++
    if(!previous)runs[y]++
    left[y]=Math.min(left[y],x);right[y]=x
    minX=Math.min(minX,x);maxX=Math.max(maxX,x)
    top=Math.min(top,y);bottom=y
   }
   previous=value!==0
  }
 }
 if(!count)return rejected('empty-mask')
 const height=bottom-top+1,breadth=maxX-minX+1
 // If the silhouette touches the image edge, missing anatomy cannot be ruled out.
 if(minX<2||maxX>w-3||top<2||bottom>h-3)return rejected('clipped-outline')
 if(height<128)return rejected('insufficient-resolution')
 if(breadth/height<.09||breadth/height>.85||count/(height*breadth)<.12)
  return rejected('implausible-outline')

 // A single 8-connected foreground is necessary, not sufficient, evidence of a
 // complete silhouette. Do not silently discard disconnected foreground.
 const visited=new Uint8Array(w*h),queue=new Int32Array(count)
 let head=0,tail=1
 visited[first]=1;queue[0]=first
 while(head<tail){
  const i=queue[head++],x=i%w,y=Math.floor(i/w)
  for(let ny=Math.max(0,y-1);ny<=Math.min(h-1,y+1);ny++){
   for(let nx=Math.max(0,x-1);nx<=Math.min(w-1,x+1);nx++){
    const next=ny*w+nx
    if(!visited[next]&&data[next]){
     visited[next]=1;queue[tail++]=next
    }
   }
  }
 }
 if(tail!==count)return rejected('fragmented-outline')
 // Basic framing heuristic: actual head/feet cannot be certified from masks.
 // Reject obviously truncated horizontal boundaries inside the image too.
 const endBand=Math.max(2,Math.round(height*.025))
 const widths=(start:number)=>Array.from({length:endBand},(_,i)=>right[start+i]-left[start+i]+1)
 if(median(widths(top))/height>.19||median(widths(bottom-endBand+1))/height>.28)
  return rejected('implausible-outline')
 const stations=BODY_STATIONS.map(station=>{
  const center=top+Math.round(station*(height-1)),radius=Math.max(2,Math.round(.012*height))
  const spans:number[]=[],centers:number[]=[]
  for(let y=center-radius;y<=center+radius;y++){
   // Separated arms or other gaps make this band unsuitable for a single
   // profile span. Do not bridge gaps or paint absent body parts.
   if(runs[y]!==1)return {station,observation:ambiguous('ambiguous-band')}
   spans.push((right[y]-left[y]+1)/height)
   centers.push((right[y]+left[y])/(2*height))
  }
  const ratio=median(spans)
  // Reject abrupt shape changes and unstable boundaries within the band.
  if(ratio<.055||ratio>.48||Math.max(...spans)-Math.min(...spans)>.045||
    Math.max(...centers)-Math.min(...centers)>.035)
   return {station,observation:ambiguous('ambiguous-band')}
  return {station,observation:{status:'observed',ratio} as Observation}
 })
 return {status:'usable',stations}
}

function combine(a:Observation,b:Observation):Observation{
 if(a.status==='unseen')return a
 if(b.status==='unseen')return b
 if(a.status==='ambiguous')return a
 if(b.status==='ambiguous')return b
 const ratio=(a.ratio+b.ratio)/2
 // Opposing views must agree independently. A disagreement can be camera
 // angle, loose clothing, pose, segmentation or a different person: unknown.
 if(Math.abs(a.ratio-b.ratio)>Math.max(.02,ratio*.12))
  return ambiguous('inconsistent-opposite-views')
 return {status:'observed',ratio}
}

export function reviewBodySilhouettes(masks:BodyMasks):BodySilhouetteReview{
 const views=Object.fromEntries(BODY_DIRECTIONS.map(direction=>[
  direction,analyzeView(masks?.[direction])
 ])) as Record<BodyDirection,SilhouetteReview>
 const stations=BODY_STATIONS.map((station,index)=>({
  station,width:combine(views.front.stations[index].observation,views.back.stations[index].observation),
  depth:combine(views.right.stations[index].observation,views.left.stations[index].observation)
 }))
 return {views,stations,completeProjectionReview:stations.every(({width,depth})=>
  width.status==='observed'&&depth.status==='observed')}
}
