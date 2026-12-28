import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { ARENA_CIVILIAN_CHARACTERS as roster } from '../webapp/src/config/arenaCivilianCharacters.mjs';
import { TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';
import { createArena } from '../webapp/src/games/backgammon/arena.js';

const bytes = (url) => readFileSync(new URL('../webapp/public' + url, import.meta.url));
const point = (node) => node.getWorldPosition(new T.Vector3());
const loader = new GLTFLoader().register(() => ({
  name: 'HEADLESS_TEXTURES', loadTexture: async () => new T.Texture()
}));
const device = { hardwareConcurrency: 8, deviceMemory: 8 };
const source = {
  device,
  parse: async (buffer) => (await loader.parseAsync(buffer, '')).scene,
  fetcher: async (url) => new Response(bytes(url))
};

test('every admitted AI can take the opposite seat, cast dice, reach and release its resources', async (t) => {
  // Existing tests exercise canonical Turi. Hold his independent request open
  // to ensure the opponent can play even if local decoding is slow.
  t.mock.method(GLTFLoader.prototype, 'loadAsync', (url) => {
    assert.equal(url, TURI_MODEL_URL);
    return new Promise(() => {});
  });
  assert.equal(roster.length, 15);
  for (const [index, profile] of roster.entries()) {
    const scene = new T.Scene();
    const arena = createArena(scene, {
      localRival: { ...source, random: () => (index + 0.5) / roster.length }
    });
    const seat = scene.getObjectByName('Opponent');
    try {
      await t.waitFor(() => assert.ok(seat.getObjectByName('snake-right-palm'), profile.id), {
        timeout: 15000, interval: 10
      });
      const actor = seat.children.find((c) => c.userData.arenaDetail);
      assert.equal(actor.userData.playerCharacterId, profile.id);
      const geometry = actor.getObjectByProperty('isSkinnedMesh', true).geometry;
      let releases = 0;
      geometry.addEventListener('dispose', () => releases++);
      const box = new T.Box3().setFromObject(actor, true);
      assert.ok(Math.abs(box.min.y + 0.76) < 0.002, profile.id + ' shoe height');
      const palm = actor.getObjectByName('snake-right-palm');
      const idle = point(palm);
      for (const activity of ['roll', 'move', 'idle']) {
        const target = new T.Vector3(0.25, 0.05, -0.22);
        for (let i = 0; i < 10; i++) arena.update(0.06, 1, activity, target);
        const hand = point(palm);
        const left = point(actor.getObjectByName('snake-left-palm'));
        assert.ok(hand.y > 0 && left.y > 0 && hand.distanceTo(left) > 0.10, profile.id);
        if (activity === 'idle') assert.ok(hand.distanceTo(idle) < 0.01, profile.id);
        else assert.ok(hand.z > idle.z + 0.13, profile.id + ' ' + activity);
      }
      arena.dispose();
      arena.dispose();
      assert.equal(releases, 1);
      assert.equal(scene.children.length, 0);
    } finally {
      arena.dispose();
    }
  }
});

test('limited devices and remote seats skip detail, invalid bytes retain the standard actor', async (t) => {
  const { READY_PLAYER_ME_MODEL_URL } = await import('../webapp/src/config/playerCharacter.js');
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async function (url) {
    this.register(() => ({ name: 'EXT_texture_webp', loadTexture: async () => new T.Texture() }));
    const data = bytes(url);
    return this.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  });
  let fetches = 0;
  const localRival = { device, fetcher: async () => { fetches++; return new Response(new Uint8Array(12)); } };
  for (const options of [
    { localRival: false },
    { low: true, localRival },
    { localRival: { ...localRival, device: { ...device, connection: { saveData: true } } } },
    { localRival }
  ]) {
    const scene = new T.Scene();
    const arena = createArena(scene, options);
    await arena.ready;
    assert.ok(scene.getObjectByName('Turi').getObjectByName('snake-left-palm'));
    const opponent = scene.getObjectByName('Opponent');
    assert.ok(opponent.children.some((node) => node.userData.playerCharacterId === 'rpm-current'));
    assert.equal(opponent.getObjectsByProperty('name', 'snake-right-palm').length, 1);
    arena.dispose();
  }
  assert.equal(fetches, 1);
  assert.equal(GLTFLoader.prototype.loadAsync.mock.calls.filter(
    (call) => call.arguments[0] === READY_PLAYER_ME_MODEL_URL
  ).length, 4);
});

test('a discarded match cannot start a detailed download after the first paint', async (t) => {
  t.mock.method(GLTFLoader.prototype, 'loadAsync', async function (url) {
    this.register(() => ({ name: 'EXT_texture_webp', loadTexture: async () => new T.Texture() }));
    const file = bytes(url);
    return this.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
  });
  let paint;
  const firstPaint = new Promise((resolve) => { paint = resolve; });
  let fetches = 0;
  const localRival = {
    ...source,
    fetcher: async (url) => { fetches++; return source.fetcher(url); }
  };
  const scene = new T.Scene();
  const discarded = createArena(scene, { firstPaint, localRival });
  discarded.dispose();
  const live = createArena(scene, { firstPaint, localRival });
  assert.equal(fetches, 0);
  paint();
  await Promise.all([discarded.ready, live.ready]);
  try {
    assert.equal(fetches, 1);
    const opponent = scene.getObjectByName('Opponent');
    assert.ok(opponent.children.some((node) => node.userData.arenaDetail));
    assert.equal(scene.getObjectsByProperty('name', 'snake-right-palm').length, 2);
  } finally {
    live.dispose();
  }
});
