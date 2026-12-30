// @vitest-environment node
import {readFileSync} from 'node:fs'
import {afterEach,beforeEach,expect,test,vi} from 'vitest'
import * as T from 'three'
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js'
import {HumanModelLoader} from '../../tiranastreets-november/HumanModelLoader'
import {careerMotionClips} from '../../tiranastreets-november/street-career/careerMotionClips'
import {normalizePlayableHuman} from '../../tiranastreets-november/street-career/humanoidRig.mjs'
import {AVATAR_BODIES} from './bodies'
import {attachAvatarHead,previewNeck} from './gameAdapter'
import {scalpGrid,type Surface} from './portrait'
import topology from './topology'

beforeEach(()=>{
 vi.stubGlobal('self',globalThis)
 vi.stubGlobal('createImageBitmap',async()=>({width:1,height:1,close(){}}))
 vi.stubGlobal('ProgressEvent',class {})
 vi.stubGlobal('Image',class {height=1;onload?:()=>void;set src(_:string){queueMicrotask(()=>this.onload?.())}})
})
afterEach(()=>vi.unstubAllGlobals())

function scan(atlas:boolean){
 const points=topology.base.map(([x,y,z])=>new T.Vector3(10*x,10*(y-2.66),10*(z+2.43)))
 const grid=scalpGrid({points} as Surface,'photo')
 const original=new T.BufferGeometry()
 original.setAttribute('position',new T.Float32BufferAttribute(grid.pos,3))
 original.setAttribute('uv',new T.Float32BufferAttribute(grid.uv,2))
 original.setIndex(grid.id)
 original.computeVertexNormals()
 const scalp=new T.Mesh(original)
 scalp.name='Scalp'
 const face=new T.Mesh(new T.BufferGeometry().setFromPoints(points).setIndex(topology.faces))
 face.name='Portrait'
 const ear=new T.Mesh(new T.BoxGeometry(16,48,24))
 ear.name='Ear_L';ear.position.set(-80,-14,-16)
 ear.geometry.setAttribute('color',new T.Float32BufferAttribute([.45,.32,.21],3))
 const head=new T.Group(),mm=new T.Group()
 mm.name='HeadGeometry';mm.scale.setScalar(.001)
 mm.userData.neckFit={width:1.13,contour:[1.09,1.12,1.15],depth:.92,depthContour:[.88,.92,.96],setback:6,
  rgb:[[164,102,88],[168,107,92],[170,115,90]],rear:true,wrap:new Array(12*48*3).fill(135),
  atlas:atlas?btoa('a'.repeat(320*96*3)):undefined}
 mm.add(face,scalp,ear);head.add(mm)
 const source=original.attributes.position.array.slice()
 const dispose=vi.spyOn(original,'dispose')
 function restored(group:T.Group){
  expect((group.getObjectByName('Scalp') as T.Mesh).geometry).toBe(original)
  expect(group.getObjectByName('NeckJoin')).toBeUndefined()
  expect(original.attributes.position.array.every((v,i)=>v===source[i])).toBe(true)
  expect(dispose).not.toHaveBeenCalled()
 }
 return {head,original,restored}
}

// Labels identify geometric points. The two sides of a UV seam may use
// different vertex IDs, but each physical edge should be used exactly once.
function border(geometry:T.BufferGeometry,labels:Map<number,number>){
 const index=geometry.index!
 const edges=Array.from({length:48},()=>[] as number[])
 for(let i=0;i<index.count;i+=3)for(let k=0;k<3;k++){
  const a=labels.get(index.getX(i+k)),b=labels.get(index.getX(i+(k+1)%3))
  if(a===undefined||b===undefined)continue
  if((a+1)%48===b)edges[a].push(1)
  else if((b+1)%48===a)edges[b].push(-1)
  else throw Error('Triangle crosses or caps the neck opening')
 }
 expect(edges.filter(e=>e.length===1)).toHaveLength(48)
 return edges.map(e=>e[0])
}

