import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { readPoolRoyalMetrics } from '../scripts/read-pool-royal-metrics.mjs';
import { readSnookerViewMetrics } from '../scripts/read-snooker-view-metrics.mjs';
import { selectedPlayerUrl } from '../webapp/src/games/tiranastreets-november/playerCatalog.mjs';
import { turiGroundCadence } from '../webapp/src/games/tiranastreets-november/street-career/groundMotion.mjs';
import { MOTOR } from '../webapp/src/games/tiranastreets-november/street-career/playerCore.mjs';
import { BILLIARDS_REFERENCE_HEIGHT } from '../webapp/src/pages/Games/shared/poolRoyalTuri.ts';
import { HumanModelLoader } from '../webapp/src/games/tiranastreets/HumanModelLoader.ts';
import { createPoolRoyalCue } from '../webapp/src/pages/Games/shared/createPoolRoyalCue.ts';
import { PoolRoyalHumanPlayers } from '../webapp/src/pages/Games/shared/PoolRoyalHumanPlayers.ts';
import { bridgeCueClearance } from '../webapp/src/pages/Games/shared/poolRoyalPlayerPose.ts';
import { listArenaCharacters } from '../webapp/src/config/arenaCivilianCharacters.mjs';
import { createBilliardOpponent } from '../webapp/src/pages/Games/shared/billiardOpponent.mjs';
import { CFG } from '../webapp/src/pages/Games/shared/poolRoyalReferenceHuman.ts';
import { loadPoseModel } from './fixtures/poolRoyalPoseTrace.mjs';

const point = bone => bone.getWorldPosition(new THREE.Vector3());

// Check deformed fingertips against the rendered cylinder. Joint centres alone
// can miss a floating thumb or a shaft that passes through the palm.
function checkGripSkin(human, origin, axis, radius, unit, side = 'right') {
  const digits = human[side + 'Fingers'];
  const hand = new Set([human.bones[side + 'Hand'], ...digits]);
  const gaps = new Map(digits.filter(b => b.name.endsWith('3')).map(b => [b, Infinity]));
  assert.equal(gaps.size, 5);
  const p = new THREE.Vector3();
  let closest = Infinity;
  human.model.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    for (let i = 0; i < skinIndex.count; i++) {
      let slot = 0;
      for (let j = 1; j < 4; j++) {
        if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, slot)) slot = j;
      }
      const bone = mesh.skeleton.bones[skinIndex.getComponent(i, slot)];
      if (!hand.has(bone)) continue;
      mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld).sub(origin);
      const gap = (p.cross(axis).length() - radius) / unit;
      closest = Math.min(closest, gap);
      if (gaps.has(bone)) gaps.set(bone, Math.min(gaps.get(bone), gap));
    }
  });
  assert.ok(closest > -.001, 'less than a millimetre of skin compression');
  for (const [bone, gap] of gaps) assert.ok(gap < .001, bone.name + ' touches the handle');
}

async function loadTuri(t) {
  const loader = new HumanModelLoader();
  t.after(() => loader.dispose());
  loader.register(() => ({ name: 'TestTextures', loadTexture: () => Promise.resolve(null) }));
  loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: async () => new THREE.Texture() }));
  const data = await readFile(new URL('../webapp/public' + selectedPlayerUrl(), import.meta.url));
  const turi = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  turi.scene.animations = turi.animations;
  return turi;
}

