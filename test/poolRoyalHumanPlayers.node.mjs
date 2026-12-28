import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import {
  PoolRoyalHumanPlayers,
  resolvePoolRoyalBridgeAnchor,
  resolvePoolRoyalRearGrip
} from '../webapp/src/pages/Games/shared/PoolRoyalHumanPlayers.ts';
import { CFG, updateHumanPose } from '../webapp/src/pages/Games/shared/poolRoyalReferenceHuman.ts';
import { HumanModelLoader } from '../webapp/src/games/tiranastreets/HumanModelLoader.ts';
import { TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';
import { readSnookerViewMetrics } from '../scripts/read-snooker-view-metrics.mjs';
import { bridgeCueClearance, bridgeSkinBounds, relaxArmRoll } from '../webapp/src/pages/Games/shared/poolRoyalPlayerPose.ts';
import { readPoolRoyalMetrics } from '../scripts/read-pool-royal-metrics.mjs';
import { boneSnapshot, loadPoseModel, sampleReferenceTrace } from './fixtures/poolRoyalPoseTrace.mjs';

const options = { floorY: -3, clothY: 4, tableW: 20, tableL: 32 };
const frame = { activeSeat: 'A', state: 'dragging', cueBall: new THREE.Vector3(0, 4.3, 8),
  aimForward: new THREE.Vector3(0, 0, -1), power: 0.7, nowMs: 1000 };

test('all 67 bones match the supplied reference through idle, aim, strike and recovery on every side', async () => {
  const expected = JSON.parse(await readFile(new URL('./fixtures/poolRoyalReferencePose.json', import.meta.url)));
  const actual = await sampleReferenceTrace(updateHumanPose);
  for (const [key, snapshot] of Object.entries(expected)) {
    assert.deepEqual(actual[key], snapshot, `Reference pose drift at ${key}`);
  }
});

test('each seat has an independent skeleton and follows the active turn', async () => {
  const players = new PoolRoyalHumanPlayers(new THREE.Scene(), { ...options, model: await loadPoseModel() });
  assert.equal(await players.ready, true);
  const [a, b] = players.players;
  assert.notEqual(a.human.bones.hips, b.human.bones.hips);
  for (let i = 0; i < 60; i++) players.update(1 / 60, frame);
  assert.ok(a.human.poseT > 0.99);
  assert.equal(b.human.poseT, 0);
  for (let i = 0; i < 60; i++) players.update(1 / 60, { ...frame, activeSeat: 'B' });
  assert.ok(b.human.poseT > 0.99);
  assert.ok(a.human.poseT < 0.001);
  players.dispose();
});

test('parent scale and translation cannot change joint posing or add a visual yaw flip', async () => {
  const model = await loadPoseModel();
  const flatParent = new THREE.Group();
  const scaledParent = new THREE.Group();
  scaledParent.position.set(19, -5, 2);
  scaledParent.scale.setScalar(0.23);
  const flat = new PoolRoyalHumanPlayers(flatParent, { ...options, model });
  const scaled = new PoolRoyalHumanPlayers(scaledParent, { ...options, model });
  await Promise.all([flat.ready, scaled.ready]);
  const realNow = performance.now;
  performance.now = () => 1000;
  try {
    for (let i = 0; i < 60; i++) {
      flat.update(1 / 60, frame);
      scaled.update(1 / 60, frame);
    }
  } finally { performance.now = realNow; }
  flatParent.updateMatrixWorld(true);
  scaledParent.updateMatrixWorld(true);
  const a = flat.players[0].human;
  const b = scaled.players[0].human;
  assert.equal(a.model.rotation.y, Math.PI);
  assert.ok(Math.abs(a.yaw) < 1e-10);
  for (const key of Object.keys(a.bones)) {
    // Compare exact components; the untouched reference right wrist retains
    // its original basis while the calibrated bridge uses unit rotations.
    assert.deepEqual(a.bones[key].quaternion.toArray(), b.bones[key].quaternion.toArray(), key);
    const first = flatParent.worldToLocal(a.bones[key].getWorldPosition(new THREE.Vector3()));
    const second = scaledParent.worldToLocal(b.bones[key].getWorldPosition(new THREE.Vector3()));
    assert.ok(first.distanceTo(second) < 1e-7, `${key} world position`);
  }
  assert.equal(flat.humanHeight, options.tableL * 0.82);
  flat.dispose(); scaled.dispose();
});

test('striking freezes the root and yaw even when the aim and ball move', async () => {
  const players = new PoolRoyalHumanPlayers(new THREE.Scene(), { ...options, model: await loadPoseModel() });
  await players.ready;
  for (let i = 0; i < 30; i++) players.update(1 / 60, frame);
  players.update(1 / 60, { ...frame, state: 'striking' });
  const human = players.players[0].human;
  const start = human.root.position.clone();
  const eyeTarget = players.eyeView.target.clone();
  const yaw = human.yaw;
  for (let i = 0; i < 7; i++) players.update(1 / 60, { ...frame, state: 'striking',
    cueBall: new THREE.Vector3(12, 4.3, -8), aimForward: new THREE.Vector3(1, 0, 0) });
  assert.ok(human.root.position.distanceTo(start) < 1e-10);
  assert.equal(human.yaw, yaw);
  assert.ok(players.eyeView.target.distanceTo(eyeTarget) < 1e-8, 'the eye target stays on the pre-shot line while the ball moves');
  players.dispose();
});

test('the bridge stays planted while the rear grip follows the live cue stroke', () => {
  const cueBall = new THREE.Vector3(0, 4.3, -7);
  const aim = new THREE.Vector3(0, 0, -1);
  const addressTip = new THREE.Vector3(0.08, 4.3, -6.7);
  const pulledTip = addressTip.clone().addScaledVector(aim, -1.25);
  const addressBack = addressTip.clone().addScaledVector(aim, -6);
  const pulledBack = addressBack.clone().addScaledVector(aim, -1.25);
  const addressBridge = resolvePoolRoyalBridgeAnchor({
    cueBall, aimForward: aim, cueTip: addressTip, clothY: 4
  });
  const pulledBridge = resolvePoolRoyalBridgeAnchor({
    cueBall, aimForward: aim, cueTip: pulledTip, clothY: 4
  });
  assert.ok(addressBridge.distanceTo(pulledBridge) < 1e-10, 'longitudinal cue pull cannot move the bridge');

  const addressGrip = resolvePoolRoyalRearGrip(addressBack, addressTip);
  const pulledGrip = resolvePoolRoyalRearGrip(pulledBack, pulledTip);
  const cueTravel = pulledTip.clone().sub(addressTip);
  assert.ok(pulledGrip.clone().sub(addressGrip).distanceTo(cueTravel) < 1e-10,
    'rear hand follows the same pull vector as the rendered cue');
  assert.equal(addressBridge.x, pulledBridge.x, 'side-spin alignment remains planted');
});

test('hidden replay frames and disposal leave no stale visible or late-loading players', async () => {
  const parent = new THREE.Scene();
  const model = await loadPoseModel();
  const players = new PoolRoyalHumanPlayers(parent, { ...options, model });
  await players.ready;
  players.update(1 / 60, frame);
  const pose = boneSnapshot(players.players[0].human);
  players.update(1 / 60, { ...frame, hidden: true });
  assert.equal(players.group.visible, false);
  assert.deepEqual(boneSnapshot(players.players[0].human), pose);
  players.dispose();
  assert.equal(parent.children.length, 0);
  const late = new PoolRoyalHumanPlayers(parent, { ...options, model });
  late.dispose();
  assert.equal(await late.ready, false);
  assert.equal(parent.children.length, 0);
});


test('production-table calibration makes the original model smaller without changing its proportions', async () => {
  const metrics = await readPoolRoyalMetrics();
  const parent = new THREE.Scene();
  const players = new PoolRoyalHumanPlayers(parent, { ...metrics, model: await loadPoseModel() });
  await players.ready; parent.updateMatrixWorld(true);
  const height = new THREE.Box3().setFromObject(players.players[0].human.modelRoot).getSize(new THREE.Vector3()).y;
  const oldScale = (metrics.clothY - metrics.floorY) / CFG.tableTopY;
  assert.ok(players.referenceScale / oldScale > 0.69 && players.referenceScale / oldScale < 0.75);
  assert.ok(Math.abs(height - metrics.tableL * 0.82) < 1e-6);
  assert.ok(height / (metrics.clothY - metrics.floorY) > 1.8);
  assert.equal(players.group.scale.x, players.group.scale.y);
  assert.equal(players.group.scale.y, players.group.scale.z);
  players.dispose();
});

test('a game-specific height scale shrinks characters uniformly', async () => {
  const model = await loadPoseModel();
  const standard = new PoolRoyalHumanPlayers(new THREE.Scene(), { ...options, model });
  const smaller = new PoolRoyalHumanPlayers(new THREE.Scene(), { ...options, model, heightScale: 0.9 });
  await Promise.all([standard.ready, smaller.ready]);
  assert.ok(Math.abs(smaller.humanHeight / standard.humanHeight - 0.9) < 1e-10);
  assert.ok(Math.abs(smaller.referenceScale / standard.referenceScale - 0.9) < 1e-10);
  assert.equal(smaller.group.scale.x, smaller.group.scale.y);
  assert.equal(smaller.group.scale.y, smaller.group.scale.z);
  standard.dispose(); smaller.dispose();
});

test('bridge skin rests on the actual cloth with unit wrist rotations through headings and power changes', async () => {
  const metrics = await readPoolRoyalMetrics();
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const parent = new THREE.Scene();
    const players = new PoolRoyalHumanPlayers(parent, { ...metrics, model: await loadPoseModel() });
    await players.ready;
    const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
    const halfLength = Math.abs(forward.x) > 0.5 ? metrics.tableW / 2 : metrics.tableL / 2;
    const ball = forward.clone().multiplyScalar(-(halfLength - metrics.tableW * 0.12));
    ball.y = metrics.ballY;
    for (const power of [0, 0.55, 1]) {
      const cueTip = ball.clone().addScaledVector(forward, -(metrics.cueGap + metrics.cuePull * power));
      const cueBack = cueTip.clone().addScaledVector(forward, -metrics.cueLength).setY(cueTip.y + metrics.cueButtLift);
      for (let i = 0; i < 90; i++) players.update(1 / 60, { ...frame, cueBall: ball, aimForward: forward, power, cueBack, cueTip });
      parent.updateMatrixWorld(true);
      const human = players.players[0].human;
      const bounds = bridgeSkinBounds(human);
      const clearance = bounds.min.y - metrics.clothY;
      assert.ok(clearance >= -metrics.ballR * 0.03 && clearance < metrics.ballR * 0.15, `skin clearance ${clearance} at ${yaw}, ${power}`);
      const q = human.bones.leftHand.getWorldQuaternion(new THREE.Quaternion());
      assert.ok(Math.abs(q.length() - 1) < 1e-7);
      const fingerAxis = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      assert.ok(fingerAxis.dot(forward) > 0.999, 'fingers point along the shot');
      const eye = players.eyeView;
      assert.ok(eye && eye.position.y > metrics.clothY + metrics.ballR);
      assert.ok(eye.position.y < metrics.clothY + metrics.ballR * 6);
      assert.ok(ball.clone().sub(eye.position).dot(forward) > metrics.ballR * 2, 'eyes stay behind the cue ball');
    }
    players.dispose();
  }
});

