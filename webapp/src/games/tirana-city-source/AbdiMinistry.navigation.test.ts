// @vitest-environment node
import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {WORLD} from '../tiranastreets/shared/centralWorld.mjs';
import {abdiMinistry} from './AbdiMinistry';
import {facadeEdges} from './sourceCore.mjs';

const building=WORLD.buildings.find(b=>b.id==='459085867')!;
const edges=facadeEdges(building.p);

it('leaves a missing, adjacent, resized or realigned host untouched',()=>{
  expect(abdiMinistry(undefined)).toBeUndefined();
  expect(abdiMinistry({...building,id:'404972898'})).toBeUndefined();
  expect(abdiMinistry({...building,h:16})).toBeUndefined();
  const moved=building.p.map(([x,z],i)=>[x,z+(i===1?.4:0)]);
  expect(abdiMinistry({...building,p:moved})).toBeUndefined();
});

it('fits the Abdi street wall around node 11178555838 and behind the existing institution plaque',()=>{
  const snapshot=JSON.stringify(building);
  const group=abdiMinistry(building)!;
  const meshes=group.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
  function hit(x:number,y:number){
    const e=edges[x<0?1:0];
    const [px,pz]=building.p[1];
    const eye=new T.Vector3(px+2*e.nx+e.nz*x,y,pz+2*e.nz-e.nx*x);
    return new T.Raycaster(eye,new T.Vector3(-e.nx,0,-e.nz),0,2.1).intersectObject(group,true)[0];
  }
  const wall=meshes.find(m=>m.material.map)!;
  const tile=wall.material.map!;
  const dispose=vi.fn();
  tile.addEventListener('dispose',dispose);
  try{
    expect(JSON.stringify(building)).toBe(snapshot);
    expect(meshes).toHaveLength(2);
    expect(meshes.reduce((n,m)=>n+m.geometry.attributes.position.count/3,0)).toBeLessThan(2200);
    expect(tile.colorSpace).toBe(T.SRGBColorSpace);
    expect(tile.generateMipmaps).toBe(true);
    for(const m of meshes){
      for(const a of Object.values(m.geometry.attributes))expect(a.array.every(Number.isFinite)).toBe(true);
      m.geometry.computeBoundingBox();
      expect(m.geometry.boundingBox!.min.y).toBeGreaterThanOrEqual(0);
      expect(m.geometry.boundingBox!.max.y).toBeLessThan(12.801);
    }
    for(const s of [1,-1]){
      expect(2-hit(s*.161,1.12).distance).toBeCloseTo(.368,3);
      expect(hit(s*.35,1.12).object).toBe(wall);
      expect(hit(s*.35,5.12).object).not.toBe(wall);
      expect(2-hit(s*.18,.051).distance).toBeCloseTo(.437,3);
    }
    for(const dx of [-2,0,2])for(const y of [2.78,3.19,3.61]){
      const depth=2-hit(-edges[1].length/2+dx,y).distance;
      expect(depth).toBeGreaterThan(.178);
      expect(depth).toBeLessThan(.30);
    }
  }finally{
    for(const mesh of meshes){mesh.geometry.dispose();mesh.material.dispose();}
  }
  expect(dispose).toHaveBeenCalledTimes(1);
});
