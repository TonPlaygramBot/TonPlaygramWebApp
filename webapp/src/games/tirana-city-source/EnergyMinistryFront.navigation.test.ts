// @vitest-environment node
import * as T from 'three';
import { expect, it, vi } from 'vitest';
import { WORLD } from '../tiranastreets/shared/world.mjs';
import { ReferenceFacades } from './ReferenceFacades';
import { energyMinistryFront } from './EnergyMinistryFront';
import { facadeEdges } from './sourceCore.mjs';

const id = '462244352';
const ministry = WORLD.buildings.find(b => b.id === id)!;
const ids = new Set([id]);

it('owns just the reviewed square and wing faces, declining a new footprint or height', () => {
  const edges = facadeEdges(ministry.p);
  const add = vi.fn();
  const build = (outline: typeof edges, height: number) =>
    energyMinistryFront(outline, height, 0xece0bd, 0x354e58, add);
  expect(build(edges, 9.6)).toBeUndefined();
  const shifted = facadeEdges(ministry.p.map(([x, z]) => [x + 1, z]));
  expect(build(shifted, 12)).toBeUndefined();
  expect(add).not.toHaveBeenCalled();
  expect(build(edges, 12)).toEqual(new Set(edges.slice(11, 17)));
  for (const [, geometry] of add.mock.calls) geometry.dispose();
});

it('centres the Career portal on node 11194743987, retaining the standard materials and rear face', () => {
  const before = JSON.stringify(ministry);
  const options = { civicWeather: { value: new T.Vector2() }, financeFinish: true };
  const standard = new ReferenceFacades(WORLD, ids, options);
  const career = new ReferenceFacades(WORLD, ids, { ...options, careerDetail: true });
  const meshes = (layer: ReferenceFacades) =>
    layer.group.children[0].children as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[];
  const edges = facadeEdges(ministry.p);
  const eye = new T.Vector3(34.84, 0, 68.65);
  const out = new T.Vector3(-.838, 0, -.545).normalize();
  function hit(layer: ReferenceFacades, y: number, side = 0) {
    const origin = eye.clone().addScaledVector(out, 3)
      .addScaledVector(new T.Vector3(out.z, 0, -out.x), side).setY(y);
    return new T.Raycaster(origin, out.clone().negate(), 0, 4).intersectObject(layer.group, true)[0];
  }
  try {
    expect(JSON.stringify(ministry)).toBe(before);
    expect(meshes(career)).toHaveLength(meshes(standard).length);
    expect(meshes(career)).toHaveLength(5);
    const points = meshes(career).map(m => m.geometry.getAttribute('position'));
    expect(points.reduce((n, p) => n + p.count / 3, 0)).toBeLessThan(4200);
    for (const p of points) expect(p.array.every(Number.isFinite)).toBe(true);
    const tinted = meshes(career).filter(m => m.material.vertexColors);
    expect(tinted).toHaveLength(1);
    const tint = tinted[0].geometry.getAttribute('color');
    let insets = 0, panels = 0;
    for (let i = 0; i < tint.count; i++) {
      if (Math.round(tint.getX(i)*255) === 180) insets++;
      if (Math.round(tint.getX(i)*255) === 6) panels++;
    }
    expect(insets).toBe(8 * 6);
    expect(panels).toBe((20 + 1) * 6); // panel centres and door backing
    expect(meshes(standard).some(m => m.material.vertexColors)).toBe(false);
    const glazing = meshes(career).find(m => m.material.name === 'Tirana:civic:recessed-glass');
    expect(glazing).toBeDefined();
    // The original showed glazing over the whole door. Only the transom
    // above the panelled leaves should reflect the sky here.
    for (const side of [-1,1]) {
      expect(hit(career,1.316,side*.25).object).toBe(tinted[0]);
      expect(3 - hit(career,1.316,side*.25).distance).toBeCloseTo(.181,2);
      expect(hit(career,3.09,side*.43).object).toBe(glazing);
      expect(hit(career,3.09,side*.182).object).not.toBe(glazing);
      for(const y of [1.141,2.221,3.301]){
        const roundel=hit(career,y,side*1.501);
        expect(roundel.object).toBe(tinted[0]);
        expect(3 - roundel.distance).toBeGreaterThan(.46);
      }
    }
    for (const [y,projection] of [[3.81,.592],[3.95,.812],[4.076,.963]]) {
      expect(3 - hit(career,y).distance).toBeCloseTo(projection,2);
    }
    for (let i = 0; i < 4; i++) {
      expect(3 - hit(career, .078 + i * .155).distance).toBeCloseTo(1.28 - .26 * i, 2);
    }
    const rear = edges[0];
    const ray = new T.Raycaster(new T.Vector3(rear.x+rear.nx*2, 6, rear.z+rear.nz*2),
      new T.Vector3(-rear.nx, 0, -rear.nz), 0, 4);
    const depth = (layer: ReferenceFacades) => ray.intersectObject(layer.group, true)[0].distance;
    expect(depth(career)).toBeCloseTo(depth(standard), 5);
  } finally {
    career.dispose();
    standard.dispose();
  }
}, 30000);
