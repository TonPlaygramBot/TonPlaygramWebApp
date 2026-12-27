import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { loadRig } from './chessAvatarFixture.mjs';
import { createCheckerMesh } from '../webapp/src/games/checkers/checkerToken.js';
import {
  boardSurfaceY, createVeneerTile, mountBoardFinish
} from '../webapp/src/games/chess/boardCraft.ts';
import {
  samplePhysicalMove, seatedReachAt, updatePhysicalPieceMove
} from '../webapp/src/games/chess/physicalPieceMove.ts';

test('the marquetry fits the playing squares on either scale and cannot intercept touches', () => {
  for (const tile of [0.039, 4.2]) {
    const table = new THREE.Group();
    const square = new THREE.Mesh(createVeneerTile(tile, tile * 0.05));
    square.position.set(tile / 2, tile * 0.975, -tile / 2);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(tile, tile, tile));
    rim.position.set(-4.5 * tile, 1.5 * tile, 0);
    table.add(square, rim);
    const y = boardSurfaceY(table, tile, 0);
    assert.ok(Math.abs(y - tile) < 1e-6);
    const dispose = mountBoardFinish(table, tile, y);
    const layer = table.getObjectByName('Marquetry');
    table.updateMatrixWorld(true);
    const [veneer, trim] = layer.children;
    const bounds = new THREE.Box3().setFromObject(layer);
    assert.ok(Math.abs(bounds.min.x + tile * 4) < 1e-6);
    assert.ok(Math.abs(bounds.max.z - tile * 4) < 1e-6);
    assert.equal(trim.count, 12);
    assert.equal(veneer.material.map, veneer.material.bumpMap);
    const ray = new THREE.Raycaster(new THREE.Vector3(tile / 2, tile * 3, -tile / 2),
      new THREE.Vector3(0, -1, 0));
    assert.equal(ray.intersectObject(layer).length, 0);
    assert.equal(ray.intersectObject(table)[0].object, square);
    const owned = [veneer.material.map, veneer.geometry, veneer.material, trim.geometry, trim.material, trim];
    const released = new Set();
    owned.forEach(object => object.addEventListener('dispose', () => released.add(object)));
    dispose();
    assert.equal(released.size, owned.length);
    assert.equal(layer.parent, null);
    assert.equal(square.parent, table);
  }
});

test('the elbow target follows the current square in each seat, not the move midpoint', () => {
  const a = new THREE.Vector3(-3.5, 0, 3.5);
  const b = new THREE.Vector3(3.5, 0, -3.5);
  const path = u => samplePhysicalMove(u, a, b, 1).position;
  assert.deepEqual(seatedReachAt(path(0.3), 1, false), { sideReach: -1, forwardReach: 0 });
  assert.deepEqual(seatedReachAt(path(0.3), 1, true), { sideReach: 1, forwardReach: 1 });
  assert.deepEqual(seatedReachAt(path(0.82), 1, false), { sideReach: 1, forwardReach: 1 });
  for (let i = 43; i <= 70; i++) assert.ok(path(i / 100).y >= 1);
  assert.ok(path(0.56).y > path(0.43).y);
});

test('a checker is held by its turned rim regardless of promotion, and the fit is reused per hand', () => {
  const { rig, pose } = loadRig();
  const table = new THREE.Group();
  const tile = 0.046;
  function pickup(king) {
    const mesh = createCheckerMesh({ tile, king, side: 'light', chipSet: { light: '#d4a854' } });
    table.add(mesh);
    pose('reachPiece', 1, 1);
    const from = rig.rightHand.getWorldPosition(new THREE.Vector3());
    const action = { mesh, from, to: from.clone() };
    updatePhysicalPieceMove(rig, action, 0.3, tile);
    assert.ok(action.gripHeight > 0 && action.gripHeight < tile * 0.09);
    assert.ok(action.gripRadius > tile * 0.3 && action.gripRadius < tile * 0.34);
    return action;
  }
  const pawn = pickup(false), king = pickup(true);
  assert.ok(pawn.pinchPose);
  assert.equal(pawn.pinchPose, king.pinchPose);
  assert.equal(pawn.gripHeight, king.gripHeight);
});

test('bundled seated avatar rests clear of the board and transitions continuously into pickup', async () => {
  const { loadCheckersHumanTemplate } = await import('./checkersHumanFixture.mjs');
  const { createCheckersHumanActor, idleCheckersHuman, disposeCheckersHuman } =
    await import('../webapp/src/games/checkers/checkersHumanActors.ts');
  const { applySeatedBoardPose } = await import('../webapp/src/games/chess/seatedHumanRig.ts');
  const { tipPosition } = await import('../webapp/src/games/chess/physicalPieceMove.ts');
  const template = await loadCheckersHumanTemplate();
  template.userData.playerCharacterId = 'rpm-current';
  const scale = 0.48 * 0.68, radius = 2.6 * 0.75 * scale;
  const tile = (8 * 4.2 + 6) * 0.049 * scale * 0.62 / 8;
  const point = joint => joint.getWorldPosition(new THREE.Vector3());
  for (const seat of ['top', 'bottom']) {
    const actor = createCheckersHumanActor(template, {
      seat, distance: radius + 0.56 * scale - 0.075 + (seat === 'bottom' ? 0.025 : 0),
      seatY: -0.12, height: radius * 2.4
    });
    const { rig } = actor;
    idleCheckersHuman(actor);
    for (const side of ['left', 'right']) {
      const hand = point(rig[side + 'Hand']);
      const elbow = point(rig[side + 'ForeArm']);
      const offset = Math.abs(hand.x) / actor.actor.scale.x;
      assert.ok(offset > 0.28 && offset < 0.32, 'wrists near the chair sides');
      assert.ok(Math.abs(elbow.x) < Math.abs(hand.x));
      for (const digit of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) {
        const tip = tipPosition(rig[side + digit]);
        assert.ok(Math.abs(tip.x) > tile * 4 && tip.y > 0.022, 'clear of grid and tabletop');
      }
    }
    const joints = [rig.rightUpperArm, rig.rightForeArm, rig.rightHand];
    let previous = joints.map(j => j.quaternion.clone());
    for (let i = 0; i <= 100; i++) {
      applySeatedBoardPose(rig, 'reachPiece', i / 100, 0, { forwardReach: 1, sideReach: 1 });
      joints.forEach((joint, k) => assert.ok(joint.quaternion.angleTo(previous[k]) < 0.04));
      previous = joints.map(j => j.quaternion.clone());
    }
    disposeCheckersHuman(actor);
  }
});