test('a long reach equips only the active player and raises the support hand onto the rest', async () => {
  const metrics = await readPoolRoyalMetrics();
  const players = new PoolRoyalHumanPlayers(new THREE.Scene(), { ...metrics, model: await loadPoseModel() });
  await players.ready;
  const longFrame = {
    ...frame,
    cueBall: new THREE.Vector3(0, metrics.ballY, -metrics.tableL * 0.32),
    aimForward: new THREE.Vector3(0, 0, -1),
    power: 0.65
  };
  for (let i = 0; i < 90; i++) players.update(1 / 60, longFrame);
  assert.equal(players.players[0].reachEquipment.group.visible, true);
  assert.equal(players.players[1].reachEquipment.group.visible, false);
  assert.ok(bridgeSkinBounds(players.players[0].human).min.y > metrics.clothY + metrics.ballR * 0.2);
  players.update(1 / 60, { ...longFrame, state: 'idle' });
  assert.equal(players.players[0].reachEquipment.group.visible, false);
  players.dispose();
});

test('eye camera uses the actual eyes under a transformed parent and restores both heads outside player view', async () => {
  const metrics = await readPoolRoyalMetrics();
  const parent = new THREE.Group(); parent.position.set(11, -20, 6); parent.scale.setScalar(0.21);
  const players = new PoolRoyalHumanPlayers(parent, { ...metrics, model: await loadPoseModel() });
  await players.ready;
  const ball = new THREE.Vector3(0, metrics.ballY, metrics.tableL * 0.31);
  for (let i = 0; i < 90; i++) players.update(1 / 60, { ...frame, cueBall: ball });
  const human = players.players[0].human;
  const eye = human.model.getObjectByName('LeftEye').getWorldPosition(new THREE.Vector3())
    .lerp(human.model.getObjectByName('RightEye').getWorldPosition(new THREE.Vector3()), 0.5);
  parent.worldToLocal(eye).addScaledVector(frame.aimForward, (ball.y - metrics.clothY) * 2);
  assert.ok(eye.distanceTo(players.eyeView.position) < 1e-7);
  players.setFirstPerson(true, 'A');
  assert.ok(players.players[0].headMeshes.every(mesh => !mesh.visible));
  assert.ok(players.players[1].headMeshes.every(mesh => mesh.visible));
  players.setFirstPerson(true, 'B');
  assert.ok(players.players[0].headMeshes.every(mesh => mesh.visible));
  players.setFirstPerson(false, 'B');
  assert.ok(players.players.every(player => player.headMeshes.every(mesh => mesh.visible)));
  players.update(1 / 60, { ...frame, hidden: true });
  assert.equal(players.eyeView, null);
  players.dispose();
});


