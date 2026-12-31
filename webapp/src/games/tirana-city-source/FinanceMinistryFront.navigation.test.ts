// @vitest-environment node
import * as T from 'three';
import {expect, it, vi} from 'vitest';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {financeMinistryFront} from './FinanceMinistryFront';
import {facadeEdges} from './sourceCore.mjs';

const id = '460695437', annex = '460695962';
const building = WORLD.buildings.find(b => b.id === id)!;

it('skips unreviewed wing, datum or outline and only replaces the boulevard bays', () => {
  const add = vi.fn();
  const edges = facadeEdges(building.p);
  const front = (e: typeof edges, h=15) => financeMinistryFront(e,h,0xe1c586,0x354e58,add);
  expect(front(facadeEdges(WORLD.buildings.find(b => b.id === annex)!.p))).toBeUndefined();
  expect(front(edges,12)).toBeUndefined();
  expect(front(facadeEdges(building.p.map(([x,z])=>[x,z+.5])))).toBeUndefined();
  expect(add).not.toHaveBeenCalled();
  expect(front(edges)).toEqual(new Set(edges.slice(8,14)));
  for (const [,geometry] of add.mock.calls) geometry.dispose();
});

it('uses the finance entrance node for six steps, glass doors and paired columns in Career only', () => {
  const ids = new Set([id,annex]);
  const options = {civicWeather:{value:new T.Vector2()}, financeFinish:true};
  const original = new ReferenceFacades(WORLD,ids,options);
  const career = new ReferenceFacades(WORLD,ids,{...options,careerDetail:true});
  const meshes = (layer: ReferenceFacades, way=id) =>
    layer.group.children.find(g=>g.userData.osmWay===way)!.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
  const normal = new T.Vector3(.977,0,-.211).normalize();
  function hit(layer: ReferenceFacades, x: number, y: number) {
    const p = new T.Vector3(1.54,y,142.66).addScaledVector(normal,4)
      .addScaledVector(new T.Vector3(normal.z,0,-normal.x),x);
    return new T.Raycaster(p,normal.clone().negate(),0,5).intersectObjects(meshes(layer))[0];
  }
  try {
    const palette = (layer: ReferenceFacades) =>
      meshes(layer).map(m=>m.material.color.getHexString()).sort();
    expect(palette(career)).toEqual(palette(original));
    const triangles = (layer: ReferenceFacades) =>
      meshes(layer).reduce((n,m)=>n+m.geometry.getAttribute('position').count/3,0);
    expect(triangles(career)).toBeLessThan(triangles(original)+750);
    for (const [i,m] of meshes(career,annex).entries()) {
      const positions = (mesh: typeof m) => Buffer.from(mesh.geometry.getAttribute('position').array.buffer);
      expect(positions(m).equals(positions(meshes(original,annex)[i]))).toBe(true);
    }
    const door = hit(career,.58,2).object as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    expect(door.material.name).toBe('Tirana:civic:recessed-glass');
    const originalShutter = hit(original,.58,2).object as typeof door;
    expect(originalShutter.material.name).toBe('Tirana:finance:shutter');
    for (const side of [-1,1]) expect(4-hit(career,1.54*side,5).distance).toBeCloseTo(.865,2);
    for (let i=0; i<6; i++) expect(4-hit(career,0,.825-.15*i).distance).toBeCloseTo(1.028+.259*i,2);
  } finally {
    career.dispose();
    original.dispose();
  }
},30000);
