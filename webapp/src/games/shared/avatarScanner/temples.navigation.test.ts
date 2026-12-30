// @vitest-environment node
import {expect,test} from 'vitest'
import {Vector3} from 'three'
import topology from './topology'
import {faceMesh,rimSegments} from './faceMesh'
import {fitShell,fitTemples,mapHead} from './headVolume'
import {measure,type Calibrated} from './multiView'
import type {Outline} from './outline'
import {sourcePatch} from './sourcePatch'
import {oval,scalpGrid,templeEdge,type Surface} from './portrait'

test('a high grazing silhouette lifts the observed crown without creating a shelf in the hidden profile',()=>{
 // A hemispherical crown with its duplicated UV meridian on the measured ridge.
 const C=72,R=42,pos:number[]=[]
 for(let j=0;j<=R;j++)for(let k=0;k<=C;k++){
  const a=2*Math.PI*(k%C)/C,b=.5*Math.PI*j/R
  const lateral=84*Math.sin(b)
  pos.push(Math.sin(a)*lateral,28+84*Math.cos(b),-Math.cos(a)*lateral)
 }
 const planes=Array.from({length:11},(_,i)=>{
  const t=(i-5)*.08
  return {axis:new Vector3(Math.sin(t),0,Math.cos(t)),limit:84}
 })
 // A single oblique view sees 14 mm more volume behind the top of the head.
 const axis=new Vector3(0,Math.SQRT1_2,-Math.SQRT1_2)
 planes.push({axis,limit:84+28*axis.y+14})
 const fit=fitShell({C,R,pos},planes)!
 const lift=(k:number)=>{
  const i=3*((R/2)*(C+1)+k)
  return new Vector3().fromArray(fit.pos,i).sub(new Vector3().fromArray(pos,i)).dot(axis)
 }
 expect(lift(0)).toBeGreaterThan(12)
 expect(Math.abs(lift(12))).toBeLessThan(.5) // 21 mm inside the observed edge
 for(let k=1;k<18;k++){
  expect(Math.abs(lift(k+1)+lift(k-1)-2*lift(k))).toBeLessThan(1)
 }
 const stride=3*(C+1)
 for(let j=0;j<=R;j++){
  const start=j*stride
  expect(fit.pos.slice(start,start+3)).toEqual(fit.pos.slice(start+stride-3,start+stride))
 }
 expect(fit.pos.slice(0,stride)).toEqual(pos.slice(0,stride))
 expect(fit.pos.slice(-stride)).toEqual(pos.slice(-stride))
})

test('the temples and jaw continue the portrait tangent without moving the neck or reversing a triangle',()=>{
 const points=topology.base.map(([x,y,z])=>new Vector3(10*x,10*(y-2.66),10*(z+2.43)))
 const {geometry,rim}=faceMesh(points,points.flatMap(()=>[0,0]))
 const grid=scalpGrid({points} as Surface,'photo')
 const {C,R,pos,id}=grid
 const next=fitTemples(grid,points)
 const stride=C+1
 const at=(p:number[],i:number)=>new Vector3().fromArray(p,3*i)
 // Test against the actual subdivided portrait, before the renderer
 // averages normals across the material boundary.
 const error=(p:number[],side:number,start:number,end:number)=>{
  let total=0
  for(let k=start*rimSegments;k<=end*rimSegments;k++){
   const i=side===1?k:C-k
   const f=new Vector3().fromBufferAttribute(geometry.getAttribute('normal'),rim[i])
   const across=at(p,i+1).sub(at(p,i-1))
   const back=at(p,i+stride).sub(at(p,i))
   total+=f.angleTo(across.cross(back))
  }
  return total
 }
 for(const side of [1,-1]){
  for(const [start,end] of [[2,7],[12,18]]){
   expect(error(next,side,start,end)).toBeLessThan(.6*error(pos,side,start,end))
  }
  for(let k=10*rimSegments;k<=18*rimSegments;k++){
   const col=side===1?k:C-k
   const anchor=at(pos,col)
   for(let i=col+stride;i<pos.length/3;i+=stride){
    const v=at(pos,i),shift=v.distanceTo(at(next,i))
    expect(shift).toBeLessThanOrEqual(v.distanceTo(anchor)>=20?1e-10:3.500001)
   }
  }
 }
 geometry.dispose()
 expect(next.slice(0,3*stride)).toEqual(pos.slice(0,3*stride))
 const end=3*stride*Math.floor(.4*R)
 expect(next.slice(end)).toEqual(pos.slice(end))
 let movement=0,alignment=1
 for(let k=0;k<id.length;k+=3){
  const normal=(p:number[])=>{
   const a=at(p,id[k])
   return at(p,id[k+1]).sub(a).cross(at(p,id[k+2]).sub(a))
  }
  const base=normal(pos)
  if(base.lengthSq()>1e-10)alignment=Math.min(alignment,base.dot(normal(next))/base.lengthSq())
  movement=Math.max(movement,at(pos,id[k]).distanceTo(at(next,id[k])))
 }
 expect(movement).toBeLessThanOrEqual(6)
 expect(alignment).toBeGreaterThan(.05)
})

