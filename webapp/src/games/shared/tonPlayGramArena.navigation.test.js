import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import * as T from 'three';
import { installTonPlayGramArena } from './tonPlayGramArena.js';

beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null); });
afterEach(() => vi.restoreAllMocks());

function draw(scene, x, y, z) {
  const camera = new T.PerspectiveCamera();
  camera.position.set(x, y, z);
  camera.updateMatrixWorld();
  scene.updateMatrixWorld(true);
  scene.onBeforeRender(null, scene, camera);
}

test('zooming through a stand or roof keeps the board visible in local coordinates', () => {
  const scene = new T.Scene();
  const venue = installTonPlayGramArena(scene, null, {radius:12, x:7, z:-2, floorY:4, game:'Snake'});
  const stand = scene.getObjectByName('Terrace 5');
  const roof = scene.getObjectByName('Suspended lighting');
  const fans = scene.getObjectByName('Audience · seated fans');
  expect(fans.count).toBe(240);
  expect(venue.group.userData.game).toBe('Snake');
  // A host can move the entire playing area to an offset group.
  const parent = new T.Group();
  parent.position.y = 2;
  parent.scale.setScalar(0.5);
  scene.add(parent);
  parent.add(venue.group);
  draw(scene, 3.5, 5, 5);
  expect(stand.visible).toBe(false);
  expect(scene.getObjectByName('Terrace 1').visible).toBe(true);
  expect(fans.material.uniforms.arenaEye.value.toArray()).toEqual([0, 1, 6]);
  draw(scene, 3.5, 11, -1);
  expect(roof.visible).toBe(false);
  expect(stand.visible).toBe(true);
  draw(scene, 3.5, 6, -1);
  expect(roof.visible).toBe(true);
  const ray = new T.Raycaster(new T.Vector3(3.5, 6, -1), new T.Vector3(0, -1, 0));
  expect(ray.intersectObject(venue.group)).toHaveLength(0);
  venue.dispose();
  expect(parent.children).toHaveLength(0);
});

test.each([['bowl', 240], ['gallery', 180]])('%s releases owned resources once and restores the host', (layout, count) => {
  const scene = new T.Scene();
  const previous = scene.onBeforeRender = vi.fn();
  const env = scene.environment = new T.Texture();
  const bg = scene.background = new T.Color();
  const target = {texture:new T.Texture(), dispose:vi.fn()};
  const pmremDispose = vi.fn();
  const three = {...T, PMREMGenerator:class {
    fromScene() { return target; }
    dispose() { pmremDispose(); }
  }};
  const venue = installTonPlayGramArena(scene, {isWebGLRenderer:true}, {three, layout});
  const resources = new Set();
  venue.group.traverse(obj => {
    if (obj.isMesh) {
      resources.add(obj.geometry);
      resources.add(obj.material);
    }
  });
  const disposers = Array.from(resources, obj => vi.spyOn(obj, 'dispose'));
  expect(venue.group.userData.spectators).toBe(count);
  expect(scene.environment).toBe(target.texture);
  venue.cheer();
  draw(scene, 0, 3, 2);
  expect(previous).toHaveBeenCalledTimes(1);
  venue.dispose();
  venue.dispose();
  for (const dispose of disposers) expect(dispose).toHaveBeenCalledTimes(1);
  expect(pmremDispose).toHaveBeenCalledTimes(1);
  expect(target.dispose).toHaveBeenCalledTimes(1);
  expect(scene.background).toBe(bg);
  expect(scene.environment).toBe(env);
  expect(scene.onBeforeRender).toBe(previous);
  expect(scene.children).toHaveLength(0);
});

test('a game can replace the background and callback before arena cleanup', () => {
  const scene = new T.Scene();
  const venue = installTonPlayGramArena(scene, null);
  const next = scene.onBeforeRender = vi.fn();
  const bg = scene.background = new T.Color(0x29305a);
  venue.dispose();
  expect(scene.background).toBe(bg);
  expect(scene.onBeforeRender).toBe(next);
  expect(() => installTonPlayGramArena(scene, null, {radius:0})).toThrow(RangeError);
});

test('gallery lettering reads left to right from the playing area on both sides', () => {
  const scene = new T.Scene();
  const venue = installTonPlayGramArena(scene, null, {layout:'gallery'});
  const {position, uv} = scene.getObjectByName('Glazed spectator boxes').geometry.attributes;
  let ribbons = 0;
  for (let i = 0; i < position.count; i += 4) {
    if (uv.getX(i) === uv.getX(i+1)) continue;
    const fromLeft = position.getZ(i+1) - position.getZ(i);
    expect(position.getX(i) * fromLeft * (uv.getX(i+1)-uv.getX(i))).toBeGreaterThan(0);
    ribbons++;
  }
  expect(ribbons).toBe(20);
  venue.dispose();
});
