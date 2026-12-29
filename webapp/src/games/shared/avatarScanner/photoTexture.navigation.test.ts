// @vitest-environment node
import {expect, test, vi} from 'vitest'
import {BoxGeometry, CanvasTexture, Float32BufferAttribute, Group, Mesh, RepeatWrapping, SRGBColorSpace, Vector3, type MeshStandardMaterial} from 'three'
import {blendViews} from './blendViews'
import {previewNeck} from './gameAdapter'
import type {RegisteredView} from './headVolume'
import {decodeNeckAtlas, sampleNeck, wrapNeck} from './neckWrap'
import {oval, type NeckFit, type Outline} from './outline'
import topology from './topology'

type RGB=[number,number,number]
const skin:RGB=[170,120,94]
const fit:NeckFit={width:1,contour:[1,1,1],rgb:[skin,skin,skin],rear:false}

// The same cylinder is observed in four independent orthographic frames.
// A two-millimetre stripe falls between the original collar's vertex rings.
function camera(turn:number,colour:RGB):RegisteredView{
 const a=turn*2*Math.PI,s=Math.sin(a),c=Math.cos(a)
 const center=210+34*s
 const inside=(x:number,y:number)=>Math.abs(x-center)<=110&&y>=0&&y<420
 const sample=(x:number,y:number):RGB|undefined=>{
  if(!inside(x,y))return
  const down=(y-70)/2
  if(down<78)return [214,150,117] // jaw
  if(down>128)return [15,70,180] // blue shirt
  return Math.abs(down-104)<1.5?colour:skin
 }
 const face:[Float32Array,Float32Array]=[new Float32Array(420).fill(420),new Float32Array(420)]
 face[0].fill(0,0,226);face[1].fill(420,0,226)
 return {
  u:new Vector3(c,0,-s),v:new Vector3(0,1,0),w:new Vector3(s,0,c),
  x:210,y:70,sx:2,sy:2,face:turn===.5?undefined:face,
  frame:{w:420,h:420,inside,sample,span:()=>({l:center-110,r:center+110,width:220})}
 }
}

const colors:RGB[]=[[206,147,114],[154,108,82],[139,102,74],[188,131,107]]
const captured=()=>wrapNeck(fit,colors.map((colour,i)=>camera(i/4,colour)),skin)!

test('neck texels retain fine detail in all four directions and reject jaw and clothing',()=>{
 const {atlas,wrap}=captured()
 const decoded=decodeNeckAtlas(atlas)!
 const saved=JSON.stringify({...fit,atlas,wrap})
 expect(saved.length).toBeLessThan(150000)
 expect(saved).not.toContain('frame')
 const sample=(turn:number,down:number)=>{
  const rgb:number[]=[]
  sampleNeck(wrap,decoded,turn,(down-46)/107,rgb)
  return rgb.map(Math.round)
 }
 colors.forEach((colour,i)=>{
  expect(sample(i/4,104)).toEqual(colour)
  expect(sample(i/4,99)).toEqual(skin)
  expect(sample(i/4,149)).toEqual(skin)
 })
 expect(sample(-.25,104)).toEqual(colors[3])
 expect(sample(1,104)).toEqual(colors[0])
 expect(sample(0,50)).toEqual(skin)
 expect(Array.from(decoded.data).filter((_,i)=>i%4===2).every(v=>v<120)).toBe(true)
})

test('a measured 30 degree view retains the visible profile even without a perpendicular camera',()=>{
 const {atlas,wrap}=wrapNeck(fit,[camera(1/12,colors[0])],skin)!
 const decoded=decodeNeckAtlas(atlas),rgb:number[]=[]
 sampleNeck(wrap,decoded,.25,(104-46)/107,rgb)
 expect(rgb.map(Math.round)).toEqual(colors[0])
 sampleNeck(wrap,decoded,.75,(104-46)/107,rgb)
 expect(rgb.map(Math.round)).toEqual(skin)
})

test('one isolated skin-coloured sample inside a masked beard fades to the neck band',()=>{
 const front=camera(0,skin)
 const {sample}=front.frame
 front.frame.sample=(x,y)=>{
  if(Math.abs(x-209.5)<1&&Math.abs(y-276.5)<1)return [125,89,69]
  return Math.abs(y-276.5)<6?undefined:sample(x,y)
 }
 const {atlas,wrap}=wrapNeck(fit,[front],skin)!
 const detailed:number[]=[],band:number[]=[]
 sampleNeck(wrap,decodeNeckAtlas(atlas),0,51/95,detailed)
 sampleNeck(wrap,undefined,0,51/95,band)
 expect(detailed.map(Math.round)).toEqual(band.map(Math.round))
})

test('skin visible in another camera takes precedence at the jaw edge only',()=>{
 const front=camera(0,colors[0]),side=camera(.125,skin)
 // Both see the same stripe. Only the front camera sees it directly
 // under the chin, where it may be part of the beard.
 front.face![0].fill(0,0,275)
 front.face![1].fill(420,0,275)
 const {wrap,atlas}=wrapNeck(fit,[front,side],skin)!
 const rgb:number[]=[]
 sampleNeck(wrap,decodeNeckAtlas(atlas),0,51/95,rgb)
 expect(rgb.map(Math.round)).toEqual(skin)
})

