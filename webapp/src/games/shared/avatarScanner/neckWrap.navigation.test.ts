// @vitest-environment node
import {expect,test} from 'vitest'
import {BufferGeometry,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,Vector3} from 'three'
import {previewNeck} from './gameAdapter'
import type {RegisteredView} from './headVolume'
import type {NeckFit} from './outline'
import {anatomicalSection} from './anatomicalSection'
import {decodeNeckAtlas,neckSetbackFactor,neckPoint,neckProjection,neckSurfaceNormal,neckDepthAt,neckWidthAt,sampleNeck,wrapNeck,photographicNeckSeed} from './neckWrap'

type RGB = [number,number,number]
const skin:RGB=[170,120,94]
const fit:NeckFit={width:1,contour:[1,1,1],rgb:[skin,skin,skin],rear:false}

test.each([.84,1,1.16])('scalp illumination continues onto the actual collar below both ears at width %s',width=>{
 const lower=Math.round(100*(2-width))/100
 const scan={...fit,contour:[width,1,lower],depth:1,depthContour:[lower,1,width],setback:8,
  wrap:new Array(12*48*3).fill(140),atlas:btoa('\0'.repeat(320*96*3))}
 const project=neckProjection(scan),normal=neckSurfaceNormal(scan)
 const head=new Group(),root=new Group(),ear=new Mesh(new BufferGeometry(),new MeshBasicMaterial())
 root.name='HeadGeometry';root.userData.neckFit=scan
 ear.name='Ear_L';ear.geometry.setAttribute('color',new Float32BufferAttribute([.45,.32,.21],3))
 root.add(ear);head.add(root)
 const release=previewNeck(head)
 try{
  const g=(head.getObjectByName('NeckJoin') as Mesh).geometry
  const p=new Vector3(),n=new Vector3(),out=new Vector3()
  let worst=0,sum=0,count=0
  for(let i=0;i<g.attributes.position.count;i++){
   p.fromBufferAttribute(g.attributes.position,i).multiplyScalar(1000)
   if(p.z>0||p.y< -76||p.y> -58)continue
   normal(out,project(p.x,p.y,p.z),p.y)
   n.fromBufferAttribute(g.attributes.normal,i)
   const degrees=n.angleTo(out)*180/Math.PI
   worst=Math.max(worst,degrees);sum+=degrees;count++
  }
  expect(count).toBeGreaterThan(48)
  expect(worst).toBeLessThan(4)
  expect(sum/count).toBeLessThan(2)
 }finally{
  release?.();ear.geometry.dispose();ear.material.dispose()
 }
})

test('the skin at each ear meets its photo texel on a tapered, off-centre neck',()=>{
 const p=new Vector3()
 for(const w of [.84,1,1.16]){
  const scan={...fit,contour:[w,1,2-w],depthContour:[2-w,1,w],setback:8}
  const project=neckProjection(scan)
  let worst=0
  for(let y=-46;y>=-126;y-=2.5){
   for(let i=-64;i<=64;i++){
    const a=Math.PI*i/64
    neckPoint(p,Math.sin(a),Math.cos(a),y,neckWidthAt(scan.contour,y),neckDepthAt(scan.depthContour,1,y),8)
    const delta=project(p.x,p.y,p.z)-i/128
    worst=Math.max(worst,Math.abs(delta-Math.round(delta))*320)
   }
  }
  expect(worst).toBeLessThan(.5)
 }
})
const pixel=(wrap:number[],row:number,col:number)=>{
 const k=(row*48+col)*3
 return wrap.slice(k,k+3)
}

