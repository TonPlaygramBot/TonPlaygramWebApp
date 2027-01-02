// @vitest-environment node
import * as T from 'three';
import {expect, it, vi} from 'vitest';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {artsFront} from './ArtsFront';
import {facadeEdges} from './sourceCore.mjs';

const id = '410277122';
const building = WORLD.buildings.find(b=>b.id===id)!;

it('takes both square-facing segments once and falls back on a changed footprint or height', () => {
  const edges = facadeEdges(building.p);
  const add = vi.fn();
  const collect = (outline: typeof edges, height: number) =>
    outline.filter(e=>artsFront(e,outline,height,0xebe7dc,add));
  expect(collect(edges,12)).toEqual([]);
  expect(collect(facadeEdges(building.p.map(([x,z])=>[x,z+.5])),9.6)).toEqual([]);
  expect(add).not.toHaveBeenCalled();
  expect(collect(edges,9.6)).toEqual(edges.slice(16,18));
  expect(add).toHaveBeenCalledTimes(3);
  for (const [,g] of add.mock.calls) {
    g.computeBoundingBox();
    expect(g.boundingBox.min.y).toBeGreaterThanOrEqual(0);
    expect(g.boundingBox.max.y).toBeLessThanOrEqual(9.6);
    expect(g.getAttribute('position').array.every(Number.isFinite)).toBe(true);
    g.dispose();
  }
});

it('centres five grilles between six piers over four treads at node 11177778663 only in Career', () => {
  const before = JSON.stringify(building);
  const ids = new Set([id]);
  const standard = new ReferenceFacades(WORLD,ids);
  const career = new ReferenceFacades(WORLD,ids,{careerDetail:true});
  const meshes = (layer: ReferenceFacades) =>
    layer.group.children[0].children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
  const outward = new T.Vector3(.979,0,-.204).normalize();
  function depth(layer: ReferenceFacades, x: number, y: number) {
    const eye = new T.Vector3(129.97,y,1081.27).addScaledVector(outward,4)
      .addScaledVector(new T.Vector3(outward.z,0,-outward.x),x);
    const ray = new T.Raycaster(eye,outward.clone().negate(),0,5);
    return 4-ray.intersectObjects(meshes(layer))[0].distance;
  }
  try {
    expect(JSON.stringify(building)).toEqual(before);
    const palette = (layer: ReferenceFacades) => meshes(layer).map(m=>m.material.color.getHex()).sort();
    expect(palette(career)).toEqual(palette(standard));
    const triangles = (layer: ReferenceFacades) =>
      meshes(layer).reduce((sum,m)=>sum+m.geometry.getAttribute('position').count/3,0);
    expect(triangles(career)).toBeLessThanOrEqual(triangles(standard));
    const stone = (layer: ReferenceFacades) =>
      meshes(layer).find(m=>m.material.color.getHex()===0xdcd8cd)!.material;
    expect(stone(standard).bumpMap).toBeNull();
    expect(stone(career).name).toBe('Tirana:finance:limestone');
    expect(stone(career).bumpMap?.name).toBe('Tirana:painted-render-response');
    for (let i=0; i<6; i++) expect(depth(career,(i-2.5)*2.944,2)).toBeCloseTo(.835,2);
    for (let i=-2; i<=2; i++) {
      expect(depth(career,i*2.944,2)).toBeCloseTo(.134,2);
      expect(depth(career,i*2.944,6)).toBeCloseTo(0,2);
    }
    for (let i=0; i<4; i++) expect(depth(career,.25,.455-i*.13)).toBeCloseTo(1.001+i*.318,2);
    expect(depth(standard,.25,.065)).toBeLessThan(.5);
  } finally {
    career.dispose();
    standard.dispose();
  }
},30000);
