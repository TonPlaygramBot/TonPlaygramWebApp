// @vitest-environment node
import * as T from 'three';
import {expect, it, vi} from 'vitest';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {agricultureFront} from './AgricultureFront';
import {ReferenceFacades} from './ReferenceFacades';
import {facadeEdges} from './sourceCore.mjs';

const id = '460696070';
const building = WORLD.buildings.find(b=>b.id===id)!;
const edges = facadeEdges(building.p);

it('limits the authored frontage to the surveyed square and returns on the retained shell', () => {
  const add = vi.fn();
  const collect = (outline: typeof edges, h: number) => agricultureFront(outline,h,0xece1c5,0x354e58,add);
  expect(collect(edges,9.6)).toBeUndefined();
  expect(collect(facadeEdges(building.p.map(([x,z])=>[x+.5,z])),12)).toBeUndefined();
  expect(add).not.toHaveBeenCalled();
  expect(collect(edges,12)).toEqual(new Set([5,6,7,8,0,1].map(i=>edges[i])));
  for (const [,g] of add.mock.calls) {
    g.computeBoundingBox();
    expect(g.boundingBox.min.y).toBeGreaterThanOrEqual(0);
    expect(g.boundingBox.max.y).toBeLessThanOrEqual(12);
    expect(g.getAttribute('position').array.every(Number.isFinite)).toBe(true);
    g.dispose();
  }
});

it('centres the Career entry on node 11194680686 and keeps the rear and existing draw batches', () => {
  const before = JSON.stringify(building);
  const ids = new Set([id]);
  const options = {financeFinish:true,civicWeather:{value:new T.Vector2()}};
  const standard = new ReferenceFacades(WORLD,ids,options);
  const career = new ReferenceFacades(WORLD,ids,{...options,careerDetail:true});
  const meshes = (layer: ReferenceFacades) =>
    layer.group.children[0].children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
  const out = new T.Vector3(.547,0,-.837).normalize();
  function hit(layer: ReferenceFacades, x: number, y: number) {
    const eye = new T.Vector3(-27.08,y,81.93).addScaledVector(out,3)
      .addScaledVector(new T.Vector3(out.z,0,-out.x),x);
    return new T.Raycaster(eye,out.clone().negate(),0,4).intersectObjects(meshes(layer))[0];
  }
  try {
    expect(JSON.stringify(building)).toBe(before);
    const palette = (layer: ReferenceFacades) => meshes(layer).map(m=>m.material.color.getHex()).sort();
    expect(palette(career)).toEqual(palette(standard));
    const triangles = (layer: ReferenceFacades) =>
      meshes(layer).reduce((sum,m)=>sum+m.geometry.getAttribute('position').count/3,0);
    expect(triangles(career)).toBeLessThanOrEqual(triangles(standard));
    const plaster = (layer: ReferenceFacades) =>
      meshes(layer).find(m=>m.material.color.getHex()===0xdfc782)!;
    expect(plaster(standard).material.vertexColors).toBe(false);
    const tint = plaster(career).geometry.getAttribute('color');
    let panels = 0;
    for (let i=0; i<tint.count; i++) if (tint.getY(i)<.5) panels++;
    expect(panels).toBe(8*6);
    const door = hit(career,.52,1.41).object as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    expect(door.material.name).toBe('Tirana:civic:recessed-glass');
    expect(hit(career,.52,.85).object).toBe(door);
    for (let i=0; i<3; i++) expect(3-hit(career,.34,.335-i*.134).distance).toBeCloseTo(.461+i*.268,2);
    // Seven roundels above the central row, including the split bay.
    for (let i=-3; i<=3; i++) {
      const x = i*(i<0?edges[7]:edges[8]).length/3.566;
      const roundel = hit(career,x,7.22).object as typeof door;
      expect(roundel.material.color.getHex()).toBe(0x355545);
    }
    const back = edges[4], n = new T.Vector3(back.nx,0,back.nz);
    const ray = new T.Raycaster(new T.Vector3(back.x,6,back.z).addScaledVector(n,2),n.negate());
    const rear = (layer: ReferenceFacades) => ray.intersectObjects(meshes(layer))[0].distance;
    expect(rear(career)).toBeCloseTo(rear(standard),5);
  } finally {
    career.dispose();
    standard.dispose();
  }
},30000);