// Synthetic orthographic frames. The eye line may be cropped and scaled
// differently in every photo. Paint receives millimetres in the image plane.
function view(yaw:number,paint:(x:number,down:number)=>RGB|undefined,
 {width=55,depth=55,x=150,y=94,sx=1,sy=1,jaw=0,setback=0,roll=0,pitch=0}={}):RegisteredView{
 const angle=yaw*Math.PI/180,s=Math.sin(angle),c=Math.cos(angle)
 const tilt=roll*Math.PI/180,a=Math.cos(tilt),b=Math.sin(tilt)
 const cp=Math.cos(pitch*Math.PI/180),sp=Math.sin(pitch*Math.PI/180)
 const w=410,h=458
 const cx=(py:number)=>x+((17+setback)*s+b*(py-y)/sy)*sx/a
 const radius=sx*Math.hypot(width*c,depth*s)/a
 const inside=(px:number,py:number)=>Math.abs(px-cx(py))<=radius&&py>=0&&py<h
 const lo=new Float32Array(h).fill(w),hi=new Float32Array(h)
 // Face pixels can be identical to skin. A colour test alone cannot
 // distinguish them from the neck in the top rows.
 for(let j=0;j<y+jaw*sy;j++){lo[j]=0;hi[j]=w}
 return {
  u:new Vector3(c*a+s*sp*b,-b*cp,-s*a+c*sp*b),
  v:new Vector3(c*b-s*sp*a,a*cp,-s*b-c*sp*a),w:new Vector3(s*cp,sp,c*cp),
  x,y,sx,sy,face:yaw===180?undefined:[lo,hi],
  frame:{w,h,inside,
   span:(px,py)=>inside(px,py)?{l:cx(py)-radius,r:cx(py)+radius,width:2*radius}:undefined,
   sample:(px,py)=>inside(px,py)?paint((px-cx(py))*a/sx,(py-y)/sy):undefined
  }
 }
}

test('four registered views map to +Z, +X, -Z, -X with upper rows nearest the eyes',()=>{
 const colours:RGB[]=[[206,147,114],[154,108,82],[139,102,74],[188,131,107]]
 const views=[0,90,180,-90].map((yaw,i)=>view(yaw,()=>colours[i],{
  x:130+20*i,y:80+14*i,sx:1+.15*i,sy:1.5-.1*i
 }))
 const result=wrapNeck(fit,views,skin)!
 expect(result.views).toBe(4)
 expect(result.wrap).toHaveLength(12*48*3)
 expect(result.wrap.every(v=>Number.isInteger(v)&&v>=0&&v<=255)).toBe(true)
 for(let i=0;i<4;i++)pixel(result.wrap,5,i*12).forEach((v,ch)=>{
  expect(Math.abs(v-colours[i][ch])).toBeLessThanOrEqual(2)
 })
 const rear=view(180,(x,down)=>down<95?[200,140,108]:x>0?[151,100,80]:[179,122,95],
  {x:208,y:135,sx:1.55,sy:1.8})
 const {wrap}=wrapNeck(fit,[rear],skin)!
 expect(pixel(wrap,1,24)[0]).toBeGreaterThan(195)
 // In a rear photo, image right is the scanner's negative X.
 expect(pixel(wrap,10,27)[0]).toBeLessThan(155)
 expect(pixel(wrap,10,21)[0]).toBeGreaterThan(175)
 expect(pixel(wrap,10,0)).toEqual(skin)
})

test('a detail just left of the front seam blends across sector 47 to 0 only once',()=>{
 const front=view(0,x=>Math.abs(x+7)<3?[211,150,113]:skin)
 const {wrap}=wrapNeck(fit,[front],skin)!
 const red=(col:number)=>pixel(wrap,6,col)[0]
 expect(red(47)).toBeGreaterThan(red(0))
 expect(red(46)).toBe(red(0))
 expect(red(0)).toBeGreaterThan(red(1))
 expect(red(1)).toBe(skin[0])
})

// Four independent projections of an ellipse. The neck prior has a nominal
// 55 mm radius, even when the actual transverse and sagittal radii differ.
function registeredNeck(width:number,depth:number,tilted=false){
 const front=view(tilted?7:0,()=>skin,{width,depth,sx:1.45,sy:1.33,roll:11,pitch:tilted?12:0})
 const rear=view(180,()=>skin,{width,depth,sx:1.6,sy:1.12})
 const left=view(31,()=>skin,{width,depth,sx:1.52,sy:1.5,roll:17,pitch:tilted?21:0})
 const right=view(-44,()=>skin,{width,depth,sx:1.16,sy:1.32,roll:-14,x:208,pitch:tilted?-17:0})
 return [front,rear,left,right]
}