test('the live cue axis clears the bridge skin at address', async () => {
  const metrics = await readPoolRoyalMetrics(), parent = new THREE.Scene();
  const players = new PoolRoyalHumanPlayers(parent, { ...metrics, model: await loadPoseModel() });
  await players.ready;
  const ball = new THREE.Vector3(0, metrics.ballY, metrics.tableL * 0.31);
  const cueTip = ball.clone().addScaledVector(frame.aimForward, -metrics.cueGap);
  const cueBack = cueTip.clone().addScaledVector(frame.aimForward, -metrics.cueLength).setY(cueTip.y + metrics.cueButtLift);
  for (let i = 0; i < 90; i++) players.update(1 / 60, { ...frame, cueBall: ball, power: 0, cueBack, cueTip });
  parent.updateMatrixWorld(true);
  const human = players.players[0].human;
  const hand = new Set([human.bones.leftHand, ...human.leftFingers]);
  const ray = new THREE.Ray(cueBack, cueTip.clone().sub(cueBack).normalize());
  let checked = 0;
  human.model.traverse(mesh => {
    if (!mesh.isSkinnedMesh || !mesh.geometry.index) return;
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    const vertices = new Map();
    for (let i = 0; i < skinIndex.count; i++) {
      let weight = 0;
      for (let j = 0; j < 4; j++) if (hand.has(mesh.skeleton.bones[skinIndex.getComponent(i, j)])) weight += skinWeight.getComponent(i, j);
      if (weight > 0.8) vertices.set(i, mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
    }
    const indices = mesh.geometry.index;
    for (let i = 0; i < indices.count; i += 3) {
      const triangle = [0, 1, 2].map(j => vertices.get(indices.getX(i + j)));
      if (triangle.some(vertex => !vertex)) continue;
      checked++;
      const hit = ray.intersectTriangle(...triangle, false, new THREE.Vector3());
      assert.ok(!hit || hit.distanceTo(cueBack) >= cueBack.distanceTo(cueTip), 'cue passes through bridge skin');
    }
  });
  assert.ok(checked > 100, 'check the actual skinned hand triangles');
  players.dispose();
});


test('live bridge pose keeps the obstacle correction after cue alignment', async () => {
  const metrics = await readPoolRoyalMetrics();
  const parent = new THREE.Scene();
  const players = new PoolRoyalHumanPlayers(parent, { ...metrics, model: await loadPoseModel() });
  await players.ready;
  const cueBall = new THREE.Vector3(0, metrics.ballY, metrics.tableL * 0.31);
  const safeFrame = { ...frame, cueBall, bridgeBounds: { halfWidth: metrics.tableW / 2, halfLength: metrics.tableL / 2 } };
  for (let i = 0; i < 90; i++) players.update(1 / 60, safeFrame);
  parent.updateMatrixWorld(true);
  const hand = players.players[0].human.bones.leftHand;
  const clearHand = hand.getWorldPosition(new THREE.Vector3());
  const crowdedAnchor = resolvePoolRoyalBridgeAnchor({
    cueBall: players.toReference(cueBall), aimForward: frame.aimForward,
    clothY: (metrics.clothY - metrics.floorY) / players.referenceScale
  }).multiplyScalar(players.referenceScale).add(new THREE.Vector3(0, metrics.floorY, 0));
  for (let i = 0; i < 90; i++) players.update(1 / 60, {
    ...safeFrame, bridgeObstacles: [{ position: crowdedAnchor, radius: metrics.ballR }]
  });
  parent.updateMatrixWorld(true);
  const correctedHand = hand.getWorldPosition(new THREE.Vector3());
  assert.ok(clearHand.distanceTo(correctedHand) > metrics.ballR,
    'an object ball under the bridge must change the actual posed wrist, not only an unused target');
  assert.ok(Number.isFinite(correctedHand.y));
  players.dispose();
});

test('live Pool and Snooker keep the gameplay cue and consume only their own reach equipment', async () => {
  const model = await loadPoseModel();
  const cueTip = new THREE.Vector3(0, 4.3, 8.4);
  const cueBack = new THREE.Vector3(0, 4.9, 23);
  const support = {
    restGrip: new THREE.Vector3(-1.2, 5.5, 14),
    restDirection: new THREE.Vector3(0, -0.2, -1),
    extensionRear: new THREE.Vector3(0, 5, 25)
  };
  const snapshot = JSON.stringify({ cueTip, cueBack, support });
  for (const game of ['pool', 'snooker']) {
    const parent = new THREE.Group();
    parent.position.set(4, 8, -2);
    parent.scale.setScalar(.6);
    const players = new PoolRoyalHumanPlayers(parent, { ...options, model, liveEquipment: game });
    assert.equal(await players.ready, true);
    for (const player of players.players) {
      assert.equal(player.cue, undefined);
      assert.equal(Boolean(player.reachEquipment), game === 'pool');
    }
    const live = { ...frame, cueTip, cueBack };
    const shooter = players.players[0];
    players.update(1 / 30, live);
    assert.equal(shooter.human.poseT, 1, 'a model loaded mid-address is already at the cue');
    for (let i = 1; i < 20; i++) players.update(1 / 30, live);
    const openHand = shooter.human.bones.leftHand.quaternion.clone();
    if (game === 'snooker') {
      for (let i = 0; i < 20; i++) players.update(1 / 30, { ...live, support });
      assert.ok(openHand.angleTo(shooter.human.bones.leftHand.quaternion) > .1,
        'the rest changes the bridge wrist orientation');
      assert.equal(players.group.children.length, 2, 'no second rest or cue was attached');
    }
    players.update(1 / 30, { ...live, activeSeat: 'B', state: 'striking' });
    assert.equal(players.players[1].state, 'striking');
    assert.equal(shooter.state, 'idle');
    assert.equal(JSON.stringify({ cueTip, cueBack, support }), snapshot);
    players.dispose();
    assert.equal(parent.children.length, 0);
  }
});


function checkTuriBridgePads(human, surfaceY, unit) {
  // Turi's authored Thumb chain is his supporting index finger. His actual
  // thumb (Index chain) must remain raised to cradle the shaft.
  const pads = new Map(human.leftFingers.filter(bone => /(?:Thumb|Middle|Ring|Pinky)3$/.test(bone.name))
    .map(bone => [bone, Infinity]));
  assert.equal(pads.size, 4);
  const vertex = new THREE.Vector3();
  human.model.traverse(mesh => {
    if (!mesh.isSkinnedMesh || mesh.material.name !== 'Turi original hands') return;
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    for (let i = 0; i < skinIndex.count; i++) {
      let slot = 0;
      for (let j = 1; j < 4; j++) {
        if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, slot)) slot = j;
      }
      const bone = mesh.skeleton.bones[skinIndex.getComponent(i, slot)];
      if (!pads.has(bone)) continue;
      mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
      pads.set(bone, Math.min(pads.get(bone), (vertex.y - surfaceY) / unit));
    }
  });
  for (const [bone, gap] of pads) {
    assert.ok(gap >= 0 && gap < .0025, bone.name + ' pad gap ' + gap * 1000 + ' mm');
  }
}

