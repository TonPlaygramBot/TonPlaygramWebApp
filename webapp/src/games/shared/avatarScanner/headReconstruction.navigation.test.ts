// @vitest-environment node
import {afterEach, beforeEach, expect, test, vi} from 'vitest'
import {Mesh, MeshStandardMaterial,Vector3} from 'three'
import {fitRear} from './blendViews'
import {disposeHead} from './headModel'
import {reconstruct,refineDepth,measure, type Photo} from './multiView'
import {createHead} from './portrait'
import {scanOutline} from './outline'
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
 // Apply the same crop and scale as the browser. Skin samples come from
 // the fitted face texture, whose pixels are not in source coordinates.
 drawImage(source:Canvas,dx=0,dy=0,dw=source.width,dh=source.height){
  const read=source.color
  this.color=(x,y)=>read((x-dx)*source.width/dw,(y-dy)*source.height/dh)
 }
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

// Orthographic, millimetre-scale silhouettes. Keep the landmarks identical
// across the three bodies, so the face alone can never decide the match.
function upperBody(head:number,neck:number,inner:number,outer:number,scale=1,covered=false){
 const front=photo()
 const wall=[12,35,51,255]
 const image=new Canvas((x,y)=>{
  const dx=Math.abs(x/scale-248),drop=y/scale-140
  if(drop < -110)return wall
  if(drop<90)return dx<head*.5&&!(drop>8&&dx<3)?skin:wall
  const width=drop<inner?neck:drop<outer?head*1.49:head*1.75
  if(dx>=width/2)return wall
  return covered&&dx>.25*neck?[25,90,180,255]:skin
 })
 image.height=image.width=500*scale
 const mark=(i:number,x:number,y:number)=>{front.points[i]={x:(248+x)/500,y:(140+y)/500,z:0}}
 mark(234,-82,15);mark(454,82,15);mark(33,-45,0);mark(263,45,0);mark(152,0,112)
 return {...front,image:image as unknown as HTMLCanvasElement,camera:{yaw:0,pitch:0,roll:0}}
}

test('a softly lit wall keeps the measured jaw and neck from both directions',()=>{
 const scan=(direction:number)=>{
  const front=upperBody(200,152,146,164)
  const image=front.image as unknown as Canvas
  const color=image.color
  image.color=(x,y)=>{
   const rgba=color(x,y)
   if(rgba[0]!==12)return rgba
   const v=180+direction*(x-250)*.22-(y-250)*.06
   return [v,v+3,v+5,255]
  }
  const frames=new Map()
  const fit=scanOutline(front,skin,undefined,undefined,frames)
  const frame=frames.get(front.image)!
  expect(frame.span(248,254)).toEqual({l:173,r:323,width:150})
  expect(frame.sample(38,254)).toBeUndefined()
  expect(frame.sample(448,254)).toBeUndefined()
  expect(fit.bodyMatch).toEqual({id:'turi',shoulders:true})
  expect(fit.neck).toBeDefined()
  return fit.neck
 }
 expect(scan(1)).toEqual(scan(-1))
})

test('photo suggestions use the real shoulder flare and unclamped neck across framing scales',()=>{
 for(const scale of [.7,1,2]){
  const samples=[
   ['turi',200,152,146,164],
   ['rpm-current',192,103,182,189],
   ['classic',179,145,125,134]
  ] as const
  for(const [id,head,neck,inner,outer] of samples){
   const {bodyMatch}=scanOutline(upperBody(head,neck,inner,outer,scale),skin)
   expect(bodyMatch).toEqual({id,shoulders:true})
  }
 }
})

test('shoulders break a near tie, while ambiguous, covered and tilted necks keep manual choice',()=>{
 const match=(input:ReturnType<typeof upperBody>)=>scanOutline(input,skin).bodyMatch
 expect(match(upperBody(200,130,190,197))?.id).toBe('rpm-current')
 expect(match(upperBody(200,130,146,164))?.id).toBe('turi')
 expect(match(upperBody(200,130,300,310))).toBeUndefined()
 expect(match(upperBody(200,152,300,310))).toEqual({id:'turi',shoulders:false})
 expect(match(upperBody(200,152,146,164,1,true))).toBeUndefined()
 const tilted=upperBody(192,103,182,189)
 tilted.camera.roll=15
 expect(match(tilted)).toBeUndefined()
})

