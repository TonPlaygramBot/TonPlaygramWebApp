// @vitest-environment node
import { expect,it } from 'vitest'
import { Bone,BoxGeometry,Float32BufferAttribute,Group,MeshStandardMaterial,Skeleton,SkinnedMesh,Uint16BufferAttribute,Vector3 } from 'three'
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js'
import {fitOwnedAvatarTorso} from './ownedTorsoFit'
import type {TorsoReference} from './bodyReferenceFit'
import {makeTorsoFitProfile,restoreTorsoFitReference} from './torsoFitProfile'
import {effectiveTorsoStations} from './effectiveTorsoStations'
const reference:TorsoReference={source:'generated-front-back',spans:[.285,.275,.26]}
function fixture(){
 const root=new Group(),g=new BoxGeometry(.39,1.78,.30,20,70,20)
 g.translate(0,.89,0)
 const n=g.attributes.position.count,si=new Uint16Array(n*4),sw=new Float32Array(n*4)
 for(let i=0;i<n;i++)sw[i*4]=1
 g.setAttribute('skinIndex',new Uint16BufferAttribute(si,4));g.setAttribute('skinWeight',new Float32BufferAttribute(sw,4))
 const mat=new MeshStandardMaterial();mat.name='model'
 const m=new SkinnedMesh(g,mat),joints=['Hips','Spine','Spine1','Spine2'].map(name=>{const b=new Bone();b.name='mixamorig:'+name;return b})
 for(let i=1;i<joints.length;i++)joints[i-1].add(joints[i])
 m.add(joints[0]);root.add(m);root.updateMatrixWorld(true);m.bind(new Skeleton(joints));return {root,mesh:m}
}
function mesh(root:Group){return root.children[0] as SkinnedMesh}
it('fits a private geometry identically after actor movement/pose and releases without modifying shared source',()=>{
 const {root,mesh:original}=fixture(),a=clone(root),b=clone(root),am=mesh(a),bm=mesh(b)
 const source=original.geometry,positions=Array.from(source.attributes.position.array)
 b.position.set(4,1,-3);b.rotation.y=1.6;bm.skeleton.bones[1].rotation.x=.16
 const pos=b.position.clone(),q=b.quaternion.clone(),jointQ=bm.skeleton.bones[1].quaternion.clone()
 const r1=fitOwnedAvatarTorso(a,reference),r2=fitOwnedAvatarTorso(b,reference)
 expect(r1.applied).toBe(true);expect(r2.applied).toBe(true)
 expect(am.geometry).not.toBe(source);expect(bm.geometry).not.toBe(am.geometry)
 expect(Array.from(am.geometry.attributes.position.array)).toEqual(Array.from(bm.geometry.attributes.position.array))
 expect(Array.from(source.attributes.position.array)).toEqual(positions)
 expect(b.position).toEqual(pos);expect(b.quaternion.toArray()).toEqual(q.toArray());expect(bm.skeleton.bones[1].quaternion.toArray()).toEqual(jointQ.toArray())
 const n=am.geometry.attributes.normal
 for(let i=0;i<n.count;i++)expect(new Vector3().fromBufferAttribute(n,i).length()).toBeGreaterThan(.9)
 r1.release();r2.release();r2.release()
 expect(am.geometry).toBe(source);expect(bm.geometry).toBe(source)
 expect(original.geometry).toBe(source)
})
it('leaves original geometry intact when fit is absent or impossible',()=>{
 const {root,mesh:original}=fixture(),source=original.geometry
 expect(fitOwnedAvatarTorso(root,null).applied).toBe(false)
 expect(fitOwnedAvatarTorso(root,{source:'generated-front-back',spans:[.4,.4,.4]}).applied).toBe(false)
 expect(original.geometry).toBe(source)
})

it('preserves exactly five pose-filtered stations through reload and the six station threshold',()=>{
 const dense={views:{front:[],back:[],left:[],right:[]},paired:[.32,.34,.36,.38,.40,.42,.50].map(at=>({at,width:.25,depth:.20})),contourPoints:500,pairedWidths:7,pairedDepths:7}
 const posed:TorsoReference={...reference,dense,pose:{views:{},joints:[],observations:16,lengths:{},torsoRange:[.335,.45]}}
 const saved=makeTorsoFitProfile(posed,'turi')!
 expect(saved.stations.map(s=>s[0])).toEqual([.34,.36,.38,.4,.42])
 expect(saved).not.toHaveProperty('pose')
 const restored=restoreTorsoFitReference(JSON.parse(JSON.stringify(saved)),'turi')!
 expect(effectiveTorsoStations(restored)).toEqual(effectiveTorsoStations(posed))
 expect(makeTorsoFitProfile(restored,'turi')).toEqual(saved)
 expect(restoreTorsoFitReference(saved,'classic')).toBeNull()
 const {root,mesh:original}=fixture(),a=clone(root),b=clone(root),c=clone(root),source=original.geometry
 const sourcePositions=Array.from(source.attributes.position.array)
 const reports=[fitOwnedAvatarTorso(a,posed),fitOwnedAvatarTorso(b,restored),fitOwnedAvatarTorso(c,{...reference,dense})]
 for(const report of reports)expect(report.applied).toBe(true)
 expect(reports[0].denseApplied?.width).toBe(0);expect(reports[0].denseApplied?.depth).toBe(0)
 expect(reports[1].denseApplied).toEqual(reports[0].denseApplied)
 expect(reports[2].denseApplied?.width).toBe(7);expect(reports[2].denseApplied?.depth).toBe(7)
 const pa=Array.from(mesh(a).geometry.attributes.position.array),pb=Array.from(mesh(b).geometry.attributes.position.array)
 expect(pa).toEqual(pb)
 expect(pa).not.toEqual(Array.from(mesh(c).geometry.attributes.position.array))
 for(const actor of [a,b,c]){
  const n=mesh(actor).geometry.attributes.normal
  for(let i=0;i<n.count;i++)expect(new Vector3().fromBufferAttribute(n,i).length()).toBeGreaterThan(.9)
 }
 expect(Array.from(source.attributes.position.array)).toEqual(sourcePositions)
 reports.forEach(r=>r.release())
 expect([a,b,c].every(actor=>mesh(actor).geometry===source)).toBe(true)
})