test('both scalp edges follow the blended portrait texels between landmarks, with flipped V',()=>{
 const data=new Uint8ClampedArray(8*8*4),uv=new Array<number>(468*2).fill(.5)
 for(let y=0;y<8;y++)for(let x=0;x<8;x++)data.set([x*30,y*30,x===3?200:0,255],(8*y+x)*4)
 const canvas={width:8,getContext:()=>({getImageData:()=>({data})})} as unknown as HTMLCanvasElement
 for(const k of [5,14,21,30]){
  uv[2*oval[k]]=1.5/8
  uv[2*oval[k+1]]=5.5/8
  uv[2*oval[k]+1]=uv[2*oval[k+1]+1]=k===5?.75:.25
 }
 const strip=templeEdge(canvas,uv,36*4+1)
 expect(strip.every(Number.isFinite)).toBe(true)
 const read=(u:number)=>Array.from(strip.slice(12*u,12*u+3))
 expect(read(5.5)).toEqual([90,45,200])
 expect(read(14.5)).toEqual([90,165,200])
 expect(read(21.5)).toEqual([90,165,200])
 expect(read(30.5)).toEqual([90,165,200])
 expect(read(5)).toEqual([30,45,0])
 expect(read(6)).toEqual([150,45,0])
})

test('the detail crop uses original pixel centres, with safe boundaries and no transparent bleed',()=>{
 const data=new Uint8ClampedArray([10,20,30,255,30,40,50,255,50,60,70,255,70,80,90,255])
 const image={width:10,height:12,getContext:()=>({getImageData:()=>({data})})} as unknown as HTMLCanvasElement
 const patch=sourcePatch(image,10,11,2,2)!
 expect([patch.x,patch.y]).toEqual([8,10])
 expect(patch(8.5,10.5)).toEqual([10,20,30])
 expect(patch(9,11)).toEqual([40,50,60])
 expect(patch(9.5,11.5)).toEqual([70,80,90])
 expect(patch(9.51,11)).toBeUndefined()
 expect(patch(NaN,11)).toBeUndefined()
 data[3]=0
 expect(patch(9,11)).toBeUndefined()
 expect(sourcePatch(image,5,5,4,4)).toBeUndefined() // short canvas read
})