test('both live skeletons carry Pool and Snooker cues with closed fingers and a relaxed wrist', async t => {
  const turi = await loadTuri(t);
  const model = await loadPoseModel();
  for (const game of ['pool', 'snooker']) {
    const snooker = game === 'snooker';
    const m = snooker ? await readSnookerViewMetrics() : await readPoolRoyalMetrics();
    const stick = new THREE.Group();
    const wood = createPoolRoyalCue({ ballRadius: m.ballR, length: m.cueLength, tipRadius: m.ballR * .009 / .0525, snooker });
    stick.add(wood.body);
    const scene = new THREE.Scene();
    const players = new PoolRoyalHumanPlayers(scene, {
      ...m, liveEquipment: game, realisticMovement: true, model,
      targetHeight: snooker ? (m.clothY - m.floorY) * 1.88 : undefined,
      localPlayer: { seat: 'A', modelUrl: selectedPlayerUrl(), model: turi.scene },
      carryCue: { stick, tip: wood.tipLocal, butt: wood.buttLocal }
    });
    t.after(() => players.dispose());
    assert.ok(await players.ready);
    const unit = players.referenceScale * CFG.humanScale;
    const frame = {
      activeSeat: 'A', state: 'idle', cueBall: new THREE.Vector3(0, m.ballY, m.playL / 4),
      aimForward: new THREE.Vector3(0, 0, -1), power: 0, nowMs: 0
    };
    players.update(1 / 60, frame);
    frame.activeSeat = 'B';
    frame.state = 'dragging';
    for (let i = 1; i <= 20; i++) {
      frame.nowMs = i * 1000 / 60;
      players.update(1 / 60, frame);
    }
    scene.updateMatrixWorld(true);
    assert.ok(players.walking);
    const local = players.players[0];
    assert.ok(local.walk, 'the Turi carry layer uses the authored Walk');
    assert.equal(players.players[1].walk, undefined);
    const walk = turi.animations.find(clip => clip.name === 'Walk');
    assert.ok(local.walk.weight > .93, game + ' local walk blended in');
    const sample = walk.tracks.find(track => track.name === 'mixamorigLeftLeg.quaternion')
      .InterpolantFactoryMethodLinear();
    const actual = local.human.bones.leftLowerLeg.quaternion;
    const expected = new THREE.Quaternion().fromArray(sample.evaluate(local.walk.time)).normalize();
    assert.ok(actual.angleTo(expected) < .07, 'knee follows the authored clip');
    assert.ok(local.movement.velocity.length() > 1.85 * CFG.scale,
      'brisk approach on both tables after a third of a second');
    let hands;
    local.human.model.traverse(object => {
      if (object.material?.name === 'Turi original hands') hands = object.material;
    });
    assert.ok(hands.map && hands.normalMap, 'uses Turi’s authored skin and normal maps');
    assert.ok(Math.abs(hands.normalScale.x) >= .85 && Math.abs(hands.normalScale.y) >= .85);
    assert.ok(hands.roughness >= .55 && hands.roughness < .75);
    const units = CFG.humanScale * BILLIARDS_REFERENCE_HEIGHT / MOTOR.standing;
    const initialTime = local.walk.time;
    players.update(1 / 60, { ...frame, nowMs: 350 });
    scene.updateMatrixWorld(true);
    const speed = local.movement.velocity.length() / units;
    assert.ok(Math.abs(local.walk.time - initialTime -
      turiGroundCadence(speed, walk.name, walk.duration) / 60) < 1e-7);
    const pointOnSole = new THREE.Vector3();
    const supportHeight = Math.min(...local.feet.feet.flatMap(f => f.support.map(({mesh,vertex}) =>
      mesh.getVertexPosition(vertex, pointOnSole).applyMatrix4(mesh.matrixWorld).y)));
    assert.ok(Math.abs(supportHeight - m.floorY) < .01 * unit, 'boots meet the floor');
    for (const { seat, human, grip } of players.players) {
      const cue = players.group.getObjectByName('BilliardCueInHand-' + seat);
      assert.ok(cue.visible);
      const origin = cue.localToWorld(wood.buttLocal.clone());
      const axis = cue.localToWorld(wood.tipLocal.clone()).sub(origin).normalize();
      assert.ok(axis.y > .95, 'tip upright');
      const wrist = point(human.bones.rightHand);
      const forearm = wrist.clone().sub(point(human.bones.rightLowerArm));
      const middle = point(human.rightFingers.find(b => b.name.endsWith('Middle1')));
      const along = middle.clone().sub(origin).dot(axis);
      assert.ok(along > 0 && along < .35 * m.cueLength, 'fingers are on the wooden butt');
      assert.ok(forearm.angleTo(middle.sub(wrist)) < THREE.MathUtils.degToRad(25), 'relaxed carry');
      checkGripSkin(human, origin, axis, m.ballR * .025 / .0525, unit);

      // Exceed the arm span in the detached solver space. Even for an
      // exactly vertical cue, the returned centre must follow the fingers.
      human.modelRoot.removeFromParent();
      human.modelRoot.updateMatrixWorld(true);
      const target = human.root.position.clone().add(new THREE.Vector3(0, 3 * CFG.humanScale, 0));
      const up = new THREE.Vector3(0, 1, 0);
      const radius = m.ballR * .025 / .0525 / players.referenceScale;
      const actual = grip(target, up, radius, 0);
      assert.ok(actual.axis.dot(up) > .99999);
      assert.ok(actual.center.distanceTo(target) > .5 * CFG.humanScale);
      const length = point(human.bones.rightHand).distanceTo(point(human.bones.rightLowerArm));
      assert.ok(Math.abs(length - forearm.length() / players.referenceScale) < 1e-5);
      checkGripSkin(human, actual.center, actual.axis, radius, CFG.humanScale);
      players.group.add(human.modelRoot);
    }
  }
});

