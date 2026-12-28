import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { READY_PLAYER_ME_MODEL_URL, TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';
import { createArena } from '../webapp/src/games/backgammon/arena.js';
import { BOARD_SCALE, fitCamera } from '../webapp/src/games/backgammon/perspective.mjs';

const position = (object) => object.getWorldPosition(new THREE.Vector3());

test('Backgammon seats the local GLBs opposite one another and poses the correct player', async (t) => {
  const urls = [];
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async function (url) {
    urls.push(url);
    // Keep the authored geometry, bones and skin weights. Node has no image decoder.
    this.register(() => ({ name: 'EXT_texture_webp', loadTexture: async () => new THREE.Texture() }));
    const file = readFileSync(new URL('../webapp/public' + url, import.meta.url));
    return this.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
  });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 0.5, 0.01, 50);
  camera.position.set(0, 3, 0.5);
  const previous = scene.onBeforeRender;
  const arena = createArena(scene, { camera, playerSeat: 1, low: true });
  assert.ok(scene.getObjectByName('TonPlayGram Arena').userData.spectators > 0);
  assert.equal(scene.getObjectsByProperty('name', 'Arena chair · club').length, 2);
  const seats = ['Turi', 'Opponent'].map((name) => scene.getObjectByName(name));
  // Meshopt initializes asynchronously. Wait for the two real actors to mount.
  await t.waitFor(() => {
    for (const seat of seats) assert.ok(seat.getObjectByName('snake-right-palm'));
  }, { timeout: 30000 });
  assert.deepEqual(urls, [TURI_MODEL_URL, READY_PLAYER_ME_MODEL_URL]);
  // Each corner must rest on the actual octagonal felt, not just its bounding box.
  const felt = seats[0].parent.children
    .flatMap((node) => node.children)
    .find((mesh) => mesh.geometry?.type === 'ShapeGeometry');
  assert.ok(felt);
  felt.updateWorldMatrix(true, false);
  // The actual felt follows Chess's 94% inlay on the classic octagon (6% wider).
  const points = felt.geometry.attributes.position;
  let radius = 0;
  for (let i = 0; i < points.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(points, i).applyMatrix4(felt.matrixWorld);
    radius = Math.max(radius, Math.hypot(p.x, p.z));
  }
  assert.ok(Math.abs(radius - 0.88663 * 0.94 * 1.06) < 0.001, 'felt radius ' + radius);
  const probe = new THREE.Raycaster();
  for (const x of [-0.7, 0.7])
    for (const z of [-0.56, 0.56]) {
      probe.set(new THREE.Vector3(x * BOARD_SCALE, 1, z * BOARD_SCALE), new THREE.Vector3(0, -1, 0));
      assert.ok(probe.intersectObject(felt, false).length > 0, 'case corner missed the felt');
    }
  const palms = seats.map((seat) => seat.getObjectByName('snake-right-palm'));
  const rest = palms.map(position);
  for (const [i, seat] of seats.entries()) {
    const actor = seat.getObjectByProperty('isSkinnedMesh', true);
    assert.ok(actor.skeleton.bones.length > 10);
    assert.ok(rest[i].z * (i ? -1 : 1) > 0.56);
    assert.ok(rest[i].y > 0);
    const body = seat.children.find((child) => child.userData.playerCharacterId);
    const bounds = new THREE.Box3().setFromObject(body, true);
    assert.ok(Math.abs(bounds.min.y + 0.76) < 0.001);
    assert.ok(bounds.max.y > 0.4 && bounds.max.y < 0.8);
    if (i === 1) {
      const crown = position(actor.skeleton.bones.find((bone) => /head$/i.test(bone.name)));
      crown.y = bounds.max.y;
      for (const [w, h] of [[360, 490], [390, 569], [430, 652]]) {
        fitCamera(camera, w, h, 0);
        const upper = crown.clone().project(camera).y;
        assert.ok(upper < 1, 'opponent clipped at ' + w + ', crown at ' + upper);
      }
      camera.position.set(0, 3, 0.5);
    }
  }
  for (const [turn, activity] of [
    [0, 'roll'],
    [1, 'move']
  ]) {
    for (let frame = 0; frame < 45; frame++) {
      arena.update(1 / 60, turn, activity, new THREE.Vector3(0.3, 0.05, 0.12));
    }
    assert.ok(rest[1 - turn].distanceTo(position(palms[1 - turn])) > 0.14);
    assert.ok(rest[turn].distanceTo(position(palms[turn])) < 0.01);
  }
  // The player view should clip the local head, leaving the moving hand in frame.
  fitCamera(camera, 390, 570, 0);
  for (const activity of ['idle', 'roll', 'move']) {
    for (let i = 0; i < 25; i++) {
      arena.update(1 / 60, 1, activity, new THREE.Vector3(0.12, 0.06, 0.03));
      const hand = position(palms[0]).project(camera);
      assert.ok(Math.max(Math.abs(hand.x), Math.abs(hand.y), Math.abs(hand.z)) < 1);
    }
    const actor = seats[0].children.find((node) => node.userData.playerCharacterId);
    assert.ok(actor.visible);
    const head = actor.getObjectByProperty('isSkinnedMesh', true).skeleton.bones.find((bone) =>
      /head$/i.test(bone.name)
    );
    assert.ok(position(head).project(camera).z < -1, 'head entered the player view');
  }
  fitCamera(camera, 390, 570, 1);
  assert.equal(camera.near, 0.025);
  camera.position.set(0, 0.6, 1.26);
  arena.update(1 / 60, 1, 'idle');
  const visible = [];
  scene.traverseVisible((object) => {
    if (palms.includes(object)) visible.push(object);
  });
  assert.deepEqual(visible, [palms[1]]);
  const geometry = seats[0].getObjectByProperty('isSkinnedMesh', true).geometry;
  let releases = 0;
  geometry.addEventListener('dispose', () => releases++);
  arena.dispose();
  arena.dispose();
  assert.equal(releases, 1);
  assert.equal(scene.children.length, 0);
  assert.equal(scene.onBeforeRender, previous);
});

test('Backgammon releases both late arrivals after the host unmounts', async (t) => {
  let releases = 0;
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async () => {
    const scene = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    scene.geometry.addEventListener('dispose', () => releases++);
    return { scene };
  });
  const scene = new THREE.Scene();
  const arena = createArena(scene);
  arena.dispose();
  await setImmediate();
  assert.equal(releases, 2);
  assert.equal(scene.children.length, 0);
});
