import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { loadPoseModel } from './fixtures/poolRoyalPoseTrace.mjs';
import { readPoolRoyalMetrics } from '../scripts/read-pool-royal-metrics.mjs';
import { readSnookerViewMetrics } from '../scripts/read-snooker-view-metrics.mjs';
import { HumanModelLoader } from '../webapp/src/games/tiranastreets/HumanModelLoader.ts';
import { TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';
import { PoolRoyalHumanPlayers } from '../webapp/src/pages/Games/shared/PoolRoyalHumanPlayers.ts';
import { CFG } from '../webapp/src/pages/Games/shared/poolRoyalReferenceHuman.ts';
import { bridgeCueClearance } from '../webapp/src/pages/Games/shared/poolRoyalPlayerPose.ts';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { resolveCueReachProfile } from '../webapp/src/pages/Games/shared/cueReachEquipment.ts';
import { resolveSnookerReachPlacement } from '../webapp/src/pages/Games/snookerReachPresentation.js';

const point = (x, z) => new THREE.Vector3(x, .026, z);

test('Pool requires open cloth around the white and a bridge beyond hand reach', () => {
  // Table-local units and orientation should not affect the decision.
  for (const unit of [1, 47.5]) for (const rotated of [false, true]) {
    const reach = (x, z, dx, dz) => {
      const toTable = (x, z) => rotated ? point(-z, x) : point(x, z);
      return resolveCueReachProfile({
        cueBall: toTable(x, z).multiplyScalar(unit), aimForward: toTable(dx, dz).setY(0),
        tableW: (rotated ? 2.3 : 1.15) * unit, tableL: (rotated ? 1.15 : 2.3) * unit,
        unitsPerMetre: unit
      });
    };
    for (const side of [-1, 1]) {
      assert.equal(reach(side * .48, .4, 0, 1).needsRest, false, 'parallel to a long cushion');
      assert.equal(reach(0, side * 1.06, 0, side).needsRest, false, 'aiming toward an end cushion');
      assert.equal(reach(side * .48, .4, 0, 1).needsExtension, false);
      assert.equal(reach(0, .4, side, 0).needsRest, false, 'reachable from the side');
      assert.equal(reach(0, .4, side * .6, .8).needsRest, false, 'diagonal exits through the side');
      const long = reach(0, side * .4, 0, side);
      assert.ok(long.needsRest && long.needsExtension);
    }
    assert.equal(reach(0, .4, 0, 0).needsRest, false, 'missing aim');
  }
});

test('Snooker suppresses an otherwise clear rest beside a cushion or within hand reach', () => {
  // Empty, flat bed with a clear rear rail. Leave the cue clearance envelope
  // unchanged when moving the same shot between the centre and the side.
  function plan(x, z) {
    const tip = point(x, z - .03);
    const back = point(x, z - 1.03);
    const input = {
      cueBall: point(x, z), tableW: 1.78, tableL: 3.56, clothY: 0, unitsPerMetre: 1,
      dimensions: {
        cueBodyLength: .98, tipLead: .02, tipRadius: .004, tipShaftRadius: .004,
        joinRadius: .006, buttShaftRadius: .012, buttCapRadius: .014, frontLength: .28, rearShaftLength: .38
      },
      solution: { tip, back, pull: .16, idle: .01, follow: .005 },
      boxes: [new THREE.Box3(new THREE.Vector3(-1, 0, -1.88), new THREE.Vector3(1, .04, -1.78))],
      balls: [{ x, y: .026, z, radius: .026 }]
    };
    const before = JSON.stringify(input);
    const result = resolveSnookerReachPlacement(input);
    assert.equal(JSON.stringify(input), before);
    return result;
  }
  assert.ok(plan(0, 0)?.restGrip, 'long unobstructed shot');
  assert.equal(plan(.68, 0), null, 'long shot along the side cushion');
  assert.equal(plan(-.68, 0), null, 'same on the opposite side');
  assert.equal(plan(0, -.79), null, 'normal hand bridge from the end rail');
});

for (const game of ['pool', 'snooker']) test(game + ' players bridge parallel to both side cushions', async t => {
  const pool = game === 'pool';
  const m = pool ? await readPoolRoyalMetrics() : await readSnookerViewMetrics();
  const loader = new HumanModelLoader();
  t.after(() => loader.dispose());
  loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: () => Promise.resolve(null) }));
  const data = await readFile(new URL('../webapp/public' + TURI_MODEL_URL, import.meta.url));
  const turi = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  const model = await loadPoseModel();
  const worldPoint = joint => joint.getWorldPosition(new THREE.Vector3());
  for (const side of [-1, 1]) for (const activeSeat of ['A', 'B']) for (const far of [false, true]) {
    const scene = new THREE.Scene();
    const tip = new THREE.Vector3(0, 0, -.5 * m.cueLength);
    const stick = new THREE.Group().add(new THREE.Group());
    const players = new PoolRoyalHumanPlayers(scene, {
      ...m, model, liveEquipment: game, realisticMovement: pool,
      targetHeight: pool ? undefined : (m.clothY - m.floorY) * 1.88,
      localPlayer: { seat: 'A', model: turi.scene, modelUrl: TURI_MODEL_URL },
      carryCue: { stick, tip, butt: tip.clone().negate() }
    });
    try {
      assert.ok(await players.ready);
      // Deep down the long cushion, still inside the hand-bridge band.
      // From the end rail a hand could touch the infinite shaft line
      // while missing the actual wooden cue by more than its length.
      const unit = players.referenceScale * CFG.humanScale;
      const edge = far ? .25 * unit : (pool ? 3 : 4) * m.ballR;
      const cueBall = new THREE.Vector3(side * (m.playW / 2 - edge), m.ballY, far ? .27 * m.playL : 11 * m.ballR);
      const aimForward = new THREE.Vector3(0, 0, 1);
      const cueTip = cueBall.clone().addScaledVector(aimForward, -m.ballR);
      const cueBack = cueTip.clone().addScaledVector(aimForward, -m.cueLength);
      const cueRadius = m.ballR * .009 / .0525;
      const frame = {
        activeSeat, state: 'dragging', power: 0, nowMs: 100, cueBall, cueTip, cueBack, aimForward, cueRadius,
        bridgeBounds: { halfWidth: m.playW / 2, halfLength: m.playL / 2 },
        bridgeRailY: m.clothY + (pool ? 2.27866 : 1.94005), bridgeObstacles: [{ position: cueBall, radius: m.ballR }]
      };
      const before = JSON.stringify(frame);
      players.update(1 / 60, frame);
      scene.updateMatrixWorld(true);
      assert.equal(JSON.stringify(frame), before, 'stance cannot move the gameplay cue or ball');
      const actor = players.players.find(player => player.seat === activeSeat);
      const { human, handClear } = actor;
      assert.ok(handClear);
      if (pool) assert.equal(actor.reachEquipment.group.visible, false);
      const gap = bridgeCueClearance(human, { back: cueBack, tip: cueTip, radius: cueRadius });
      assert.ok(gap >= 0 && gap < .1 * m.ballR, 'skin supports the shaft');
      const hand = worldPoint(human.bones.leftHand);
      assert.ok(hand.z > cueBack.z && hand.z < cueTip.z, 'bridge lies on the finite shaft');
      const finger = human.rightFingers.find(b => b.name.endsWith('Middle1'));
      const grip = worldPoint(finger).sub(cueBack);
      assert.ok(grip.z > 0 && grip.z < m.cueLength * .3 && Math.hypot(grip.x, grip.y) < 1.8 * m.ballR);
      if (!far) continue;
      assert.ok(side * actor.movement.root.x * players.referenceScale > m.tableW / 2, 'feet outside the near side rail');
      assert.ok(hand.z > worldPoint(finger).z + .08 * unit, 'bridge ahead of the grip');
      for (const [state, pull] of [['dragging', .12], ['striking', .06], ['striking', 0]]) {
        const tip = cueTip.clone().addScaledVector(aimForward, -pull * unit);
        const back = cueBack.clone().addScaledVector(aimForward, -pull * unit);
        players.update(1 / 60, { ...frame, state, cueTip: tip, cueBack: back });
        scene.updateMatrixWorld(true);
        assert.ok(actor.handClear && players.atTable && !actor.lastRest);
        assert.ok(worldPoint(finger).sub(back).distanceTo(grip) < .001 * unit, 'rear fingers follow the butt');
        assert.ok(worldPoint(human.bones.leftHand).distanceTo(hand) < .002 * unit, 'bridge stays planted');
      }
    } finally {
      players.dispose();
    }
  }
});
