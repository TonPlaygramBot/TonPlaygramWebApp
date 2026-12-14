import { expect, it, vi } from 'vitest';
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
  const gardens = layer.group.children.filter(g => g.name.startsWith('Tirana:garden:'));
  expect(gardens.map(g => g.children.length)).toEqual([3, 4]);
  const meshes = gardens.flatMap(g => g.children) as T.InstancedMesh[];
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

it('places both masts at mapped height and shares the folded flag artwork and geometry', () => {
  const texture = new T.Texture();
  const load = vi.spyOn(T.TextureLoader.prototype, 'load').mockImplementation((url, loaded) => {
    expect(url).toMatch(/^data:image\/svg\+xml/);
    loaded?.(texture);
    return texture;
  });
  const layer = new SquareGardenLayer();
  try {
    layer.update({x: -700, z: -100});
    expect(load).not.toHaveBeenCalled();
    layer.update({x: -30, z: -110});
    const flags = layer.group.getObjectByName('Tirana:Skenderbej-national-flags')!;
    expect(flags.children).toHaveLength(2);
    const [north, south] = flags.children as T.Mesh[];
    expect(north.position.toArray()).toEqual([5.13, 0, -177.14]);
    expect(south.position.toArray()).toEqual([-6.6, 0, -34.26]);
    const northBox = new T.Box3().setFromObject(north);
    expect(northBox.min.y).toBeCloseTo(0);
    expect(northBox.max.y).toBeCloseTo(30);
    expect(new T.Box3().setFromObject(south).max.y).toBeCloseTo(17);
    const fabric = north.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
    expect(fabric.material.map).toBe(texture);
    expect(fabric.material.visible).toBe(true);
    expect((south.children[0] as T.Mesh).geometry).toBe(fabric.geometry);
    expect((south.children[0] as T.Mesh).material).toBe(fabric.material);
    fabric.geometry.computeBoundingBox();
    expect(fabric.geometry.boundingBox!.max.z - fabric.geometry.boundingBox!.min.z).toBeGreaterThan(.05);
    layer.update({x: 340, z: -105}, true);
    expect(flags.visible).toBe(false);
    layer.update({x: 340, z: -105}, false);
    expect(flags.visible).toBe(true);
    expect(load).toHaveBeenCalledOnce();
    const dispose = vi.spyOn(texture, 'dispose');
    const release = vi.spyOn(fabric.geometry, 'dispose');
    layer.dispose();
    layer.dispose();
    expect(dispose).toHaveBeenCalledOnce();
    expect(release).toHaveBeenCalledOnce();
  } finally { layer.dispose(); load.mockRestore(); }
});

it('excludes each mast independently and discards late textures after retirement', () => {
  const texture = new T.Texture();
  const load = vi.spyOn(T.TextureLoader.prototype, 'load').mockReturnValue(texture);
  const layer = new SquareGardenLayer(x => x > 0);
  try {
    layer.update({x: 0, z: -28});
    const flags = layer.group.getObjectByName('Tirana:Skenderbej-national-flags')!;
    expect(flags.children.map(m => m.name)).toEqual(['Tirana:flagpole:node/13137818893']);
    const fabric = flags.children[0].children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
    expect(fabric.material.visible).toBe(false);
    const dispose = vi.spyOn(texture, 'dispose');
    layer.retire();
    load.mock.calls[0][1]?.(texture);
    expect(fabric.material.visible).toBe(false);
    layer.dispose();
    expect(dispose).toHaveBeenCalledOnce();
  } finally { layer.dispose(); load.mockRestore(); }
});
