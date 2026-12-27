import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { createArena, DIE_HALF, ROLL_MS } from '../webapp/src/games/oligarchs/arena.js';
import { createGame } from '../webapp/src/games/oligarchs/rules.mjs';

const pos = (node) => node.getWorldPosition(new T.Vector3());
function fixture(low = true) {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(41, 0.5, 0.025, 50);
  camera.position.set(0, 3, 1.48);
  const die = new T.Object3D();
  die.userData.gripHalfExtent = DIE_HALF;
  die.userData.setValue = (face, { immediate = true } = {}) => {
    die.userData.currentValue = face;
    die.userData.targetQuaternion = new T.Quaternion().setFromAxisAngle(
      new T.Vector3(1, 0, 0),
      (face * Math.PI) / 2
    );
    if (immediate) die.quaternion.copy(die.userData.targetQuaternion);
  };
  const before = scene.onBeforeRender;
  const arena = createArena(scene, { camera, die, low, seat: 2 });
  return { scene, camera, die, arena, before };
}

for (const low of [true, false])
  test(
    'Oligarchs seats four distinct ' +
      (low ? 'compact' : 'detailed') +
      ' skins, throws from every hand and hands off one die',
    async (t) => {
      // Preserve the real GLBs, including skin weights. Node cannot decode the image data.
      const parse = GLTFLoader.prototype.parseAsync;
      t.mock.method(GLTFLoader.prototype, 'parseAsync', function (bytes, path) {
        this.register(() => ({
          // Replace the built-in WebP probe before it creates a DOM Image.
          name: 'EXT_texture_webp',
          loadTexture: async () => new T.Texture({ width: 256, height: 256 })
        }));
        return parse.call(this, bytes, path);
      });
      t.mock.method(GLTFLoader.prototype, 'loadAsync', async function (url) {
        const file = readFileSync(new URL('../webapp/public' + url, import.meta.url));
        return this.parseAsync(
          file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
          ''
        );
      });
      if (!low) {
        const runtime = {
          navigator: { userAgent: 'Node', hardwareConcurrency: 8, deviceMemory: 8 },
          createImageBitmap: async (_, opts) => ({ width: opts.resizeWidth, height: opts.resizeHeight })
        };
        for (const key of Object.keys(runtime)) {
          const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
          Object.defineProperty(globalThis, key, { value: runtime[key], configurable: true });
          t.after(() =>
            descriptor ? Object.defineProperty(globalThis, key, descriptor) : delete globalThis[key]
          );
        }
        t.mock.method(
          globalThis,
          'fetch',
          async (url) => new Response(readFileSync(new URL('../webapp/public' + url, import.meta.url)))
        );
      }
      const { scene, arena, die, before } = fixture(low);
      await arena.ready;
      assert.ok(scene.getObjectByName('TonPlayGram Arena').userData.spectators > 0);
      assert.equal(scene.getObjectsByProperty('name', 'Arena chair · club').length, 4);
      const seats = [0, 1, 2, 3].map((i) => scene.getObjectByName('Oligarchs seat ' + i));
      const firstPerson = arena.localEye.clone();
      assert.ok(firstPerson.z > 1 && firstPerson.z < seats[2].position.z);
      assert.ok(Math.abs(firstPerson.x) < 0.1 && firstPerson.y > 0.3 && firstPerson.y < 0.8);
      const bodies = seats.map((s) => s.children.find((o) => o.userData.playerCharacterId));
      const ids = bodies.map((b) => b.userData.playerCharacterId);
      assert.equal(ids[2], 'turi');
      assert.equal(new Set(ids).size, 4);
      assert.equal(
        ids.filter((id) => id.startsWith(low ? 'tirana-citizen-' : 'neutral-detail-')).length,
        3
      );
      for (const body of bodies) {
        assert.ok(body.getObjectByProperty('isSkinnedMesh', true));
        const bounds = new T.Box3().setFromObject(body, true);
        assert.ok(Math.abs(bounds.min.y + 0.76) < 0.002);
        assert.ok(bounds.max.y > 0.37 && bounds.max.y < 0.84);
      }
      const target = new T.Vector3(0.35, 0.05, -0.4);
      let game = createGame();
      arena.update(0, 0.01, game, target);
      for (const [turn, s] of seats.entries()) {
        const start = 100 + turn * 1000;
        game = { ...game, turn, lastRoll: { id: turn + 1, seat: turn, value: turn + 2 } };
        arena.update(start, 0.01, game, target);
        assert.ok(arena.rolling);
        assert.ok(s.position.dot(die.position) > 0.95);
        arena.update(start + 250, 0.1, game, target, [], false, true);
        assert.deepEqual(arena.localEye, firstPerson);
        assert.equal(bodies[2].visible, true);
        assert.ok(die.position.y > 0.17);
        const palm = pos(s.getObjectByName('snake-right-palm'));
        assert.ok(palm.distanceTo(die.position) < 0.08);
        arena.update(start + ROLL_MS, 0.1, { ...game }, target);
        assert.ok(!arena.rolling);
        assert.equal(die.userData.currentValue, turn + 2);
        assert.deepEqual(die.position.toArray(), [0, 0.045 + DIE_HALF, 0.16]);
        assert.ok(die.quaternion.equals(die.userData.targetQuaternion));
      }
      arena.update(4500, 0.01, { ...game, lastRoll: { id: 8, seat: 3, value: 6 } }, target, [], true);
      assert.equal(die.userData.currentValue, 6);
      assert.ok(!arena.rolling);
      let releases = 0;
      bodies[0]
        .getObjectByProperty('isSkinnedMesh', true)
        .geometry.addEventListener('dispose', () => releases++);
      arena.dispose();
      arena.dispose();
      assert.equal(releases, 1);
      assert.equal(scene.onBeforeRender, before);
      assert.equal(scene.children.length, 0);
    }
  );

test('Exiting Oligarchs during load discards the pending model and stops scheduling seats', async (t) => {
  let disposals = 0;
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => {
    const scene = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
    scene.geometry.addEventListener('dispose', () => disposals++);
    return { scene };
  });
  const { arena, scene } = fixture();
  arena.dispose();
  await arena.ready;
  assert.equal(disposals, 1);
  assert.equal(scene.children.length, 0);
});
