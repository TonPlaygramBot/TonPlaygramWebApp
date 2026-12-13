import { expect, it } from 'vitest';
import * as T from 'three';
import { SquareGardenLayer } from './SquareGardenLayer';
import { GARDENS } from './squareGarden.mjs';

it('batches garden furniture on approach, culls it at distance and releases shared resources once', () => {
  const layer = new SquareGardenLayer();
  layer.update({x: -1200, z: 0});
  expect(layer.group.children).toHaveLength(0);
  layer.update({x: -10, z: 0});
  const europa = layer.group.children[0];
  expect(europa.name).toContain('Europa');
  expect(europa.children).toHaveLength(3);
  layer.update({x: 180, z: -190}, true);
  expect(europa.visible).toBe(false);
  expect(layer.group.children[1].children).toHaveLength(4);
  const meshes = layer.group.children.flatMap(g => g.children) as T.InstancedMesh[];
  const seats = meshes.filter(m => m.name.endsWith('seats'));
  expect(seats.reduce((n,m) => n + m.count, 0)).toBe(GARDENS.flatMap(g => g.seats).length);
  const materials = new Set(meshes.map(m => m.material as T.MeshStandardMaterial));
  const vein = (seats[0].material as T.MeshStandardMaterial).map!;
  expect(materials.size).toBe(3);
  let geometries = 0, textures = 0, released = 0;
  for (const mesh of meshes) {
    expect(mesh.boundingSphere?.radius).toBeLessThan(140);
    mesh.geometry.addEventListener('dispose', () => geometries++);
  }
  vein.addEventListener('dispose', () => textures++);
  materials.forEach(m => m.addEventListener('dispose', () => released++));
  layer.retire();
  layer.update({x: -10, z: 0});
  expect(layer.group.visible).toBe(false);
  layer.dispose();
  layer.dispose();
  expect([geometries, textures, released]).toEqual([7, 1, 3]);
  expect(layer.group.children).toHaveLength(0);
});

it('excludes seats, planting and edging from a racing ribbon before upload', () => {
  const layer = new SquareGardenLayer(() => true);
  for (const {center: [x, z]} of GARDENS) layer.update({x, z});
  expect(layer.group.children.flatMap(g => g.children)).toHaveLength(0);
  layer.dispose();
});
