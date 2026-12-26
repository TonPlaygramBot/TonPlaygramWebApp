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
import { CFG } from '../webapp/src/pages/Games/shared/poolRoyalReferenceHuman.ts';
import { loadPoseModel } from './fixtures/poolRoyalPoseTrace.mjs';

const point = bone => bone.getWorldPosition(new THREE.Vector3());

// Check deformed fingertips against the rendered cylinder. Joint centres alone
// can miss a floating thumb or a shaft that passes through the palm.
function checkGripSkin(human, origin, axis, radius, unit) {
  const hand = new Set([human.bones.rightHand, ...human.rightFingers]);
  const gaps = new Map(human.rightFingers.filter(b => b.name.endsWith('3')).map(b => [b, Infinity]));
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

test('both live skeletons carry Pool and Snooker cues with closed fingers and a relaxed wrist', async t => {
  const loader = new HumanModelLoader();
  t.after(() => loader.dispose());
  loader.register(() => ({ name: 'TestTextures', loadTexture: () => Promise.resolve(null) }));
  loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: async () => new THREE.Texture() }));
  const data = await readFile(new URL('../webapp/public' + selectedPlayerUrl(), import.meta.url));
  const turi = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  turi.scene.animations = turi.animations;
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
    assert.ok(local.movement.velocity.length() > 1.1 * CFG.scale,
      'faster than the previous live approach cap');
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