async function forEachLocalTable(t, check) {
  const turi = await loadTuri(t);
  const model = await loadPoseModel();
  for (const game of ['pool', 'snooker']) {
    const snooker = game === 'snooker';
    const m = snooker ? await readSnookerViewMetrics() : await readPoolRoyalMetrics();
    const cueRadius = m.ballR * .009 / .0525;
    const wood = createPoolRoyalCue({ ballRadius: m.ballR, length: m.cueLength, tipRadius: cueRadius, snooker });
    const stick = new THREE.Group();
    stick.add(wood.body);
    const scene = new THREE.Scene();
    const players = new PoolRoyalHumanPlayers(scene, {
      ...m, liveEquipment: game, realisticMovement: !snooker, model,
      targetHeight: snooker ? (m.clothY - m.floorY) * 1.88 : undefined,
      localPlayer: { seat: 'A', modelUrl: selectedPlayerUrl(), model: turi.scene },
      carryCue: { stick, tip: wood.tipLocal, butt: wood.buttLocal }
    });
    t.after(() => players.dispose());
    assert.ok(await players.ready);
    const unit = players.referenceScale * CFG.humanScale;
    await check({ game, m, players, scene, unit, cueRadius });
  }
}

test('fine aim near a ball eases the bridge fingers without lifting the cue or delaying a shot', async t => {
  await forEachLocalTable(t, ({ game, m, players, scene, unit, cueRadius }) => {
    const actor = players.players[0], human = actor.human;
    const cueBall = new THREE.Vector3(0, m.ballY, .295 * m.playL);
    // Place the object ball on the thumb side, where it can change the
    // spread without actually obstructing the shaft or displacing the palm.
    const anchor = cueBall.clone().add(new THREE.Vector3(
      -CFG.bridgeHandSide * players.referenceScale,
      CFG.bridgePalmTableLift * players.referenceScale - m.ballR,
      CFG.bridgeHandBackFromBall * players.referenceScale + .07 * unit
    ));
    const obstacle = anchor.clone().setY(m.ballY);
    const joint = human.leftFingers.find(b => b.name.endsWith('Middle1'));
    const tip = human.leftFingers.find(b => b.name.endsWith('Middle4'));
    let nowMs = 0;
    function sample(clearance, yaw = 0, hz = 60, striking = false) {
      obstacle.x = anchor.x + Math.sqrt((m.ballR + clearance * unit) ** 2 - (anchor.y - m.ballY) ** 2);
      const aimForward = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
      const cueTip = cueBall.clone().addScaledVector(aimForward, -m.ballR);
      const cueBack = cueTip.clone().addScaledVector(aimForward, -m.cueLength);
      cueBack.y += .025 * m.cueLength;
      nowMs += 1000 / hz;
      players.update(1 / hz, {
        activeSeat: 'A', state: striking ? 'striking' : 'dragging', cueBall, aimForward,
        cueBack, cueTip, cueRadius, power: .2, nowMs, bridgeRailY: m.clothY + m.railH,
        bridgeBounds: { halfWidth: m.playW / 2, halfLength: m.playL / 2 },
        bridgeObstacles: [{ position: cueBall, radius: m.ballR }, { position: obstacle, radius: m.ballR }]
      });
      scene.updateMatrixWorld(true);
      const gap = bridgeCueClearance(human, { back: cueBack, tip: cueTip, radius: cueRadius }) / unit;
      assert.ok(gap >= 0 && gap < .001, game + ' cue clearance ' + gap);
      assert.ok(actor.handClear && (striking || players.readyToShoot), game + ' bridge planted');
      return { pad: point(tip), knuckle: joint.quaternion.clone().normalize() };
    }
    for (const hz of [30, 60, 120]) {
      for (const edge of [.12, .16]) {
        const before = sample(edge, -.001, hz);
        const after = sample(edge, .001, hz);
        assert.ok(before.pad.distanceTo(after.pad) < .005 * unit, game + ' fingertip jump at ' + edge);
        assert.ok(before.knuckle.angleTo(after.knuckle) < .05, game + ' knuckle snap at ' + edge);
      }
    }
    const compact = sample(.119), open = sample(.161), mid = sample(.14);
    const range = compact.knuckle.angleTo(open.knuckle);
    assert.ok(range > .4, game + ' retains the full finger spread');
    for (const pose of [compact, open]) {
      assert.ok(Math.abs(pose.knuckle.angleTo(mid.knuckle) - range / 2) < .01, game + ' continuous spread');
    }
    const hit = sample(.18, 0, 60, true);
    assert.ok(hit.pad.distanceTo(mid.pad) < .0001 * unit, game + ' frozen at impact');
  });
});