test('Turi supports the actual Snooker shaft on the cloth at different elevations', async () => {
  const loader = new HumanModelLoader();
  loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: () => Promise.resolve(null) }));
  const data = await readFile(new URL('../webapp/public' + TURI_MODEL_URL, import.meta.url));
  const turi = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  const m = await readSnookerViewMetrics();
  const scene = new THREE.Scene();
  const players = new PoolRoyalHumanPlayers(scene, {
    ...m, model: await loadPoseModel(), liveEquipment: 'snooker',
    localPlayer: { seat: 'A', model: turi.scene, modelUrl: TURI_MODEL_URL },
    targetHeight: (m.clothY - m.floorY) * 1.88
  });
  assert.ok(await players.ready);
  const human = players.players[0].human;
  const cueBall = new THREE.Vector3(0, m.ballY, m.playL * .295);
  const cueRadius = m.ballR * .2;
  try {
    for (const [pitch, crowded] of [[0, false], [.025, false], [.05, false], [0, true]]) {
      const cueTip = cueBall.clone().addScaledVector(frame.aimForward, -m.ballR);
      const cueBack = cueTip.clone().addScaledVector(frame.aimForward, -m.cueLength);
      cueBack.y += m.cueLength * pitch;
      const bridgeObstacles = [{ position: cueBall, radius: m.ballR }];
      if (crowded) {
        // A nearby ball on the thumb side calls for a compact, fanned bridge.
        const unit = players.referenceScale * CFG.humanScale;
        bridgeObstacles.push({ position: cueBall.clone().add(new THREE.Vector3(.10 * unit, 0, .27 * unit)), radius: m.ballR });
      }
      players.update(1/60, {
        ...frame, cueBall, cueTip, cueBack, cueRadius, power: .1,
        bridgeBounds: { halfWidth: m.playW / 2, halfLength: m.playL / 2 },
        bridgeObstacles
      });
      scene.updateMatrixWorld(true);
      const skin = bridgeSkinBounds(human);
      const lift = skin.min.y - m.clothY;
      assert.ok(skin.min.z - cueBall.z > 2 * m.ballR, 'fingers stay behind the cue ball');
      const gap = bridgeCueClearance(human, { back: cueBack, tip: cueTip, radius: cueRadius });
      assert.ok(lift >= 0 && lift < .15 * m.ballR, 'finger pads touch the cloth');
      const unit = players.referenceScale * CFG.humanScale;
      checkTuriBridgePads(human, m.clothY, unit);
      const thumb = i => human.leftFingers.find(b => b.name.endsWith('Index' + i)).getWorldPosition(new THREE.Vector3());
      // The exposed radial pad should rise alongside the shaft instead of
      // curling back into the palm. This fixture is aligned down world -Z.
      assert.ok(thumb(4).y - thumb(2).y > .008 * unit);
      assert.ok(thumb(4).x > thumb(2).x);
      assert.ok(Math.abs(thumb(4).x - cueTip.x) < .03 * unit);
      assert.ok(gap >= 0 && gap < .06 * m.ballR, 'the shaft is supported without crossing the hand');
      assert.ok(Math.abs(human.bones.leftHand.quaternion.length() - 1) < 1e-6);
    }
  } finally {
    players.dispose();
  }
});

