import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { loadCheckersHumanTemplate } from './checkersHumanFixture.mjs';
import {
  tableY,
  tile,
  radius,
  modelScale,
  scale,
  countLegIntersections,
  legPoints
} from './checkersTableFixture.mjs';
import {
  createMurlanStyleTable,
  TABLE_SHAPE_OPTIONS
} from '../webapp/src/utils/murlanTable.js';
import {
  duelBoardShape,
  duelTableFit
} from '../webapp/src/games/chess/duelTableFit.js';
import { buildArenaChair } from '../webapp/src/games/shared/arenaFurniture.js';
import { fitCheckersTable } from '../webapp/src/games/checkers/checkersTableFit.ts';
import { createCheckersHumanActor } from '../webapp/src/games/checkers/checkersHumanActors.ts';
import {
  saveBoneRig,
  applySeatedBoardPose
} from '../webapp/src/games/chess/seatedHumanRig.ts';

const floor = -0.44 - 0.012 * modelScale;
const factor = 0.7225 * 0.84;
const chessHeight = 1.13 * 0.55 + 0.15 * 0.09 * 0.55 * 1.575 * 0.8 * factor;
const vector = new THREE.Vector3();
const fitChess = duelTableFit(chessHeight),
  fitDraughts = duelTableFit(tableY, floor);
const template = await loadCheckersHumanTemplate();
const checkers = ['top', 'bottom'].map((seat) =>
  createCheckersHumanActor(template, {
    seat,
    distance: radius + 0.56 * scale - 0.075 + (seat === 'bottom' ? 0.025 : 0),
    seatY: fitDraughts.hipsY,
    height: fitDraughts.playerHeight
  })
);
const samples = checkers.flatMap(legPoints);
const close = (actual, expected, eps = 1e-5) =>
  assert.ok(Math.abs(actual - expected) < eps, actual + ' vs ' + expected);
test('both duel rooms match Snake seat pad, back and player dimensions after parent transforms', () => {
  for (const [fit, width, height, ground] of [
    [fitChess, 0.94 * factor, 0.94 * factor, -0.8570625],
    [fitDraughts, 0.9, 0.81, 0]
  ]) {
    const chair = buildArenaChair(
      fit.chair(width, height, ground)
    ).chairTemplate;
    chair.scale.set(width, height, width);
    chair.position.y = -ground * height;
    chair.updateMatrixWorld(true);
    close(new THREE.Box3().setFromObject(chair).min.y, 0);
    close(new THREE.Box3().setFromObject(chair).max.y / fit.unit, 0.94);
    const pad = new THREE.Raycaster(
      new THREE.Vector3(0, 2, 0),
      new THREE.Vector3(0, -1, 0)
    ).intersectObject(chair)[0];
    close(pad.point.y / fit.unit, 0.46);
    close((chair.userData.arenaChair.width * width) / fit.unit, 0.56);
    close((chair.userData.arenaChair.depth * width) / fit.unit, 0.54);
    close(fit.playerHeight / fit.unit, 1.78);
  }
});
test('actual idle chess and checkers shoes land at the floor', async () => {
  for (const entry of checkers) {
    close(
      new THREE.Box3().setFromObject(entry.actor, true).min.y,
      floor,
      0.002
    );
  }
  const actor = await loadCheckersHumanTemplate();
  const chair = new THREE.Group();
  const k = 0.94 * factor;
  chair.scale.setScalar(k);
  chair.add(actor);
  const size = new THREE.Box3().setFromObject(actor).getSize(vector);
  actor.scale.setScalar(fitChess.playerHeight / k / size.y);
  const rig = saveBoneRig(actor);
  applySeatedBoardPose(rig, 'idle', 1, 0);
  chair.updateMatrixWorld(true);
  actor.position.y +=
    (fitChess.hipsY - rig.hips.getWorldPosition(vector).y) / k;
  chair.updateMatrixWorld(true);
  close(new THREE.Box3().setFromObject(actor, true).min.y, 0, 0.002);
});
for (const chess of [false, true])
  for (const shape of TABLE_SHAPE_OPTIONS) {
    test(
      (chess ? 'Chess' : 'Checkers') +
        ' ' +
        shape.id +
        ' supports the full framed board, without a floating corner',
      () => {
        const y = chess ? chessHeight : tableY;
        const fit = chess ? fitChess : fitDraughts;
        const table = createMurlanStyleTable({
          arena: new THREE.Group(),
          tableRadius: chess ? 2.74 * 0.55 * 0.8 * factor : radius,
          tableHeight: y,
          floorY: chess ? 0 : floor,
          flushPlayingSurface: true,
          shapeOption: duelBoardShape(shape)
        });
        if (!chess) {
          fitCheckersTable(table.group, { tableId: shape.id, surfaceY: y });
          assert.equal(countLegIntersections(table.group, samples), 0);
        }
        table.group.updateMatrixWorld(true);
        const half = chess
          ? (39.6 * 0.0359 * factor * 0.77 * 1.18) / 2
          : tile * 4 * 1.14;
        for (const x of [-half, half])
          for (const z of [-half, half]) {
            const hit = new THREE.Raycaster(
              new THREE.Vector3(x, y + 0.2, z),
              new THREE.Vector3(0, -1, 0)
            ).intersectObject(table.group, true)[0];
            assert.ok(hit && hit.point.y >= y - 0.002, 'board overhang');
            assert.ok(
              hit.object.material === table.materials.surfaceMat,
              'corner misses playing cloth'
            );
          }
        for (const local of [false, true]) {
          const edge = chess
            ? table.getOuterRadius(new THREE.Vector2(0, local ? 1 : -1))
            : 0.31;
          close(
            (fit.distance(edge, local) - edge) / fit.unit - 0.27,
            local ? 0.045 : 0.055
          );
        }
        table.dispose();
      }
    );
  }
