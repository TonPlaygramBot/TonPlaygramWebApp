// Approximate body-specific landmarks fused across independently labeled views.
// No facial landmarks are used on any body view, including the back.
import type {BodyDirection,BodyMask} from './bodySilhouette'
export type PosePoint={x:number;y:number;visibility:number;presence?:number}
export type PoseCapture=Array<PosePoint|null>
export type PoseCaptures=Partial<Record<BodyDirection,PoseCapture>>
export type FusedJoint={index:number;x:number;y:number;z:number;depthViews:number}|null
export type PoseReference={views:Partial<Record<BodyDirection,number>>;joints:FusedJoint[];observations:number;lengths:Record<string,number|null>;torsoRange?:[number,number]}
const usable=(p:PosePoint|null|undefined):p is PosePoint=>!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<.65&&p.y>=0&&p.y<=1&&p.visibility>=.65&&(p.presence===undefined||p.presence>=.55)
export function normalizePose(points:any[],mask:BodyMask):PoseCapture{
 if(points.length!==33||mask.data.length!==mask.width*mask.height)return []
 const {width:w,height:h,data}=mask;let t=h,b=-1,l=w,r=-1
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[y*w+x]){t=Math.min(t,y);b=Math.max(b,y);l=Math.min(l,x);r=Math.max(r,x)}
 const H=b-t+1;if(H<160||l<2||r>=w-2||t<2||b>=h-2)return []
 return points.map((p,i)=>{
  if(i<11||!p||p.x<0||p.x>1||p.y<0||p.y>1)return null
  const normalized={x:(p.x*w-(l+r)/2)/H,y:(p.y*h-t)/H,visibility:p.visibility,presence:p.presence}
  return usable(normalized)?normalized:null
 })
}
export function fusePoseCaptures(captures:PoseCaptures):PoseReference{
 const views:PoseReference['views']={}
 for(const [d,p] of Object.entries(captures))views[d as BodyDirection]=p?.slice(11,33).filter(usable).length??0
 const joints=Array.from({length:33},(_,i):FusedJoint=>{
  if(i<11)return null
  const f=captures.front?.[i],b=captures.back?.[i]
  if(!usable(f)||!usable(b)||Math.abs(f.x+b.x)>.045||Math.abs(f.y-b.y)>.045)return null
  const x=(f.x-b.x)/2,y=(f.y+b.y)/2,zs:number[]=[]
  // Use the genuinely visible near-side only; the predictor may assign high
  // confidence to a far-side shoulder through the body. Body indices alternate.
  const side=i%2===1?'left':'right',p=captures[side]?.[i]
  if(usable(p)&&Math.abs(p.y-y)<=.055)zs.push(side==='left'?-p.x:p.x)
  if(!zs.length)return null
  return {index:i,x,y,z:zs[0],depthViews:1}
 })
 const lengths:Record<string,number|null>={}
 const segments={shoulders:[11,12],hips:[23,24],leftUpperArm:[11,13],rightUpperArm:[12,14],leftForearm:[13,15],rightForearm:[14,16],leftThigh:[23,25],rightThigh:[24,26],leftShin:[25,27],rightShin:[26,28],leftFoot:[29,31],rightFoot:[30,32]}
 for(const [k,[i,j]] of Object.entries(segments)){const a=joints[i],b=joints[j];lengths[k]=a&&b?Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z):null}
 const shoulder=joints[11]&&joints[12]?(joints[11]!.y+joints[12]!.y)/2:null,hip=joints[23]&&joints[24]?(joints[23]!.y+joints[24]!.y)/2:null
 const torsoRange=shoulder!==null&&hip!==null&&hip-shoulder>.16&&hip-shoulder<.38?[shoulder+.045,hip-.012] as [number,number]:undefined
 return {views,joints,observations:Object.values(views).reduce((n,v)=>n+(v??0),0),lengths,torsoRange}
}
