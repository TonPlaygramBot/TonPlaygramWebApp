// @vitest-environment node
import * as T from 'three';
import {expect, it, vi} from 'vitest';
import {WORLD} from '../tiranastreets-november/shared/world.mjs';
import {educationMinistryFront} from './EducationMinistryFront';
import {facadeEdges} from './sourceCore.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {CLASSICAL_WINDOW_PANE} from './CivicBuildingDetails';

const id='356918582';
const ministry=WORLD.buildings.find(b=>b.id===id)!;
const edges=facadeEdges(ministry.p);

it('owns the reviewed chamfer and both street sides only, with local UVs on all panes',()=>{
  const add=vi.fn();
  const build=(outline:typeof edges,h=12)=>
    educationMinistryFront(outline,h,0xe0c359,0xb5b5a9,CLASSICAL_WINDOW_PANE,add);
  expect(build(edges,15)).toBeUndefined();
  expect(build(edges.slice(0,-1))).toBeUndefined();
  expect(build(facadeEdges(ministry.p.map(([x,z])=>[x+.1,z])))).toBeUndefined();
  expect(add).not.toHaveBeenCalled();
  expect(build(edges)).toEqual(new Set([edges[0],edges[9],edges[10]]));
  const batches=new Map<number,T.BufferGeometry>(add.mock.calls as [number,T.BufferGeometry][]);
  const uv=batches.get(CLASSICAL_WINDOW_PANE)!.getAttribute('uv').array;
  expect(uv.length).toBe((16*3+8)*12);
  const corners=[0,0,1,0,1,1,1,1,0,1,0,0];
  expect(uv.every((u,i)=>u===corners[i%12])).toBe(true);
  for(const geometry of batches.values()){
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.min.y).toBeGreaterThanOrEqual(0);
    expect(geometry.boundingBox!.max.y).toBeLessThanOrEqual(12);
    expect(geometry.getAttribute('normal').array.every(Number.isFinite)).toBe(true);
    geometry.dispose();
  }
});

it('projects two balconies at the corner in Career and clears the rustication across the glass',()=>{
  const outline=JSON.stringify(ministry);
  const ids=new Set([id]),weather={civicWeather:{value:new T.Vector2()},financeFinish:true};
  const old=new ReferenceFacades(WORLD,ids,weather);
  const live=new ReferenceFacades(WORLD,ids,{...weather,careerDetail:true});
  const meshes=(layer:ReferenceFacades)=>layer.group.children[0].children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
  const corner=edges[10];
  const hit=(layer:ReferenceFacades,offset:number,y:number,edge=corner)=>{
    const outward=new T.Vector3(edge.nx,0,edge.nz);
    const eye=new T.Vector3(edge.x+edge.nz*offset,y,edge.z-edge.nx*offset).addScaledVector(outward,3);
    const r=new T.Raycaster(eye,outward.clone().negate(),0,4);
    return r.intersectObjects(meshes(layer))[0];
  };
  try{
    expect(meshes(live).map(m=>m.material.name).sort()).toEqual(meshes(old).map(m=>m.material.name).sort());
    for(const y of [4.054,8.024]){
      expect(3-hit(live,0,y).distance).toBeCloseTo(1.16,3);
      expect(3-hit(old,0,y).distance).toBeLessThan(.65);
    }
    // The old longest-wall heuristic added a second pair on a wing.
    for(const edge of [edges[0],edges[9]]){
      expect(3-hit(live,0,4.6,edge).distance).toBeLessThan(.65);
    }
    for(const y of [1.17,1.56,1.95,2.34]){
      const pane=hit(live,.344,y).object as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
      expect(pane.material.name).toBe('Tirana:civic:recessed-glass');
    }
    expect(JSON.stringify(ministry)).toBe(outline);
  }finally{
    old.dispose();
    live.dispose();
  }
},30000);
