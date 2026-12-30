// @vitest-environment node
import {Group,Mesh,MeshStandardMaterial,Vector3} from 'three'
import {expect,it} from 'vitest'
import {expressionNames,expressionOffsets,facialPreview} from './facialExpressions'
import {faceMesh} from './faceMesh'
import topology from './topology'

function variant(width:number,height:number,depth:number,detail:number){
 const points=topology.base.map(([x,y,z])=>new Vector3(10*x*width,10*y*height,10*z*depth))
 const uv=points.flatMap(p=>[.5+p.x/200,.5+p.y/260])
 return faceMesh(points,uv,detail)
}
it.each([[1,1,1,0],[.86,1.1,.91,280],[1.12,.9,1.08,340]])('bounded expressions respect the scan rim and face triangles (%s, %s, %s)',(w,h,z,detail)=>{
 const {geometry,rim}=variant(w,h,z,detail),p=geometry.getAttribute('position'),idx=geometry.getIndex()!
 const baseline=p.array.slice(),uv=geometry.getAttribute('uv').array.slice()
 const a=new Vector3(),b=new Vector3(),c=new Vector3(),n=new Vector3(),m=new Vector3()
 const d=new Vector3(),q=new Vector3(),r=new Vector3()
 for(const e of expressionNames.slice(1)){
  if(e==='Neutral')continue
  const delta=expressionOffsets(geometry,e)!
  expect(delta).not.toBeNull()
  expect(delta.length).toBe(p.count*3)
  expect(delta.every(Number.isFinite)).toBe(true)
  expect(Math.max(...delta.map(Math.abs))).toBeGreaterThan(.25)
  for(const i of rim)expect(Math.hypot(delta[i*3],delta[i*3+1],delta[i*3+2])).toBe(0)
  for(let t=0;t<=1;t+=.25){
   for(let i=0;i<idx.count;i+=3){
    const ia=idx.getX(i),ib=idx.getX(i+1),ic=idx.getX(i+2)
    a.fromBufferAttribute(p,ia);b.fromBufferAttribute(p,ib);c.fromBufferAttribute(p,ic)
    n.subVectors(b,a).cross(r.subVectors(c,a))
    if(n.lengthSq()<1e-10)continue
    a.addScaledVector(d.fromArray(delta,3*ia),t)
    b.addScaledVector(d.fromArray(delta,3*ib),t)
    c.addScaledVector(d.fromArray(delta,3*ic),t)
    m.subVectors(b,a).cross(q.subVectors(c,a))
    if(m.dot(n)<=0)throw Error('inverted triangle in '+e+' at '+t)
   }
  }
  if(e==='Soft smile'){expect(delta[61*3+1]).toBeGreaterThan(0);expect(delta[291*3+1]).toBeGreaterThan(0)}
  if(e==='Raised brows'){expect(delta[105*3+1]).toBeGreaterThan(0);expect(delta[334*3+1]).toBeGreaterThan(0)}
 }
 expect(p.array).toEqual(baseline);expect(geometry.getAttribute('uv').array).toEqual(uv)
 geometry.dispose()
})
it('keeps original scan and saved geometry neutral while cloning expression preview buffers',()=>{
 const {geometry}=variant(1,1,1,300)
 const head=new Group(),portrait=new Mesh(geometry,new MeshStandardMaterial())
 portrait.name='Portrait';head.add(portrait)
 const scene=head.clone(true),clone=scene.getObjectByName('Portrait') as Mesh
 const rig=facialPreview(scene)!
 expect(clone.geometry).toBe(geometry)
 rig.set('Soft smile',.75)
 expect(clone.geometry).not.toBe(geometry)
 expect(geometry.morphAttributes.position).toBeUndefined()
 expect(clone.morphTargetInfluences?.some(v=>v===.75)).toBe(true)
 rig.set('Raised brows',2)
 expect(clone.morphTargetInfluences?.filter(v=>v!==0)).toEqual([1])
 rig.set('Focused brows',NaN)
 expect(clone.morphTargetInfluences?.every(v=>v===0)).toBe(true)
 rig.set('Soft squint',.6);rig.set('Neutral',1)
 expect(clone.morphTargetInfluences?.every(v=>v===0)).toBe(true)
 rig.dispose();rig.dispose()
 expect(clone.geometry).toBe(geometry)
 expect(portrait.geometry).toBe(geometry)
 expect(geometry.morphAttributes.position).toBeUndefined()
 geometry.dispose();(portrait.material as MeshStandardMaterial).dispose()
})
it('declines unknown or malformed surface',()=>{
 expect(facialPreview(new Group())).toBeNull()
 const {geometry}=variant(1,1,1,0)
 geometry.getAttribute('position').setX(234,NaN)
 expect(expressionOffsets(geometry,'Soft smile')).toBeNull()
 geometry.dispose()
})
