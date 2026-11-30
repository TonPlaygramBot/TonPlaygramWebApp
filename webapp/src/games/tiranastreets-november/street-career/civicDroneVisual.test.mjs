import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { Scene } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { civicDroneFrame, CivicDroneVisual } from './civicDroneVisual.mjs';

const bytes = await readFile(new URL('../../../../public/assets/tirana-streets/civil-survey-drone.glb', import.meta.url));
const load = () => new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
const anchor = {x: 0, y: 2, z: 0};
test('civic preview is bounded, lands and has no frame after expiration', () => {
  assert.equal(civicDroneFrame(0).height, .42);
  assert.ok(civicDroneFrame(3).height > 1);
  assert.ok(civicDroneFrame(5.99).height < .43);
  assert.equal(civicDroneFrame(6), null);
});
test('the actual model loads only on demand, rotors spin separately, and scene changes hide it', async () => {
  const world = new Scene();
  let requests = 0;
  const demo = new CivicDroneVisual(world, () => { requests++; return load(); });
  assert.equal(requests, 0);
  const session = {};
  assert.equal(await demo.preview(anchor, 1, session), true);
  const model = world.children[0];
  const body = model.getObjectByName('Civil_Survey_Drone');
  const rotors = ['Rotor_FL', 'Rotor_FR', 'Rotor_RL', 'Rotor_RR'].map(n => body.getObjectByName(n));
  demo.update(.1, session);
  assert.deepEqual(rotors.map(r => r.rotation.y), [-3, 3, 3, -3]);
  assert.equal(model.rotation.y, 1);
  demo.update(.1, {});
  assert.equal(model.visible, false);
  assert.equal(await demo.preview(anchor, 2, session), true);
  assert.equal(requests, 1);
  demo.dispose();
  assert.equal(world.children.length, 0);
});
test('a failed GLB can be retried, and unmount before load never adds the asset', async () => {
  const world = new Scene();
  let calls = 0;
  const demo = new CivicDroneVisual(world, () => ++calls === 1 ? Promise.reject(new Error('missing')) : load());
  assert.equal(await demo.preview(anchor, 0, {}), false);
  const next = demo.preview(anchor, 0, {});
  assert.equal(calls, 2);
  demo.dispose();
  assert.equal(await next, false);
  assert.equal(world.children.length, 0);
});