test('one frontal measurement yields a closed, textured rear without synthetic camera observations',()=>{
 const input=photo()
 const surface=reconstruct([input])
 expect(surface.scan?.angles).toEqual([0])
 expect(surface.scan?.indices).toEqual([0])
 expect(surface.scan?.neckViews).toEqual({left:false,right:false,front:false,rear:false})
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
 expect(surface.scan?.indices).toEqual([1,2,0])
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

test('fits the photographed upper skull, keeps the seam welded and ignores the wall',async()=>{
 const {scalpGrid}=await import('./portrait')
 const surface=reconstruct([portraitWithOutline()])
 const {C,R,pos}=scalpGrid(surface,'photo')
 const shell=surface.shell!
 expect(shell.views).toBe(1)
 expect(shell.error[1]).toBeLessThan(shell.error[0])
 expect(shell.pos.slice(0,3*(C+1))).toEqual(pos.slice(0,3*(C+1)))
 expect(shell.pos.slice(-3*(C+1))).toEqual(pos.slice(-3*(C+1)))
 let max=0
 for(let i=0;i<pos.length;i+=3){
  const d=Math.hypot(...[0,1,2].map(k=>pos[i+k]-shell.pos[i+k]))
  max=Math.max(max,d)
 }
 expect(max).toBeGreaterThan(.5)
 expect(max).toBeLessThanOrEqual(16.00001)
 for(let row=0;row<=R;row++){
  const k=3*(C+1)*row
  expect(shell.pos.slice(k,k+3)).toEqual(shell.pos.slice(k+3*C,k+3*C+3))
 }
 expect(shell.paint.some((v,i)=>i%4===3&&v>100)).toBe(true)
 expect(shell.paint.some((v,i)=>i%4===1&&v===255)).toBe(false)
 const head=createHead(surface,'photo','#172832')
 try{
  const scalp=head.getObjectByName('Scalp') as Mesh
  expect(scalp.geometry.getAttribute('position').array).toEqual(new Float32Array(shell.pos))
  expect(scalp.userData).toEqual({})
 }finally{disposeHead(head)}
},30000)

test('skips contour fitting if the crown is clipped and rejects inconsistent planes',async()=>{
 const {fitShell}=await import('./headVolume')
 const {scalpGrid}=await import('./portrait')
 const clipped=reconstruct([portraitWithOutline(-55)])
 try{
  expect(clipped.shell).toBeUndefined()
  const grid=scalpGrid(clipped,'short')
  const planes=clipped.points.slice(0,20).map(p=>({axis:p.clone().normalize(),limit:500}))
  expect(fitShell(grid,planes)).toBeUndefined()
 }finally{clipped.face.dispose()}
},30000)

test('samples the nape below the eyes without mapping the transparent wall or losing the front neck',async()=>{
 const {scalpGrid}=await import('./portrait')
 const front=portraitWithOutline()
 const back=new Canvas((x,y)=>{
  if(Math.abs(x-192)<74&&y>229)return [162,109,78,255]
  return ((x-192)/103)**2+((y-144)/129)**2<1?[6,9,12,255]:[0,255,0,0]
 }) as unknown as HTMLCanvasElement
 const s=reconstruct([front],undefined,back)
 try{
  expect(s.neck?.rear).toBe(true)
  expect(s.neck?.views).toBe(2)
  expect(s.scan?.neckViews).toEqual({left:false,right:false,front:true,rear:true})
  expect(s.neck).not.toHaveProperty('neckViews')
  expect(s.neck?.wrap).toHaveLength(48*12*3)
  const {paint,pos}=s.shell!
  const {C,R}=scalpGrid(s,'photo')
  // The median rear meridian runs down the back of the head below eye level.
  // A forehead-only projection would leave all these texels empty.
  let sampled=0
  for(let r=0;r<R;r++){
   const i=3*(r*(C+1)+C/2)
   if(pos[i+1]>-12||pos[i+1]<-54||pos[i+2]>-80)continue
   const k=4*(Math.round(r/R*511)*1024+512)
   if(paint[k+3]>90&&paint[k]===6&&paint[k+2]===12)sampled++
  }
  expect(sampled).toBeGreaterThan(1)
  expect(paint.some((v,i)=>i%4===1&&v===255)).toBe(false)
 }finally{s.face.dispose()}
},30000)

test('each jaw strip follows its own oblique image up to the ear without projecting the wall',()=>{
 const flank=(angle:number,index:number,color:number[])=>{
  const view=photo(angle,index)
  const portrait=portraitWithOutline().image as unknown as Canvas
  const sign=angle<0?1:-1
  view.image=new Canvas((x,y)=>{
   const rgb=portrait.color(x,y)
   if(rgb[1]===255)return rgb
   return sign*(x-192)>30&&y>165&&y<278?color:rgb
  }) as unknown as HTMLCanvasElement
  return view
 }
 const left=[75,31,25,255],right=[25,31,75,255]
 const input=reconstruct([flank(-35,1,left),portraitWithOutline(),flank(40,2,right)])
 try{
  const {paint}=input.shell!
  const pixel=(meridian:number,v:number)=>{
   const at=4*(Math.round(meridian/36*1023)+Math.round(v*511)*1024)
   return Array.from(paint.slice(at,at+4))
  }
  for(const [k,color] of [[10,left],[26,right]] as const){
   const near=pixel(k,.016)
   expect(near.slice(0,3)).toEqual(color.slice(0,3))
   expect(near[3]).toBeGreaterThan(150)
   expect(pixel(k,.17)[3]).toBe(0)
  }
  expect(pixel(18,.015)[3]).toBe(0)
  expect(paint.some((v,i)=>i%4===1&&v===255)).toBe(false)
 }finally{input.face.dispose()}
},30000)

test('rejects duplicate-side supplemental angles rather than silently treating them as two profiles',()=>{
 const primary=[photo(0,0),photo(-35,1),photo(35,2)]
 expect(()=>reconstruct(primary,()=>{},undefined,[photo(-55,6),photo(-57,7)])).toThrow(/Extra profiles/)
 expect(()=>reconstruct(primary,()=>{},undefined,[photo(-55,6)])).toThrow(/exactly two/)
})

test('different valid facial proportions retain distinct measured ratios and different scalp shapes',async()=>{
 const {makeSurface,scalpGrid}=await import('./portrait')
 const measure=(width:number)=>{
  const input=photo()
  const points=input.points.map(p=>({...p,x:.5+(p.x-.5)*width}))
  const surface=makeSurface(input.image,points)
  const rawRatio=(points[454].x-points[234].x)/(points[152].y-points[10].y)
  const outputRatio=(surface.points[454].x-surface.points[234].x)/(surface.points[10].y-surface.points[152].y)
  const {pos}=scalpGrid(surface,'photo')
  let min=Infinity,max=-Infinity
  for(let i=0;i<pos.length;i+=3){min=Math.min(min,pos[i]);max=Math.max(max,pos[i])}
  surface.face.dispose()
  return {rawRatio,outputRatio,width:max-min}
 }
 const narrow=measure(.86),broad=measure(1.13)
 for(const r of [narrow,broad])expect(Math.abs(r.rawRatio-r.outputRatio)).toBeLessThan(.035)
 expect(broad.outputRatio-narrow.outputRatio).toBeGreaterThan(.18)
 expect(broad.width-narrow.width).toBeGreaterThan(22)
})

test('additional strong views enter the real face depth solve with bounded finite offsets',()=>{
 const shape=topology.base.map(([x,y,z])=>new Vector3(x*10,(y-2.66)*10,(z+2.43)*10))
 const original=shape.map(v=>v.clone())
 const refs=[photo(-35,0),photo(35,1),photo(-55,2),photo(55,3)].map(measure)
 const registered=new Map()
 const rms=refineDepth(shape,refs,registered)
 expect(Number.isFinite(rms)).toBe(true)
 expect(shape.every((p,i)=>p.x===original[i].x&&p.y===original[i].y&&Number.isFinite(p.z)&&Math.abs(p.z-original[i].z)<=14)).toBe(true)
 // Exact synthetic orthographic cameras may make a zero-change pass;
 // registration must not contain any invalid direction or fabricated view.
 expect([...registered.keys()].every(v=>refs.includes(v))).toBe(true)
})