test('live shooters track a rolling white with their heads without chasing it across the table', async () => {
  const model = await loadPoseModel();
  for (const game of ['snooker', 'pool']) {
    const players = new PoolRoyalHumanPlayers(new THREE.Group(), {
      ...options, model, liveEquipment: game, realisticMovement: game === 'pool'
    });
    assert.equal(await players.ready, true);
    players.update(1/30, frame);
    const shooter = players.players[0];
    const start = shooter.human.root.position.clone();
    const looks = [];
    for (const side of [-1, 1]) {
      const rolling = { ...frame, state: 'idle', cueBall: new THREE.Vector3(8*side,4.3,6) };
      for (let i = 0; i < 45; ++i) players.update(1/30, rolling);
      assert.ok(shooter.human.root.position.distanceTo(start) < 1e-6);
      assert.ok(Math.abs(shooter.gaze.x) <= 0.52 && Math.abs(shooter.gaze.y) <= 0.26);
      assert.ok(shooter.gaze.x * side < 0);
      looks.push(shooter.human.bones.head.quaternion.clone());
    }
    assert.ok(looks[0].angleTo(looks[1]) > 0.08);
    players.update(1/30, { ...frame, state: 'striking' });
    assert.equal(shooter.gaze.length(), 0);
    players.dispose();
  }
});

