import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { createArena as backgammon } from '../webapp/src/games/backgammon/arena.js';
import { BOARD_SCALE } from '../webapp/src/games/backgammon/perspective.mjs';
import { createArena as oligarchs } from '../webapp/src/games/oligarchs/arena.js';

for (const [name, createArena, width, depth, count] of [
  ['Backgammon', backgammon, 1.4 * BOARD_SCALE, 1.12 * BOARD_SCALE, 2],
  ['OLIGARCHS', oligarchs, 1.38, 1.38, 4]
]) {
  test(name + ' supports the whole case on cloth and clears every Snake-size chair', (t) => {
    // Furniture is in place before the first GLB is available. The arena
    // tests exercise loaded skins, floor contact, hands and disposal.
    t.mock.method(GLTFLoader.prototype, 'loadAsync', () => new Promise(() => {}));
    const scene = new T.Scene();
    const arena = createArena(scene, { low: true, seat: 1 });
    t.after(() => arena.dispose());
    scene.updateMatrixWorld(true);
    const chairs = scene.getObjectsByProperty('name', 'Arena chair · club');
    assert.equal(chairs.length, count);
    const group = chairs[0].parent.parent;
    const felt = group.children
      .flatMap((o) => o.children)
      .find((o) => o.geometry?.type === 'ShapeGeometry');
    const top = felt.parent.children.filter((o) => o.geometry?.type === 'ExtrudeGeometry');
    assert.equal(top.length, 2);
    const surface = top.reduce((box, o) => box.expandByObject(o, true), new T.Box3());
    assert.ok(Math.abs(surface.max.y) < 1e-5);
    const ray = new T.Raycaster();
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        // An extra centimetre around every corner must still land on felt.
        ray.set(
          new T.Vector3(x * (width / 2 + 0.01), 1, z * (depth / 2 + 0.01)),
          new T.Vector3(0, -1, 0)
        );
        const [hit] = ray.intersectObject(felt, false);
        assert.ok(hit && Math.abs(hit.point.y) < 1e-5);
      }
    for (const chair of chairs) {
      const center = chair.getWorldPosition(new T.Vector3());
      const bounds = new T.Box3().setFromObject(chair, true);
      const axis = Math.abs(center.x) > Math.abs(center.z) ? 'x' : 'z';
      const clearance =
        center[axis] > 0 ? bounds.min[axis] - surface.max[axis] : surface.min[axis] - bounds.max[axis];
      assert.ok(clearance > 0.025 && clearance < 0.07, 'seat-to-rail gap ' + clearance);
      assert.ok(Math.abs(bounds.min.y + 0.76) < 0.002);
      assert.ok(Math.abs(center.y - bounds.min.y - 0.46) < 0.002);
      assert.ok(Math.abs(bounds.max.y - center.y - 0.48) < 0.002);
      assert.equal(chair.userData.arenaChair.width, 0.56);
      assert.equal(chair.userData.arenaChair.depth, 0.54);
    }
  });
}
