import { expect, it, vi } from 'vitest';
import * as T from 'three';
import { SquareGardenLayer } from './SquareGardenLayer';
import { GARDENS } from './squareGarden.mjs';

it('batches garden furniture on approach, culls it at distance and releases shared resources once', () => {
  const layer = new SquareGardenLayer(undefined, true);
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
  const maps = new Set(seats.map(seat => (seat.material as T.MeshStandardMaterial).map!));
  expect(materials.size).toBe(4);
  expect(maps.size).toBe(2);
  let geometries = 0, textures = 0, released = 0;
  for (const mesh of meshes) {
    expect(mesh.boundingSphere?.radius).toBeLessThan(140);
    mesh.geometry.addEventListener('dispose', () => geometries++);
  }
  maps.forEach(t => t.addEventListener('dispose', () => textures++));
  materials.forEach(m => m.addEventListener('dispose', () => released++));
  layer.retire();
  layer.update({x: -10, z: 0});
  expect(layer.group.visible).toBe(false);
  layer.dispose();
  layer.dispose();
  expect([geometries, textures, released]).toEqual([7, 2, 4]);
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

it('gives all mapped Europa seats three aggregate stone feet without changing placement, bounds or Opera seats', () => {
  const layer = new SquareGardenLayer(undefined, true);
  const stock = new SquareGardenLayer();
  try {
    layer.update({x: -12, z: 22});
    stock.update({x: -12, z: 22});
    layer.update({x: 165, z: -191});
    const europa = layer.group.getObjectByName('Tirana:garden:Europa:seats') as T.InstancedMesh<T.BufferGeometry, T.MeshStandardMaterial>;
    const opera = layer.group.getObjectByName('Tirana:garden:Opera:seats') as typeof europa;
    const baseline = stock.group.getObjectByName('Tirana:garden:Europa:seats') as typeof europa;
    expect(europa.count).toBe(baseline.count);
    expect(europa.count).toBe(38);
    expect(baseline.material.roughness).toBe(.64);
    expect(baseline.material.map!.image.height).toBe(64);
    expect(europa.material.roughness).toBe(.87);
    expect(opera.material.roughness).toBe(.64);
    const map = europa.material.map as T.DataTexture;
    expect([map.image.width, map.image.height]).toEqual([128, 128]);
    expect(map.wrapS).toBe(T.RepeatWrapping);
    expect(map.colorSpace).toBe(T.SRGBColorSpace);
    expect(europa.material.map).not.toBe(opera.material.map);
    const {position} = europa.geometry.attributes;
    for (const target of [-.78, 0, .78]) {
      const footEdges = Array.from({length: position.count}, (_, i) => i)
        .filter(i => position.getY(i) < .12 && Math.abs(position.getX(i) - target) < .19);
      expect(footEdges.length).toBeGreaterThan(0);
    }
    europa.geometry.computeBoundingBox();
    const size = europa.geometry.boundingBox!.getSize(new T.Vector3());
    expect(size.x).toBeCloseTo(2.28);
    expect(size.z).toBeCloseTo(.606);
    const pose = new T.Object3D();
    const matrix = new T.Matrix4();
    GARDENS[0].seats.forEach(([, x, z, angle], i) => {
      europa.getMatrixAt(i, matrix);
      pose.position.set(x, 0, z);
      pose.rotation.y = -angle;
      pose.updateMatrix();
      matrix.elements.forEach((v, j) => expect(v).toBeCloseTo(pose.matrix.elements[j], 5));
    });
  } finally { layer.dispose(); stock.dispose(); }
});
