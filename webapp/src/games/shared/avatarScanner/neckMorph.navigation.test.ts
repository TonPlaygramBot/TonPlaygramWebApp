// @vitest-environment node
import * as T from 'three'
import {expect,it} from 'vitest'
import {scalpGrid,type Surface} from './portrait'
import {previewNeck} from './gameAdapter'
import {facialTargetMeshes} from './oralAnatomy'
import topology from './topology'
it('preserves the imported named scalp delta through neck remeshing, shares the collar rim, and restores source',()=>{
 const points=topology.base.map(([x,y,z])=>new T.Vector3(10*x,10*(y-2.66),10*(z+2.43)))
 const grid=scalpGrid({points} as Surface,'photo'),g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(grid.pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(grid.uv,2));g.setIndex(grid.id);g.computeVertexNormals()
 const p=g.getAttribute('position'),delta=new Float32Array(p.count*3)
 // Smooth, spatially varied estimated imported jaw morph. GLTFLoader
 // restores its dictionary without naming the underlying attribute.
 for(let i=0;i<p.count;i++){delta[3*i+1]=-4*Math.max(0,Math.min(1,(-p.getY(i)-25)/90));delta[3*i+2]=-.6*Math.max(0,p.getZ(i)/90)}
 g.morphAttributes.position=[new T.Float32BufferAttribute(delta,3)];g.morphTargetsRelative=true
 const scalp=new T.Mesh(g);scalp.name='Scalp';scalp.morphTargetDictionary={jawOpen:0};scalp.morphTargetInfluences=[.3]
 const face=new T.Mesh(new T.BufferGeometry().setFromPoints(points).setIndex(topology.faces));face.name='Portrait'
 const ear=new T.Mesh(new T.BoxGeometry(16,48,24));ear.name='Ear_L';ear.geometry.setAttribute('color',new T.Float32BufferAttribute([.45,.32,.21],3))
 const head=new T.Group(),mm=new T.Group();mm.name='HeadGeometry';mm.scale.setScalar(.001);mm.add(face,scalp,ear);head.add(mm)
 const before=g.getAttribute('position').array.slice(),originalDelta=g.morphAttributes.position[0].array.slice()
 const release=previewNeck(head)!
 const neck=head.getObjectByName('NeckJoin') as T.Mesh
 expect(scalp.geometry).not.toBe(g);expect(scalp.morphTargetDictionary).toEqual({jawOpen:0})
 expect(scalp.morphTargetInfluences).toEqual([.3]);expect(neck.morphTargetDictionary).toEqual({jawOpen:0})
 expect(scalp.geometry.morphAttributes.position[0].count).toBe(scalp.geometry.getAttribute('position').count)
 const sd=scalp.geometry.morphAttributes.position[0],nd=neck.geometry.morphAttributes.position[0]
 const start=sd.count-48,top=nd.count-48
 for(let i=0;i<48;i++){
  expect(nd.getX(top+i)*1000).toBeCloseTo(sd.getX(start+i),5)
  expect(nd.getY(top+i)*1000).toBeCloseTo(sd.getY(start+i),5)
  expect(nd.getZ(top+i)*1000).toBeCloseTo(sd.getZ(start+i),5)
  expect(nd.getY(i)).toBeCloseTo(0,8)
 }
 expect(facialTargetMeshes(head,'jawOpen').map(m=>m.name)).toEqual(['Scalp','NeckJoin'])
 release()
 expect(scalp.geometry).toBe(g);expect(scalp.morphTargetDictionary).toEqual({jawOpen:0});expect(scalp.morphTargetInfluences).toEqual([.3])
 expect(g.getAttribute('position').array).toEqual(before);expect(g.morphAttributes.position[0].array).toEqual(originalDelta)
})
