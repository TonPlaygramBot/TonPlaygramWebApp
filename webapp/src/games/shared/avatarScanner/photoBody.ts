import type {AVATAR_BODIES} from './bodies'
import type {Outline} from './outline'
import type {Point} from './portrait'

type BodyId=typeof AVATAR_BODIES[number]['id']
export type BodyMatch={id:BodyId,shoulders:boolean}

// Measured once from the replaceable heads and dressed bodies in bind pose.
// Columns in mm: head span, median neck span around the chin, then eye-to-
// shoulder drops at 1.45 and 1.65 head widths. Never load three rigs to scan.
const profiles={
 turi:[200.2,151.8,146,164],
 'rpm-current':[191.9,103.3,182,189],
 // Classic's head is cut diagonally at the collar. Measure its complete
 // 145 mm rim instead of the shrinking partial horizontal slices.
 classic:[179.2,145,121,131]
} as const satisfies Record<BodyId,readonly [number,number,number,number]>

// Only trust shoulders when the silhouette widens on BOTH sides of the neck.
// Full arm span is not comparable between a T pose and a relaxed portrait.
function shoulderDrops(frame:Outline,cx:number,eye:number,head:number,jaw:number){
 const drops:number[]=[]
 const rows=Math.max(3,Math.round(.025*head))
 let sustained=0
 for(let y=Math.ceil(jaw);y<Math.min(frame.h,eye+1.23*head);y++){
  const span=frame.span(cx,y)
  if(!span||Math.abs((span.l+span.r)*.5-cx)>.1*head)return
  const limit=drops.length===0?1.45:1.65
  sustained=span.width>=limit*head?sustained+1:0
  if(sustained<rows)continue
  drops.push((y-rows+1-eye)/head)
  if(drops.length===2){
   if(drops[0]>.57&&drops[1]-drops[0]<.21)return drops
   return
  }
  sustained=0
 }
}

// Widths come from the exposed, connected neck *before* the smaller range
// used to deform the mesh. All measurements die with the input frames.
export function matchPhotoBody(frame:Outline,p:Point[],widths:number[],pose:{yaw:number,roll:number,pitch:number}):BodyMatch|undefined{
 if(widths.length<5||Math.abs(pose.yaw)>10||Math.abs(pose.roll)>9||Math.abs(pose.pitch)>16)return
 const cx=(p[234].x+p[454].x)*.5*frame.w,cheek=(p[454].x-p[234].x)*frame.w
 const eye=(p[33].y+p[263].y)*.5*frame.h,jaw=p[152].y*frame.h
 if(cheek<54||jaw-eye<.5*cheek||jaw-eye>1.05*cheek)return
 const spans:number[]=[]
 for(let y=Math.floor(eye-.1*cheek);y<eye+.2*cheek;y++){
  // A small highlight on the nose may have the same value as the wall.
  // Take the outer edges from the two cheeks, rejecting larger gaps.
  const offset=Math.round(.24*cheek)
  const left=frame.span(cx-offset,y),right=frame.span(cx+offset,y)
  if(left&&right&&right.l-left.r<.09*cheek&&Math.abs((left.l+right.r)*.5-cx)<.09*cheek)
   spans.push(right.r-left.l)
 }
 if(spans.length<cheek*.22)return
 spans.sort((a,b)=>a-b)
 const head=spans[Math.floor(.85*spans.length)]
 if(head<.97*cheek||head>1.4*cheek)return
 const sorted=widths.slice().sort((a,b)=>a-b)
 if(sorted[Math.floor(.8*sorted.length)]-sorted[Math.floor(.2*sorted.length)]>.14*head)return
 const neck=sorted[sorted.length>>1]/head
 if(neck<.36||neck>.84)return
 const drops=shoulderDrops(frame,cx,eye,head,jaw)
 const scores=(Object.keys(profiles) as BodyId[]).map(id=>{
  const [breadth,width,inner,outer]=profiles[id]
  // Clothing and perspective make the shoulder signal weaker than the neck.
  const shoulderError=drops?Math.min(.16,(Math.abs(drops[0]-inner/breadth)+Math.abs(drops[1]-outer/breadth))/2):0
  return {id,error:Math.abs(neck-width/breadth)+.35*shoulderError}
 }).sort((a,b)=>a.error-b.error)
 if(scores[1].error-scores[0].error<.018)return
 return {id:scores[0].id,shoulders:!!drops}
}
