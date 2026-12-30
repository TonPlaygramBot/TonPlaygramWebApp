// Optional rear-oblique views have no reliable frontal facial landmarks.
// Register a bounded upper-head silhouette fit at an approximate rear yaw;
// it never supplies a claim of measured eye/ear landmarks or exact angle.
import {Vector3} from 'three'
import type {Outline} from './outline'
import type {RearRegistration} from './portrait'
import type {RegisteredView} from './headVolume'
const median=(values:number[])=>{const a=[...values].sort((x,y)=>x-y);return(a[(a.length-1)>>1]+a[a.length>>1])*.5}
export type RearObliqueInput={frame:Outline;registration:RearRegistration;image:HTMLCanvasElement;sign:1|-1}
export function rearPairBounds(width:number,height:number,index:number){
 if(!Number.isInteger(width)||!Number.isInteger(height)||!Number.isInteger(index)||index<0||index>1||width/height<1.35)
  throw Error('Use one landscape image with two rear views side by side.')
 const x=Math.floor(width*index/2),w=Math.floor(width*(index+1)/2)-x
 if(Math.min(w,height)<384||w>height*1.7||height>w*2.4)throw Error('Use two high-resolution head portraits in the rear sheet.')
 return {x,y:0,w,h:height}
}
export function registerRearOblique(input:RearObliqueInput,positions:number[]):(RegisteredView&{yaw:number;error:number})|undefined{
 const {frame,registration:reg,sign}=input
 if(positions.length<300||positions.length%3||!positions.every(Number.isFinite))return
 const {w,h}=frame,observedCenter=reg.cx*w,observedTop=reg.top*h,observedWidth=reg.width*w
 if(!(observedWidth>100&&observedWidth<w*.95&&observedTop>=3&&observedTop<h*.3))return
 let top=-Infinity
 for(let i=1;i<positions.length;i+=3)top=Math.max(top,positions[i])
 if(!(top>70&&top<180))return
 let best:(RegisteredView&{yaw:number;error:number;score:number})|undefined
 for(const angle of [125,130,135,140,145]){
  const a=angle*Math.PI/180*sign,u=new Vector3(Math.cos(a),0,-Math.sin(a)),v=new Vector3(0,1,0),direction=new Vector3(Math.sin(a),0,Math.cos(a))
  const bins=Array.from({length:Math.ceil(top/5)+1},()=>({lo:Infinity,hi:-Infinity}))
  for(let i=0;i<positions.length;i+=3){
   const y=positions[i+1],j=Math.round(y/5)
   if(j<3||j>=bins.length)continue
   const x=u.x*positions[i]+u.z*positions[i+2]
   const b=bins[j];b.lo=Math.min(b.lo,x);b.hi=Math.max(b.hi,x)
  }
  const rows=bins.flatMap((b,j)=>b.hi-b.lo>55&&b.hi-b.lo<270?[{...b,y:j*5}]:[])
  const middle=rows.filter(p=>p.y>=25&&p.y<=65)
  if(rows.length<12||middle.length<5)continue
  const start=observedWidth/median(middle.map(p=>p.hi-p.lo))
  const center=median(middle.map(p=>(p.lo+p.hi)/2))
  if(!(start>.35&&start<6))continue
  for(const gain of [.86,.92,.98,1.04,1.10,1.16]){
   const scale=start*gain
   for(const dx of [-12,-6,0,6,12])for(const dy of [-10,-5,0,5,10]){
    const x=observedCenter-center*scale+dx*scale,y=observedTop+top*scale+dy*scale
    const errors:number[]=[]
    for(const row of rows){
     const py=y-scale*row.y,anchor=x+scale*(row.hi+row.lo)*.5
     const span=frame.span(anchor,py)
     if(!span)continue
     errors.push((Math.abs(span.l-(x+scale*row.lo))+Math.abs(span.r-(x+scale*row.hi)))/(2*scale))
    }
    if(errors.length<rows.length*.65)continue
    const error=median(errors),score=error+(rows.length-errors.length)*.7+Math.abs(angle-135)*.07
    if(error>14||score>= (best?.score??Infinity))continue
    best={frame,u,v,w:direction,x,y,sx:scale,sy:scale,yaw:angle*sign,error,score}
   }
  }
 }
 return best
}
