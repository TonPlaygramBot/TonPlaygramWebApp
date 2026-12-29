// @vitest-environment node
import {expect,test} from 'vitest'
import {Vector3} from 'three'
import topology from './topology'
import {faceMesh,rimSegments} from './faceMesh'
import {fitTemples} from './headVolume'
import {oval,scalpGrid,templeEdge,type Surface} from './portrait'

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
