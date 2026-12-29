// @vitest-environment node
import {expect,test} from 'vitest'
import {BufferGeometry,Float32BufferAttribute,Vector3} from 'three'
import {faceMesh,joinRim} from './faceMesh'
import {guideMeasurements,guidePortrait,measure,refineDepth} from './multiView'
import {neutralPose} from './neutralPose'
import {scalpGrid,type Surface} from './portrait'
import topology from './topology'

const template=()=>topology.base.map(([x,y,z])=>new Vector3(x*10,(y-2.66)*10,(z+2.43)*10))
function minimumArea(points:Vector3[]){
 const ref=template()
 let worst=Infinity
 for(let i=0;i<topology.faces.length;i+=3){
  const [a,b,c]=topology.faces.slice(i,i+3)
  const normal=(p:Vector3[])=>p[b].clone().sub(p[a]).cross(p[c].clone().sub(p[a]))
  const base=normal(ref)
  worst=Math.min(worst,normal(points).dot(base)/base.lengthSq())
 }
 return worst
}

test('the human prior leaves coherent, asymmetric features unchanged',()=>{
 const measured=template()
 for(const p of measured){
  p.z+=5*Math.exp(-((p.x+52)**2+(p.y+25)**2)/650)
  p.x*=.96
  p.y*=1.04
 }
 const copy=measured.map(p=>p.clone())
 guidePortrait(measured)
 expect(measured).toEqual(copy)
})

test('a bad cheek anchor cannot tilt the entire face or fold the temple and nose',()=>{
 const clean=template(),points=template()
 // The front stage uses the cheek pair to normalise depth, so one
 // mistracked anchor produces a linear error even at unaffected points.
 points.forEach((p,i)=>{
  if(i!==234&&i!==454)p.z+=20*(clean[454].x-p.x)/(clean[454].x-clean[234].x)
 })
 for(const i of [1,168,323,93,127,105])points[i].add(new Vector3(3,-2,i%2?21:-20))
 expect(minimumArea(points)).toBeLessThan(0)
 guidePortrait(points)
 expect(minimumArea(points)).toBeGreaterThan(.079)
 const rms=Math.sqrt(points.reduce((a,p,i)=>a+p.distanceToSquared(clean[i]),0)/points.length)
 expect(rms).toBeLessThan(1.5)
 for(const i of [1,168,323,93,127,105,234])expect(points[i].distanceTo(clean[i])).toBeLessThan(4)
})

test('collapsed or overscaled detector depth recovers human relief and preserves the portrait',()=>{
 for(const scale of [.33,2.2]){
  const points=template(),clean=template()
  points.forEach(p=>{p.z*=scale})
  guidePortrait(points)
  expect(points.every((p,i)=>p.x===clean[i].x&&p.y===clean[i].y)).toBe(true)
  expect(points[4].z).toBeCloseTo(clean[4].z,5)
  expect(minimumArea(points)).toBeGreaterThan(.99)
 }
})

test('an inverted narrow triangle is repaired locally even below the spike threshold',()=>{
 const points=template(),clean=template()
 // The eye corner has sub-2.5 mm edges. Swapping one pair trips the
 // signed-area check even though the displacement looks plausible.
 const corner=points[130]
 points[130]=points[33]
 points[33]=corner
 expect(minimumArea(points)).toBeLessThan(0)
 guidePortrait(points)
 expect(minimumArea(points)).toBeGreaterThan(.079)
 expect(points[61]).toEqual(clean[61])
})

function photo(points:Vector3[],yaw:number,roll:number,index:number,pitch=0){
 const image={width:790,height:760} as HTMLCanvasElement
 const cameraSpace=points.map(p=>p.clone().applyAxisAngle(new Vector3(0,1,0),yaw*Math.PI/180)
  .applyAxisAngle(new Vector3(1,0,0),pitch)
  .applyAxisAngle(new Vector3(0,0,1),roll*Math.PI/180))
 const scale=index===1?1.75:2.5
 return measure({image,index,points:cameraSpace.map(({x,y,z})=>({
  x:.46+x*scale/image.width,y:.42-y*scale/image.height,z:-z*scale/image.width
 }))})
}
test('temple corrections follow a rolled photo and do not shift unrelated texture samples',()=>{
 const front=photo(template(),7,-4,0)
 const {width,height}=front.image
 const points=front.points.map(p=>({...p}))
 points[234].z+=.14
 points[234].x+=.013
 const measured=measure({...front,points})
 const aligned=neutralPose(points,width,height,measured.camera)
 const repaired=guideMeasurements(measured,aligned)
 expect(points[234].z).toBeCloseTo(front.points[234].z+.14)
 expect(repaired[291]).toEqual(points[291])
 const p=repaired[234],target=front.points[234]
 expect(Math.hypot((p.x-target.x)*width,(p.y-target.y)*height,(p.z-target.z)*width)).toBeLessThan(1)
 const projected=neutralPose(repaired,width,height,measured.camera)
 expect(projected[234].distanceTo(aligned[234])).toBeLessThan(.0001)
})

