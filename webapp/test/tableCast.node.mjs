import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import sharp from 'sharp';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ARENA_CIVILIAN_CHARACTERS } from '../src/config/arenaCivilianCharacters.mjs';
import { READY_PLAYER_ME_MODEL_URL, TURI_MODEL_URL } from '../src/config/playerCharacter.js';
import { configureTuriLoader } from '../src/games/shared/careerTuri.mjs';
import { prepareSeatedCitizen } from '../src/games/shared/seatedCitizenRoster.mjs';
import { finishStandardOpponent } from '../src/games/shared/tableHumanSurfaces.mjs';
import { createTableWristRelease } from '../src/pages/Games/shared/tableHandPose.js';
import { createSnakeHumanInteraction, worldPoint } from '../src/utils/snakeHumanInteraction.ts';

const load = async (url) => {
  const loader = configureTuriLoader(new GLTFLoader());
  loader.register(() => ({ name:'EXT_texture_webp', loadTexture: async () => new T.Texture() }));
  const bytes = readFileSync(new URL('../public' + url, import.meta.url));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
};

test('all admitted actors retain the actual skin, lash, brow and eye maps with cutout depth', async () => {
  assert.equal(ARENA_CIVILIAN_CHARACTERS.length, 15);
  for (const profile of ARENA_CIVILIAN_CHARACTERS) {
    const { scene, parser } = await load(profile.url);
    const materials = scene.getObjectsByProperty('isSkinnedMesh', true).map(m => m.material);
    const maps = materials.map(m => m.map);
    await prepareSeatedCitizen(scene, profile);
    assert.equal(materials.find(m => m.name === 'Human.body').roughness, .62);
    for (const name of ['Human.low-poly', 'Human.teeth_base']) {
      // Verify the embedded image, including the different iris colours.
      const source = parser.json.materials.find(m => m.name === name);
      const texture = parser.json.textures[source.pbrMetallicRoughness.baseColorTexture.index];
      const image = parser.json.images[texture.source ?? texture.extensions.EXT_texture_webp.source];
      const data = await parser.getDependency('bufferView', image.bufferView);
      const alpha = await sharp(Buffer.from(data)).extractChannel('alpha').raw().toBuffer();
      let partial = 0;
      for (const a of alpha) if (a > 0 && a < 255) partial++;
      assert.ok(alpha.includes(0) && alpha.includes(255) && partial < .04 * alpha.length);
      const mat = materials.find(m => m.name === name);
      assert.deepEqual([mat.transparent, mat.depthWrite, mat.alphaTest], [false, true, .5]);
    }
    for (const name of ['Human.eyebrow001', 'Human.eyelashes01']) {
      assert.equal(materials.find(m => m.name === name).transparent, true);
    }
    materials.forEach((m, i) => assert.equal(m.map, maps[i]));
  }
});

test('standard opponent keeps the same images and the beard reflects as hair', async () => {
  const { scene } = await load(READY_PLAYER_ME_MODEL_URL);
  const mats = scene.getObjectsByProperty('isSkinnedMesh', true).map(m => m.material);
  const before = mats.map(m => m.map);
  mats.forEach(finishStandardOpponent);
  assert.equal(mats.find(m => m.name === 'Wolf3D_Beard').metalness, 0);
  assert.equal(mats.find(m => m.name === 'Wolf3D_Eye').roughness, .32);
  mats.forEach((m, i) => assert.equal(m.map, before[i]));
});

test('a 75 degree wrist turn is shared with the forearm without sliding the pads on any rig', async () => {
  for (const url of [TURI_MODEL_URL, READY_PLAYER_ME_MODEL_URL, ...ARENA_CIVILIAN_CHARACTERS.map(c => c.url)]) {
    const { scene } = await load(url);
    const chair = new T.Group();
    chair.rotation.y = 1.72;
    chair.add(scene);
    const rig = createSnakeHumanInteraction(scene, { relaxArms: false, tableGrip: true });
    for (const side of ['left', 'right']) {
      const { hand, lower, palm, fingers } = rig.arms[side];
      const rest = hand.quaternion.clone().normalize();
      const axis = hand.position.clone().normalize();
      hand.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(axis, (side === 'left' ? 1 : -1) * T.MathUtils.degToRad(75)));
      const release = createTableWristRelease(scene, lower, hand);
      const joints = [palm, hand, lower, ...Object.values(fingers).flat()];
      const before = joints.map(worldPoint);
      release();
      assert.ok(hand.quaternion.angleTo(rest) < T.MathUtils.degToRad(15.01), url);
      joints.forEach((bone, i) => assert.ok(worldPoint(bone).distanceTo(before[i]) < .00001, url));
      const joint = fingers.Pinky[1];
      const relaxed = joint.quaternion.clone().normalize();
      rig.grip(side, .6);
      const curl = joint.quaternion.clone().normalize();
      assert.ok(relaxed.angleTo(curl) > .2);
      rig.grip(side, .6);
      assert.ok(curl.angleTo(joint.quaternion.clone().normalize()) < 1e-6);
    }
    rig.dispose();
  }
});