test('Turi holds the raised Pool break cue through the stroke with his left hand on the rail', async () => {
  const loader = new HumanModelLoader();
  loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: () => Promise.resolve(null) }));
  const data = await readFile(new URL('../webapp/public' + TURI_MODEL_URL, import.meta.url));
  const turi = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  loader.dispose();
  const m = await readPoolRoyalMetrics();
  const scene = new THREE.Scene();
  const players = new PoolRoyalHumanPlayers(scene, {
    ...m, liveEquipment: 'pool', realisticMovement: true, model: await loadPoseModel(),
    localPlayer: { seat: 'A', model: turi.scene, modelUrl: TURI_MODEL_URL }
  });
  assert.ok(await players.ready);
  const [player] = players.players;
  const { bones, rightFingers, leftFingers } = player.human;
  // Near-rail placement, shaft endpoints and elevation measured on the
  // local AI table. Convert the table-local shot to the metrics' origin.
  const ball = new THREE.Vector3(-3.02488, m.ballY, -48.03505);
  const tip = ball.clone().add(new THREE.Vector3(-.10061, .16889, -2.33545));
  const back = ball.clone().add(new THREE.Vector3(-2.43064, 13.74947, -56.42397));
  const axis = tip.clone().sub(back).normalize();
  const forward = axis.clone().setY(0).normalize();
  const left = new THREE.Vector3(forward.z, 0, -forward.x);
  const point = joint => joint.getWorldPosition(new THREE.Vector3());
  const finger = (list, index) => point(list.find(j => j.name.endsWith('Middle' + index)));
  let initial, bridge, upper, lower;
  try {
    for (const [state, pull] of [['dragging', 0], ['dragging', .5], ['dragging', 1],
      ['striking', .75], ['striking', .25], ['striking', 0]]) {
      const cueBack = back.clone().addScaledVector(axis, -pull * m.cuePull);
      const cueTip = tip.clone().addScaledVector(axis, -pull * m.cuePull);
      players.update(1/60, { ...frame, state, power: pull, cueBall: ball, cueTip, cueBack,
        cueRadius: m.cueRadius, aimForward: forward, bridgeRailY: m.clothY + 2.27866,
        bridgeBounds: { halfWidth: m.playW / 2, halfLength: m.playL / 2 },
        bridgeObstacles: [{ position: ball, radius: m.ballR }] });
      scene.updateMatrixWorld(true);
      // The steep opening cue clears the end rail. The hand must bridge
      // on that rail without summoning a rest for a reachable white.
      assert.equal(player.reachEquipment.group.visible, false);
      assert.ok(players.readyToShoot);
      const padHeight = bridgeSkinBounds(player.human).min.y - (m.clothY + 2.27866);
      assert.ok(padHeight >= 0 && padHeight < .1 * m.ballR, 'bridge rests on the cushion');
      checkTuriBridgePads(player.human, m.clothY + 2.27866, players.referenceScale * CFG.humanScale);
      const gap = bridgeCueClearance(player.human, { back: cueBack, tip: cueTip, radius: m.cueRadius });
      assert.ok(gap >= 0 && gap < .06 * m.ballR, 'cue slides against the hand without piercing it');
      const middle = finger(rightFingers, 1);
      const grip = middle.clone().sub(cueBack);
      const pad = finger(rightFingers, 4).sub(cueBack);
      const knuckle = finger(leftFingers, 1);
      assert.ok(grip.dot(left) < 0 && pad.dot(left) > 0, 'middle finger wraps around the handle');
      assert.ok(grip.dot(axis) > 0 && grip.dot(axis) < .35 * tip.distanceTo(back), 'on the wooden butt');
      assert.ok(knuckle.clone().sub(ball).dot(left) > 0, 'hand stays on the bridge side');
      const elbow = point(bones.rightLowerArm);
      const wrist = point(bones.rightHand);
      const armLength = point(bones.rightUpperArm).distanceTo(elbow);
      const forearmLength = elbow.distanceTo(wrist);
      upper ??= armLength;
      lower ??= forearmLength;
      initial ??= grip;
      bridge ??= knuckle;
      assert.ok(Math.abs(armLength - upper) < .0001 && Math.abs(forearmLength - lower) < .0001);
      assert.ok(grip.distanceTo(initial) < .02 * m.ballR, 'grip follows actual pullback and strike');
      assert.ok(knuckle.distanceTo(bridge) < .02 * m.ballR, 'bridge hand stays planted');
      assert.ok(wrist.clone().sub(elbow).angleTo(middle.sub(wrist)) < THREE.MathUtils.degToRad(55), 'no folded wrist');
    }
  } finally {
    players.dispose();
  }
});

