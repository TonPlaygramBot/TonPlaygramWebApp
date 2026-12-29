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

test('removes frontal yaw and pitch in object space without changing the photo projection',()=>{
 const ref=photo(),angled=photo(10)
 const a=12*Math.PI/180
 angled.points=angled.points.map(p=>{
  const y=p.y-.5
  return {x:p.x,y:.5+y*Math.cos(a)-p.z*Math.sin(a),z:y*Math.sin(a)+p.z*Math.cos(a)}
 })
 const baseline=reconstruct([ref]),result=reconstruct([angled])
 try{
  expect(result.points).toHaveLength(468)
  expect(Math.max(...result.points.map((p,i)=>p.distanceTo(baseline.points[i])))).toBeLessThan(.001)
  expect(result.uv).not.toEqual(baseline.uv)
 }finally{baseline.face.dispose();result.face.dispose()}
},30000)

function portraitWithOutline(top=20,neckWidth=160){
 const input=photo()
 input.image=new Canvas((x,y)=>{
  if(y>278&&Math.abs(x-192)<neckWidth/2)return y<362?[169,113,82,255]:[16,16,20,255]
  if(((x-192)/123)**2+((y-175)/(175-top))**2<1)return y<69?[40,21,11,255]:skin
  return [0,255,0,255]
 }) as unknown as HTMLCanvasElement
 return input
}

test('fits crown height, hair colour and neck width without copying the wall, clothes or source image',async()=>{
 const {scanOutline}=await import('./outline')
 const high=scanOutline(portraitWithOutline(10,175),skin.slice(0,3))
 const low=scanOutline(portraitWithOutline(36,132),skin.slice(0,3))
 expect(high.crown!.rise).toBeGreaterThan(low.crown!.rise)
 expect(high.crown!.rgb).toEqual([40,21,11])
 expect(high.crown!.strip.filter((_,i)=>i%4===1).some(v=>v===255)).toBe(false)
 expect(high.neck!.width).toBeGreaterThan(low.neck!.width)
 expect(high.neck!.rgb[2]).toEqual([169,113,82])
 expect(high.neck!.rear).toBe(false)
 expect(JSON.stringify(high.neck)).not.toContain('image')
})

test('a tight crop across the chin cannot count as a visible neck',async()=>{
 const {scanOutline}=await import('./outline')
 const input=portraitWithOutline()
 const image=input.image as unknown as Canvas
 const original=image.color
 const chin=input.points[152].y*image.height
 image.color=(x,y)=>y>=chin?[16,16,20,255]:original(x,y)
 const fit=scanOutline(input,skin.slice(0,3))
 expect(fit.neck).toBeUndefined()
 expect(fit.crown).toBeDefined()
})

test('prefers a visible nape, ignores silhouettes clipped at the crown and falls back on a uniform wall',async()=>{
 const {scanOutline}=await import('./outline')
 const back=new Canvas((x,y)=>{
  if(Math.abs(x-192)<75&&y>229)return [161,104,79,255]
  return ((x-192)/103)**2+((y-144)/129)**2<1?[40,21,11,255]:[0,255,0,255]
 }) as unknown as HTMLCanvasElement
 const observed=scanOutline(portraitWithOutline(),skin.slice(0,3),back)
 expect(observed.neck?.rear).toBe(true)
 expect(observed.neck?.rgb[2]).toEqual([161,104,79])
 expect(scanOutline(portraitWithOutline(-55),skin.slice(0,3)).crown).toBeUndefined()
 expect(scanOutline(photo(),skin.slice(0,3))).toEqual({crown:undefined,neck:undefined})
})