test('registered temples recover independent two-pixel hairs from bounded crops and respect transparency',()=>{
 const points=topology.base.map(([x,y,z])=>new Vector3(10*x,10*(y-2.66),10*(z+2.43)))
 const reads:number[][]=[]
 let unavailable=false
 const view=(yaw:number,direction:Calibrated['direction']):Calibrated=>{
  const a=yaw*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
  const image={width:1600,height:1600,getContext:()=>({getImageData:(x:number,y:number,w:number,h:number)=>{
   reads.push([yaw,x,y,w,h])
   if(unavailable)throw Error('Canvas readback unavailable')
   const data=new Uint8ClampedArray(w*h*4)
   for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const k=4*(j*w+i),stripe=(i+x)%4<2?64:196
    if(j+y<660){data[k+1]=255;continue} // invisible green must never reach the atlas
    data[k]=yaw<0?stripe:125;data[k+1]=112;data[k+2]=yaw>0?stripe:125;data[k+3]=255
   }
   return {data}
  }})} as unknown as HTMLCanvasElement
  return {...measure({image,index:0,points:points.map(p=>({
   x:.5+(p.x*c+p.z*s)/260,y:.5-p.y/260,z:0
  }))}),direction}
 }
 // The downscaled mask is flat grey. Hair detail exists only in the photos.
 const frame:Outline={w:640,h:640,inside:()=>true,sample:()=>[125,112,125],
  span:(_x,y)=>{
   const dx=200*Math.sqrt(1-((y-318)/265)**2)
   return dx>0?{l:320-dx,r:320+dx,width:dx*2}:undefined
  }}
 const cameras=[view(0,'front'),view(-35,'left'),view(35,'right')]
 const frames=new Map(cameras.map(c=>[c.image,frame]))
 const surface={points,crown:{rise:42}} as Surface
 const shell=mapHead(surface,cameras,frames)!
 expect(shell.views).toBe(3)
 expect(reads.map(r=>r[0])).toEqual([0,-35,35])
 expect(reads[0][3]*reads[0][4]).toBeLessThanOrEqual(512*384)
 for(const [,x,y,w,h] of reads){
  expect(w*h).toBeLessThanOrEqual(512*768)
  expect(x>=0&&y>=0&&x+w<=1600&&y+h<=1600).toBe(true)
 }
 expect(shell.paint.some((v,i)=>i%4===1&&v>112)).toBe(false)
 const strip=(data:Uint8ClampedArray,meridian:number,ch:number)=>Array.from({length:16},(_,i)=>
  data[4*((4+2*i)*1024+Math.round(meridian/36*1023))+ch])
 unavailable=true
 const fallback=mapHead(surface,cameras,frames)!
 expect(fallback.pos).toEqual(shell.pos)
 for(const [meridian,ch] of [[6,0],[30,2]]){
  const hair=strip(shell.paint,meridian,ch)
  expect(Math.max(...hair)-Math.min(...hair)).toBeGreaterThan(110)
  expect(strip(shell.paint,meridian,2-ch)).toEqual(Array(16).fill(125))
  expect(strip(fallback.paint,meridian,ch)).toEqual(Array(16).fill(125))
 }
},30000)

test('crown and nape use only visible detail from their own registered photos, without changing the fitted skull',()=>{
 const points=topology.base.map(([x,y,z])=>new Vector3(10*x,10*(y-2.66),10*(z+2.43)))
 const W=1600
 let reads=0
 const image=(rear:boolean)=>({width:W,height:W,getContext:()=>({
  getImageData:(x:number,y:number,w:number,h:number)=>{
   reads++
   expect(w*h).toBeLessThanOrEqual(512*(rear?768:384))
   const data=new Uint8ClampedArray(w*h*4)
   for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const k=(j*w+i)*4
    const stripe=(i+x)%6<3?60:190
    data[k]=rear?125:stripe
    data[k+1]=112
    data[k+2]=rear?stripe:125
    data[k+3]=255
    // An opaque distraction inside the image but excluded by the mask.
    if(i+x<750&&j+y<650)data[k+1]=255
   }
   return {data}
  }
 })}) as unknown as HTMLCanvasElement
 const front=image(false),back=image(true)
 const photo:Calibrated={...measure({image:front,index:0,points:points.map(p=>({
  x:.5+p.x/260,y:.5-p.y/260,z:0
 }))}),direction:'front'}
 const frame:Outline={w:640,h:640,inside:(x,y)=>x>=300||y>=260,
  sample:(x,y)=>frame.inside(x,y)?[125,112,125]:undefined,
  span:(_x,y)=>{
   const dx=200*Math.sqrt(1-((y-318)/265)**2)
   return dx>0?{l:320-dx,r:320+dx,width:dx*2}:undefined
  }}
 const surface={points,crown:{rise:42},rear:{breadth:1,registration:{
  width:.625,cx:.5,top:.083,aspect:1.3,height:.8
 }}} as Surface
 const shell=mapHead(surface,[photo],new Map([[front,frame],[back,frame]]),back)!
 expect(shell.views).toBe(2)
 expect(reads).toBe(2)
 let red=0,blue=0
 for(let i=0;i<shell.paint.length;i+=4){
  if(!shell.paint[i+3])continue
  if(Math.abs(shell.paint[i]-125)>40)red++
  if(Math.abs(shell.paint[i+2]-125)>40)blue++
  if(shell.paint[i+1]!==112)throw Error('Outside-mask sample')
 }
 expect(red).toBeGreaterThan(250)
 expect(blue).toBeGreaterThan(250)
},30000)