test('Turi opens on the short Snooker cue without folding his shooting arm or twisting the bridge wrist', async t => {
  const loader = new HumanModelLoader();
  loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: () => Promise.resolve(null) }));
  t.after(() => loader.dispose());
  const data = await readFile(new URL('../webapp/public' + TURI_MODEL_URL, import.meta.url));
  const turi = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  const m = await readSnookerViewMetrics();
  const scene = new THREE.Scene();
  const players = new PoolRoyalHumanPlayers(scene, {
    ...m, model: await loadPoseModel(), liveEquipment: 'snooker',
    localPlayer: { seat: 'A', model: turi.scene, modelUrl: TURI_MODEL_URL },
    targetHeight: (m.clothY - m.floorY) * 1.88
  });
  t.after(() => players.dispose());
  assert.ok(await players.ready);
  const { bones, rightFingers, leftFingers, restQuats } = players.players[0].human;
  // Actual opening after placing the white in local AI. Rebase the shaft
  // to the metrics' cloth rather than the translated scene.
  const ball = new THREE.Vector3(2.62943, m.ballY, -51.27565);
  const tip = ball.clone().add(new THREE.Vector3(.00071, .07703, -1.37972));
  const back = ball.clone().add(new THREE.Vector3(.02560, 1.96017, -49.81386));
  const axis = tip.clone().sub(back).normalize();
  const point = joint => joint.getWorldPosition(new THREE.Vector3());
  const middle = fingers => point(fingers.find(bone => bone.name.endsWith('Middle1')));
  const degrees = THREE.MathUtils.radToDeg;
  let initial;
  for (const [state, power] of [['dragging', 0], ['dragging', .5], ['dragging', 1],
    ['striking', .75], ['striking', .25], ['striking', 0]]) {
    const cueTip = tip.clone().addScaledVector(axis, -9.2 * power);
    const cueBack = back.clone().addScaledVector(axis, -9.2 * power);
    players.update(1 / 60, { ...frame, power, state, cueBall: ball, cueBack, cueTip,
      aimForward: axis.clone().setY(0).normalize(), cueRadius: .21151, bridgeRailY: m.clothY + 1.94005,
      bridgeBounds: { halfWidth: m.playW / 2, halfLength: m.playL / 2 },
      bridgeObstacles: [{ position: ball, radius: m.ballR }] });
    scene.updateMatrixWorld(true);
    const elbow = point(bones.rightLowerArm);
    const hand = point(bones.rightHand);
    const bridge = point(bones.leftHand);
    const offset = middle(rightFingers).sub(cueBack);
    initial ??= offset;
    assert.ok(offset.distanceTo(initial) < .02 * m.ballR, 'knuckles follow the butt through impact');
    assert.ok(offset.dot(axis) > 0 && offset.dot(axis) < .25 * tip.distanceTo(back));
    assert.ok(degrees(point(bones.rightUpperArm).sub(elbow).angleTo(hand.clone().sub(elbow))) > 50);
    assert.ok(degrees(hand.clone().sub(elbow).angleTo(middle(rightFingers).sub(hand))) < 55);
    assert.ok(degrees(bridge.clone().sub(point(bones.leftLowerArm)).angleTo(middle(leftFingers).sub(bridge))) < 35);
    for (const wrist of [bones.leftHand, bones.rightHand]) {
      assert.ok(degrees(wrist.quaternion.angleTo(restQuats.get(wrist))) < 55, 'no wrist flip');
    }
  }
});