function midRadius(views:RegisteredView[]){
 const result=wrapNeck({...fit,rear:true},views,skin)!
 const d=neckDepthAt(result.depthContour,result.depth,-102)
 const at=(c:number)=>neckPoint(new Vector3(),0,c,-102,1,d,result.setback).z
 return (at(1)-at(-1))/2
}

test.each([[51,60],[59,50],[53,58],[57,52],[55,55],[50,50],[60,60],[53,55],[57,55]])(
 'the actual mid-neck surface separates width %i from depth %i in rolled photos',(width,depth)=>{
  expect(Math.abs(midRadius(registeredNeck(width,depth))-depth)).toBeLessThan(1)
 })

test('pitched and rolled views recover depth from whole pixel silhouette edges',()=>{
 const views=registeredNeck(59,50,true)
 for(const camera of views){
  const span=camera.frame.span
  camera.frame.span=(x,y)=>{
   const p=span(x,y)
   if(!p)return
   // The live mask walks in whole pixels from the projected centre.
   const l=x-Math.floor(x-p.l),r=x+Math.floor(p.r-x)
   return {l,r,width:r-l}
  }
 }
 expect(Math.abs(midRadius(views)-50)).toBeLessThan(1.5)
})

test('unregistered or inconsistent silhouettes preserve the existing profile estimate',()=>{
 const [front,rear,left,right]=registeredNeck(59,50)
 const fitDepth=(views:RegisteredView[],registered=true)=>wrapNeck({...fit,rear:registered},views,skin)!.depth
 const prior=fitDepth([front,left,right])
 expect(fitDepth([front,rear,left,right],false)).toBe(prior)
 expect(fitDepth([front,rear,left])).toBe(fitDepth([front,left]))
 const other=view(180,()=>skin,{width:53})
 expect(fitDepth([front,other,left,right])).toBe(prior)
 const covered=view(180,()=>[29,75,175],{width:59})
 expect(fitDepth([front,covered,left,right])).toBe(prior)
 const occluded=view(0,()=>skin,{width:59,jaw:120})
 expect(fitDepth([occluded,rear,left,right])).toBe(prior)
 const mismatched=view(-44,()=>skin,{width:59,depth:63})
 expect(fitDepth([front,rear,left,mismatched])).toBe(fitDepth([front,left,mismatched]))
})

test('both oblique silhouettes strengthen the depth fit, clipped or clothed edges do not',()=>{
 const right=view(61,()=>skin,{depth:66,sx:1.6,sy:1.1})
 const left=view(-53,()=>skin,{depth:66,sx:1.2,sy:1.45})
 const single=wrapNeck(fit,[right],skin)!
 const pair=wrapNeck(fit,[left,right],skin)!
 expect(single.depth).toBeCloseTo(1.07,5)
 expect(pair.depth).toBeCloseTo(1.132,5)
 const covered=view(-53,()=>[45,65,170],{depth:69})
 const clipped=view(61,()=>skin,{depth:66})
 clipped.frame.span=()=>undefined
 const contributors:number[]=[]
 const uncertain=wrapNeck(fit,[covered,clipped],skin,i=>contributors.push(i))!
 expect(contributors).toEqual([1])
 expect(uncertain.views).toBe(1)
 expect(uncertain.depth).toBeCloseTo(1,6)
})

test('rolled side photos separate mid-neck position from depth without moving the sockets',()=>{
 const left=view(34,()=>skin,{setback:7,depth:60,sx:1.6,sy:1.1,roll:17})
 const right=view(-42,()=>skin,{setback:7,depth:60,sx:1.2,sy:1.45,roll:-19,x:220})
 const pair=wrapNeck(fit,[left,right],skin)!
 expect(pair.setback).toBeCloseTo(7,5)
 expect(pair.depth).toBeCloseTo(1+.66*5/55,5)
 expect([-153,-110,-95,-82,-46].map(neckSetbackFactor)).toEqual([0,1,1,1,0])
 expect(wrapNeck(fit,[left],skin)!.setback).toBe(0)
 expect(wrapNeck(fit,[left,left],skin)!.setback).toBe(0)
 const unmatched=wrapNeck(fit,[left,view(-39,()=>skin)],skin)!
 expect(unmatched.setback).toBeCloseTo(0,5)
 expect(unmatched.depth).toBeCloseTo(1+.66*2.5/55,5)
})

