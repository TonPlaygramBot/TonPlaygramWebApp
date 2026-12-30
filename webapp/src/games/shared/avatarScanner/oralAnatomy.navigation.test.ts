// @vitest-environment node
import {BufferGeometry,Float32BufferAttribute,Group,Mesh,MeshStandardMaterial,Vector3} from 'three'
import {expect,it} from 'vitest'
import {faceMesh} from './faceMesh'
import {installScannedFacialRig} from './facialRig'
import {facialTargetMeshes,oralFit,jawRigid,jawMeshTarget,makeOralAnatomy} from './oralAnatomy'
import topology from './topology'

function fixture(w:number,h:number,z:number,detail:number){
 const points=topology.base.map(([x,y,z0])=>new Vector3(10*x*w,10*y*h,10*z0*z))
 const {geometry,rim}=faceMesh(points,points.flatMap(p=>[.5+p.x/200,.5+p.y/260]),detail)
 const root=new Group(),face=new Mesh(geometry,new MeshStandardMaterial());face.name='Portrait';root.add(face)
 const p=geometry.getAttribute('position'),coords:number[]=[],ix:number[]=[]
 // A second ring behind the exact face rim proves both independent surface
 // buffers are synchronized; the real scanner supplies its full skull.
 for(const i of rim)coords.push(p.getX(i),p.getY(i),p.getZ(i))
 for(const i of rim)coords.push(p.getX(i)*.88,p.getY(i)*.9,p.getZ(i)-30)
 const count=rim.length
 for(let i=0;i<count;i++){const j=(i+1)%count;ix.push(i,j,i+count,j,j+count,i+count)}
 const scalpGeometry=new BufferGeometry();scalpGeometry.setAttribute('position',new Float32BufferAttribute(coords,3));scalpGeometry.setIndex(ix);scalpGeometry.computeVertexNormals()
 const scalp=new Mesh(scalpGeometry,new MeshStandardMaterial());scalp.name='Scalp';root.add(scalp)
 return {root,face,scalp,rim}
}
function getPose(m:Mesh,weights:Record<string,number>){
 const p=m.geometry.getAttribute('position'),out=new Float32Array(p.array)
 for(const [target,w] of Object.entries(weights)){
  const i=m.morphTargetDictionary?.[target]
  if(i===undefined)continue
  const delta=m.geometry.morphAttributes.position[i].array
  for(let j=0;j<out.length;j++)out[j]+=delta[j]*w
 }
 return out
}
function minRatio(mesh:Mesh,posed:Float32Array){
 const p=mesh.geometry.getAttribute('position'),idx=mesh.geometry.getIndex()!
 const a=new Vector3(),b=new Vector3(),c=new Vector3(),n=new Vector3(),m=new Vector3(),v=new Vector3()
 let min=1
 for(let j=0;j<idx.count;j+=3){
  const [ia,ib,ic]=[idx.getX(j),idx.getX(j+1),idx.getX(j+2)]
  a.fromBufferAttribute(p,ia);b.fromBufferAttribute(p,ib);c.fromBufferAttribute(p,ic)
  n.subVectors(b,a).cross(v.subVectors(c,a));if(n.lengthSq()<1e-10)continue
  a.fromArray(posed,ia*3);b.fromArray(posed,ib*3);c.fromArray(posed,ic*3)
  m.subVectors(b,a).cross(v.subVectors(c,a));min=Math.min(min,m.dot(n)/n.lengthSq())
 }return min
}
it.each([[1,1,1,0],[.86,1.1,.91,320],[1.12,.9,1.08,2048]])('installs real estimated oral surfaces only on a welded head (%s,%s,%s,%s)',(w,h,z,detail)=>{
 const {root,face,scalp,rim}=fixture(w,h,z,detail)
 const before=face.geometry.getAttribute('position').array.slice()
 const report=installScannedFacialRig(root)
 expect(report.oralCavity).toBe(true)
 expect(report.targets).toContain('jawOpen')
 expect(report.targets).toContain('viseme_aa')
 const upper=root.getObjectByName('UpperTeeth') as Mesh,lower=root.getObjectByName('LowerTeeth') as Mesh,tongue=root.getObjectByName('Tongue') as Mesh,cavity=root.getObjectByName('OralCavity') as Mesh
 for(const m of [upper,lower,tongue]){expect(m?.isMesh).toBe(true);expect(m.geometry.getAttribute('position').count).toBeGreaterThan(100)}
 expect(upper.morphTargetDictionary).toBeUndefined()
 expect(facialTargetMeshes(root,'jawOpen').map(m=>m.name)).toEqual(['Portrait','Scalp','OralCavity','LowerTeeth','Tongue'])
 expect(face.geometry.getAttribute('position').array).toEqual(before)
 const poses=[{'jawOpen':1},{'viseme_PP':1},{'viseme_aa':.5,'viseme_oh':.5},{'viseme_aa':.4,'jawOpen':.4}]
 for(const weights of poses){
  const f=getPose(face,weights),s=getPose(scalp,weights)
  expect(minRatio(face,f)).toBeGreaterThan(0);expect(minRatio(scalp,s)).toBeGreaterThan(0)
  for(let i=0;i<rim.length;i++)for(let ch=0;ch<3;ch++)expect(f[rim[i]*3+ch]).toBe(s[i*3+ch])
 }
 const p=face.geometry.getAttribute('position'),aa=getPose(face,{'jawOpen':1}),pp=getPose(face,{'viseme_PP':1})
 expect(aa[13*3+1]-aa[14*3+1]).toBeGreaterThan(p.getY(13)-p.getY(14)+5)
 expect(pp[13*3+1]-pp[14*3+1]).toBeLessThan(p.getY(13)-p.getY(14))
 expect(getPose(lower,{'jawOpen':1})).not.toEqual(lower.geometry.getAttribute('position').array)
 expect(getPose(tongue,{'jawOpen':1})).not.toEqual(tongue.geometry.getAttribute('position').array)
 let accessors=0;root.traverse(n=>{const m=n as Mesh;if(!m.isMesh)return
  accessors+=Object.values(m.geometry.attributes).reduce((n,a)=>n+a.count,m.geometry.index?.count??0)
  accessors+=(m.geometry.morphAttributes.position??[]).reduce((n,a)=>n+a.count,0)
 })
 expect(accessors).toBeLessThan(400000)
 expect(cavity.geometry.getAttribute('position').count).toBeGreaterThan(80)
})
it('requires a welded scalp and rejects unreasonable facial proportions',()=>{
 const {root,face,scalp}=fixture(1,1,1,0);scalp.removeFromParent()
 const report=installScannedFacialRig(root)
 expect(report.targets).not.toContain('jawOpen')
 expect(root.getObjectByName('UpperTeeth')).toBeUndefined()
 const {face:bad}=fixture(1,1,1,0);bad.geometry.getAttribute('position').setX(454,2000)
 expect(oralFit(bad.geometry)).toBeNull()
})
it('uses an actual bounded hinge transform rather than translating separate teeth',()=>{
 const {face}=fixture(1,1,1,0),fit=oralFit(face.geometry)!
 const anatomy=makeOralAnatomy(fit)
 const p=anatomy.lower.geometry.getAttribute('position')
 const d=jawMeshTarget(anatomy.lower,fit,.18,1,'jawOpen')
 for(let i=0;i<p.count;i+=19){
  const expected=jawRigid(fit,p.getY(i),p.getZ(i),.18)
  expect(d.getY(i)).toBeCloseTo(expected[0],5);expect(d.getZ(i)).toBeCloseTo(expected[1],5)
 }
})
