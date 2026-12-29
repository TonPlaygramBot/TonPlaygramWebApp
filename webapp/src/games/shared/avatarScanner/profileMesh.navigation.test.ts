// @vitest-environment node
import {expect,test} from 'vitest'
import {BufferGeometry,Float32BufferAttribute,Vector3} from 'three'
import {faceMesh,joinRim} from './faceMesh'
import {measure,refineDepth} from './multiView'
import {scalpGrid,type Surface} from './portrait'
import topology from './topology'

const template=()=>topology.base.map(([x,y,z])=>new Vector3(x*10,(y-2.66)*10,(z+2.43)*10))
function photo(points:Vector3[],yaw:number,roll:number,index:number){
 const image={width:790,height:760} as HTMLCanvasElement
 const cameraSpace=points.map(p=>p.clone().applyAxisAngle(new Vector3(0,1,0),yaw*Math.PI/180)
  .applyAxisAngle(new Vector3(0,0,1),roll*Math.PI/180))
 const scale=index===1?1.75:2.5
 return measure({image,index,points:cameraSpace.map(({x,y,z})=>({
  x:.46+x*scale/image.width,y:.42-y*scale/image.height,z:-z*scale/image.width
 }))})
}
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
