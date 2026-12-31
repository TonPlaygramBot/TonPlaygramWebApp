// @vitest-environment node
import {expect, it, vi} from 'vitest';
import * as THREE from 'three';
import {replaceLegacyCityLandmarks} from './legacyReplacement';
import {resolveNativeLandmarks} from './nativeLocations.mjs';
import {WORLD} from '../tiranastreets-november/shared/centralWorld.mjs';

const sites = resolveNativeLandmarks(WORLD).landmarks.filter(l => l.id === 'museum' || l.id === 'eyes')
  .map((site, i) => {
    const x = 100 + i * 20;
    return {...site, footprint: [[x, 50], [x + 10, 50], [x + 10, 60], [x, 60]]};
  });

function batch(positions: number[], indexed: boolean) {
  const scene = new THREE.Scene();
  const group = new THREE.Group();
  group.userData.center = true;
  group.position.set(100, 0, 50);
  // Convert local coordinates to world coordinates only through matrixWorld.
  group.scale.set(1, 2, -1);
  scene.add(group);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (indexed) {
    const index = Array.from({length: positions.length / 3}, (_, i) => i % 3 === 0 ? i + 1 : i % 3 === 1 ? i - 1 : i);
    geometry.setIndex(index);
  }
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({vertexColors: true}));
  group.add(mesh);
  return {scene, mesh, geometry};
}

it.each(['tiranastreets', 'kartroyale'] as const)('keeps the same-index runs around both replacements in %s', game => {
  expect(sites).toHaveLength(2);
  for (const indexed of [false, true]) {
    const {scene, mesh, geometry} = batch([
      -20, 0, -4, -18, 0, -4, -19, 1, -3, // far
      -.349, 4, -2, -.349, 0, -1, 1, 2, -2, // just inside tolerance
      -.351, 0, -2, -.351, 0, -1, 1, 2, -2, // outside tolerance
      2, 0, -4, 3, 0, -4, 22, 1, -5, // spans the two buildings
      23, 0, -3, 21, 1, -3, 22, 0, -4, // second building
      20, 0, -1, 21, 1, -2, 21, 0, -4, // adjacent removal
      30.3, 0, -10.3, 28, 1, -9, 29, 0, -9 // near a corner, outside Euclidean tolerance
    ], indexed);
    const expected = [0, 2, 3, 6].flatMap(n => [3*n, 3*n+1, 3*n+2]).map(i => geometry.index?.getX(i) ?? i);
    const disposed = vi.fn();
    geometry.addEventListener('dispose', disposed);
    expect(replaceLegacyCityLandmarks(scene, sites, game).removedTriangles).toBe(3);
    expect(Array.from(mesh.geometry.index!.array)).toEqual(expected);
    expect(mesh.geometry.drawRange.count).toBe(expected.length);
    expect(disposed).toHaveBeenCalledTimes(1);
    const edited = mesh.geometry;
    expect(replaceLegacyCityLandmarks(scene, sites, game).removedTriangles).toBe(0);
    expect(mesh.geometry).toBe(edited);
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});

it('reads only the first vertex of distant triangles and keeps the original buffer', () => {
  const {scene, mesh, geometry} = batch([40, 0, 5, 43, 0, 5, 40, 5, 6], true);
  const reads = vi.spyOn(geometry.getAttribute('position'), 'getX');
  expect(replaceLegacyCityLandmarks(scene, sites, 'tiranastreets').removedTriangles).toBe(0);
  expect(mesh.geometry).toBe(geometry);
  expect(reads).toHaveBeenCalledTimes(1);
  geometry.dispose();
  mesh.material.dispose();
});
