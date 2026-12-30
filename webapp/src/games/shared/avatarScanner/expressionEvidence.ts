import type {Mesh,Object3D} from 'three'
import type {Point} from './portrait'
import type {supportedFaceTargets} from './facialRig'

type Target=typeof supportedFaceTargets[number]
export const EXPRESSION_REFERENCE_PANELS=['Neutral','A / open vowel','E / I','O / U','M / B / P','F / V','Smile','Blink'] as const
export const EXPRESSION_REFERENCE_PROMPT=`Use the attached authorized original photograph and the neutral character reference sheet. Generate ONE photorealistic, high-resolution expression reference sheet in exactly 4 equal columns × 2 equal rows (2:1 landscape); no borders, gaps, overlap, labels or text. Every panel is a straight-on head-and-shoulders portrait of the SAME person, with identical head size, eye-level camera, hair, ears, neck, clothing, skin tone, facial proportions, diffuse lighting and plain background. Do not rotate, tilt or move the head, change age, beautify, or invent different teeth.
Top row left to right: 1 neutral expression, lips relaxed; 2 natural sustained A vowel, mouth open; 3 sustained E/I vowel, lips moderately spread; 4 sustained O/U vowel, lips rounded.
Bottom row left to right: 5 M/B/P, both lips closed naturally; 6 F/V, lower lip touching upper teeth; 7 natural smile; 8 natural closed-eye blink, lips neutral.
Keep the complete head, ears and neck inside every tile. Use the highest supported resolution, ideally at least 3072 × 1536. Generated views are an estimated depiction of unobserved expressions, not photographs of actual facial motion. Use actual expression photos instead when available.`
export type ExpressionPanel=typeof EXPRESSION_REFERENCE_PANELS[number]
export type LandmarkFrame={points:Point[];width:number;height:number}
export type ExpressionFit={panel:ExpressionPanel;status:'reference'|'calibrated'|'capacity-limited'|'rejected'|'unsupported';target?:Target;strength?:number;cosine?:number;observed?:number;capacity?:number;residual?:number;reason:string}
export type ExpressionEvidence={strengths:Partial<Record<Target,number>>;panels:ExpressionFit[];geometryCompatible:boolean;source:'captured'|'generated'|'unknown'}
type P={x:number,y:number,z:number}
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n))
const distance=(p:P,q:P)=>Math.hypot(p.x-q.x,p.y-q.y)
const stable=[33,133,263,362,168,6,197,195,5,4,98,327,234,454,10]
const upper=[80,81,82,13,312,311,310]
const lower=[88,178,87,14,317,402,318]
const mean=(ns:number[])=>ns.reduce((a,b)=>a+b,0)/ns.length
function normalized(input:P[],checkPose:boolean){
 if(input.length<468||input.slice(0,468).some(p=>![p.x,p.y,p.z].every(Number.isFinite)))return null
 const a=input[33],b=input[263],span=distance(a,b)
 if(!(span>1e-6))return null
 const angle=Math.atan2(b.y-a.y,b.x-a.x),mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2}
 const c=Math.cos(angle),s=Math.sin(angle)
 const p=input.slice(0,468).map(v=>({x:((v.x-mid.x)*c+(v.y-mid.y)*s)/span,y:((v.y-mid.y)*c-(v.x-mid.x)*s)/span,z:(v.z-mid.z)/span}))
 if(checkPose&&(Math.abs(angle)>.20||Math.abs(p[1].x)>.18||Math.abs(p[33].z-p[263].z)>.25))return null
 const width=p[454].x-p[234].x
 if(width<1.25||width>2.35||p[10].y-p[152].y<1.4||p[10].y-p[152].y>3.2)return null
 return {p,span,angle}
}
function normalizedFrame(frame:LandmarkFrame){
 const {width,height,points}=frame
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<80||height<80)return null
 if(points.slice(0,468).some(p=>p.x<.01||p.x>.99||p.y<.01||p.y>.99))return null
 const n=normalized(points.map(p=>({x:p.x*width,y:-p.y*height,z:p.z*width})),true)
 if(!n||n.span<45)return null
 return n.p
}
function stableRms(a:P[],b:P[]){return Math.sqrt(mean(stable.map(i=>distance(a[i],b[i])**2)))}
function geometryCompatible(a:P[],b:P[]){
 const ratio=(i:number,j:number)=>Math.abs(distance(a[i],a[j])-distance(b[i],b[j]))/Math.max(.05,distance(b[i],b[j]))
 // Geometric consistency only: this is deliberately NOT authentication or
 // a face-recognition test. Different people can have similar proportions.
 return stableRms(a,b)<.105&&ratio(234,454)<.16&&ratio(98,327)<.25&&ratio(10,152)<.16&&ratio(133,362)<.23
}
function measurements(p:P[]){
 const u=mean(upper.map(i=>p[i].y)),l=mean(lower.map(i=>p[i].y)),mid=(u+l)*.5
 return {gap:u-l,width:p[291].x-p[61].x,innerWidth:p[308].x-p[78].x,upper:u,lower:l,thickness:p[0].y-p[17].y,
  leftRise:p[291].y-mid,rightRise:p[61].y-mid,leftX:p[291].x,rightX:p[61].x,leftCheek:p[425].y,rightCheek:p[205].y}
}
type M=ReturnType<typeof measurements>
const speech=(m:M)=>[m.gap*3,m.width*1.1,m.innerWidth*.8,m.upper,m.lower,m.thickness*.7,m.leftRise*.4,m.rightRise*.4]
const smile=(left:boolean)=>(m:M)=>[left?m.leftX:-m.rightX,2*(left?m.leftRise:m.rightRise),.5*(left?m.leftCheek:m.rightCheek)]
const difference=(a:number[],b:number[])=>a.map((n,i)=>n-b[i])
const norm=(a:number[])=>Math.hypot(...a)
const dot=(a:number[],b:number[])=>a.reduce((n,v,i)=>n+v*b[i],0)
function fitDelta(observed:number[],capacity:number[]){
 const amount=norm(observed),limit=norm(capacity)
 if(amount<.008||limit<.002)return null
 const projection=dot(observed,capacity)
 const cosine=projection/(amount*limit),raw=projection/(limit*limit)
 if(!Number.isFinite(raw)||raw<.12||cosine<.43)return null
 const strength=clamp(raw,0,1),residual=norm(observed.map((v,i)=>v-capacity[i]*strength))/amount
 if(raw<=1&&residual>.7)return null
 return {strength:Math.round(strength*1000)/1000,cosine:Math.round(cosine*1000)/1000,observed:Math.round(amount*10000)/10000,capacity:Math.round(limit*10000)/10000,residual:Math.round(residual*1000)/1000,capped:raw>1}
}
function directionValid(index:number,current:M,base:M){
 const gap=current.gap-base.gap,width=current.width-base.width,innerWidth=current.innerWidth-base.innerWidth
 if(index===1)return gap>.024
 if(index===2)return gap>.005&&(width>.002||innerWidth>.002)
 if(index===3)return gap>.005&&(width<-.003||innerWidth<-.003)
 if(index===4)return gap<-.002||current.thickness-base.thickness<-.014
 if(index===6)return current.leftRise-base.leftRise>.008&&current.rightRise-base.rightRise>.008&&width>.005
 return true
}
function frameRig(face:Mesh,target?:Target){
 const position=face.geometry.getAttribute('position'),index=target===undefined?undefined:face.morphTargetDictionary?.[target]
 const delta=index===undefined?null:face.geometry.morphAttributes.position?.[index]
 if(!position||position.count<468||(target!==undefined&&(!face.geometry.morphTargetsRelative||!delta||delta.count!==position.count)))return null
 const pts=Array.from({length:468},(_,i)=>({
  x:position.getX(i)+(delta?delta.getX(i):0),y:position.getY(i)+(delta?delta.getY(i):0),z:position.getZ(i)+(delta?delta.getZ(i):0)
 }))
 return normalized(pts,false)?.p??null
}
export function calibrateExpressionEvidence(head:Object3D,frames:(LandmarkFrame|null)[],source:ExpressionEvidence['source']='unknown'):ExpressionEvidence{
 const rejected=(panel:ExpressionPanel,reason:string):ExpressionFit=>({panel,status:'rejected',reason})
 const face=head.getObjectByName('Portrait') as Mesh|undefined
 const report:ExpressionEvidence={strengths:{},panels:[],geometryCompatible:false,source}
 const scanned=face?.isMesh&&frameRig(face)
 const baseline=frames[0]&&normalizedFrame(frames[0])
 if(!scanned||!baseline||!geometryCompatible(baseline,scanned)){
  report.panels=EXPRESSION_REFERENCE_PANELS.map((p,i)=>rejected(p,i===0?'Neutral panel does not have compatible frontal geometry.':'A compatible neutral panel is required before calibration.'))
  return report
 }
 report.geometryCompatible=true
 report.panels.push({panel:EXPRESSION_REFERENCE_PANELS[0],status:'reference',reason:'Frontal geometry is compatible with the scan; this is not identity verification.'})
 const base=measurements(baseline),rigBase=measurements(scanned)
 for(let i=1;i<8;i++){
  const panel=EXPRESSION_REFERENCE_PANELS[i],raw=frames[i],current=raw&&normalizedFrame(raw)
  if(!current||stableRms(current,baseline)>.075){report.panels.push(rejected(panel,'Panel must contain one compatible, front-facing head; change in scale or pose exceeds tolerance.'));continue}
  if(i===5){report.panels.push({panel,status:'unsupported',reason:'This rig has no upper teeth or true lower-lip dental contact; F/V cannot be calibrated.'});continue}
  if(i===7){report.panels.push({panel,status:'unsupported',reason:'The current rig has partial squint only, not independently modelled closing lids; full blink is unsupported.'});continue}
  const m=measurements(current)
  if(!directionValid(i,m,base)){report.panels.push(rejected(panel,'Observed landmark motion does not show the requested expression clearly.'));continue}
  const targets:Target[]=i===1?['viseme_aa']:i===2?['viseme_E','viseme_ih']:i===3?['viseme_oh','viseme_ou']:i===4?['viseme_PP']:['mouthSmileLeft','mouthSmileRight']
  const candidates=targets.flatMap(target=>{
   const deformed=frameRig(face!,target);if(!deformed)return []
   const metric=i===6?smile(target.endsWith('Left')):speech
   const fitted=fitDelta(difference(metric(m),metric(base)),difference(metric(measurements(deformed)),metric(rigBase)))
   return fitted?[{target,...fitted}]:[]
  }).sort((a,b)=>b.cosine-a.cosine||a.residual-b.residual)
  const chosen=i===6?candidates:candidates.slice(0,1)
  if(!chosen.length){report.panels.push(rejected(panel,'No existing safe target reproduces the measured direction sufficiently.'));continue}
  for(const {target,strength,cosine,observed,capacity,residual,capped} of chosen){
   report.strengths[target]=strength
   report.panels.push({panel,status:capped?'capacity-limited':'calibrated',target,strength,cosine,observed,capacity,residual,
    reason:capped?'Observed expression exceeds this rig’s safe motion. Gain capped at 1, not a new reconstructed expression; residual quantifies the missing motion.':'Measured motion calibrates the existing bounded target only.'})
  }
 }
 return report
}

