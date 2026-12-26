import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {
  CARD_W, CARD_H, CHIP_PITCH, COMMUNITY_CARD_SCALE, TABLE_HEIGHT,
  computeCommunitySlotPosition, computePotAnchor, frameTexasOverhead, frameTexasSeat,
  holePosition, seatSurface
} from '../webapp/src/pages/Games/shared/texasSurface.js';

import { facePokerSeat } from '../webapp/src/pages/Games/shared/turnSeatFocus.js';

const seat = seatSurface(0, 4);
const table = new T.Plane(new T.Vector3(0, 1, 0), -TABLE_HEIGHT);

function checkPlayArea(camera, width, height, inset) {
  camera.updateMatrixWorld();
  function screen(point) {
    const ndc = point.clone().project(camera);
    const y = (1 - ndc.y) * height / 2;
    assert.ok(Math.abs(ndc.x) < 0.99 && y > 0 && y <= height - inset + 0.01,
      `${width}×${height} x=${ndc.x}, y=${y} (limit ${height - inset})`);
    return ndc;
  }
  function card(center, scale = 1) {
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      screen(center.clone().add(new T.Vector3(x * CARD_W, 0, z * CARD_H).multiplyScalar(scale / 2)));
    }
  }
  for (let i = 0; i < 5; i++) card(computeCommunitySlotPosition(i, seat), COMMUNITY_CARD_SCALE);
  for (const i of [0, 1]) card(holePosition(seat, i));
  for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
    const chip = seat.chipAnchor.clone().add(new T.Vector3(x * CHIP_PITCH, 0, z * CHIP_PITCH));
    const ray = new T.Raycaster();
    ray.setFromCamera(screen(chip), camera);
    assert.ok(ray.ray.intersectPlane(table, new T.Vector3()).distanceTo(chip) < 1e-6);
  }
}

for (const [width, height, inset] of [
  [568, 320, 118], [667, 375, 118], [844, 390, 139], [932, 430, 118],
  [320, 568, 230], [360, 800, 230], [390, 844, 264], [430, 932, 230]
]) {
  test(`Texas ${width}×${height} keeps both hole cards, the board and nine chip picks clear of controls`, () => {
    const camera = new T.PerspectiveCamera(52, width / height, 0.1, 5000);
    // Switch views on the same camera to catch accumulated offsets and zoom.
    const portrait = width < height;
    for (const distance of [2.97, 3.31]) {
      camera.fov = portrait ? 66 : 52;
      camera.position.set(0, TABLE_HEIGHT + (portrait ? 1.62 : 1.42), distance + (portrait ? .36 : -.1));
      const rail = seat.chipAnchor.clone();
      rail.y -= CARD_H * .28;
      const target = computePotAnchor().lerp(rail, .48);
      target.y += CARD_H * .2;
      camera.up.set(0, 1, 0);
      camera.lookAt(target);
      frameTexasSeat(camera, camera.position, camera.quaternion, seat, width, height, inset);
      checkPlayArea(camera, width, height, inset);
      if (!portrait) {
        frameTexasSeat(camera, camera.position, camera.quaternion, seat, width, height, inset, true);
        checkPlayArea(camera, width, height, inset);
        for (const radius of [3.0343, 3.31]) {
          const crown = new T.Vector3(0,3.1,-radius).project(camera);
          assert.ok(crown.y < .99 && crown.y > 0, 'two-seat rival stays visible above the table');
        }
      }
      camera.fov = 52;
      for (const zoom of [1, .82, 1.1]) {
        const y = frameTexasOverhead(camera, width, height, inset, zoom);
        camera.position.set(0, y, .307);
        camera.up.set(0, 0, -1);
        camera.lookAt(0, TABLE_HEIGHT, 0);
        assert.equal(camera.zoom, 1);
        checkPlayArea(camera, width, height, inset);
      }
    }
  });
}