test('on an inward walk the rounded end of the carried cue stays above the rail', async t => {
  await forEachLocalTable(t, ({ game, m, players, scene, cueRadius, unit }) => {
    const actor = players.players[0];
    const cue = scene.getObjectByName('BilliardCueInHand-A');
    const cap = cue.children.find(mesh => mesh.geometry?.type === 'SphereGeometry');
    const railY = m.clothY + m.railH;
    const aimForward = new THREE.Vector3(1, 0, 0);
    const cueBall = new THREE.Vector3(.18 * m.playW, m.ballY, .26 * m.playL);
    const frame = { activeSeat: 'A', state: 'idle', cueBall, aimForward, power: .3, nowMs: 0,
      bridgeRailY: railY, bridgeBounds: { halfWidth: m.playW / 2, halfLength: m.playL / 2 } };
    players.update(1 / 30, frame);
    cueBall.z *= -1;
    const cueTip = cueBall.clone().addScaledVector(aimForward, -m.ballR);
    const cueBack = cueTip.clone().addScaledVector(aimForward, -m.cueLength);
    let crossed = 0, inset;
    for (let i = 1; i <= 150; i++) {
      players.update(1 / 30, { ...frame, state: 'dragging', cueTip, cueBack, cueRadius, nowMs: i * 1000 / 30 });
      if (players.atTable) break;
      if (actor.carry.weight !== 0 || actor.movement.velocity.lengthSq() < .01) continue;
      const grip = actor.carry.center.distanceTo(actor.carry.back);
      inset ??= grip;
      assert.ok(Math.abs(grip - inset) < 1e-6, game + ' holds the cue without sliding it through the fingers');
      const center = point(cap);
      if (Math.abs(center.x) >= m.tableW / 2 || Math.abs(center.z) >= m.tableL / 2) continue;
      const radius = cap.geometry.parameters.radius * cap.getWorldScale(new THREE.Vector3()).x;
      assert.ok(center.y - radius > railY, game + ' butt clears the rail');
      assert.ok(grip * players.referenceScale > .08 * unit, game + ' fingers stay above the butt');
      crossed++;
    }
    assert.ok(crossed > 8 && players.atTable, game + ' crosses the rail, then reaches the shot');
  });
});

