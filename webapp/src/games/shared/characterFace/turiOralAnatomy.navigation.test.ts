// @vitest-environment node
import {it,expect} from 'vitest'
import {BufferGeometry,Bone,SkinnedMesh,MeshStandardMaterial,Skeleton,Float32BufferAttribute,Uint16BufferAttribute,Vector3,Mesh,MeshBasicMaterial,DoubleSide,Raycaster} from 'three'
import {validTuriOralFit,createTuriOralGeometry,TURI_ORAL_PARTS,attachTuriOralAnatomy,updateTuriOralVisibility,disposeTuriOralAnatomy} from './turiOralAnatomy'
import {makeTuriOralFit} from './turiOralSlit'
const fitFixture=(angle?:number)=>{const fit=makeTuriOralFit();if(angle!==undefined)fit.poses={jawOpen:{...fit.poses.jawOpen,jawAngle:angle}};return fit}
it('builds independent detailed geometry within the measured Turi mouth bounds and keeps upper row static',()=>{
 const fit=fitFixture()
 expect(validTuriOralFit(fit)).toBe(true)
 const items=TURI_ORAL_PARTS.map(name=>({name,g:createTuriOralGeometry(fit,name)}))
 for(const {name,g} of items){
  expect(g.index!.count).toBeGreaterThan(100)
  expect(g.getAttribute('position').array.every(Number.isFinite)).toBe(true)
  const names=(g.morphAttributes.position??[]).map(a=>a.name)
  if(name==='TuriUpperTeeth')expect(names).toEqual([])
  else expect(names).toEqual(['jawOpen'])
 }
 const upper=items[1].g.getAttribute('position'),lower=items[2].g.getAttribute('position'),dt=items[2].g.morphAttributes.position![0]
 let minUpper=Infinity,maxLower=-Infinity,maxOpened=-Infinity
 for(let i=0;i<upper.count;i++)minUpper=Math.min(minUpper,upper.getY(i))
 for(let i=0;i<lower.count;i++){maxLower=Math.max(maxLower,lower.getY(i));maxOpened=Math.max(maxOpened,lower.getY(i)+dt.getY(i))}
 expect(minUpper).toBeGreaterThan(1.53) // closed incisors overlap vertically but are separated in depth
 expect(maxLower-maxOpened).toBeGreaterThan(.005)
 // Pairwise distances along the lower incisors are preserved by hinge rotation.
 const a=new Vector3().fromBufferAttribute(lower,3),b=new Vector3().fromBufferAttribute(lower,73)
 const aa=a.clone().add(new Vector3().fromBufferAttribute(dt,3)),bb=b.clone().add(new Vector3().fromBufferAttribute(dt,73))
 expect(aa.distanceTo(bb)).toBeCloseTo(a.distanceTo(b),6)
})
it('refuses nonsensical measurements and does not manufacture unsupported target names',()=>{
 const fit=fitFixture(.99)
 expect(validTuriOralFit(fit)).toBe(false)
 expect(()=>createTuriOralGeometry(fit,'TuriUpperTeeth')).toThrow()
})
it('shares the canonical head skeleton and preserves source geometry, clears only owned surfaces',()=>{
 const g=new BufferGeometry().setAttribute('position',new Float32BufferAttribute([0,1.538,.095],3))
 g.setAttribute('skinIndex',new Uint16BufferAttribute([0,0,0,0],4)).setAttribute('skinWeight',new Float32BufferAttribute([1,0,0,0],4))
 const dt=new Float32BufferAttribute([0,-.01,-.003],3);dt.name='jawOpen';g.morphAttributes.position=[dt];g.morphTargetsRelative=true
 const mat=new MeshStandardMaterial();mat.name='Turi multi-view head';const head=new SkinnedMesh(g,mat),bone=new Bone();bone.name='mixamorigHead';head.add(bone);head.bind(new Skeleton([bone]));head.updateMorphTargets()
 const report=attachTuriOralAnatomy(head,fitFixture())
 expect(report?.length).toBe(4);expect(report?.every(m=>m.skeleton===head.skeleton)).toBe(true);expect(head.geometry).toBe(g)
 expect(report?.every(m=>m.geometry.getAttribute('skinWeight').getX(0)===1)).toBe(true)
 expect(attachTuriOralAnatomy(head,fitFixture())).toBeNull()
 expect(report?.every(m=>!m.visible)).toBe(true)
 head.morphTargetInfluences![0]=1;updateTuriOralVisibility(head);expect(report?.every(m=>m.visible)).toBe(true)
 head.morphTargetInfluences![0]=0;updateTuriOralVisibility(head);expect(report?.every(m=>!m.visible)).toBe(true)
 disposeTuriOralAnatomy(head);expect(head.children).toEqual([bone]);expect(head.geometry).toBe(g)
})

it('finds no sampled opposing tooth or tongue vertex penetration through five committed jaw weights',()=>{
 const fit=fitFixture(),ray=new Raycaster(),dir=new Vector3(.713,.537,.449).normalize()
 function mesh(name:typeof TURI_ORAL_PARTS[number],weight:number){
  const orig=createTuriOralGeometry(fit,name),p=orig.getAttribute('position'),a=Float32Array.from(p.array),delta=orig.morphAttributes.position?.[0]
  if(delta)for(let i=0;i<a.length;i++)a[i]+=delta.array[i]*weight
  const g=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(a,3));g.setIndex(orig.index);g.computeBoundingBox()
  const m=new Mesh(g,new MeshBasicMaterial({side:DoubleSide}));m.updateMatrixWorld();return m
 }
 function interiorVertices(a:Mesh,b:Mesh){
  const p=a.geometry.getAttribute('position'),bounds=b.geometry.boundingBox!;let inside=0
  for(let i=0;i<p.count;i++){
   const v=new Vector3().fromBufferAttribute(p,i);if(!bounds.containsPoint(v))continue
   ray.set(v,dir)
   const ts=ray.intersectObject(b).map(h=>h.distance).filter(d=>d>1e-5).sort((a,b)=>a-b)
   if(ts.filter((d,j)=>!j||d-ts[j-1]>1e-5).length%2)inside++
  }
  return inside
 }
 for(const weight of [0,.25,.5,.75,1]){
  const upper=mesh('TuriUpperTeeth',weight),lower=mesh('TuriLowerTeeth',weight),tongue=mesh('TuriTongue',weight)
  for(const [a,b] of [[upper,lower],[lower,upper],[tongue,upper],[tongue,lower],[lower,tongue],[upper,tongue]])expect(interiorVertices(a,b)).toBe(0)
  for(const m of [upper,lower,tongue]){m.geometry.dispose();(m.material as MeshBasicMaterial).dispose()}
 }
})