test('all supported seats have their own reachable cards and stack without moving board or committed bet', () => {
  for (let count = 2; count <= 8; count++) {
    for (let index = 0; index < count; index++) {
      const seat = seatSurface(index, count);
      assert.ok(seat.cardAnchor.dot(seat.forward) > 1.50);
      assert.ok(seat.chipAnchor.dot(seat.forward) > 1.51);
      assert.ok(Math.abs(seat.betAnchor.dot(seat.forward)-.97)<1e-9);
      assert.ok(Math.abs(computeCommunitySlotPosition(2,seat).dot(seat.forward)-.39)<1e-9);
      const feltLimit = 2.55 * Math.cos(Math.PI/6);
      const onFelt = point => assert.ok(Math.hypot(point.x,point.z)<feltLimit);
      for (const side of [-1,1]) {
        for (const front of [-1,1]) {
          const offset = (center,w,h) => center.addScaledVector(seat.right,side*w)
            .addScaledVector(seat.forward,front*h);
          for (const slot of [0,1]) onFelt(offset(holePosition(seat,slot),CARD_W/2,CARD_H/2));
          onFelt(offset(seat.chipAnchor.clone(),CHIP_PITCH*1.5,CHIP_PITCH*1.5));
        }
      }
    }
  }
});

for (const [width, height, inset] of [[844, 390, 139], [932, 430, 118]]) {
  test(`Texas ${width}×${height} frames the full board, winner and lead chip through each payout`, () => {
    const camera = new T.PerspectiveCamera(52, width / height, .1, 5000);
    const up = new T.Vector3(0, 1, 0);
    const human = seatSurface(0, 8);
    const position = new T.Vector3(0, TABLE_HEIGHT + 1.42, 3.1);
    const pot = computePotAnchor();
    camera.position.copy(position);
    camera.lookAt(pot);
    frameTexasSeat(camera, position, camera.quaternion, human, width, height, inset);
    const baseline = camera.clone();
    const basis = { position, baseForward: camera.getWorldDirection(new T.Vector3()),
      baseUp: up.clone().applyQuaternion(camera.quaternion),
      baseRight: new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion),
      baseZoom: camera.zoom };
    const board = [0, 4].flatMap(idx => [-1, 1].map(side => computeCommunitySlotPosition(idx, human)
      .addScaledVector(human.right, (idx === 0 ? -1 : 1) * CARD_W * COMMUNITY_CARD_SCALE / 2)
      .addScaledVector(human.forward, side * CARD_H * COMMUNITY_CARD_SCALE / 2)));
    const bottom = -1 + (inset + 14) * 2 / height;
    for (let i = 0; i < 8; i++) {
      const seat = seatSurface(i, 8);
      seat.seatPos = seat.forward.clone().multiplyScalar(2.95);
      seat.isHuman = i === 0;
      const winner = seat.isHuman ? seat.chipAnchor : seat.seatPos.clone()
        .addScaledVector(seat.forward, -.6).setY(seat.cardAnchor.y + .61);
      for (const progress of [.0, .3, .65, .9, 1]) {
        camera.copy(baseline);
        const point = pot.clone().lerp(seat.chipAnchor, progress);
        const angles = { yaw: 0, pitch: 0 };
        facePokerSeat(angles, basis, camera, seat, 1, { point, board, bottom, self: seat.isHuman });
        const yaw = new T.Quaternion().setFromAxisAngle(up, angles.yaw);
        const pitch = new T.Quaternion().setFromAxisAngle(basis.baseRight.clone().applyQuaternion(yaw), angles.pitch);
        const forward = basis.baseForward.clone().applyQuaternion(yaw).applyQuaternion(pitch);
        camera.up.copy(basis.baseUp.clone().applyQuaternion(yaw).applyQuaternion(pitch));
        camera.lookAt(position.clone().add(forward));
        camera.updateMatrixWorld();
        for (const target of [...board, point, winner]) {
          const projected = target.clone().project(camera);
          assert.ok(Math.abs(projected.x) <= .98 && projected.y <= .98 && projected.y >= bottom - .04,
            `seat ${i}, travel ${progress}: ${projected.toArray()}`);
        }
      }
    }
  });
}
