import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';
import { createChipFactory } from '../webapp/src/utils/chips3d.js';
import { createOpponent, runTexasCharacterPoseAction, texasModels } from '../webapp/src/pages/Games/shared/texasOpponents.js';
import { createTexasTuriSeat } from '../webapp/src/pages/Games/shared/texasTuriSeat.js';
import { releaseModel } from '../webapp/src/pages/Games/shared/texasSeatAssets.js';
import {
  CARD_D, CARD_H, CARD_W, CHIP_PITCH, TABLE_HEIGHT, TEXAS_CHIP_TIMING, TEXAS_FOLD_TIMING,
  TEXAS_INSPECT_TIMING, seatSurface, texasChipReleasePoint, peekHand, updateTexasCardPeek,
  holePosition, placeCard
} from '../webapp/src/pages/Games/shared/texasSurface.js';

const point = () => new T.Vector3();
async function load(path) {
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'TEST_TEXTURES', loadTexture: async () => new T.Texture() }));
  const data = readFileSync(new URL('../webapp/public' + path, import.meta.url));
  return (await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '')).scene;
}

function chipFactory(t) {
  const noop = () => {};
  const context = { createRadialGradient: () => ({ addColorStop: noop }),
    beginPath: noop, arc: noop, fill: noop, fillRect: noop, stroke: noop, fillText: noop };
  const document = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true, value: { createElement: () => ({ getContext: () => context }) }
  });
  const factory = createChipFactory(null, { cardWidth: CARD_W });
  t.after(() => {
    factory.dispose();
    if (document) Object.defineProperty(globalThis, 'document', document);
    else delete globalThis.document;
  });
  return factory;
}

// A wrist marker can pass while the rendered glove still clips the table.
// Cache the real vertices driven by the distal joints of the seated clone.
function skinClearance(arena, bones) {
  const digits = new Set([...bones].filter(([name]) => /hand(thumb|index|middle|ring|pinky)3$/.test(name)).map(([,bone]) => bone));
  const pads = [];
  arena.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    const {skinWeight,skinIndex} = mesh.geometry.attributes;
    for (let i=0; i<skinWeight.count; i++) {
      for (let j=0; j<4; j++) {
        if (skinWeight.getComponent(i,j) > .1 && digits.has(mesh.skeleton.bones[skinIndex.getComponent(i,j)])) {
          pads.push({mesh,i});
          break;
        }
      }
    }
  });
  assert.ok(pads.length > 0);
  return (raisedCards = null) => {
    arena.updateMatrixWorld(true);
    const vertex = point();
    const inverse = arena.matrixWorld.clone().invert();
    if (raisedCards) {
      for (const [side, card] of [['right', raisedCards[0]], ['left', raisedCards[1]]]) {
        const toCard = card.matrixWorld.clone().invert();
        for (const digit of ['index', 'thumb']) {
          const bone = bones.get(side + 'hand' + digit + '3');
          let nearest = Infinity;
          for (const {mesh,i} of pads) {
            const primary = mesh.geometry.attributes.skinIndex.getX(i);
            if (mesh.skeleton.bones[primary] !== bone) continue;
            mesh.getVertexPosition(i,vertex).applyMatrix4(mesh.matrixWorld).applyMatrix4(toCard);
            if (Math.abs(vertex.x) > CARD_W / 2 || Math.abs(vertex.y) > CARD_H / 2) continue;
            nearest = Math.min(nearest, (digit === 'thumb' ? -vertex.z : vertex.z) - CARD_D / 2);
          }
          assert.ok(nearest > -.001 && nearest < .004, side + ' ' + digit + ' card clearance ' + nearest);
        }
      }
    }
    let minimum = Infinity;
    for (const {mesh,i} of pads) {
      mesh.getVertexPosition(i,vertex).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
      minimum = Math.min(minimum,vertex.y - TABLE_HEIGHT);
    }
    return minimum;
  };
}