test('Turi steps back facing the next shot without playing the forward walk', async t => {
  await forEachLocalTable(t, ({ game, m, players, cueRadius }) => {
    const actor = players.players[0];
    const aimForward = new THREE.Vector3(-1, 0, 0);
    const cueBall = new THREE.Vector3(0, m.ballY, 0);
    const frame = { activeSeat: 'A', state: 'idle', cueBall, aimForward, power: .3, nowMs: 0 };
    players.update(1 / 30, frame);
    const start = actor.movement.root.clone();
    cueBall.x = .24 * m.playW;
    const cueTip = cueBall.clone().addScaledVector(aimForward, -m.ballR);
    const cueBack = cueTip.clone().addScaledVector(aimForward, -m.cueLength);
    let stepping = false;
    for (let i = 1; i <= 48; i++) {
      players.update(1 / 30, { ...frame, state: 'dragging', cueTip, cueBack, cueRadius, nowMs: i * 1000 / 30 });
      if (actor.movement.velocity.x > 0) {
        assert.ok(Math.abs(actor.human.yaw - Math.PI / 2) < .02, game + ' faces the shot');
        assert.equal(actor.walk.weight, 0, game + ' uses the planted feet');
        assert.ok(actor.carry.axis.y > .95, game + ' carries the cue upright');
        if (actor.feet.feet.some(foot => foot.progress < 1)) stepping = true;
      }
      if (players.readyToShoot) break;
    }
    assert.ok(stepping && actor.movement.root.x - start.x > .2 * CFG.humanScale, game + ' takes a step back');
    assert.ok(players.readyToShoot, game + ' settles both feet and addresses the cue');
  });
});

test('Turi lifts his bridge over the rail and picks it up from the shot as the white rolls away', async t => {
  await forEachLocalTable(t, ({ game, m, players, scene, unit, cueRadius }) => {
    const ball = new THREE.Vector3(0, m.ballY, m.playL * .295);
    const forward = new THREE.Vector3(0, 0, -1);
    const tip = ball.clone().addScaledVector(forward, -m.ballR);
    const back = tip.clone().addScaledVector(forward, -m.cueLength);
    back.y += .025 * m.cueLength;
    const actor = players.players[0];
    const hand = actor.human.bones.leftHand;
    // Turi's authored Thumb is the supporting index finger.
    const index = actor.human.leftFingers.find(joint => joint.name.endsWith('Thumb4'));
    for (const fps of [60, 30]) {
      let wrist, pad, rotation, planted;
      for (let i = 0; i < fps; i++) {
        const time = i / fps;
        const state = !i || time >= .6 ? 'idle' : time < .5 ? 'dragging' : 'striking';
        const cueBall = ball.clone().addScaledVector(forward, Math.max(0, time - .6) * unit * 2);
        players.update(1 / fps, {
          activeSeat: 'A', state, cueBall, aimForward: forward, power: .3, nowMs: time * 1000,
          cueBack: back, cueTip: tip, cueRadius, bridgeRailY: m.clothY + m.railH,
          bridgeBounds: { halfWidth: m.playW / 2, halfLength: m.playL / 2 },
          bridgeObstacles: [{ position: cueBall, radius: m.ballR }]
        });
        scene.updateMatrixWorld(true);
        const nextWrist = point(hand), nextPad = point(index);
        const nextRotation = hand.getWorldQuaternion(new THREE.Quaternion());
        const label = game + ' ' + fps + 'Hz frame ' + i;
        assert.ok(actor.handClear, label + ' clears the table and balls');
        if (wrist) {
          assert.ok(wrist.distanceTo(nextWrist) < 6 * unit / fps, label + ' wrist jump');
          assert.ok(pad.distanceTo(nextPad) < 7.5 * unit / fps, label + ' index jump');
          assert.ok(rotation.angleTo(nextRotation) < 21 / fps, label + ' wrist flip');
        }
        if (state === 'striking') {
          if (!planted) {
            const gap = bridgeCueClearance(actor.human, { back, tip, radius: cueRadius }) / unit;
            assert.ok(gap >= 0 && gap < .001, label + ' shaft gap ' + gap);
            planted = nextPad;
          }
          assert.ok(nextPad.distanceTo(planted) < .0001 * unit, label + ' planted bridge');
        }
        wrist = nextWrist;
        pad = nextPad;
        rotation = nextRotation;
      }
      assert.equal(actor.human.poseT, 0);
    }
  });
});

