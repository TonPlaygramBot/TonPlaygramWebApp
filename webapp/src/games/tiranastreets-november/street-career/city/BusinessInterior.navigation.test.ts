// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as T from 'three';
import { BusinessInterior } from './BusinessInterior';
import { trades } from './businessFittings';
import type { BusinessDoor, BusinessKind } from '../../../tirana-street-life/businessDoor.mjs';

const door = (kind: BusinessKind): BusinessDoor => ({
  kind,
  id: kind === 'bakery' ? 'user-byrektore-unit2' : 'front-' + kind,
  trade: kind,
  name: '',
  street: '',
  x: 0,
  z: 0,
  nx: 0,
  nz: 1
});
const render = vi.fn();
const size = new T.Vector2(390, 844);
const renderer = {
  render,
  getDrawingBufferSize: (dest: T.Vector2) => dest.copy(size)
} as unknown as T.WebGLRenderer;
const late: ((texture: T.Texture) => void)[] = [];
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(T.TextureLoader.prototype, 'load').mockImplementation((_, onLoad) => {
    if (onLoad) late.push(onLoad);
    return new T.Texture();
  });
});
afterEach(() => {
  late.length = 0;
  vi.restoreAllMocks();
  render.mockClear();
});

it('retains a clear aisle for every trade without waiting for an actor, font or textures', () => {
  for (const kind of Object.keys(trades) as BusinessKind[]) {
    const room = new BusinessInterior(door(kind), 0.8, () => undefined, vi.fn());
    const batches: T.InstancedMesh[] = [];
    room.scene.traverse((o) => {
      if (o instanceof T.InstancedMesh) batches.push(o);
    });
    expect(batches.length).toBeLessThanOrEqual(10);
    let triangles = 0;
    for (const batch of batches) {
      triangles += (batch.count * batch.geometry.index!.count) / 3;
      batch.computeBoundingBox();
      expect(Number.isFinite(batch.boundingBox!.max.y)).toBe(true);
    }
    expect(triangles, kind).toBeLessThan(28000);
    room.walk(0, 1);
    for (let i = 0; i < 75; i++) room.draw(renderer, 1 / 30, false);
    expect(room.camera.position.z, kind).toBeLessThan(-0.9);
    expect(room.camera.position.z, kind).toBeGreaterThan(-1);
    room.walk(0, -1);
    for (let i = 0; i < 90; i++) room.draw(renderer, 1 / 30, false);
    expect(room.camera.position.z).toBeGreaterThan(2.88);
    expect(room.camera.position.z).toBeLessThan(3);
    room.dispose();
    expect(room.scene.children).toHaveLength(0);
  }
});

it('slides along table footprints, clamps long frames and releases input on blur', () => {
  const room = new BusinessInterior(door('cafe'), 0, () => undefined, vi.fn());
  room.look(0.115 / 0.006, 0);
  room.key('w', true);
  room.draw(renderer, 4, true);
  expect(room.camera.position.z).toBeGreaterThan(2.3);
  for (let i = 0; i < 33; i++) room.draw(renderer, 1 / 30, true);
  room.key('w', false);
  room.walk(1, 0);
  for (let i = 0; i < 48; i++) room.draw(renderer, 1 / 30, true);
  expect(room.camera.position.x).toBeGreaterThan(1);
  expect(room.camera.position.x).toBeLessThan(1.2);
  room.stop();
  const p = room.camera.position.clone();
  room.look(30, 0);
  room.draw(renderer, 0.04, true);
  expect(room.camera.position.equals(p)).toBe(true);
  expect(room.camera.rotation.y).toBeLessThan(0);
  room.dispose();
});

it('skips unchanged draws and cleans up instance buffers and late texture responses once', () => {
  const room = new BusinessInterior(door('bakery'), 0, () => undefined, vi.fn());
  room.draw(renderer, 0.04, true);
  room.draw(renderer, 0.04, true);
  expect(render).toHaveBeenCalledTimes(1);
  size.set(360, 800);
  room.draw(renderer, 0.04, true);
  expect(room.camera.aspect).toBeCloseTo(0.45);
  expect(render).toHaveBeenCalledTimes(2);
  const batch = room.scene.getObjectByName('shop-wood') as T.InstancedMesh;
  const release = vi.spyOn(batch, 'dispose');
  const loaded = new T.Texture(),
    delayed = new T.Texture();
  const a = vi.spyOn(loaded, 'dispose'),
    b = vi.spyOn(delayed, 'dispose');
  late[0](loaded);
  room.draw(renderer, 0.04, true);
  expect(render).toHaveBeenCalledTimes(3);
  room.dispose();
  room.dispose();
  late[1](delayed);
  room.draw(renderer, 0.04, true);
  expect(render).toHaveBeenCalledTimes(3);
  expect(a).toHaveBeenCalledTimes(1);
  expect(b).toHaveBeenCalledTimes(1);
  expect(release).toHaveBeenCalledTimes(1);
});
