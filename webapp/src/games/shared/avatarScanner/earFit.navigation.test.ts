// @vitest-environment node
import {afterEach,beforeEach,expect,test,vi} from 'vitest'
import {BufferGeometry,Color,Float32BufferAttribute,Vector3} from 'three'
import {ear,earSetback,scanEars} from './earFit'
import type {Calibrated,Photo} from './multiView'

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

function calibrated(photo:Photo,direction:Calibrated['direction'],yaw:number,offset=0,error=0):Calibrated{
 const angle=yaw*Math.PI/180
 const u=new Vector3(Math.cos(angle),0,Math.sin(angle)),v=new Vector3(0,1,0)
 const camera={u,v,w:u.clone().cross(v),origin:new Vector3(160+offset,-145,0),center:new Vector3(),
  s:1,yaw,roll:0,pitch:0,error}
 return {...photo,direction,camera,yaw,observations:[],pixels:178}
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

test('transparent RGB and a sloping wall do not leak into asymmetric ear contours',()=>{
 const reference=scanEars(photo(18,12),skin)
 for(const alpha of [0,255]){
  const front=photo(18,12),image=front.image as unknown as Canvas
  for(let y=0;y<image.height;y++)for(let x=0;x<image.width;x++){
   const k=(y*image.width+x)*4
   if(y>=18&&image.pixels[k+1]!==255)continue
   const v=110+x*.42
   image.pixels.set(alpha?[v,v+3,v+5,255]:[...skin,0],k)
  }
  const fit=scanEars(front,skin)
  for(const side of ['left','right'] as const){
   expect(fit[side]?.outline).toEqual(reference[side]!.outline)
   expect(fit[side]?.tones).toEqual(reference[side]!.tones)
  }
 }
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
   let lobe=0
   for(let i=1;i<p.count;i++)if(p.getY(i)<p.getY(lobe))lobe=i
   expect(side*n.getX(lobe)).toBeGreaterThan(.35)
   expect(n.getY(lobe)).toBeLessThan(0)
   expect(new Vector3().fromBufferAttribute(n,lobe).length()).toBeCloseTo(1,5)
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

test('a change in the registered near camera corrects depth without shifting the frontal rim',()=>{
 const front=calibrated(photo(17,17),'front',0)
 const left=calibrated(photo(35,17),'left',-35,10)
 const right=calibrated(photo(17,35),'right',35,-10)
 const shifted=calibrated(right,'right',35,-14)
 const a=scanEars(front,skin,{left,right},[right,front,left])
 const b=scanEars(front,skin,{left,right},[front,left,shifted])
 expect(a.left).toEqual(b.left)
 expect(earSetback(a.right,0)-earSetback(b.right,0)).toBeGreaterThan(4)
 const first=ear(-1,skin,75,a,undefined,0),second=ear(-1,skin,75,b,undefined,0)
 try{
  const extent=(mesh:typeof first,{camera}:Calibrated)=>{
   const p=mesh.geometry.getAttribute('position')
   let min=Infinity
   for(let i=0;i<p.count;i++)min=Math.min(min,new Vector3().fromBufferAttribute(p,i).dot(camera.u)+camera.origin.x)
   return min
  }
  expect(extent(first,front)).toBeCloseTo(extent(second,front),4)
  expect(Math.abs(extent(first,right)-extent(second,shifted))).toBeLessThan(1)
 }finally{
  for(const mesh of [first,second]){mesh.geometry.dispose();mesh.material.map?.dispose();mesh.material.dispose()}
 }
})

// Compare the finished triangles to the continuous, pre-rasterization
// outline in photo(). The scan sees integer pixels. Sample between rows
// in both cameras instead of measuring the fit's own contour controls.
function contourError(mesh:ReturnType<typeof ear>,photo:Calibrated,side:number,extent:number){
 const p=mesh.geometry.getAttribute('position'),index=mesh.geometry.index!
 const {u,origin}=photo.camera
 const section=new Float64Array(44).fill(-Infinity)
 const imageX=(i:number)=>side*(origin.x-160+u.x*p.getX(i)+u.z*p.getZ(i))
 for(let k=0;k<index.count;k++){
  const a=index.getX(k),b=index.getX(k%3===2?k-2:k+1)
  const first=-origin.y-p.getY(a)-147.5,last=-origin.y-p.getY(b)-147.5
  for(let i=Math.max(Math.ceil(first),0);i<last&&i<section.length;i++){
   const t=(i-first)/(last-first)
   section[i]=Math.max(section[i],(1-t)*imageX(a)+t*imageX(b))
  }
 }
 return section.reduce((sum,x,i)=>sum+Math.abs(x-75-extent*(1-.00056*(147.5+i-158)**2)),0)/section.length
}

test.each([
 [[17,35,35,10],[16,36,35,10]],
 [[15,37,35,10],[15,35,41,12]],
 [[18,34,32,11],[15,32,36,12]],
 [[17,35,45,17],[19,35,41,12]]
])('fits both camera contours through the lower arc (%j and %j)',(a,b)=>{
 const front=calibrated(photo(a[0],b[0]),'front',0)
 const left=calibrated(photo(a[1],b[0]),'left',-a[2],a[3])
 const right=calibrated(photo(a[0],b[1]),'right',b[2],-b[3])
 const fits=scanEars(front,skin,{left,right},[front,left,right])
 for(const [sign,near,config] of [[1,left,a],[-1,right,b]] as const){
  const mesh=ear(sign,skin,75,fits,undefined,0)
  try{
   expect(contourError(mesh,front,sign,config[0])).toBeLessThan(.26)
   expect(contourError(mesh,near,sign,config[1])).toBeLessThan(.9)
  }finally{
   mesh.geometry.dispose();mesh.material.map?.dispose();mesh.material.dispose()
  }
 }
})

test('a local near-view indentation changes only the corresponding depth band, leaving frontal width intact',()=>{
 const front=calibrated(photo(17,17),'front',0)
 const left=calibrated(photo(35,17),'left',-35,10)
 const right=calibrated(photo(17,35),'right',35,-10)
 const scan=()=>scanEars(front,skin,{left,right},[front,left,right])
 const a=scan()
 // Narrow the lower arc by two pixels, leaving the upper crest alone.
 const im=left.image as unknown as Canvas
 for(let y=170;y<182;y++){
  let x=im.width-1
  while(x>0&&im.pixels[4*(y*im.width+x)+1]===255)x--
  for(let j=0;j<2;j++)im.pixels.set([0,255,0,255],4*(y*im.width+x-j))
 }
 const b=scan()
 expect(b.right).toEqual(a.right)
 expect(earSetback(a.left,0)).toBe(earSetback(b.left,0))
 const before=ear(1,skin,75,a,undefined,0),after=ear(1,skin,75,b,undefined,0)
 try{
  const extent=(mesh:typeof before,y:number)=>{
   const p=mesh.geometry.getAttribute('position')
   let outer=-Infinity
   for(let i=0;i<p.count;i++)if(Math.abs(p.getY(i)-y)<1.55){
    outer=Math.max(outer,new Vector3().fromBufferAttribute(p,i).dot(left.camera.u))
   }
   return outer
  }
  expect(extent(before,-10)).toBeCloseTo(extent(after,-10),5)
  expect(extent(before,-30)-extent(after,-30)).toBeCloseTo(2,0)
  const p=before.geometry.getAttribute('position'),q=after.geometry.getAttribute('position')
  let lateralDrift=0
  for(let i=0;i<p.count;i++){
   lateralDrift=Math.max(lateralDrift,Math.abs(p.getX(i)-q.getX(i)),Math.abs(p.getY(i)-q.getY(i)))
  }
  expect(lateralDrift).toBe(0)
  expect(Array.from(q.array).every(Number.isFinite)).toBe(true)
 }finally{
  for(const mesh of [before,after]){mesh.geometry.dispose();mesh.material.map?.dispose();mesh.material.dispose()}
 }
})

test('missing bands and nonfinite profile samples preserve a finite frontal fit',()=>{
 const front=calibrated(photo(17,17),'front',0)
 const left=calibrated(photo(35,17),'left',-35,10)
 const right=calibrated(photo(17,35),'right',35,-10)
 const fits=scanEars(front,skin,{left,right},[front,left,right])
 const rim=fits.left!.registered!,profile=rim.profile
 const positions=()=>{
  const mesh=ear(1,skin,75,fits)
  try{return Array.from(mesh.geometry.getAttribute('position').array)}
  finally{mesh.geometry.dispose();mesh.material.map?.dispose();mesh.material.dispose()}
 }
 rim.profile=[]
 const baseline=positions()
 expect(baseline.every(Number.isFinite)).toBe(true)
 rim.profile=profile.map((p,i)=>({...p,edge:i%2?NaN:Infinity}))
 expect(positions()).toEqual(baseline)
 rim.profile=profile
 rim.axisZ=NaN
 expect(positions()).toEqual(baseline)
})

test('missing, unreliable and nearly parallel poses retain the independent oblique fit',()=>{
 const front=calibrated(photo(17,17),'front',0)
 const left=calibrated(photo(35,17),'left',-35,10)
 const right=calibrated(photo(17,35),'right',35,-10)
 const sides={left,right}
 const baseline=scanEars(front,skin,sides)
 const flat=calibrated(left,'left',-8,10)
 const uncertain=calibrated(right,'right',35,-10,9)
 for(const poses of [[left,right],[front,flat,uncertain]]){
  const fallback=scanEars(front,skin,sides,poses)
  for(const key of ['left','right'] as const){
   expect(fallback[key]?.registered).toBeUndefined()
   expect(fallback[key]?.oblique).toBe(true)
   expect(earSetback(fallback[key],-8)).toBe(earSetback(baseline[key],-8))
  }
 }
})

test('an occluded near rim cannot steer the depth of the other ear',()=>{
 const front=calibrated(photo(17,17),'front',0)
 const left=calibrated(photo(35,17),'left',-35,10)
 const right=calibrated(photo(17,35),'right',35,-10)
 const image=right.image as unknown as Canvas
 // A narrow band of unrelated foreground hides only the outer contour.
 for(let y=143;y<185;y++){
  let x=0
  while(x<image.width&&image.pixels[4*(y*image.width+x)+1]===255)x++
  for(let j=0;j<5;j++)image.pixels.set([15,50,200,255],4*(y*image.width+x+j))
 }
 const result=scanEars(front,skin,{left,right},[front,left,right])
 expect(result.left?.registered).toBeDefined()
 expect(result.right?.oblique).toBe(true)
 expect(result.right?.registered).toBeUndefined()
})

test('a local change in the frontal outline moves just the measured part of one auricle',()=>{
 const straight=photo(18,16),narrow=photo(18,16)
 const image=narrow.image as unknown as Canvas
 // Keep the crest, attachment height and lobe identical.
 for(let y=164;y<176;y++)for(let x=246;x<255;x++)image.pixels.set([0,255,0,255],4*(y*image.width+x))
 const normal=scanEars(straight,skin),pinched=scanEars(narrow,skin)
 expect(normal.left!.height).toBe(pinched.left!.height)
 expect(normal.left!.flare).toBe(pinched.left!.flare)
 expect(normal.right).toEqual(pinched.right)
 const before=ear(1,skin,75,normal),after=ear(1,skin,75,pinched)
 try{
  const peak=(mesh:typeof before,v:number)=>{
   const p=mesh.geometry.getAttribute('position')
   const y=normal.left!.centerY+v*normal.left!.height/2
   let x=0
   for(let i=0;i<p.count;i++)if(Math.abs(p.getY(i)-y)<2)x=Math.max(x,p.getX(i))
   return x
  }
  expect(peak(before,0)-peak(after,0)).toBeGreaterThan(2)
  expect(peak(before,.65)).toBeCloseTo(peak(after,.65),4)
 }finally{
  for(const mesh of [before,after]){mesh.geometry.dispose();mesh.material.dispose()}
 }
})

test('masked oblique textures preserve separate upper and lower details in each ear',()=>{
 const left=photo(36,15),right=photo(17,35)
 const stripe=(side:Photo,y:number,color:number[])=>{
  const image=side.image as unknown as Canvas
  for(let j=y;j<y+3;j++)for(let i=0;i<image.width;i++){
   const k=4*(j*image.width+i)
   if(image.pixels[k+1]!==255)image.pixels.set(color,k)
  }
 }
 stripe(left,151,[75,52,43,255])
 stripe(right,171,[231,173,137,255])
 stripe(left,168,[18,57,221,255]) // incompatible foreground
 const fits=scanEars(photo(17,15),skin,{left,right})
 expect(scanEars(photo(17,15),skin).left?.detail).toBeUndefined()
 for(const side of [1,-1]){
  const mesh=ear(side,skin,75,fits)
  const map=mesh.material.map!
  try{
   const {width,height,data}=map.image as {width:number,height:number,data:Uint8Array}
   expect([width,height]).toEqual([64,96])
   expect(map.flipY).toBe(false)
   const uv=mesh.geometry.getAttribute('uv')
   expect(uv.count).toBe(mesh.geometry.getAttribute('position').count)
   expect(Array.from(uv.array).every(x=>x>=0&&x<=1)).toBe(true)
   const red=Array.from({length:height},(_,j)=>data[4*(j*width+width/2)])
   if(side===1){
    expect(Math.min(...red.slice(0,height/2))).toBeLessThan(105)
    expect(Math.max(...red)).toBeLessThanOrEqual(skin[0])
   }else{
    expect(Math.max(...red.slice(height/2))).toBeGreaterThan(215)
    expect(Math.min(...red)).toBeGreaterThanOrEqual(skin[0])
   }
   expect(data.some((v,k)=>k%4===1&&v===255||k%4===2&&v>175)).toBe(false)
  }finally{mesh.geometry.dispose();map.dispose();mesh.material.dispose()}
 }
})

test('only a clear high-resolution ear supplies submillimetre detail within its own outline',()=>{
 // The mask sees a smooth ear. A narrow stripe survives in the original
 // side image at four pixels per millimetre. The wall is never a source.
 const front=photo(17,15),left=photo(36,15),right=photo(17,35)
 const coarse=(left.image as unknown as Canvas).pixels
 const image=left.image as unknown as Canvas
 image.width=image.height=1280
 image.pixels=new Uint8ClampedArray(640*640*4)
 for(let y=0;y<640;y++)for(let x=0;x<640;x++){
  const k=4*(320*(y>>1)+(x>>1))
  image.pixels.set(coarse.subarray(k,k+4),4*(640*y+x))
 }
 for(const p of left.points)p.y*=360/320
 let colour=[87,63,51,255]
 const patch=vi.fn((x:number,y:number,w:number,h:number)=>{
  const data=new Uint8ClampedArray(w*h*4)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const v=y+j
   data.set(v>=640&&v<643?colour:[...skin,255],(j*w+i)*4)
  }
  return {data}
 })
 Object.assign(image,{getImageData:patch})
 const scan=()=>scanEars(front,skin,{left,right})
 const fit=scan()
 expect(patch).toHaveBeenCalledTimes(1)
 expect(patch.mock.calls[0][2]*patch.mock.calls[0][3]).toBeLessThan(120000)
 const model=ear(1,skin,75,fit)
 try{
  const {width,height,data}=model.material.map!.image as {width:number,height:number,data:Uint8Array}
  expect([width,height]).toEqual([96,144])
  const reds=Array.from({length:height},(_,j)=>data[4*(j*width+width/2)])
  expect(Math.min(...reds)).toBeLessThan(130)
  expect(reds.filter(r=>r<145).length).toBeLessThan(4)
  expect(fit.right!.detailScale).toBe(1)
 }finally{model.geometry.dispose();model.material.map?.dispose();model.material.dispose()}
 for(colour of [[87,63,51,0],[7,25,248,255]]){
  const d=scan().left!.detail!
  expect(d.every((v,i)=>v===(i%4===3?255:skin[i%4]))).toBe(true)
 }
 patch.mockImplementation(()=>{throw Error('unavailable')})
 expect(scan().left!.detailScale).toBe(1)
})

test('ear placement follows measured cheek depth while the forward folds clear the temple',()=>{
 const fits=scanEars(photo(17,17),skin,{left:{...photo(37,17),yaw:-36},right:{...photo(17,37),yaw:36}})
 const fit=fits.left!,back=earSetback(fit,-8)
 expect(back).toBeGreaterThan(earSetback(fit,3)+5)
 expect(earSetback(fit,-100)).toBeLessThanOrEqual(37)
 const scalp=new BufferGeometry(),samples:number[]=[]
 for(let y=-66;y<6;y+=2)for(let z=-52;z<0;z+=2){
  for(const sign of [-1,1])samples.push(sign*79,y,z)
 }
 scalp.setAttribute('position',new Float32BufferAttribute(samples,3))
 for(const side of [-1,1]){
  const mesh=ear(side,skin,75,fits,scalp,-8)
  try{
   const p=mesh.geometry.getAttribute('position'),uv=mesh.geometry.getAttribute('uv')
   const fold:number[]=[]
   for(let i=0;i<p.count;i++)if(Math.hypot(uv.getX(i)-.24,uv.getY(i)-.28)<.04)fold.push(side*p.getX(i))
   expect(fold.length).toBeGreaterThan(2)
   expect(Math.min(...fold)).toBeGreaterThan(79)
   expect(side*p.getX(p.count-1)).toBeLessThan(79)
   expect(p.getZ(0)).toBeLessThan(-back+2)
  }finally{mesh.geometry.dispose();mesh.material.map?.dispose();mesh.material.dispose()}
 }
 scalp.dispose()
})

test('a single front view seats each ear on its own temple without burying the bowl',()=>{
 const fits=scanEars(photo(17,17),skin)
 const scalp=new BufferGeometry(),samples:number[]=[]
 for(let y=-65;y<8;y+=3)for(let z=-44;z<=6;z+=3)samples.push(-75,y,z,78,y,z)
 scalp.setAttribute('position',new Float32BufferAttribute(samples,3))
 try{
  for(const side of [1,-1]){
   const mesh=ear(side,skin,75,fits,scalp)
   try{
    const position=mesh.geometry.getAttribute('position'),temple=side>0?78:75
    expect(mesh.material.map).toBeNull()
    expect(side*position.getX(0)).toBeGreaterThan(temple)
    expect(side*position.getX(position.count-1)).toBeLessThan(temple)
    expect(mesh.geometry.index!.count).toBe(6*(position.count-2))
   }finally{mesh.geometry.dispose();mesh.material.dispose()}
  }
 }finally{scalp.dispose()}
})

test('a narrow skull meets the back of the bowl without drawing the visible rim inward',()=>{
 const front=calibrated(photo(20,20),'front',0)
 const left=calibrated(photo(40,20),'left',-35,10)
 const right=calibrated(photo(20,40),'right',35,-10)
 const fits=scanEars(front,skin,{left,right},[front,left,right])
 const scalp=new BufferGeometry(),samples:number[]=[]
 for(let y=-60;y<=0;y+=4)for(let z=-55;z<=0;z+=4)samples.push(-71,y,z,71,y,z)
 scalp.setAttribute('position',new Float32BufferAttribute(samples,3))
 for(const side of [-1,1]){
  const mesh=ear(side,skin,75,fits,scalp,-8)
  try{
   const p=mesh.geometry.getAttribute('position')
   expect(side*p.getX(0)).toBeGreaterThan(75)
   expect(side*p.getX(p.count-1)).toBeLessThan(71)
   mesh.geometry.computeBoundingBox()
   const box=mesh.geometry.boundingBox!
   expect(Math.max(side*box.min.x,side*box.max.x)).toBeGreaterThan(90)
  }finally{mesh.geometry.dispose();mesh.material.map?.dispose();mesh.material.dispose()}
 }
 scalp.dispose()
})