test('both seats reach for the mechanical rest and release it from the planted grip', async t => {
  const turi = await loadTuri(t);
  const model = await loadPoseModel();
  for (const game of ['pool', 'snooker']) {
    const snooker = game === 'snooker';
    const m = snooker ? await readSnookerViewMetrics() : await readPoolRoyalMetrics();
    const cueRadius = m.ballR * .009 / .0525;
    const wood = createPoolRoyalCue({ ballRadius: m.ballR, length: m.cueLength, tipRadius: cueRadius, snooker });
    const stick = new THREE.Group();
    stick.add(wood.body);
    const ball = new THREE.Vector3(0, m.ballY, snooker ? 0 : -.13 * m.playL);
    const aimForward = new THREE.Vector3(0, 0, -1);
    const cueTip = ball.clone().addScaledVector(aimForward, -m.ballR);
    const cueBack = cueTip.clone().addScaledVector(aimForward, -wood.tipLocal.distanceTo(wood.buttLocal));
    cueBack.y += .035 * m.cueLength;
    // Centre-table left-side placement from resolveSnookerReachPlacement.
    // Pool instead fits its own rest from the ball position.
    const support = snooker ? {
      restRadius: .0065 * m.playL / 3.569,
      restGrip: new THREE.Vector3(-7.856, 15.564, 87.441),
      restDirection: new THREE.Vector3(.10858, -.06501, -.99196),
      extensionRear: new THREE.Vector3(0, 13.83, 76.281)
    } : null;
    for (const activeSeat of ['A', 'B']) {
      const scene = new THREE.Scene();
      const players = new PoolRoyalHumanPlayers(scene, {
        ...m, liveEquipment: game, realisticMovement: !snooker, model,
        targetHeight: snooker ? (m.clothY - m.floorY) * 1.88 : undefined,
        localPlayer: { seat: 'A', modelUrl: selectedPlayerUrl(), model: turi.scene },
        carryCue: { stick, tip: wood.tipLocal, butt: wood.buttLocal }
      });
      t.after(() => players.dispose());
      assert.ok(await players.ready);
      const actor = players.players.find(player => player.seat === activeSeat);
      const { leftHand, leftLowerArm } = actor.human.bones;
      const finger = actor.human.leftFingers.find(b => b.name.endsWith('Middle3'));
      const unit = players.referenceScale * CFG.humanScale;
      const fps = activeSeat === 'B' ? 60 : 30;
      let previous, planted;
      for (let i = 0; i < fps; i++) {
        const time = i / fps;
        const state = !i || time >= .6 ? 'idle' : time < .5 ? 'dragging' : 'striking';
        const cueBall = ball.clone().addScaledVector(aimForward, Math.max(0, time - .6) * 2 * unit);
        players.update(1 / fps, {
          activeSeat, state, cueBall, aimForward, cueTip, cueBack, cueRadius, nowMs: time * 1000, power: .3,
          support: state === 'idle' ? null : support,
          bridgeBounds: { halfWidth: m.playW / 2, halfLength: m.playL / 2 },
          bridgeRailY: m.clothY + m.railH, bridgeObstacles: [{ position: cueBall, radius: m.ballR }]
        });
        scene.updateMatrixWorld(true);
        const wrist = point(leftHand), pad = point(finger), elbow = point(leftLowerArm);
        const rotation = leftHand.getWorldQuaternion(new THREE.Quaternion()).normalize();
        const label = game + ' ' + activeSeat + ' frame ' + i;
        assert.ok(actor.handClear, label);
        if (previous) {
          assert.ok(wrist.distanceTo(previous.wrist) < 5 * unit / fps, label + ' wrist jump');
          assert.ok(pad.distanceTo(previous.pad) < 6 * unit / fps, label + ' finger jump');
          assert.ok(elbow.distanceTo(previous.elbow) < 7 * unit / fps, label + ' elbow flip');
          assert.ok(rotation.angleTo(previous.rotation) < 21 / fps, label + ' wrist flip');
        }
        if (state === 'striking') {
          assert.ok(actor.lastRest && players.atTable, label + ' on the rest');
          if (!planted) {
            // Check all five deformed pads on the rendered handle. The
            // left and right hands have different authored skin geometry.
            const pole = actor.reachEquipment?.restPole;
            const origin = snooker ? support.restGrip : point(pole);
            const direction = snooker ? support.restDirection.clone().normalize() :
              new THREE.Vector3(0, 1, 0).applyQuaternion(pole.getWorldQuaternion(new THREE.Quaternion())).normalize();
            const radius = snooker ? support.restRadius : pole.getWorldScale(new THREE.Vector3()).x;
            checkGripSkin(actor.human, origin, direction, radius, unit, 'left');
          }
          planted ??= pad;
          assert.ok(pad.distanceTo(planted) < .0001 * unit, label + ' steady grip');
        }
        if (time === .6) assert.ok(pad.distanceTo(planted) < 1.5 * unit / fps, label + ' release');
        previous = { wrist, pad, elbow, rotation };
      }
      assert.equal(actor.human.poseT, 0);
    }
  }
});

