import { configureTuriLoader } from '../webapp/src/games/shared/careerTuri.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';
import { createChipFactory } from '../webapp/src/utils/chips3d.js';
import { texasChipStyle } from '../webapp/src/pages/Games/shared/texasChips.js';
import { createOpponent, runTexasCharacterPoseAction, texasModels } from '../webapp/src/pages/Games/shared/texasOpponents.js';
import { createTexasTuriSeat } from '../webapp/src/pages/Games/shared/texasTuriSeat.js';
import { advanceTexasContactSound, queueTexasContactSound, releaseModel } from '../webapp/src/pages/Games/shared/texasSeatAssets.js';
import {
  CARD_D, CARD_H, CARD_W, CHIP_PITCH, TABLE_HEIGHT, TABLE_RADIUS, TEXAS_CHIP_TIMING, TEXAS_FOLD_TIMING,
  TEXAS_INSPECT_TIMING, TEXAS_CARDS_TIMING, seatSurface, texasChipReleasePoint, peekHand, updateTexasCardPeek,
  holePosition, placeCard
} from '../webapp/src/pages/Games/shared/texasSurface.js';

const point = () => new T.Vector3();
async function load(path) {
  const loader = configureTuriLoader(new GLTFLoader());
  loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: async () => new T.Texture() }));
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
  const factory = createChipFactory(null, { cardWidth: CARD_W, style: texasChipStyle });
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
  const pads = [], sleeves = [];
  const forearms = new Set([bones.get('leftforearm'), bones.get('rightforearm')]);
  arena.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    const {skinWeight,skinIndex} = mesh.geometry.attributes;
    for (let i=0; i<skinWeight.count; i++) {
      const primary = mesh.skeleton.bones[skinIndex.getX(i)];
      if (forearms.has(primary)) sleeves.push({mesh,i});
      for (let j=0; j<4; j++) {
        if (skinWeight.getComponent(i,j) > .1 && digits.has(mesh.skeleton.bones[skinIndex.getComponent(i,j)])) {
          pads.push({mesh,i});
          break;
        }
      }
    }
  });
  assert.ok(pads.length > 0);
  assert.ok(sleeves.length > 0);
  return (raisedCards = null, touch = null, rail = false) => {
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
    if (touch) {
      for (const [digit, distance] of Object.entries(touch)) {
        const bone = bones.get(digit + '3');
        let gap = Infinity;
        for (const {mesh,i} of pads) {
          const primary = mesh.geometry.attributes.skinIndex.getX(i);
          if (mesh.skeleton.bones[primary] !== bone) continue;
          mesh.getVertexPosition(i,vertex).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
          gap = Math.min(gap, distance(vertex));
        }
        // The index bears the load. The companion finger follows within
        // two card thicknesses, including the shorter Chess glove.
        const tolerance = digit.endsWith('middle') ? 2 * CARD_D : CARD_D;
        assert.ok(gap > -.002 && gap < tolerance, digit + ' skin contact ' + gap);
      }
    }
    if (rail) {
      let sleeveGap = Infinity;
      for (const {mesh,i} of sleeves) {
        mesh.getVertexPosition(i,vertex).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
        if (Math.hypot(vertex.x, vertex.z) < TABLE_RADIUS) {
          sleeveGap = Math.min(sleeveGap, vertex.y - TABLE_HEIGHT);
        }
      }
      assert.ok(sleeveGap > -.002, 'sleeve crosses the rail by ' + -sleeveGap);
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
  const tap = vertex => vertex.y - TABLE_HEIGHT;
  const relaxed = local ? { lefthandindex: tap, righthandindex: tap } : { lefthandmiddle: tap, righthandmiddle: tap };
  // A rig can first appear while the cards are already lifted. Cache
  // contact only after the leaned torso settles, then refit on seat moves.
  frame(local ? 850 : 515);
  for (const radius of [3.31, 3.034, 3.424, 3.31]) {
    group.position.copy(seat.forward).multiplyScalar(radius).setY(.698);
    const { duration } = local ? TEXAS_INSPECT_TIMING : TEXAS_CARDS_TIMING;
    frame(duration + 60);
    const level = clearance(null, relaxed, true);
    assert.ok(level > -.002 && level < .004, 'resting pads meet the rail ' + level);
    const start = side.map((_,i) => pad(i));
    for (const p of start) {
      const depth = p.dot(seat.forward);
      assert.ok(depth > 1.9 && depth < 2.15, 'resting hand behind the rack');
    }
    frame(local ? 125 : 799);
    const travel = clearance(null, null, true);
    assert.ok(travel > .05 && travel < .14, 'fingers pass low over the rail ' + travel);
    for (const at of [1, duration - 1]) {
      frame(at);
      for (const [i,p] of start.entries()) assert.ok(p.distanceTo(pad(i)) < .005, 'steady transition at ' + at);
    }
  }
  for (const age of local ? [250,380,510,850,1190,1320,1450] : [340,405,466,584,680]) {
    frame(age);
    const pinched = local ? [380, 510, 850, 1190, 1320].includes(age) : [466, 584].includes(age);
    assert.ok(clearance(pinched ? seat.cardMeshes : null) > -.002, 'skinned fingertips above felt at ' + age);
    for (const i of [0,1]) {
      assert.ok(pad(i).distanceTo(edge(i)) < .025, 'both index pads stay on the moving card edges');
      assert.ok(pad(i,'thumb').distanceTo(pad(i)) < .063, 'thumb closes on the card');
      assert.ok(pad(i,'thumb').y > TABLE_HEIGHT, 'thumb stays above cloth');
      assert.ok(joint('head').y > joint(side[i] + 'hand').y + .1);
    }
  }
  const {contact,release,separation} = TEXAS_FOLD_TIMING;
  const inspect = local ? 'INSPECT' : 'CARDS';
  for (const action of ['CHIP', 'CHECK', 'FOLD']) {
    runTexasCharacterPoseAction(seat, inspect);
    frame(local ? TEXAS_INSPECT_TIMING.lift : 490);
    const fingers = () => [pad(0), pad(1), pad(0, 'thumb'), pad(1, 'thumb')];
    let previous = fingers();
    runTexasCharacterPoseAction(seat, action);
    const { lower } = seat.regrip;
    const deadline = action === 'CHIP' ? TEXAS_CHIP_TIMING.pickup : action === 'CHECK' ? 170 : contact;
    for (let age = 0; age < deadline; age += 8) {
      frame(age);
      const current = fingers();
      for (let index = 0; index < current.length; index++) {
        const travel = current[index].distanceTo(previous[index]);
        assert.ok(travel < (age ? .10 : .001), action + ' teleported digit ' + index + ' by ' + travel);
      }
      assert.ok(clearance() > -.002, action + ' crosses the felt at ' + age);
      if (age <= lower) {
        for (const i of [0,1]) assert.ok(pad(i).distanceTo(edge(i)) < .025, 'hinge and pads lower together');
      }
      previous = current;
    }
    frame(deadline);
    assert.equal(seat.shownCardAngle, 0);
    if (action === 'CHECK') clearance(null, { righthandindex: p => p.y - TABLE_HEIGHT });
    if (action === 'CHIP') assert.ok(pad(0).distanceTo(seat.chipAnchor) < .07);
  }
  frame(contact);
  const approach = joint('righthand');
  frame(contact + separation);
  assert.ok(clearance() > -.002, 'both hands clear the felt at fold');
  for (const i of [0,1]) {
    assert.ok(pad(i).distanceTo(edge(i)) < .025, 'fold takes over from the lifted pose');
    assert.ok(seat.cardMeshes[i].position.distanceTo(holePosition(seat,i)) < 1e-8);
  }
  const onCard = vertex => vertex.y - TABLE_HEIGHT - CARD_D;
  clearance(null, { righthandindex: onCard, lefthandindex: onCard });
  frame(release);
  assert.ok(joint('righthand').y > approach.y + .03, 'wrist loads before pushing the card');
  clearance(null, { righthandindex: onCard });
  frame(release + separation);
  assert.ok(pad(1).distanceTo(edge(1)) < .025);
  assert.ok(pad(0).y > pad(1).y + .01, 'first hand lifts before second');
  frame(TEXAS_FOLD_TIMING.duration + 5);
  assert.ok(shoulder.quaternion.angleTo(rest) < .001);

  const brace = { lefthandindex: tap, lefthandmiddle: tap };
  const support = () => {
    const depth = pad(1).dot(seat.forward);
    assert.ok(depth > seat.cardAnchor.dot(seat.forward) + CARD_H / 2 && depth < 2.1, 'brace behind the cards');
  };
  runTexasCharacterPoseAction(seat,'CHECK');
  let planted;
  for (const age of [180, 255, 346]) {
    frame(age);
    support();
    planted ??= pad(1);
    assert.ok(pad(1).distanceTo(planted) < .001, 'support does not bounce with the tapping hand');
    if (age === 255) {
      clearance(null, brace);
      assert.ok(pad(0).y > TABLE_HEIGHT + .075, 'index rebounds above the rail');
      continue;
    }
    const height = clearance(null, { ...brace, righthandindex: tap, righthandmiddle: tap }, true);
    assert.ok(height > -.002 && height < .012, 'skin makes light contact on a check at ' + height);
    assert.ok(pad(0).dot(seat.forward) < 2.1, 'taps are visible on the playing surface');
  }

  group.position.copy(seat.forward).multiplyScalar(3.424).setY(.698);
  frame(180);
  clearance(null, { ...brace, righthandindex: tap, righthandmiddle: tap }, true);

  const factory = chipFactory(t);
  const rack = { perRow: 3, spacing: CHIP_PITCH, rowSpacing: CHIP_PITCH, jitter: 0,
    forward: seat.forward, right: seat.right };
  const {pickup,release:handoff,settle} = TEXAS_CHIP_TIMING;
  // The 4-seat hexagon puts the side chairs farther out than the
  // end seats. Neither elbow may pull the pads off a small wager.
  for (const [amount, radius] of [[1, 3.31], [145, 3.31], [187, 3.31], [10999, 3.31],
    [1, 3.424], [187, 3.034]]) {
    group.position.copy(seat.forward).multiplyScalar(radius).setY(.698);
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
    const { radius: rim, height } = seat.wagerGrip;
    const onChip = vertex => {
      const delta = vertex.sub(chip.position);
      return Math.max(Math.abs(delta.y) - height / 2, Math.hypot(delta.x, delta.z) - rim);
    };
    for (const age of [pickup,pickup + 22,pickup + 60,380,handoff]) {
      const time = seat.pokerActionAt + age;
      factory.update(.016,time);
      pose(time);
      const edge = chip.position.clone().addScaledVector(seat.forward,chip.geometry.parameters.radiusTop);
      const error = pad(0).distanceTo(edge);
      assert.ok(error < .029, 'contact missed by ' + error + ' at ' + age + 'ms for wager ' + amount);
      assert.ok(pad(0).y > TABLE_HEIGHT);
      support();
      const level = clearance(null, { ...brace, righthandindex: onChip, righthandmiddle: onChip }, true);
      assert.ok(level > -.002, 'wager crosses the felt at ' + age);
    }
    const released = handoff + 65;
    factory.update(.016,seat.pokerActionAt + released);
    pose(seat.pokerActionAt + released);
    assert.ok(pad(0).y > chip.position.y + .05, 'index lifts clear after release');
    factory.update(.016,seat.pokerActionAt + settle);
    pose(seat.pokerActionAt + settle);
    assert.ok(!chip.parent, 'chip detaches after transfer at ' + seat.pokerActionAt + 'ms');
    assert.ok(shoulder.quaternion.angleTo(rest) < .001);
  }
});

