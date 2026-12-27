import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { ludoSeatDistance } from '../webapp/src/utils/ludoSeatCamera.ts';
import { framePlayerView } from '../webapp/src/games/oligarchs/camera.js';
import { buildBoard, STEP_MS, tilePosition } from '../webapp/src/games/oligarchs/board.js';
import { FIELDS, SEATS } from '../webapp/src/games/oligarchs/fields.mjs';
import { createGame, applyAction } from '../webapp/src/games/oligarchs/rules.mjs';

function fixture(t, low = false) {
  // Supply the missing canvas surface in Node, preserving the board's real
  // Three.js geometry, UVs, instance data, animation and hit testing.
  const nop = () => {};
  const gradient = () => ({ addColorStop: nop });
  const labels = [];
  let reduced = false;
  const ctx = {
    createRadialGradient: gradient,
    createLinearGradient: gradient,
    translate: nop,
    rotate: nop,
    scale: nop,
    stroke: nop,
    save: nop,
    restore: nop,
    fill: nop,
    arc: nop,
    beginPath: nop,
    strokeRect: nop,
    fillRect: nop,
    fillText: (text) => labels.push(text)
  };
  const env = {
    document: { createElement: () => ({ getContext: () => ctx }) },
    window: { matchMedia: () => ({ matches: reduced }) },
    Path2D: class {}
  };
  for (const [key, value] of Object.entries(env)) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() =>
      descriptor ? Object.defineProperty(globalThis, key, descriptor) : delete globalThis[key]
    );
  }
  const scene = new T.Scene();
  const board = buildBoard(scene, { low });
  const root = scene.children[0];
  const pawns = root.children.filter((o) => o.geometry?.type === 'LatheGeometry');
  const ring = root.children.find((o) => o.geometry?.type === 'RingGeometry');
  const deeds = root.getObjectByProperty('isInstancedMesh', true);
  const game = createGame();
  board.update(game, null, 0);
  scene.updateMatrixWorld(true);
  return {
    scene,
    board,
    root,
    pawns,
    ring,
    deeds,
    game,
    labels,
    reduce: () => {
      reduced = true;
    }
  };
}

test('Every field can be selected from the player seat, overhead and arena in portrait and landscape', (t) => {
  const { board, labels, ring, game } = fixture(t, true);
  const camera = new T.PerspectiveCamera(41, 1, 0.025, 50);
  const center = new T.Vector3(0, 0.055, 0);
  const eye = new T.Vector3(0, 0.53, 1.27);
  const ray = new T.Raycaster();
  const pickAt = (point) => {
    const screen = point.clone().project(camera);
    assert.ok(Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1);
    ray.setFromCamera(screen, camera);
    return board.pick(ray);
  };
  for (const [width, height] of [
    [360, 560],
    [390, 520],
    [430, 760],
    [844, 230]
  ]) {
    camera.aspect = width / height;
    for (const view of [0, 1, 2]) {
      if (!view) {
        framePlayerView(camera, eye, { yaw: 0, pitch: 0 }, 1);
        const anchor = camera.position.clone();
        const fov = camera.fov;
        framePlayerView(camera, eye, { yaw: 0.2, pitch: 0.1 }, 0.8);
        assert.deepEqual(camera.position, anchor);
        assert.ok(camera.fov < fov);
        framePlayerView(camera, eye, { yaw: 0, pitch: 0 }, 1);
        for (const x of [-0.69, 0.69]) for (const z of [-0.69, 0.69]) {
          const corner = new T.Vector3(x, 0.055, z).project(camera);
          assert.ok(Math.abs(corner.x) < 1 && Math.abs(corner.y) < 1);
        }
      } else {
        camera.fov = 41;
        camera.updateProjectionMatrix();
        const tilt = view === 1 ? Math.PI * 0.495 : 0.76;
        const distance = ludoSeatDistance(camera, view === 1 ? 0.7 : 1.02, 0.14, tilt, 0, 0, center.y);
        const yaw = view === 1 ? 0 : Math.PI / 4;
        const back = Math.cos(tilt) * distance;
        camera.position.set(
          Math.sin(yaw) * back,
          center.y + Math.sin(tilt) * distance,
          Math.cos(yaw) * back
        );
        camera.lookAt(center);
        camera.updateMatrixWorld();
      }
      assert.equal(pickAt(center), null);
      for (const { index, name } of FIELDS) {
        const point = tilePosition(index);
        assert.ok(labels.includes(name));
        assert.equal(pickAt(point), index);
        board.update(game, index, 1);
        assert.equal(ring.visible, true);
        assert.equal(ring.position.x, point.x);
        assert.equal(ring.position.z, point.z);
        assert.ok(ring.position.y > point.y);
      }
    }
  }
  board.update(game, null, 2);
  assert.equal(ring.visible, false);
  board.dispose();
});