test('all 15 opponents grip and strike on each live table with Turi in either seat', async t => {
  const turi = await loadTuri(t);
  const stored = new Map();
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: key => stored.get(key), setItem: (key, value) => stored.set(key, value)
  }});
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, 'sessionStorage', storage);
    else delete globalThis.sessionStorage;
  });
  const parse = HumanModelLoader.prototype.parseAsync;
  const decoder = t.mock.method(HumanModelLoader.prototype, 'parseAsync', function(data, path) {
    this.register(() => ({ name: 'TestImages', loadTexture: async () => new THREE.Texture() }));
    return parse.call(this, data, path);
  });
  const requests = [];
  const fetcher = t.mock.method(globalThis, 'fetch', async url => {
    requests.push(url);
    return new Response(await readFile(new URL('../webapp/public' + url, import.meta.url)));
  });
  for (const game of ['pool', 'snooker']) {
    const profiles = listArenaCharacters(game + 'royale', 'sport-local-opponent');
    const remaining = new Set(profiles.map(p => p.id));
    assert.equal(remaining.size, 15);
    const snooker = game === 'snooker';
    const m = snooker ? await readSnookerViewMetrics() : await readPoolRoyalMetrics();
    const cueRadius = m.ballR * .009 / .0525;
    const wood = createPoolRoyalCue({ ballRadius: m.ballR, length: m.cueLength, tipRadius: cueRadius, snooker });
    const stick = new THREE.Group();
    stick.add(wood.body);
    stick.position.set(0, m.ballY, m.playL / 4 - wood.tipLocal.z + m.ballR);
    const scene = new THREE.Scene();
    scene.add(stick);
    for (let i = 0; i < profiles.length; i++) {
      const local = i % 2, activeSeat = local ? 'A' : 'B';
      const players = new PoolRoyalHumanPlayers(scene, {
        ...m, liveEquipment: game, realisticMovement: !snooker, exactEyeCamera: true,
        targetHeight: snooker ? (m.clothY - m.floorY) * 1.88 : undefined,
        localPlayer: { seat: local ? 'B' : 'A', modelUrl: selectedPlayerUrl(), model: turi.scene },
        carryCue: { stick, tip: wood.tipLocal, butt: wood.buttLocal }, detailedOpponent: true
      });
      assert.ok(await players.ready);
      assert.ok(players.players[local].walk);
      assert.equal(players.players[local].human.model.userData.playerCharacterId, 'turi');
      const ai = players.players[1 - local];
      const id = ai.human.model.userData.playerCharacterId;
      assert.ok(remaining.delete(id), game + ' rotates through the full roster without repeats');
      assert.equal(requests.at(-1), profiles.find(p => p.id === id).url);
      assert.ok(ai.grip && ai.restHand && ai.feet && ai.carry);
      const cueBack = stick.localToWorld(wood.buttLocal.clone());
      const cueTip = stick.localToWorld(wood.tipLocal.clone());
      const frame = {
        activeSeat, state: 'dragging', cueBall: new THREE.Vector3(0, m.ballY, m.playL / 4),
        aimForward: new THREE.Vector3(0, 0, -1), power: .3, nowMs: 10, cueBack, cueTip, cueRadius,
        bridgeBounds: { halfWidth: m.playW / 2, halfLength: m.playL / 2 }, bridgeRailY: m.clothY + m.railH
      };
      const unit = players.referenceScale * CFG.humanScale;
      const radius = m.ballR * .025 / .0525;
      players.update(.033, frame);
      scene.updateMatrixWorld(true);
      assert.ok(players.readyToShoot && ai.handClear, id);
      for (const foot of ai.feet.feet) {
        const sole = point(foot.ankle).y - foot.ankleHeight * players.referenceScale;
        assert.ok(Math.abs(sole - m.floorY) < .002 * unit, game + ' planted stance ' + id);
      }
      checkGripSkin(ai.human, cueBack, frame.aimForward, radius, unit);
      const gap = bridgeCueClearance(ai.human, { back: cueBack, tip: cueTip, radius: cueRadius }) / unit;
      assert.ok(gap >= 0 && gap < .001, game + ' bridge channel ' + id);
      players.update(.033, { ...frame, state: 'striking', nowMs: 43 });
      assert.equal(wood.body.userData.cueOwner, activeSeat);
      assert.ok(stick.localToWorld(wood.tipLocal.clone()).equals(cueTip));
      players.update(.033, { ...frame, state: 'idle', nowMs: 76 });
      scene.updateMatrixWorld(true);
      const carried = players.group.getObjectByName('BilliardCueInHand-' + activeSeat);
      assert.ok(carried.visible);
      const back = carried.localToWorld(wood.buttLocal.clone());
      const axis = carried.localToWorld(wood.tipLocal.clone()).sub(back).normalize();
      checkGripSkin(ai.human, back, axis, radius, unit);
      players.dispose();
      decoder.mock.resetCalls();
      fetcher.mock.resetCalls();
      assert.deepEqual(scene.children, [stick]);
    }
    assert.equal(remaining.size, 0);
  }
  assert.equal(requests.length, 30);
});

