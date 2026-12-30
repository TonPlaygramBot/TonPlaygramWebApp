// @vitest-environment node
import {Group,Mesh,MeshStandardMaterial,Vector3} from 'three'
import {expect,it} from 'vitest'
import {faceMesh,oralTopology} from './faceMesh'
import {installScannedFacialRig} from './facialRig'
import {facialPreview} from './facialExpressions'
import topology from './topology'

function rig(w=1,h=1,z=1,detail=280){
 const points=topology.base.map(([x,y,z0])=>new Vector3(10*x*w,10*y*h,10*z0*z))
 const {geometry,rim}=faceMesh(points,points.flatMap(p=>[.5+p.x/200,.5+p.y/260]),detail)
 const root=new Group(),face=new Mesh(geometry,new MeshStandardMaterial());face.name='Portrait';root.add(face)
 const initial=geometry.getIndex()!.count,mask=oralTopology(geometry)!.triangles.reduce((n,v)=>n+v,0),base=geometry.getAttribute('position').array.slice(),uv=geometry.getAttribute('uv').array.slice()
 const report=installScannedFacialRig(root);return {root,face,rim,initial,mask,base,uv,report}
}
it.each([[1,1,1,0],[.86,1.1,.91,280],[1.12,.9,1.08,340]])('estimates seam-safe individual expression and speech targets (%s %s %s %s)',(w,h,z,detail)=>{
 const {root,face,rim,initial,mask,base,uv,report}=rig(w,h,z,detail)
 expect(report.oralCavity).toBe(true)
 expect(report.targets).toContain('mouthSmileLeft')
 expect(report.targets).toContain('mouthSmileRight')
 expect(report.targets).toContain('viseme_aa')
 expect(report.targets).not.toContain('jawOpen')
 expect(report.targets).not.toContain('eyeBlinkLeft')
 const g=face.geometry,p=g.getAttribute('position'),idx=g.getIndex()!,cavity=root.getObjectByName('OralCavity') as Mesh
 expect(idx.count).toBe(initial-mask*3);expect(p.array).toEqual(base);expect(g.getAttribute('uv').array).toEqual(uv)
 expect(Object.keys(cavity.morphTargetDictionary!)).toEqual(report.targets)
 expect(Object.keys(face.morphTargetDictionary!)).toEqual(report.targets)
 const a=new Vector3(),b=new Vector3(),c=new Vector3(),r=new Vector3(),d=new Vector3(),n=new Vector3(),m=new Vector3()
 for(const target of g.morphAttributes.position){
  expect(target.count).toBe(p.count)
  expect(Array.from(target.array).every(Number.isFinite)).toBe(true)
  expect(Math.max(...target.array.map(Math.abs))).toBeGreaterThan(.12)
  for(const i of rim)expect(Math.hypot(target.getX(i),target.getY(i),target.getZ(i))).toBe(0)
  for(let i=0;i<idx.count;i+=3){
   const [ia,ib,ic]=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)]
   a.fromBufferAttribute(p,ia);b.fromBufferAttribute(p,ib);c.fromBufferAttribute(p,ic)
   n.subVectors(b,a).cross(r.subVectors(c,a));if(n.lengthSq()<1e-10)continue
   a.add(d.fromBufferAttribute(target,ia));b.add(d.fromBufferAttribute(target,ib));c.add(d.fromBufferAttribute(target,ic))
   m.subVectors(b,a).cross(r.subVectors(c,a));if(m.dot(n)<=0)throw Error(target.name+' inverted triangle')
  }
 }
 const aa=g.morphAttributes.position[face.morphTargetDictionary!.viseme_aa]
 expect(aa.getY(13)-aa.getY(14)).toBeGreaterThan(1)
 const pp=g.morphAttributes.position[face.morphTargetDictionary!.viseme_PP]
 expect(pp.getY(13)-pp.getY(14)).toBeLessThan(0)
 const left=g.morphAttributes.position[face.morphTargetDictionary!.mouthSmileLeft],right=g.morphAttributes.position[face.morphTargetDictionary!.mouthSmileRight]
 expect(left.getY(291)).toBeGreaterThan(left.getY(61));expect(right.getY(61)).toBeGreaterThan(right.getY(291))
 // Every shared front cavity rim vertex follows the exact same delta.
 const cp=cavity.geometry.getAttribute('position'),cTargets=cavity.geometry.morphAttributes.position
 const lookup=new Map<string,number>()
 const key=(x:number,y:number,z:number)=>[x,y,z].map(v=>v.toFixed(5)).join(',')
 for(let i=0;i<p.count;i++)lookup.set(key(p.getX(i),p.getY(i),p.getZ(i)),i)
 let nMatch=0
 for(let i=0;i<cp.count;i++){
  const source=lookup.get(key(cp.getX(i),cp.getY(i),cp.getZ(i)));if(source===undefined)continue;nMatch++
  for(let j=0;j<cTargets.length;j++)expect([cTargets[j].getX(i),cTargets[j].getY(i),cTargets[j].getZ(i)]).toEqual([g.morphAttributes.position[j].getX(source),g.morphAttributes.position[j].getY(source),g.morphAttributes.position[j].getZ(source)])
 }
 expect(nMatch).toBeGreaterThanOrEqual(80)
 expect(installScannedFacialRig(root)).toEqual(report)
 const expression=facialPreview(root)!
 const fWeights=face.morphTargetInfluences!,cWeights=cavity.morphTargetInfluences!
 fWeights[face.morphTargetDictionary!.viseme_aa]=.4;cWeights[cavity.morphTargetDictionary!.viseme_aa]=.4
 expression.set('Soft smile',.6)
 expect(fWeights).toEqual(cWeights)
 expect(fWeights[face.morphTargetDictionary!.mouthSmileLeft]).toBe(.6)
 expect(fWeights[face.morphTargetDictionary!.viseme_aa]).toBe(.4)
 expression.dispose()
 expect(fWeights).toEqual(cWeights)
 expect(fWeights[face.morphTargetDictionary!.mouthSmileLeft]).toBe(0)
 expect(fWeights[face.morphTargetDictionary!.viseme_aa]).toBe(.4)

})
it('rejects malformed scanner geometry without mutating it',()=>{
 const root=new Group(),face=new Mesh();face.name='Portrait';root.add(face)
 expect(installScannedFacialRig(root)).toEqual({targets:[],oralCavity:false})
 expect(root.children.length).toBe(1)
})