test('the two exposed edges register distinct side details when the beard hides the far edges',()=>{
 const left=view(35,x=>x>40?[211,150,113]:skin,{setback:16,sx:1.45})
 const right=view(-35,x=>x< -40?[130,96,73]:skin,{setback:16,sy:1.3})
 left.face![0].fill(0);left.face![1].fill(left.x)
 right.face![0].fill(right.x);right.face![1].fill(right.frame.w)
 const {wrap,setback,depth}=wrapNeck(fit,[left,right],skin)!
 expect(setback).toBeGreaterThan(3)
 expect(setback).toBeLessThanOrEqual(6.4)
 expect(depth).toBeLessThan(1.06)
 expect(pixel(wrap,5,12)[0]).toBeGreaterThan(190)
 expect(pixel(wrap,5,36)[0]).toBeLessThan(150)
 expect(pixel(wrap,5,0)).toEqual(skin)
 expect(pixel(wrap,5,24)).toEqual(skin)
})

test('occluded jaw and shirt use the original top and bottom bands, never the opposite side',()=>{
 const legacy:NeckFit={...fit,rgb:[[161,116,92],skin,[176,123,98]]}
 const front=view(0,(_,down)=>down<78?[211,150,113]:down>126?[57,66,135]:[195,132,100],
  {jaw:78,sy:1.5})
 const {wrap,views}=wrapNeck(legacy,[front,view(180,()=>undefined)],skin)!
 expect(views).toBe(1)
 expect(pixel(wrap,0,0)).toEqual(legacy.rgb[0])
 expect(pixel(wrap,5,0)[0]).toBeGreaterThan(190)
 expect(pixel(wrap,11,0)).toEqual(legacy.rgb[2])
 expect(pixel(wrap,0,24)).toEqual(legacy.rgb[0])
 expect(pixel(wrap,11,24)).toEqual(legacy.rgb[2])
 expect(legacy.wrap).toBeUndefined()
})

test('missing views, a jaw mask, hair, clothing or one isolated skin patch preserve the legacy fit',()=>{
 const blocked=[view(0,()=>skin,{jaw:170}),view(180,()=>[31,20,14]),
  view(-90,()=>[62,112,180]),view(90,()=>undefined)]
 expect(wrapNeck(fit,[],skin)).toBeUndefined()
 expect(wrapNeck(fit,blocked,skin)).toBeUndefined()
 const patch=view(0,(x,down)=>Math.abs(x)<3&&Math.abs(down-104)<3?skin:undefined)
 expect(wrapNeck(fit,[patch],skin)).toBeUndefined()
})

test('taper comes from skin on both sides at distinct heights, not a single crop or a sparse saved contour',async()=>{
 const {neckDepthAt}=await import('./neckWrap')
 function taper(yaw:number){
  const v=view(yaw,()=>skin)
  const {x,sx,y,sy,u}=v
  v.frame.span=(_,py)=>{
   const down=(py-y)/sy
   const cx=x-17*sx*u.z,r=sx*Math.hypot(55*u.x,(55+(down-102)*.21)*u.z)
   return {l:cx-r,r:cx+r,width:2*r}
  }
  return v
 }
 const a=taper(51),b=taper(-47)
 const both=wrapNeck(fit,[a,b],skin)!
 expect(both.depthContour).toHaveLength(3)
 const at=(height:number)=>neckDepthAt(both.depthContour,both.depth,height)
 expect(at(-118)-at(-86)).toBeGreaterThan(.05)
 expect(at(-97)).toBeGreaterThan(at(-90))
 expect(at(-108)).toBeGreaterThan(at(-97))
 expect(wrapNeck(fit,[a,a],skin)?.depthContour).toBeUndefined()
 expect(neckDepthAt(new Array(3),1,-119)).toBe(1)
 expect(neckDepthAt([.98,4,1],1,-92)).toBe(1)
})

