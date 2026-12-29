// A single light source often leaves one side of a plain wall much
// brighter than the other. Estimate that change from empty margins only.
// Never correct the colours of the subject or include shoulders in the fit.
type Pixel={x:number,y:number,i:number}
const median=(a:number[])=>a.sort((x,y)=>x-y)[a.length>>1]

export function wallGradient(data:Uint8ClampedArray,w:number,h:number){
 const pixel=(u:number,v:number):Pixel=>{
  const x=Math.floor(u*w),y=Math.floor(v*h)
  return {x,y,i:4*(y*w+x)}
 }
 const left:Pixel[]=[],right:Pixel[]=[],top:Pixel[]=[]
 for(let n=1;n<=24;n++){
  left.push(pixel(.012,n/36))
  right.push(pixel(.988,n/36))
  top.push(pixel(n/25,.012))
 }
 const samples=[...left,...right,...top]
 // A PNG cutout has no meaningful wall RGB. Preserve the alpha path.
 if(samples.some(p=>data[p.i+3]<225))return
 const channels=[0,1,2].map(c=>{
  const dx=median(left.map((l,n)=>(data[right[n].i+c]-data[l.i+c])/(right[n].x-l.x)))
  // Widely separated pairs avoid amplifying compression noise. Estimate
  // each slope independently so one small object cannot tilt the wall.
  const slopes:number[]=[]
  for(const edge of [left,right])for(let i=0;i<12;i++){
   const a=edge[i],b=edge[i+12]
   slopes.push((data[b.i+c]-data[a.i+c])/(b.y-a.y))
  }
  const dy=median(slopes)
  const base=median(samples.map(p=>data[p.i+c]-p.x*dx-p.y*dy))
  return {dx,dy,base}
 })
 const range=Math.max(...channels.map(c=>Math.abs(c.dx)*w+Math.abs(c.dy)*h))
 if(range<12||range>190)return
 const [r,g,b]=channels
 const distanceSq=(x:number,y:number,i:number)=>
  (data[i]-r.base-r.dx*x-r.dy*y)**2+
  (data[i+1]-g.base-g.dx*x-g.dy*y)**2+
  (data[i+2]-b.base-b.dx*x-b.dy*y)**2
 // Cross-check the fitted sides against the top edge. A split wall or
 // clutter must not be accepted as a lighting gradient.
 const residuals:number[]=[]
 for(const edge of [left,right,top]){
  const errors=edge.map(p=>Math.sqrt(distanceSq(p.x,p.y,p.i))).sort((a,b)=>a-b)
  if(errors[12]>9||errors[18]>18)return
  residuals.push(...errors)
 }
 return {noise:median(residuals),distanceSq,
  at:(x:number,y:number)=>channels.map(c=>c.base+c.dx*x+c.dy*y)}
}
