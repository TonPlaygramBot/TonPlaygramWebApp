import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createMatch } from '../shared/tabletennis/engine.js';
import {
  careerResult,
  freshCareer,
  normalizeCareer,
  careerDrill,
  careerTaskIndex,
  drillTarget,
  hitsDrillTarget,
  TOUR
} from '../shared/tabletennis/career.js';
const { outputFiles } = await build({
  stdin: {
    contents: `export * from './camera'; export * from './animation'; export * as THREE from 'three';`,
    resolveDir: new URL('../webapp/src/games/tabletennis/', import.meta.url)
      .pathname,
    loader: 'ts'
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm'
});
const { tableCamera, tableFingerDirection, tableTapPoint, humanPose, THREE } =
  await import(
    'data:text/javascript;base64,' +
      Buffer.from(outputFiles[0].text).toString('base64')
  );

test('portrait swipes retain all eight screen headings for both seats and end changes', () => {
  for (const width of [320, 390, 480])
    for (const swapped of [false, true])
      for (const seat of [0, 1]) {
        const stage = new THREE.Group(),
          camera = new THREE.PerspectiveCamera();
        stage.rotation.y =
          (seat === 0 ? 1 : -1) * (swapped ? -1 : 1) < 0 ? Math.PI : 0;
        stage.updateMatrixWorld(true);
        tableCamera(camera, width, 750);
        const sign = stage.rotation.y ? -1 : 1;
        for (const [x, z] of [
          [-0.55, -0.94],
          [0.68, -0.2]
        ]) {
          const point = new THREE.Vector3(x, 0.76, z * sign);
          const screen = stage.localToWorld(point.clone()).project(camera);
          const tap = tableTapPoint(
            camera,
            stage,
            new THREE.Vector2(screen.x, screen.y)
          );
          assert.ok(Math.hypot(tap.x - point.x, tap.z - point.z) < 1e-8);
        }
        const anchor = { x: 0.2 * sign, y: 1.05, z: 1.15 * sign };
        for (const [dx, dy] of [
          [0, -1],
          [1, -1],
          [1, 0],
          [1, 1],
          [0, 1],
          [-1, 1],
          [-1, 0],
          [-1, -1]
        ]) {
          const heading = tableFingerDirection(camera, stage, anchor, dx, dy);
          const project = (v) => stage.localToWorld(v).project(camera);
          const a = project(new THREE.Vector3(anchor.x, anchor.y, anchor.z));
          const b = project(
            new THREE.Vector3(
              anchor.x + heading.x * 0.0001,
              anchor.y,
              anchor.z + heading.z * 0.0001
            )
          );
          const sx = (b.x - a.x) * camera.aspect,
            sy = -(b.y - a.y);
          assert.ok(
            (sx * dx + sy * dy) / Math.hypot(sx, sy) / Math.hypot(dx, dy) >
              0.99999
          );
        }
        assert.equal(camera.position.y, 1.62);
        for (const x of [-0.915, 0.915]) {
          const net = new THREE.Vector3(x, 0.915, 0).project(camera);
          assert.ok(
            Math.abs(net.x) < 1 && Math.abs(net.y) < 1,
            'Entire net stays in portrait frame'
          );
        }
      }
});

test('ready wrists stay on their anatomical sides, and the racket is held forward', () => {
  const s = createMatch({ ai: false });
  s.phase = 'point';
  s.time = 3;
  for (const seat of [0, 1]) {
    const yaw = seat === 0 ? Math.PI : 0;
    const pose = humanPose(s, seat, yaw),
      anatomicalRight = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
    const base = new THREE.Vector3(s.players[seat].x, 0, s.players[seat].z);
    assert.ok(pose.rightHand.clone().sub(base).dot(anatomicalRight) > 0);
    assert.ok(pose.leftHand.clone().sub(base).dot(anatomicalRight) < 0);
    assert.ok(pose.paddleCenter.y > pose.paddleGrip.y + 0.1);
  }
});

test('legacy rounds map to arcade drills and keep earned credits, upgrades and medals', () => {
  const career = normalizeCareer({
    tour: 2,
    round: 1,
    wins: 7,
    credits: 4,
    upgrades: [1, 2, 0],
    medals: ['rally-0']
  });
  assert.equal(careerTaskIndex(career), 7);
  assert.equal(careerDrill(career).kind, 'defend');
  assert.deepEqual(career.medals, ['rally-0']);
  assert.equal(career.credits, 4);
  assert.deepEqual(career.upgrades, [1, 2, 0]);
});

test('the 15 drills progress through placement, defense and points at each stop', () => {
  let career = careerResult(freshCareer(), false, 3);
  assert.equal(career.losses, 1);
  assert.equal(career.credits, 0);
  for (let index = 0; index < 15; index++) {
    const drill = careerDrill(career);
    assert.equal(careerTaskIndex(career), index);
    assert.equal(drill.kind, ['target', 'defend', 'score'][index % 3]);
    assert.ok(drill.attempts >= drill.goal);
    if (drill.kind === 'target') {
      for (let hits = 0; hits < drill.goal; hits++) {
        const { x, depth, radiusX, radiusDepth } = drillTarget(drill, hits);
        assert.ok(Math.abs(x) + radiusX <= 1);
        assert.ok(depth - radiusDepth > 0 && depth + radiusDepth <= 1);
        assert.equal(hitsDrillTarget(drill, hits, x, depth), true);
        assert.equal(
          hitsDrillTarget(drill, hits, x + radiusX, depth + radiusDepth),
          false
        );
      }
    }
    career = careerResult(career, true, 3);
  }
  assert.equal(career.completed, true);
  assert.equal(career.wins, 15);
  assert.equal(
    career.credits,
    30 + TOUR.reduce((sum, stop) => sum + stop.prize, 0)
  );
  assert.deepEqual(careerResult(career, true, 10), {
    ...career,
    bestRally: 10
  });
});