test('moving wrist roll up a bent arm preserves the exact fingertip transform on both sides', () => {
  for (const side of [-1, 1]) {
    const [arm, elbow, hand, pad] = Array.from({ length: 4 }, () => new THREE.Bone());
    arm.add(elbow);
    elbow.add(hand);
    hand.add(pad);
    arm.position.set(.2 * side, 1.55, -.1);
    elbow.position.set(.25 * side, -.05, .03);
    hand.position.set(.2 * side, .04, .01);
    pad.position.set(.07 * side, -.03, .04);
    arm.rotation.set(.1, .8 * side, -.05);
    elbow.rotation.set(-.18, .09, .22 * side);
    hand.rotation.set(.2, -.3 * side, .01);
    const restQuats = new Map([arm, elbow, hand].map(bone => [bone, bone.quaternion.clone()]));
    elbow.rotateZ(side * 1.4);
    const twist = new THREE.Quaternion().setFromAxisAngle(hand.position.clone().normalize(), side * 2.8);
    hand.quaternion.premultiply(twist);
    arm.updateMatrixWorld(true);
    const contact = pad.matrixWorld.clone();
    relaxArmRoll({ restQuats }, arm, elbow, hand);
    arm.updateMatrixWorld(true);
    assert.ok(hand.quaternion.angleTo(restQuats.get(hand)) < 1e-6);
    assert.ok(contact.elements.every((v, i) => Math.abs(v - pad.matrixWorld.elements[i]) < 1e-7));
  }
});
