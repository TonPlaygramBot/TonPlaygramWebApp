import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { before, test } from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../webapp/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
import { TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';
import { humanoidBones } from '../webapp/src/games/tiranastreets/street-career/humanoidRig.mjs';
import { MURLAN_OPPONENT_HEIGHT, MURLAN_ANKLE_ADVANCE } from '../webapp/src/pages/Games/shared/murlanPresentation.js';
import { murlanSeatGrip } from '../webapp/src/pages/Games/shared/murlanSeatGrip.js';
import { ARENA_BOARD_HUMAN_HEIGHT, ARENA_BOARD_HUMAN_URL, createTablePlayers } from '../webapp/src/pages/Games/shared/tablePlayers.js';

const sources = new Map();
before(async () => {
  // Texture decoding is stubbed; both the vertex data and bind transforms
  // come from the same GLBs the live table games load.
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({name: 'EXT_texture_webp', loadTexture: async () => new T.Texture()}));
  for (const url of [ARENA_BOARD_HUMAN_URL, TURI_MODEL_URL]) {
    const bytes = await readFile(new URL('../webapp/public' + url, import.meta.url));
    const gltf = await loader.parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), ''
    );
    sources.set(url, gltf.scene);
  }
});

// Heights are taken from the existing tabletop recipes, not a new layout.
for (const [kind, tableHeight] of [['murlan', .722993175], ['domino', .70892025]]) {
  test(kind + ': actual shoes meet the floor and seating stays aligned through turn poses', async () => {
    const world = new T.Group();
    const parent = new T.Group();
    // Deliberately translate, rotate and resize the arena to exercise the
    // same world-to-seat conversions under a custom camera/parent.
    world.add(parent);
    parent.position.set(-3, 2, 5);
    parent.rotation.y = .71;
    parent.scale.setScalar(1.25);
    const unit = tableHeight / .76;
    const chairs = Array.from({ length: 4 }, (_, i) => {
      const chair = new T.Group();
      const angle = i * Math.PI / 2;
      chair.position.set(Math.sin(angle) * 2, 0, Math.cos(angle) * 2);
      chair.rotation.y = angle + Math.PI;
      parent.add(chair);
      return chair;
    });
    const game = createTablePlayers({
      parent, chairs, human: 0, kind, tableHeight, deferLocal: false,
      ...(kind === 'murlan' ? { opponentHeight: MURLAN_OPPONENT_HEIGHT, opponentAnkleAdvance: MURLAN_ANKLE_ADVANCE, handStyle: murlanSeatGrip } : {}),
      load: (url) => sources.get(url)
    });
    await game.ready;
    const frames = parent.children.filter((child) => child.name.startsWith('Table player · '));
    assert.equal(frames.length, 4);
    const standing = sources.get(ARENA_BOARD_HUMAN_URL);
    standing.updateMatrixWorld(true);
    const sourceHeight = new T.Box3().setFromObject(standing, true).getSize(new T.Vector3()).y;
    const expectedHeight = kind === 'murlan' ? MURLAN_OPPONENT_HEIGHT : ARENA_BOARD_HUMAN_HEIGHT;
    assert.ok(Math.abs(frames[1].children[0].scale.x * sourceHeight - expectedHeight) < 1e-6);
    if (kind === 'murlan') {
      for (let i = 1; i < frames.length; i++) {
        for (let card = 0; card < 18; card++) game.slot(i, card, 18, new T.Vector3());
      }
    }
    const planted = new Map();
    for (const time of [0, 415]) {
      if (time > 0) {
        for (const chair of chairs) chair.position.multiplyScalar(1.06);
        game.refit();
        game.gesture(0, 'PASS', 125, 1);
      }
      game.update(time, null, time ? 0 : 2);
      world.updateMatrixWorld(true);
      for (const [index, frame] of frames.entries()) {
        assert.equal(frame.position.x, chairs[index].position.x);
        assert.equal(frame.position.z, chairs[index].position.z);
        const root = frame.children[0];
        const bones = humanoidBones(root);
        const pelvis = frame.worldToLocal(bones.get('hips').getWorldPosition(new T.Vector3()));
        const height = index === 0 ? .189 : .108;
        assert.ok(Math.abs(pelvis.y - height) < 1e-5);
        assert.ok(root.scale.toArray().every((value) => value === root.scale.x), 'no nonuniform anatomy scaling');
        for (const side of ['left', 'right']) {
          const ankle = frame.worldToLocal(bones.get(side + 'foot').getWorldPosition(new T.Vector3()));
          const knee = frame.worldToLocal(bones.get(side + 'leg').getWorldPosition(new T.Vector3()));
          if (index === 0) {
            if (time === 0) planted.set(side, ankle);
            else assert.ok(ankle.distanceTo(planted.get(side)) < 1e-5, side + ' foot slid during the pass');
          }
          assert.ok(knee.y > ankle.y + .35);
          assert.ok(knee.y < .215, 'keeps the knee joint below the table apron: ' + knee.y);
        }
        const contact = new T.Box3().setFromObject(root, true).min.y;
        const tolerance = index === 0 ? .001 : .005;
        assert.ok(Math.abs(contact - parent.position.y) < tolerance * unit, 'the true mesh sole stays at floor level');
        assert.equal(root.userData.boardHumanModel, index === 0 ? TURI_MODEL_URL : ARENA_BOARD_HUMAN_URL);
      }
      assert.equal(game.slot(0, 0, 14, new T.Vector3()), null, 'local fan is not owned by these rigs');
    }
    game.dispose();
  });
}
