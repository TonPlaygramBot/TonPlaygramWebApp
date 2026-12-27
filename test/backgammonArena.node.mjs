import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { READY_PLAYER_ME_MODEL_URL, TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';
import { createArena } from '../webapp/src/games/backgammon/arena.js';

const position = (object) => object.getWorldPosition(new THREE.Vector3());

test('Backgammon seats the local GLBs opposite one another and poses the correct player', async (t) => {
  const urls = [];
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async function (url) {
    urls.push(url);
    // Keep the authored geometry, bones and skin weights. Node has no image decoder.
    this.register(() => ({ name: 'TEST_TEXTURES', loadTexture: async () => new THREE.Texture() }));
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
  await setImmediate();
  assert.deepEqual(urls, [TURI_MODEL_URL, READY_PLAYER_ME_MODEL_URL]);
  const seats = ['Turi', 'Opponent'].map((name) => scene.getObjectByName(name));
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