test('anatomical guide stays within neighbouring sections through extrema and flat runs',()=>{
 const values=[55,51,51,50,51,67,68]
 expect(anatomicalSection(values,-1)).toBe(55)
 expect(anatomicalSection(values,7)).toBe(68)
 for(let i=1;i<values.length;i++)for(let step=0;step<=20;step++){
  const v=anatomicalSection(values,i-1+step/20)
  expect(v).toBeGreaterThanOrEqual(Math.min(values[i-1],values[i]))
  expect(v).toBeLessThanOrEqual(Math.max(values[i-1],values[i]))
 }
})

test('profile texture follows the lower neck back towards the shoulder',()=>{
 // A spot 10 mm behind the upper centreline falls on the side meridian
 // at the base. Projecting a straight cylinder misses this spot.
 const side=view(90,(x,down)=>x>7&&x<14&&down>123&&down<133?[208,145,115]:skin,{sx:1.5,sy:1.5})
 const {wrap,atlas}=wrapNeck(fit,[side],skin)!
 const at=(down:number)=>{
  const rgb:number[]=[]
  sampleNeck(wrap,decodeNeckAtlas(atlas),.25,(down-46)/107,rgb)
  return Math.round(rgb[0])
 }
 expect(at(128)).toBeGreaterThan(204)
 expect(at(112)).toBe(skin[0])
})

test('the fallback cannot paint ear lobes, a beard edge or a shirt fringe back onto the neck',()=>{
 // Every border colour except the solid shirt passes the skin-tone filter.
 // The clear stripe below the chin falls between coarse rings.
 const dark:RGB=[124,88,68],bright:RGB=[216,152,119]
 const exposed=(down:number)=>Math.abs(down-109)<1.6?bright:skin
 const front=view(0,(_,down)=>down<97?dark:down>=134?[10,43,185]:down>=131?bright:exposed(down),
  {jaw:94,sy:2})
 const sides=[90,-90].map(yaw=>view(yaw,(x,down)=>
  Math.abs(x)<20&&down<=56?dark:exposed(down),{sx:2,sy:2}))
 const {atlas,wrap}=wrapNeck(fit,[front,...sides],skin)!
 const decoded=decodeNeckAtlas(atlas)!
 const rgb:number[]=[]
 function error(turn:number,start:number,end:number,detail:boolean){
  let worst=0
  for(let down=start;down<=end;down++){
   sampleNeck(wrap,detail?decoded:undefined,turn,(down-46)/107,rgb)
   for(let i=0;i<3;i++)worst=Math.max(worst,Math.abs(Math.round(rgb[i])-skin[i]))
  }
  return worst
 }
 for(const detail of [false,true]){
  expect(error(0,76,99,detail)).toBeLessThanOrEqual(4)
  expect(error(0,123,148,detail)).toBeLessThanOrEqual(4)
  for(const side of [-.25,.25])expect(error(side,46,62,detail)).toBeLessThanOrEqual(4)
 }
 for(const turn of [-.25,0,.25]){
  sampleNeck(wrap,decoded,turn,(109-46)/107,rgb)
  expect(rgb.map(Math.round)).toEqual(bright)
 }
})

test('unmeasured neck dimensions can still use independently observed skin texture',()=>{
 const colors:RGB=[190,141,110]
 const honest=[0,60,135,-135,-60,180].map(yaw=>view(yaw,()=>colors))
 expect(photographicNeckSeed(honest.slice(0,2),skin)).toBeUndefined()
 const seed=photographicNeckSeed(honest,skin)!
 expect(seed.estimatedWidth).toBe(true)
 expect(seed.width).toBe(1)
 expect(seed.rgb.every(band=>band[0]===190&&band[1]===141&&band[2]===110)).toBe(true)
 const wrap=wrapNeck(seed,honest,skin)!
 expect(wrap.views).toBeGreaterThanOrEqual(3)
 expect(decodeNeckAtlas(wrap.atlas)?.data.length).toBe(320*96*4)
 expect(photographicNeckSeed([0,60,135,-135,-60].map(yaw=>view(yaw,()=>[20,40,130])),skin)).toBeUndefined()
})