test('preview wraps a restored atlas continuously, disposes its texture and tolerates old or corrupt data',()=>{
 const scan=captured()
 const head=new Group(),mm=new Group(),ear=new Mesh(new BoxGeometry())
 mm.name='HeadGeometry';ear.name='Ear_L'
 ear.geometry.setAttribute('color',new Float32BufferAttribute([.45,.31,.23],3))
 mm.add(ear);head.add(mm)
 mm.userData.neckFit=JSON.parse(JSON.stringify({...fit,...scan}))
 const dispose=previewNeck(head)!
 const neck=head.getObjectByName('NeckJoin') as Mesh
 const map=(neck.material as MeshStandardMaterial).map!
 expect(map.wrapS).toBe(RepeatWrapping)
 expect(map.flipY).toBe(false)
 expect(map.colorSpace).toBe(SRGBColorSpace)
 const uv=neck.geometry.getAttribute('uv')
 for(let i=0;i<uv.count;i+=49){
  expect(uv.getX(i+48)-uv.getX(i)).toBeCloseTo(1)
  expect(uv.getY(i)).toBe(uv.getY(i+48))
  for(const key of ['position','normal']){
   const p=neck.geometry.getAttribute(key)
   expect(new Vector3().fromBufferAttribute(p,i)).toEqual(new Vector3().fromBufferAttribute(p,i+48))
  }
 }
 expect(uv.getY(0)).toBeGreaterThan(uv.getY(uv.count-1))
 const release=vi.spyOn(map,'dispose')
 dispose()
 expect(release).toHaveBeenCalledOnce()
 for(const atlas of [undefined,scan.atlas.slice(4),'!'.repeat(scan.atlas.length)]){
  mm.userData.neckFit={...fit,...scan,atlas}
  const clear=previewNeck(head)!
  const fallback=head.getObjectByName('NeckJoin') as Mesh
  expect((fallback.material as MeshStandardMaterial).map).toBeNull()
  expect(fallback.geometry.getAttribute('color').count).toBe(13*48)
  clear()
 }
})

// A hole inside a valid triangle cannot be excluded by vertex masks. Keep
// the surrounding cheek available even with a differently scaled silhouette.
test('side projection rejects holes in a cropped photo without altering the opposite cheek',()=>{
 const size=384
 const points=(angle:number)=>topology.base.map(([x,y,z])=>({
  x:.5+(x*Math.cos(angle)+z*Math.sin(angle))/26,
  y:.5-y/26,z:(x*Math.sin(angle)-z*Math.cos(angle))/26
 }))
 const front=points(0),oblique=points(-.62)
 const canvas=(color:(x:number,y:number)=>number[])=>({
  width:size,height:size,
  getContext:()=>({
   getImageData:(x:number,y:number,w:number,h:number)=>{
    const data=new Uint8ClampedArray(w*h*4)
    for(let j=0;j<h;j++)for(let i=0;i<w;i++)data.set(color(x+i,y+j),4*(j*w+i))
    return {data}
   },
   putImageData:(image:ImageData)=>{output=image.data}
  })
 }) as unknown as HTMLCanvasElement
 let output:Uint8ClampedArray=new Uint8ClampedArray()
 const base=[...skin,255],wall=[0,255,0,255]
 const gap=(x:number,y:number)=>x>=231&&x<252&&y>=184&&y<206
 const side=canvas((x,y)=>gap(x,y)?wall:[101,69,55,255])
 const inside=(x:number,y:number)=>!gap(x*2,y*2)
 const frame:Outline={
  w:size/2,h:size/2,inside,span:()=>undefined,
  sample:(x,y)=>[-1,0,1].every(i=>inside(x+i,y)&&inside(x,y+i))?skin:undefined
 }
 const face=new CanvasTexture(canvas(()=>base))
 const surface={face,skin,points:[],rim:oval.map(()=>skin.slice()),detail:220,uv:front.flatMap(p=>[p.x,1-p.y])}
 const result=blendViews(surface,front,[{yaw:-35,points:oblique,image:side}],new Map([[side,frame]]))
 expect(result.left).toBeGreaterThan(.01)
 expect(result.right).toBe(0)
 let measured=0,wrongSide=0,wallPixels=0
 for(let i=0;i<size*size;i++){
  if(output[4*i+1]>skin[1]+1)wallPixels++
  if(output[4*i]<skin[0]-12){
   measured++
   if(i%size<size/2)wrongSide++
  }
 }
 expect(measured).toBeGreaterThan(100)
 expect(wrongSide).toBe(0)
 expect(wallPixels).toBe(0)
 // The lower jaw turns in past the cheek mask. Its visible perimeter
 // should pick up beard detail, but only when supported below the rim.
 const redAt=(k:number)=>{
  const p=front[oval[k]]
  return output[4*(Math.floor(size*p.y)*size+Math.floor(size*p.x))]
 }
 const jaw=redAt(14)
 expect(jaw).toBeLessThan(skin[0]-15)
 expect(redAt(18)).toBe(skin[0])
 expect(redAt(22)).toBe(skin[0])
 const edge=size/2*oblique[oval[14]].y
 const cropped={...frame,sample:(x:number,y:number)=>y>edge+.1?undefined:frame.sample(x,y)}
 blendViews(surface,front,[{yaw:-35,points:oblique,image:side}],new Map([[side,cropped]]))
 expect(redAt(14)).toBeGreaterThan(jaw+10)
 face.dispose()
})
