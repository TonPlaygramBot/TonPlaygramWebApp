// @vitest-environment node
import {test,expect} from 'vitest';
import * as T from 'three';
import {WORLD} from './shared/centralWorld.mjs';
import {bllokuCubeCladding} from './bllokuCubeCladding';

const mapped=WORLD.buildings.find(b=>b.id==='1107576203')!;

test('only the archived Rainbow Center gets one unchanged-footprint upper shell overlay',()=>{
  const points=JSON.stringify(mapped.p),h=mapped.h;
  const mesh=bllokuCubeCladding(mapped)!;
  expect(mesh).toBeInstanceOf(T.Mesh);
  expect(JSON.stringify(mapped.p)).toBe(points);
  expect(mapped.h).toBe(h);
  expect(mesh.material.map).toBeNull();
  expect(mesh.castShadow).toBe(false);
  expect(mesh.receiveShadow).toBe(true);
  const {position,normal,cubePanel}=mesh.geometry.attributes;
  expect(mesh.geometry.index?.count).toBeLessThanOrEqual(30);
  expect([...position.array,...normal.array,...cubePanel.array].every(Number.isFinite)).toBe(true);
  for(let i=0;i<position.count;i++){
    expect(position.getY(i)).toBeGreaterThan(5.2);
    expect(position.getY(i)).toBeLessThan(h);
  }
  const index=mesh.geometry.index!.array;
  const xyz=(i:number)=>new T.Vector3().fromBufferAttribute(position,i);
  for(let i=0;i<index.length;i+=3){
    const p=xyz(index[i]),q=xyz(index[i+1]),r=xyz(index[i+2]);
    expect(q.sub(p).cross(r.sub(p)).dot(new T.Vector3().fromBufferAttribute(normal,index[i]))).toBeGreaterThan(0);
  }
  mesh.geometry.dispose();mesh.material.dispose();
});
test('other buildings and stale/moved maps fall back to the original shell',()=>{
 expect(bllokuCubeCladding({...mapped,id:'1174006983'})).toBeUndefined();
 expect(bllokuCubeCladding({...mapped,p:mapped.p.map(([x,z])=>[x+1,z])})).toBeUndefined();
 expect(bllokuCubeCladding({...mapped,h:34})).toBeUndefined();
});