test('Pawns wait for the die, then hop once along the route. New state, reduced motion and shortcuts stay aligned', (t) => {
  const { board, pawns, game, reduce } = fixture(t);
  assert.equal(pawns.length, 4);
  const starts = pawns.map((o) => o.position.clone());
  for (const [i, p] of starts.entries())
    for (const q of starts.slice(i + 1)) assert.ok(p.distanceTo(q) > 0.054);
  const rolled = applyAction(game, 0, { type: 'roll' }, () => 0.24);
  assert.equal(rolled.dice, 2);
  board.update(rolled, null, 100);
  board.update(rolled, null, 999);
  assert.deepEqual(
    pawns.map((o) => o.position),
    starts
  );
  board.update(rolled, null, 1000 + STEP_MS / 2);
  assert.ok(pawns[0].position.y > starts[0].y);
  assert.ok(pawns[0].position.x < starts[0].x);
  const bought = applyAction(rolled, 0, { type: 'buy' });
  board.update(bought, null, 1000 + 2 * STEP_MS);
  assert.equal(pawns[0].position.y, starts[0].y);
  assert.ok(Math.abs(pawns[0].position.x - starts[0].x + 0.3) < 1e-6);
  assert.deepEqual(
    pawns.slice(1).map((o) => o.position),
    starts.slice(1)
  );
  const next = applyAction({ ...bought, phase: 'roll', round: 2 }, 0, { type: 'roll' }, () => 0);
  board.update(next, null, 1500);
  const chosen = applyAction(next, 0, { type: 'route', short: true });
  board.update(chosen, null, 2500);
  board.update(chosen, null, 2500 + STEP_MS / 2);
  assert.ok(pawns[0].position.z < starts[0].z - 0.15);
  board.update(chosen, null, 2500 + STEP_MS);
  assert.ok(Math.abs(pawns[0].position.x - (tilePosition(5).x - 0.034)) < 1e-6);
  reduce();
  const resumed = applyAction({ ...chosen, phase: 'roll', round: 3 }, 0, { type: 'roll' }, () => 0);
  board.update(resumed, null, 2900);
  assert.ok(Math.abs(pawns[0].position.x - (tilePosition(6).x - 0.034)) < 1e-6);
  board.dispose();
});

test('Ownership stripes change seats, levels clear on sale and shared GPU resources dispose once', (t) => {
  const { scene, board, root, game, deeds } = fixture(t);
  const resources = new Map();
  root.traverse((o) => {
    for (const item of [o.geometry, o.material, o.material?.map, o.isInstancedMesh ? o : null]) {
      if (!item || resources.has(item)) continue;
      resources.set(item, 0);
      item.addEventListener('dispose', () => resources.set(item, resources.get(item) + 1));
    }
  });
  const setDeed = (owner, level) => {
    const lots = game.lots.slice();
    lots[4] = { owner, level };
    board.update({ ...game, lots }, null, 0);
  };
  setDeed(0, 2);
  assert.equal(deeds.count, 3);
  const m = new T.Matrix4(),
    ink = new T.Color();
  deeds.getMatrixAt(0, m);
  assert.ok(new T.Vector3().setFromMatrixPosition(m).distanceTo(tilePosition(4)) < 0.075);
  for (const seat of [0, 1, 2, 3]) {
    setDeed(seat, 1);
    assert.equal(deeds.count, 2);
    deeds.getColorAt(0, ink);
    assert.equal(ink.getHex(), new T.Color(SEATS[seat]).getHex());
  }
  setDeed(null, 0);
  assert.equal(deeds.count, 0);
  board.dispose();
  assert.equal(scene.children.length, 0);
  for (const count of resources.values()) assert.equal(count, 1);
});
