// @vitest-environment node
import {afterEach,beforeEach,expect,test,vi} from 'vitest'
import {BufferGeometry,Color,Float32BufferAttribute,Vector3} from 'three'
import {ear,scanEars} from './earFit'
import type {Photo} from './multiView'

const skin=[192,138,112]
class Canvas {
 width=320
 height=360
 pixels=new Uint8ClampedArray()
 getContext(){return this}
 drawImage(other:Canvas){this.pixels=other.pixels}
 getImageData(){return {data:this.pixels}}
}
beforeEach(()=>vi.stubGlobal('document',{createElement:()=>new Canvas()}))
afterEach(()=>vi.unstubAllGlobals())

function photo(left:number,right:number,tint=0):Photo{
 const image=new Canvas()
 const {width:w,height:h}=image
 image.pixels=new Uint8ClampedArray(w*h*4)
 const points=Array.from({length:468},()=>({x:.5,y:.5,z:0}))
 points[10].y=70/h;points[152].y=248/h
 points[263].y=points[33].y=145/h
 for(const side of [1,-1]){
  const line=side>0?[251,356,454,323,361,288,397]:[21,127,234,93,132,58,172]
  line.forEach((id,i)=>{points[id].x=(160+side*75)/w;points[id].y=(120+i*20)/h})
 }
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const px=x-160,extent=px>=0?left:right
  const shape=y>142&&y<=200?extent*(1-.00056*(y-158)**2):0
  const inside=Math.abs(px)<75+shape
  image.pixels.set(inside?[skin[0]+tint,skin[1],skin[2],255]:[0,255,0,255],(y*w+x)*4)
 }
 return {image:image as unknown as HTMLCanvasElement,points,index:0}
}

test('fits each visible ear independently and samples only the near oblique view',()=>{
 const front=photo(18,12)
 const baseline=scanEars(front,skin)
 const result=scanEars(front,skin,{left:photo(37,12,16),right:photo(18,29,-16)})
 expect(result.left!.flare).toBeGreaterThan(result.right!.flare)
 expect(baseline.left!.oblique).toBe(false)
 expect(result.left!.oblique).toBe(true)
 expect(result.right!.oblique).toBe(true)
 expect(result.left!.breadth).toBeGreaterThan(result.right!.breadth)
 const sample=4*(16*10+8)
 expect(result.left!.tones[sample]).toBeGreaterThan(skin[0])
 expect(result.right!.tones[sample]).toBeLessThan(skin[0])
 expect(result.left!.tones.some((v,i)=>i%4===1&&v===255)).toBe(false)
 expect(result.left!.tones.byteLength).toBeLessThan(2048)
})

test('ignores a missing or cropped outline without copying the opposite side',()=>{
 expect(scanEars(photo(0,14),skin).left).toBeUndefined()
 expect(scanEars(photo(0,14),skin).right).toBeDefined()
 expect(scanEars(photo(120,0),skin).left).toBeUndefined()
 const missing=photo(17,15)
 missing.image.width=55
 expect(scanEars(missing,skin)).toEqual({})
})

test('mirrored closed auricles preserve the ear tint used by the body collar',()=>{
 const color=new Color(...skin.map(v=>v/255) as [number,number,number]).convertSRGBToLinear()
 const measured=scanEars(photo(16,12),skin)
 for(const fit of [undefined,measured])for(const side of [-1,1]){
  const mesh=ear(side,skin,75,fit),g=mesh.geometry
  try{
   expect(mesh.name).toBe(side>0?'Ear_L':'Ear_R')
   const p=g.getAttribute('position'),n=g.getAttribute('normal'),rgb=g.getAttribute('color')
   expect(rgb.getX(0)).toBeCloseTo(color.r*.62,6)
   expect(rgb.getY(0)).toBeCloseTo(color.g*.62*.91,6)
   expect(rgb.getZ(0)).toBeCloseTo(color.b*.62*.91,6)
   expect(side*n.getX(0)).toBeGreaterThan(0)
   expect(Array.from(n.array).every(Number.isFinite)).toBe(true)
   expect(g.index!.count/3).toBeLessThan(2200)
   g.computeBoundingBox()
   expect(g.boundingBox!.getSize(new Vector3()).y).toBeGreaterThan(50)
   expect(g.boundingBox!.min.x*side).toBeGreaterThan(60)
   expect(g.boundingBox!.max.x*side).toBeGreaterThan(60)
   const edges=new Map<number,number>()
   const a=new Vector3(),b=new Vector3(),c=new Vector3()
   let minimum=Infinity
   for(let i=0;i<g.index!.count;i+=3){
    const ids=[0,1,2].map(k=>g.index!.getX(i+k))
    a.fromBufferAttribute(p,ids[0]);b.fromBufferAttribute(p,ids[1]);c.fromBufferAttribute(p,ids[2])
    minimum=Math.min(minimum,b.sub(a).cross(c.sub(a)).length())
    ids.forEach((v,j)=>{
     const next=ids[(j+1)%3],key=Math.min(v,next)*p.count+Math.max(v,next)
     edges.set(key,(edges.get(key)??0)+1)
    })
   }
   expect(minimum).toBeGreaterThan(.001)
   expect(new Set(edges.values())).toEqual(new Set([2]))
  }finally{g.dispose();mesh.material.dispose()}
 }
})

test('the near camera resolves ear depth independently without changing frontal prominence',()=>{
 const front=photo(17,17)
 const turned=scanEars(front,skin,{left:{...photo(39,17),yaw:-37},right:{...photo(17,28),yaw:40}})
 const baseline=scanEars(front,skin)
 expect(turned.left!.setback).toBeGreaterThan(turned.right!.setback+5)
 expect(turned.left!.setback).toBeLessThanOrEqual(25)
 expect(turned.left!.flare).toBe(baseline.left!.flare)
 expect(baseline.left!.setback).toBe(11)
 // The fitted bowl must emerge through the lateral skull, with the
 // rear still embedded. Include a matching point on the opposite side.
 const scalp=new BufferGeometry(),{centerY,setback}=turned.left!
 scalp.setAttribute('position',new Float32BufferAttribute([-70,centerY,-setback,80,centerY,-setback],3))
 const mesh=ear(1,skin,75,turned,scalp)
 try{
  const p=mesh.geometry.getAttribute('position')
  expect(p.getZ(0)).toBeLessThan(-18)
  expect(p.getX(0)).toBeGreaterThan(80)
  expect(p.getX(p.count-1)).toBeLessThan(80)
 }finally{mesh.geometry.dispose();mesh.material.dispose();scalp.dispose()}
})
