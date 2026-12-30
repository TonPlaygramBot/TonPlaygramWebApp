// @vitest-environment node
import {Vector3} from 'three'
import {expect,test} from 'vitest'
import {faceMesh,rimSegments} from './faceMesh'
import topology from './topology'

const template=()=>topology.base.map(([x,y,z])=>new Vector3(10*x,10*y,10*z))
const atlas=(points:Vector3[])=>points.flatMap(p=>[.5+p.x/170,.5+p.y/250])

// Known relief sampled only at the actual irregular facial landmarks, in mm.
// This measures interpolation between observations, not detector accuracy.
function relief(x:number,y:number){
 const bump=(dx:number,dy:number,width:number,height:number,depth:number)=>
  depth*Math.exp(-.5*((dx/width)**2+(dy/height)**2))
 return 75-.003*x*x-.002*y*y
  +bump(x,y+10,9,11,18)+bump(x,y-4,6,26,11)
  +bump(x,y+38,18,3.8,6)+bump(x,y+50,16,4,6)
  +bump(Math.abs(x)-31,y-25,17,8.5,-10)+bump(Math.abs(x)-31,y-39,18,5.2,7)
  +bump(x-38,y+8,13,19,11)+bump(x+36,y+5,17,21,13)
}

test('small facial features retain curvature next to broader cheek triangles',()=>{
 const points=template()
 for(const p of points)p.z=relief(p.x,p.y)
 const {geometry,rim}=faceMesh(points,atlas(points))
 try{
  const position=geometry.getAttribute('position'),edge=new Set(rim)
  const rms=(x0:number,x1:number,y0:number,y1:number)=>{
   let sum=0,count=0
   for(let i=points.length;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i)
    if(edge.has(i)||Math.abs(x)<x0||Math.abs(x)>=x1||y<=y0||y>=y1)continue
    sum+=(position.getZ(i)-relief(x,y))**2
    count++
   }
   expect(count).toBeGreaterThan(400)
   return Math.sqrt(sum/count)
  }
  // Area-weighted tangents measured 0.163, 0.224, 0.258 and 0.280 mm.
  expect(rms(0,23,-54,-34)).toBeLessThan(.145)
  expect(rms(20,60,-34,12)).toBeLessThan(.20)
  expect(rms(0,15,-27,17)).toBeLessThan(.253)
  expect(rms(16,50,12,48)).toBeLessThan(.275)
 }finally{geometry.dispose()}
})

test('nearly closed lids and lips keep finite normals, atlas alignment and all parent windings',()=>{
 const points=template()
 for(const [a,b] of [[13,14],[159,145],[386,374]])points[a].lerp(points[b],.99)
 const {geometry,rim}=faceMesh(points,atlas(points))
 try{
  const p=geometry.getAttribute('position'),uv=geometry.getAttribute('uv')
  expect(p.count).toBe(7257)
  expect(rim.length).toBe(144)
  expect(geometry.getAttribute('normal').array.every(Number.isFinite)).toBe(true)
  const get=(i:number)=>new Vector3().fromBufferAttribute(p,i)
  let uvError=0
  for(let i=0;i<p.count;i++){
   const v=get(i)
   uvError=Math.max(uvError,Math.abs(uv.getX(i)-.5-v.x/170),Math.abs(uv.getY(i)-.5-v.y/250))
  }
  expect(uvError).toBeLessThan(1e-6)
  const perFace=rimSegments**2,index=geometry.index!
  expect(index.count).toBe(topology.faces.length*perFace)
  let min=Infinity
  for(let k=0;k<topology.faces.length;k+=3){
   const [a,b,c]=topology.faces.slice(k,k+3).map(get)
   const parent=b.sub(a).cross(c.sub(a))
   for(let j=k*perFace;j<(k+3)*perFace;j+=3){
    const u=get(index.getX(j)),v=get(index.getX(j+1)),w=get(index.getX(j+2))
    min=Math.min(min,perFace*v.sub(u).cross(w.sub(u)).dot(parent)/parent.lengthSq())
   }
  }
  expect(min).toBeGreaterThan(.1)
 }finally{geometry.dispose()}
})

test('adaptive splits improve depth at the same projected locations without opening edges or shifting UVs',()=>{
 const samples=template()
 for(const p of samples)p.z=relief(p.x,p.y)
 const base=faceMesh(samples,atlas(samples),144)
 const fine=faceMesh(samples,atlas(samples),800)
 try{
  const original=base.geometry.getAttribute('position'),p=fine.geometry.getAttribute('position')
  const uv=fine.geometry.getAttribute('uv'),ix=fine.geometry.index!.array
  expect(fine.rim).toEqual(base.rim)
  expect(p.count).toBe(original.count+3072)
  expect(ix.length).toBe(base.geometry.index!.count+3072*6)
  expect(p.array.slice(0,original.array.length)).toEqual(original.array)
  expect(fine.geometry.getAttribute('normal').array.every(Number.isFinite)).toBe(true)
  const directed=new Set<number>(),neighbors=new Map<number,number[]>()
  const key=(a:number,b:number)=>a*p.count+b
  for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
   const a=ix[i+j],b=ix[i+(j+1)%3]
   directed.add(key(a,b))
   if(a>=original.count&&b<original.count){
    if(!neighbors.has(a))neighbors.set(a,[])
    neighbors.get(a)!.push(b)
   }
  }
  expect(directed.size).toBe(ix.length)
  const boundary=new Set<number>()
  for(const id of directed){
   const a=Math.floor(id/p.count),b=id%p.count
   if(!directed.has(key(b,a)))boundary.add(a)
  }
  expect(boundary).toEqual(new Set(base.rim))
  // Find the old shared chord independently of the subdivision routine.
  // Compare interpolated Z before and after to an analytic surface in mm.
  let before=0,after=0,matched=0,error=0
  for(let i=original.count;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),ids=neighbors.get(i)!
   error=Math.max(error,Math.abs(uv.getX(i)-.5-x/170),Math.abs(uv.getY(i)-.5-y/250))
   chord:for(const a of ids)for(const b of ids){
    if(a>=b||Math.hypot((p.getX(a)+p.getX(b))/2-x,(p.getY(a)+p.getY(b))/2-y)>1e-5)continue
    const z=relief(x,y)
    before+=((p.getZ(a)+p.getZ(b))/2-z)**2
    after+=(p.getZ(i)-z)**2
    matched++
    break chord
   }
  }
  expect(matched).toBe(p.count-original.count)
  expect(error).toBeLessThan(1e-6)
  expect(Math.sqrt(after/before)).toBeLessThan(.96)
 }finally{base.geometry.dispose();fine.geometry.dispose()}
})

test('a flat high-resolution crop does not spend the detail budget',()=>{
 const samples=template()
 for(const point of samples)point.z=45
 const {geometry}=faceMesh(samples,atlas(samples),2048)
 try{expect(geometry.getAttribute('position').count).toBe(7257)}
 finally{geometry.dispose()}
})