test('unequal, rolled views recover independent cheek and jaw depth without moving frontal landmarks',()=>{
 const target=template(),source=template()
 for(const p of target){
  const centre=p.x>0?-26:-65
  p.z+=(p.x>0?7:-6)*Math.exp(-((Math.abs(p.x)-70)**2/450+(p.y-centre)**2/730))
 }
 const views=[photo(target,-33,8,1),photo(target,46,-6,2)]
 const change=refineDepth(source,views)
 const original=template()
 expect(change).toBeGreaterThan(0)
 for(const sign of [-1,1]){
  const ids=original.map((_,i)=>i).filter(i=>sign*original[i].x>52&&original[i].distanceTo(target[i])>2)
  const error=(model:Vector3[])=>ids.reduce((n,i)=>n+model[i].distanceTo(target[i]),0)
  expect(ids.length).toBeGreaterThan(6)
  expect(error(source)).toBeLessThan(.5*error(original))
 }
 expect(source.every((p,i)=>p.x===original[i].x&&p.y===original[i].y)).toBe(true)
})

test('bilateral relief recovers a projecting chin and cheeks in rolled views without shifting the portrait',()=>{
 const target=template(),source=template(),original=template()
 for(const p of target){
  const jaw=Math.exp(-(p.x**2/450+(p.y+107)**2/730))
  const cheek=Math.exp(-((Math.abs(p.x)-70)**2/450+(p.y+(p.x>0?26:65))**2/730))
  p.z+=9*jaw+(p.x>0?11:-9)*cheek
 }
 const views=[photo(target,-33,8,1),photo(target,46,-6,2)]
 const change=refineDepth(source,views)
 const rms=(points:Vector3[])=>Math.sqrt(points.reduce((s,p,i)=>s+(p.z-target[i].z)**2,0)/points.length)
 expect(rms(source)).toBeLessThan(.36*rms(original))
 expect(source[152].z-original[152].z).toBeGreaterThan(4)
 expect(source.every((p,i)=>p.x===original[i].x&&p.y===original[i].y&&Math.abs(p.z-original[i].z)<=14)).toBe(true)
 const measured=Math.sqrt(source.reduce((s,p,i)=>s+p.distanceToSquared(original[i]),0)/source.length)
 expect(change).toBeCloseTo(measured,8)
})

// Known smooth relief on the actual landmark graph, in millimetres. The
// held-out target is the 3D surface, independent of the fitted camera error.
test.each([
 {name:'nose tip',ridges:[[1,6,10]],limit:1.3},
 {name:'lips',ridges:[[0,4,13],[17,3,9]],limit:.6},
 {name:'orbital contours',ridges:[[33,-3,12],[263,-4,11]],limit:.8},
 {name:'chin',ridges:[[152,9,18]],limit:1.35}
])('preserves measured $name relief across different side scales, pitch and roll',({ridges,limit})=>{
 const original=template(),target=template(),fitted=template()
 for(const p of target)for(const [id,depth,radius] of ridges){
  p.z+=depth*Math.exp(-p.distanceToSquared(original[id])/(radius*radius))
 }
 refineDepth(fitted,[photo(target,-33,8,1,.12),photo(target,46,-6,2,-.06)])
 const errors=fitted.map((p,i)=>p.z-target[i].z)
  .filter((_,i)=>Math.abs(target[i].z-original[i].z)>1)
 expect(errors.length).toBeGreaterThan(6)
 expect(Math.sqrt(errors.reduce((s,v)=>s+v*v,0)/errors.length)).toBeLessThan(limit)
 expect(minimumArea(fitted)).toBeGreaterThan(.079)
 expect(fitted.every((p,i)=>p.x===original[i].x&&p.y===original[i].y)).toBe(true)
})

test.each([0,6])('independent detector jitter is not sharpened into ridges with a %i mm nose offset',offset=>{
 const source=template(),target=template()
 for(const p of target)p.z+=offset*Math.exp(-p.distanceToSquared(source[1])/100)
 const nose=source.map((p,i)=>Math.abs(target[i].z-p.z)>1)
 const views=[photo(target,-33,8,1,.12),photo(target,46,-6,2,-.06)]
 for(const view of views)view.observations.forEach((p,i)=>{
  p.x+=3*Math.sin(i*7.25+view.index*3.3)
  p.y+=3*Math.cos(i*3.7-view.index*14)
 })
 const delta=refineDepth(source,views)
 if(!offset)expect(delta).toBeLessThan(.8)
 else {
  const squared=source.map((p,i)=>(p.z-target[i].z)**2)
   .filter((_,i)=>nose[i])
  expect(Math.sqrt(squared.reduce((a,b)=>a+b,0)/squared.length)).toBeLessThan(1.6)
 }
 expect(minimumArea(source)).toBeGreaterThan(.079)
})