function checkJoin(group:T.Group){
 const scalp=group.getObjectByName('Scalp') as T.Mesh
 const neck=group.getObjectByName('NeckJoin') as T.Mesh
 const p=neck.geometry.attributes.position,s=scalp.geometry.attributes.position
 const stride=neck.geometry.attributes.uv?49:48,top=p.count-stride
 const ring=Array.from({length:48},(_,i)=>new T.Vector3().fromBufferAttribute(p,top+i).multiplyScalar(1000))
 const scalpLabels=new Map<number,number>(),neckLabels=new Map<number,number>()
 const q=new T.Vector3()
 for(const i of new Set(scalp.geometry.index!.array)){
  q.fromBufferAttribute(s,i)
  const label=ring.findIndex(v=>v.distanceToSquared(q)<1e-8)
  if(label>=0)scalpLabels.set(i,label)
 }
 expect(new Set(scalpLabels.values()).size).toBe(48)
 for(let i=0;i<stride;i++){
  neckLabels.set(top+i,i%48)
  if(i===48)expect(q.fromBufferAttribute(p,top+i).multiplyScalar(1000).distanceTo(ring[0])).toBeLessThan(1e-4)
  if(neck instanceof T.SkinnedMesh){
   const {skinIndex,skinWeight}=neck.geometry.attributes
   expect(neck.skeleton.bones[skinIndex.getZ(top+i)]).toBe(group.parent)
   expect(skinWeight.getZ(top+i)).toBe(1)
  }
 }
 expect(border(scalp.geometry,scalpLabels)).toEqual(border(neck.geometry,neckLabels).map(d=>-d))
 const a=new T.Vector3(),b=new T.Vector3(),triangle=new T.Triangle()
 const index=neck.geometry.index!
 const rest=Array.from({length:p.count},(_,i)=>new T.Vector3().fromBufferAttribute(p,i))
 const posed=rest.map(()=>new T.Vector3())
 const face=(i:number,points:T.Vector3[])=>triangle.set(
  points[index.getX(i)],points[index.getX(i+1)],points[index.getX(i+2)])
 for(const [i,sector] of scalpLabels){
  a.fromBufferAttribute(scalp.geometry.attributes.normal,i)
  b.fromBufferAttribute(neck.geometry.attributes.normal,top+sector)
  expect(a.dot(b)).toBeGreaterThan(.999)
 }
 return ()=>{
  let gap=0
  for(const [i,sector] of scalpLabels){
   scalp.getVertexPosition(i,a).applyMatrix4(scalp.matrixWorld)
   neck.getVertexPosition(top+sector,b).applyMatrix4(neck.matrixWorld)
   gap=Math.max(gap,a.distanceTo(b))
  }
  expect(gap).toBeLessThan(1e-6)
  // A perfectly closed top can still pinch at the jacket. Check each
  // strip against its own bind-space area and winding in head space.
  posed.forEach((v,i)=>neck.getVertexPosition(i,v))
  let alignment=1,ratio=1
  for(let i=0;i<index.count;i+=3){
   face(i,rest).getNormal(a)
   const area=triangle.getArea()
   face(i,posed).getNormal(b)
   ratio=Math.min(ratio,triangle.getArea()/area)
   alignment=Math.min(alignment,a.dot(b))
  }
  expect(ratio).toBeGreaterThan(.2)
  expect(alignment).toBeGreaterThan(0)
 }
}

test('each outer jaw edge meets the replacement collar in both directions',()=>{
 const {head}=scan(true)
 const release=previewNeck(head)!
 try{
  const index=(head.getObjectByName('Scalp') as T.Mesh).geometry.index!
  const edges=new Map<number,number>()
  for(let i=0;i<index.count;i+=3)for(let k=0;k<3;k++){
   const a=index.getX(i+k),b=index.getX(i+(k+1)%3)
   const key=a*65536+b
   edges.set(key,(edges.get(key)??0)+1)
  }
  const check=(a:number,b:number)=>{
   expect([edges.get(a*65536+b),edges.get(b*65536+a)],'jaw edge '+a+' / '+b).toEqual([1,1])
  }
  for(const y of [2,38])for(let x=48;x<96;x++)check(y*145+x,y*145+x+1)
  for(const x of [48,96])for(let y=2;y<38;y++)check(y*145+x,(y+1)*145+x)
 }finally{release()}
})

test.each([false,true])('the inspection collar shares a single border with the scalp (atlas %s)',atlas=>{
 const {head,restored}=scan(atlas)
 const release=previewNeck(head)!
 try{
  head.updateMatrixWorld(true)
  checkJoin(head)()
 }finally{release()}
 restored(head)
})

test('a cropped neck uses a closed guide even when the photos provide no neck data',()=>{
 const {head,restored}=scan(false)
 delete head.getObjectByName('HeadGeometry')!.userData.neckFit
 const release=previewNeck(head)!
 try{
  head.updateMatrixWorld(true)
  checkJoin(head)()
  expect((head.getObjectByName('NeckJoin') as T.Mesh).geometry.attributes.uv).toBeUndefined()
 }finally{release()}
 restored(head)
})

test('an unfamiliar scalp index layout keeps the original geometry and collar',()=>{
 const {head,original,restored}=scan(true)
 original.index!.setX(0,1)
 const release=previewNeck(head)!
 try{
  expect((head.getObjectByName('Scalp') as T.Mesh).geometry).toBe(original)
  expect(head.getObjectByName('NeckJoin')).toBeDefined()
 }finally{release()}
 restored(head)
})

for(const body of AVATAR_BODIES)test(body.label+' holds the scalp seam during the actual motion cycles',async()=>{
 const file=readFileSync(new URL('../../../../public'+body.url,import.meta.url))
 const loader=new HumanModelLoader()
 const {scene,animations}=await loader.parseAsync(Uint8Array.from(file).buffer,'')
 loader.dispose()
 const template=normalizePlayableHuman(scene)
 const actor=clone(template),{head,restored}=scan(true)
 const mounted=attachAvatarHead(actor,head,{body:body.id,replaceTuriHead:true})!
 const mixer=new T.AnimationMixer(actor)
 try{
  restored(head)
  const verify=checkJoin(mounted.group)
  actor.updateMatrixWorld(true)
  verify()
  const clips=animations.length?animations:careerMotionClips(template)
  expect(clips.map(c=>c.name)).toEqual(expect.arrayContaining(['Idle','Walk','Run']))
  for(const clip of clips){
   const action=mixer.clipAction(clip).play()
   for(const phase of [0,32/120,.5,.75]){
    mixer.setTime(clip.duration*phase)
    actor.updateMatrixWorld(true)
    verify()
   }
   action.stop()
  }
 }finally{
  mixer.uncacheRoot(actor)
  mounted.detach()
 }
 restored(mounted.group)
 restored(head)
},60000)
