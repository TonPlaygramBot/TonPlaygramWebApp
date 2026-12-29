// @vitest-environment node
import {afterEach, beforeEach, expect, test, vi} from 'vitest'
import {Mesh, MeshStandardMaterial} from 'three'
import {fitRear} from './blendViews'
import {disposeHead} from './headModel'
import {reconstruct, type Photo} from './multiView'
import {createHead} from './portrait'
import topology from './topology'

// Synthetic orthographic views of the shipped canonical landmarks. No user
// photos or ML model downloads are required to check the reconstruction.
const skin=[179,126,89,255]
class Canvas {
 width=384
 height=384
 pixels?:Uint8ClampedArray
 constructor(public color=(x:number,y:number)=>skin){}
 getContext(){return this}
 save(){} restore(){} fillRect(){} beginPath(){} lineTo(){} moveTo(){} closePath(){} clip(){}
 drawImage(source:Canvas){this.color=source.color}
 createImageData(w:number,h:number){return {data:new Uint8ClampedArray(w*h*4)}}
 getImageData(x:number,y:number,w:number,h:number){
  if(this.pixels)return {data:this.pixels.slice()}
  const result=this.createImageData(w,h)
  for(let i=0;i<w*h;i++)result.data.set(this.color(x+i%w,y+Math.floor(i/w)),4*i)
  return result
 }
 putImageData(image:{data:Uint8ClampedArray}){this.pixels=image.data}
}
beforeEach(()=>vi.stubGlobal('document',{createElement:()=>new Canvas()}))
afterEach(()=>vi.unstubAllGlobals())
function photo(yaw=0,index=0):Photo{
 const a=yaw*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
 return {
  image:new Canvas() as unknown as HTMLCanvasElement,index,
  points:topology.base.map(([x,y,z])=>({x:.5+(x*c+z*s)/26,y:.5-y/26,z:(x*s-z*c)/26}))
 }
}
const rear=(cx=192)=>new Canvas((x,y)=>
 ((x-cx)/125)**2+((y-181)/151)**2<1
  ? x<cx?[160,37,21,255]:[21,37,160,255]
  : [0,255,0,255]) as unknown as HTMLCanvasElement

test('one frontal measurement yields a closed, textured rear without synthetic camera observations',()=>{
 const input=photo()
 const surface=reconstruct([input])
 expect(surface.scan?.angles).toEqual([0])
 expect(surface.scan?.pixels).toHaveLength(1)
 expect(surface.rear).toBeUndefined()
 expect(surface.scan?.depthChange).toBe(0)
 expect(surface.scan?.blend).toEqual({left:0,right:0})
 expect(surface.face.image).not.toBe(input.image)
 const head=createHead(surface,'short','#382811')
 try{
  const scalp=head.getObjectByName('Scalp') as Mesh
  const positions=scalp.geometry.getAttribute('position')
  expect(Array.from(positions.array).every(Number.isFinite)).toBe(true)
  scalp.geometry.computeBoundingBox()
  const bounds=scalp.geometry.boundingBox!
  expect(bounds.min.z).toBeLessThan(-110)
  expect(bounds.min.x).toBeLessThan(-75)
  expect(bounds.max.x).toBeGreaterThan(75)
  const tex=(scalp.material as MeshStandardMaterial).map!.image as Canvas
  const center=4*(tex.width*(tex.height-2)+tex.width/2)
  expect(tex.pixels![center+3]).toBe(255)
  expect(tex.pixels![center]).toBeGreaterThan(5)
 }finally{disposeHead(head)}
},30000)

test('rejects a side view alone, incomplete triples and invalid face data',()=>{
 expect(()=>reconstruct([photo(35)])).toThrow(/front view/)
 expect(()=>reconstruct([photo(),photo(35)])).toThrow()
 expect(()=>reconstruct([photo(),photo(),photo()])).toThrow(/too similar/)
 expect(()=>reconstruct([{...photo(),points:[]}])).toThrow(/portrait/)
})

test('requires an uncropped, centered rear silhouette with contrast',()=>{
 expect(()=>fitRear(new Canvas() as unknown as HTMLCanvasElement)).toThrow(/back of your head/)
 expect(()=>fitRear(rear(72))).toThrow(/back of your head/)
 const small=rear()
 small.width=90
 expect(()=>fitRear(small)).toThrow(/back of your head/)
})

test('keeps three-view refinement, projecting only the masked rear onto the correct sides',()=>{
 const source=rear()
 const surface=reconstruct([photo(35,0),photo(-35,1),photo(0,2)],undefined,source)
 expect(surface.scan?.angles).toEqual([-35,0,35])
 expect(surface.scan?.blend.left).toBeGreaterThan(.001)
 expect(surface.scan?.blend.right).toBeGreaterThan(.001)
 expect(surface.scan?.rear).toBe(true)
 expect(surface.rear!.field.length).toBeLessThan(40000)
 source.width=source.height=1
 const head=createHead(surface,'short','#382811')
 try{
  const scalp=head.getObjectByName('Scalp') as Mesh
  const tex=(scalp.material as MeshStandardMaterial).map!.image as Canvas
  expect(tex).not.toBe(source)
  const pixel=(u:number)=>4*(tex.width*Math.floor(tex.height*.78)+Math.floor(tex.width*u))
  const l=pixel(.25),r=pixel(.75),rgb=tex.pixels!
  expect(rgb[l]-rgb[l+2]).toBeGreaterThan(45)
  expect(rgb[r+2]-rgb[r]).toBeGreaterThan(45)
  expect(rgb.filter((_,i)=>i%4===1).some(v=>v>180)).toBe(false)
 }finally{disposeHead(head)}
},30000)

test('three views without a rear retain the measured side blend',()=>{
 const surface=reconstruct([photo(-31,0),photo(0,1),photo(31,2)])
 try{
  expect(surface.rear).toBeUndefined()
  expect(surface.scan?.angles).toEqual([-31,0,31])
  expect(surface.scan?.blend.left).toBeGreaterThan(.001)
  expect(surface.scan?.blend.right).toBeGreaterThan(.001)
 }finally{surface.face.dispose()}
},30000)