test('adjacent side errors cannot fold the lip or suppress a real cheek change',()=>{
 const target=template(),source=template(),original=template()
 for(const p of target)p.z-=7*Math.exp(-((p.x+65)**2/480+(p.y+30)**2/800))
 // Two adjacent landmarks fool a check that only rejects isolated spikes.
 for(const i of [291,375])target[i].z-=9
 refineDepth(source,[photo(target,-33,0,1),photo(target,46,0,2)])
 expect(minimumArea(source)).toBeGreaterThan(.079)
 expect(source.every((p,i)=>p.x===original[i].x&&p.y===original[i].y)).toBe(true)
 expect(source[93].distanceTo(target[93])).toBeLessThan(3)
})

test('a solitary jaw error along the depth axis cannot produce a spike',()=>{
 const target=template(),source=template()
 // Keep a genuine change on the opposite cheek. A blanket refusal to
 // refine when a landmark is bad would lose that change as well.
 for(const p of target)p.z-=7*Math.exp(-((p.x+65)**2/480+(p.y+30)**2/800))
 const left=photo(target,-33,0,1),right=photo(target,46,0,2)
 left.observations[323].x+=9
 refineDepth(source,[left,right])
 expect(source[323].distanceTo(target[323])).toBeLessThan(1)
 expect(source[93].distanceTo(target[93])).toBeLessThan(3)
})

test('a displaced or occluded side landmark cannot pull the opposite cheek out of place',()=>{
 const points=template(),initial=template()
 const left=photo(points,-39,2,1),right=photo(points,39,-4,2)
 // One implausible correspondence on the visible jaw. The other observation
 // is on the far cheek and behind its silhouette in this camera.
 left.observations[323].x+=35
 left.observations[323].y-=18
 left.observations[234].x+=12
 refineDepth(points,[left,right])
 expect(points[323].distanceTo(initial[323])).toBeLessThan(.5)
 expect(points[234].distanceTo(initial[234])).toBeLessThan(.5)
})

test('the dense portrait interpolates depth while retaining landmark UVs and closing every scalp edge',()=>{
 const points=template(),uv=points.flatMap(p=>[(p.x+100)/200,(p.y+130)/200])
 const face=faceMesh(points,uv)
 const grid=scalpGrid({points} as Surface,'photo')
 const scalp=new BufferGeometry()
 scalp.setAttribute('position',new Float32BufferAttribute(grid.pos,3))
 scalp.setIndex(grid.id)
 scalp.computeVertexNormals()
 try{
  joinRim(face,scalp)
  const p=face.geometry.getAttribute('position'),atlas=face.geometry.getAttribute('uv')
  const get=(i:number)=>new Vector3().fromBufferAttribute(p,i)
  expect(p.count).toBeGreaterThan(7000)
  expect(p.count).toBeLessThan(8000)
  expect(face.geometry.index!.count).toBe(topology.faces.length*16)
  expect(points.every((q,i)=>q.distanceTo(get(i))<.00001)).toBe(true)
  expect(Array.from(atlas.array.slice(0,uv.length))).toEqual(Array.from(new Float32Array(uv)))
  expect(face.rim.length).toBe(grid.C)
  const n=face.geometry.getAttribute('normal'),m=scalp.getAttribute('normal')
  for(let k=0;k<=grid.C;k++){
   const j=face.rim[k%grid.C]
   expect(get(j).distanceTo(new Vector3().fromArray(grid.pos,k*3))).toBeLessThan(.00001)
   expect(new Vector3().fromBufferAttribute(n,j)).toEqual(new Vector3().fromBufferAttribute(m,k))
  }
  let minRatio=Infinity,curved=0
  for(let k=0;k<topology.faces.length;k+=3){
   const [a,b,c]=topology.faces.slice(k,k+3).map(get)
   const normal=b.sub(a).cross(c.sub(a))
   for(let j=16*k;j<16*(k+3);j+=3){
    const [u,v,w]=[0,1,2].map(i=>get(face.geometry.index!.getX(j+i)))
    const ratio=v.sub(u).cross(w.sub(u)).dot(normal)*16/normal.lengthSq()
    minRatio=Math.min(minRatio,ratio)
    if(Math.abs(ratio-1)>.005)curved++
   }
  }
  expect(minRatio).toBeGreaterThan(.1)
  expect(curved).toBeGreaterThan(5000)
 }finally{face.geometry.dispose();scalp.dispose()}
})