for (const local of [false, true]) test((local ? 'Turi' : 'Opponent') +
  ' follows the actual Texas cards and moving chip through a rotated, scaled seat', async t => {
  const arena = new T.Group(), group = new T.Group();
  arena.position.set(-4, .7, 1);
  arena.rotation.y = -.77;
  arena.scale.setScalar(1.32);
  const index = local ? 3 : 5;
  const seat = { ...seatSurface(index, 7), group, index };
  group.position.copy(seat.forward).multiplyScalar(3.31).setY(.698);
  group.lookAt(0,.698,0);
  arena.add(group);
  const layout = { targetHeight: 1.31625 * 2.7 * 1.14, seatTop: .131625 };
  let bones, pose;
  if (local) {
    const host = createTexasTuriSeat({ ...layout, chairWidth: 1.31625, seatHeight: .324,
      seatedZOffset: .065, load: () => load(TURI_MODEL_URL), saveData: false });
    t.after(() => host.dispose());
    bones = (await host.setPlayers([seat], [{ isHuman: true }])).bones;
    const camera = new T.PerspectiveCamera();
    pose = now => host.update(camera, Math.PI, now / 1000, false);
  } else {
    const template = await load(texasModels.chess);
    const actor = createOpponent(template, { id: 'chess', model: 'chess', build: 1, preserveMaterials: true },
      { ...layout, lower: -1.2, inward: .08 });
    group.add(actor.root);
    actor.root.position.y += layout.seatTop;
    bones = actor.bones;
    pose = now => actor.pose(seat,now,false);
    t.after(() => releaseModel(template, actor.root));
  }
  seat.cardMeshes = [0,1].map(i => {
    const mesh = new T.Object3D();
    arena.add(mesh);
    placeCard(mesh,holePosition(seat,i),seat.forward);
    return mesh;
  });
  const clearance = skinClearance(arena, bones);
  const joint = name => arena.worldToLocal(bones.get(name).getWorldPosition(point()));
  const side = ['right', 'left'];
  const pad = (i, digit = 'index') => joint(side[i] + 'hand' + digit + '4');
  const edge = i => arena.worldToLocal(seat.cardMeshes[i].localToWorld(point().set(0, -CARD_H / 2 + .025, 0)));
  const shoulder = bones.get('rightshoulder');
  const rest = shoulder.quaternion.clone();
  if (local) {
    peekHand(seat);
    assert.equal(seat.pokerAction, 'INSPECT');
  } else runTexasCharacterPoseAction(seat,'CARDS');
  const frame = age => {
    const now = seat.pokerActionAt + age;
    updateTexasCardPeek(seat, now, false);
    pose(now);
  };
  for (const age of local ? [250,380,510,850,1190,1320,1450] : [340,405,466,584,680]) {
    frame(age);
    if (local) assert.ok(clearance(age === 850 ? seat.cardMeshes : null) > -.002, 'skinned fingertips above felt at ' + age);
    for (const i of [0,1]) {
      assert.ok(pad(i).distanceTo(edge(i)) < .025, 'both index pads stay on the moving card edges');
      assert.ok(pad(i,'thumb').distanceTo(pad(i)) < .063, 'thumb closes on the card');
      assert.ok(pad(i,'thumb').y > TABLE_HEIGHT, 'thumb stays above cloth');
      assert.ok(joint('head').y > joint(side[i] + 'hand').y + .1);
    }
  }
  const {contact,release,separation} = TEXAS_FOLD_TIMING;
  frame(local ? TEXAS_INSPECT_TIMING.lift : 490);
  runTexasCharacterPoseAction(seat,'FOLD');
  frame(contact + separation);
  assert.ok(clearance() > -.002, 'both hands clear the felt at fold');
  for (const i of [0,1]) {
    assert.ok(pad(i).distanceTo(edge(i)) < .025, 'fold takes over from the lifted pose');
    assert.ok(seat.cardMeshes[i].position.distanceTo(holePosition(seat,i)) < 1e-8);
  }
  frame(release + separation);
  assert.ok(pad(1).distanceTo(edge(1)) < .025);
  assert.ok(pad(0).y > pad(1).y + .01, 'first hand lifts before second');
  frame(TEXAS_FOLD_TIMING.duration + 5);
  assert.ok(shoulder.quaternion.angleTo(rest) < .001);

  runTexasCharacterPoseAction(seat,'CHECK');
  for (const age of [180, 346]) {
    frame(age);
    const height = clearance();
    assert.ok(height > -.002 && height < .012, 'skin makes light contact on a check at ' + height);
  }

  const factory = chipFactory(t);
  const rack = { perRow: 3, spacing: CHIP_PITCH, rowSpacing: CHIP_PITCH, jitter: 0,
    forward: seat.forward, right: seat.right };
  const {pickup,release:handoff,settle} = TEXAS_CHIP_TIMING;
  for (const amount of [1,145,187,10999]) {
    runTexasCharacterPoseAction(seat,'CHIP');
    assert.equal(seat.wagerGrip, null);
    factory.animateTransfer(amount,{
      scene: arena, start: seat.chipAnchor, mid: texasChipReleasePoint(seat), end: seat.betAnchor,
      startLayout: rack, midLayout: rack, startLift: factory.chipHeight, compactCarry: true,
      contactTiming: { ...TEXAS_CHIP_TIMING, startedAt: seat.pokerActionAt },
      onGrip: grip => { seat.wagerGrip = grip; }
    });
    const chip = arena.children.find(m => m.position === seat.wagerGrip.point);
    assert.ok(chip);
    for (const age of [pickup,pickup + 22,pickup + 60,380,handoff]) {
      const time = seat.pokerActionAt + age;
      factory.update(.016,time);
      pose(time);
      const edge = chip.position.clone().addScaledVector(seat.forward,chip.geometry.parameters.radiusTop);
      const error = pad(0).distanceTo(edge);
      assert.ok(error < .029, 'contact missed by ' + error + ' at ' + age + 'ms for wager ' + amount);
      assert.ok(pad(0).y > TABLE_HEIGHT);
    }
    factory.update(.016,seat.pokerActionAt + settle);
    pose(seat.pokerActionAt + settle);
    assert.equal(chip.parent,null);
    assert.ok(shoulder.quaternion.angleTo(rest) < .001);
  }
});