test('a bad opponent receipt consumes one request and leaves the original opponent available', async t => {
  const model = await loadPoseModel();
  const turi = await loadTuri(t);
  const fetcher = t.mock.method(globalThis, 'fetch', async url => {
    const profile = listArenaCharacters('poolroyale', 'sport-local-opponent').find(p => p.url === url);
    return new Response(new Uint8Array(profile.bytes));
  });
  const parsed = t.mock.method(HumanModelLoader.prototype, 'parseAsync', async () => ({ scene: model }));
  const fallback = t.mock.method(HumanModelLoader.prototype, 'loadAsync', async () => ({ scene: model }));
  const scene = new THREE.Scene();
  const pair = new PoolRoyalHumanPlayers(scene, {
    floorY: 0, clothY: 1, tableW: 1.4, tableL: 2.8, detailedOpponent: true, liveEquipment: 'pool',
    localPlayer: { seat: 'B', modelUrl: selectedPlayerUrl(), model: turi.scene }
  });
  assert.ok(await pair.ready);
  assert.equal(pair.players[0].human.model.userData.playerCharacterId, undefined);
  assert.equal(pair.players[1].human.model.userData.playerCharacterId, 'turi');
  assert.equal(fetcher.mock.callCount(), 1);
  assert.equal(fallback.mock.callCount(), 1);
  assert.equal(parsed.mock.callCount(), 0, 'bad bytes were rejected before parsing');
  pair.dispose();
});

test('no request on data saver, and a disposed table cannot retry a pending profile', async t => {
  const device = globalThis.navigator;
  const previous = Object.getOwnPropertyDescriptor(device, 'connection');
  Object.defineProperty(device, 'connection', { configurable: true, value: { saveData: true } });
  t.after(() => {
    if (previous) Object.defineProperty(device, 'connection', previous);
    else delete device.connection;
  });
  const fetcher = t.mock.method(globalThis, 'fetch', (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }));
  assert.equal(createBilliardOpponent('snooker'), undefined);
  device.connection.saveData = false;
  const rival = createBilliardOpponent('snooker');
  const pending = rival.load();
  rival.cancel();
  assert.equal(await pending, null);
  assert.equal(await rival.load(), null);
  assert.equal(fetcher.mock.callCount(), 1);
});