test('contact sounds follow the pose clock once, coalesce skipped taps and cancel on interruption', () => {
  const seat = { pokerAction: 'CHECK', pokerActionAt: 1000 };
  const sounds = [];
  const step = age => advanceTexasContactSound(seat, seat.pokerActionAt + age, name => sounds.push(name));
  queueTexasContactSound(seat, 'knock');
  step(169);
  assert.deepEqual(sounds, []);
  step(170);
  step(180);
  step(337);
  assert.deepEqual(sounds, ['knock']);
  step(338);
  step(356);
  assert.deepEqual(sounds, ['knock', 'knock']);
  queueTexasContactSound(seat, 'knock');
  step(371);
  assert.equal(sounds.length, 3);
  queueTexasContactSound(seat, 'knock');
  step(1000);
  assert.equal(sounds.length, 3);
  for (const [action, sound, contact] of [
    ['CHIP', 'allIn', TEXAS_CHIP_TIMING.pickup], ['FOLD', 'fold', TEXAS_FOLD_TIMING.contact]
  ]) {
    seat.pokerAction = action;
    queueTexasContactSound(seat, sound);
    step(contact - 1);
    assert.notEqual(sounds.at(-1), sound);
    step(contact);
    assert.equal(sounds.at(-1), sound);
    queueTexasContactSound(seat, sound);
    seat.pokerActionAt += 100;
    const count = sounds.length;
    step(contact);
    assert.equal(sounds.length, count);
  }
});