/** Crop exactly eight tiles and run bundled local detector. No source pixels
 * or raw landmarks are returned, stored, uploaded or added to the GLB. */
export async function scanExpressionEvidence(file:Blob,head:Object3D,progress:(message:string)=>void=()=>{},signal?:AbortSignal,source:ExpressionEvidence['source']='unknown'){
 const checkpoint=()=>{if(signal?.aborted)throw Error('Expression scan cancelled.')}
 checkpoint()
 const {decodePhoto}=await import('./scan'),{sheet}=await import('./portrait')
 const image=await decodePhoto(file,4096)
 const frames:(LandmarkFrame|null)[]=[]
 let session:Awaited<ReturnType<typeof import('./detect').session>>|undefined
 try{
  const ratio=image.width/image.height
  if(ratio<1.8||ratio>2.2||Math.min(image.width/4,image.height/2)<200)throw Error('Use a horizontal 4 × 2 expression sheet with eight equal close-up tiles.')
  session=await(await import('./detect')).session()
  for(let i=0;i<8;i++){
   checkpoint();progress('Checking expression '+(i+1)+' of 8…')
   const x0=Math.round(image.width*(i%4)/4),x1=Math.round(image.width*(i%4+1)/4),y0=Math.round(image.height*Math.floor(i/4)/2),y1=Math.round(image.height*(Math.floor(i/4)+1)/2)
   const width=x1-x0,height=y1-y0,scale=Math.min(1,1280/Math.max(width,height))
   const tile=sheet(Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale)))
   try{
    tile.getContext('2d',{willReadFrequently:true})!.drawImage(image,x0,y0,width,height,0,0,tile.width,tile.height)
    await new Promise(resolve=>setTimeout(resolve,0));checkpoint()
    const detected=await session.detect(tile)
    frames.push(detected.length===1?{points:detected[0],width:tile.width,height:tile.height}:null)
   }catch(e){checkpoint();frames.push(null)}finally{tile.width=tile.height=1}
  }
  checkpoint()
  return calibrateExpressionEvidence(head,frames,source)
 }finally{session?.dispose();image.width=image.height=1;frames.length=0}
}
