import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from '../webapp/node_modules/three/build/three.module.js';
import {
  buildEliminationArena,
  SEAT_COLORS
} from '../webapp/src/components/airHockey/eliminationTable.js';
import { tableEdges, createElimination } from '../webapp/src/components/airHockey/elimination.mjs';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' differs from ' + b);

test('the local goal is always at the bottom and every gate fits with reversible pointer projection', () => {
  assert.equal(new Set(SEAT_COLORS).size, 6);
  for (let n = 2; n <= 6; n++) {
    const edges = tableEdges(n);
    for (let seat = 0; seat < n; seat++) {
      const arena = buildEliminationArena(n, seat);
      for (const [w, h] of [
        [360, 800],
        [844, 390]
      ]) {
        arena.resize(w, h);
        const goal = edges[seat];
        const bottom = new Vector3(goal.x, 0, goal.z).project(arena.camera);
        near(bottom.x, 0);
        for (const edge of edges) {
          const projected = new Vector3(edge.x, 0, edge.z).project(arena.camera);
          assert.ok(bottom.y <= projected.y + 0.00001);
          const point = arena.point(projected.x, projected.y);
          near(point.x, edge.x);
          near(point.z, edge.z);
          for (const t of [-edge.half, edge.half]) {
            const corner = new Vector3(edge.x + t * edge.nz, 0, edge.z - t * edge.nx).project(
              arena.camera
            );
            assert.ok(Math.abs(corner.x) < 1 && Math.abs(corner.y) < 1);
          }
        }
      }
      assert.equal(arena.point(NaN, 0), null);
      arena.dispose();
    }
  }
});

test('two sliding leaves seal only the eliminated goal, reset cleanly and share disposable geometry', () => {
  const n = 6,
    seat = 4;
  const arena = buildEliminationArena(n);
  const state = createElimination(n);
  const edge = tableEdges(n)[seat];
  const leaves = arena.scene.children.filter((m) => m.name === 'Goal shutter ' + seat);
  const visible = () =>
    arena.scene.children.filter((o) => o.visible && o.name.startsWith('Goal shutter'));
  arena.update(state, 1);
  assert.equal(visible().length, 0);
  state.seats[seat].remaining = 0;
  arena.update(state, 0.14);
  assert.equal(visible().length, 2);
  assert.ok(leaves[0].scale.x > 0 && leaves[0].scale.x < edge.goal);
  arena.update(state, 0.3);
  for (const leaf of leaves) {
    near(leaf.scale.x, edge.goal);
    near(Math.abs(leaf.position.x * edge.nz - leaf.position.z * edge.nx), edge.goal / 2);
  }
  arena.update(createElimination(n), 0);
  assert.equal(visible().length, 0);
  let meshes = 0,
    releases = 0;
  arena.scene.traverse((m) => {
    if (m.isMesh) meshes++;
  });
  assert.ok(meshes < 55);
  leaves[0].geometry.addEventListener('dispose', () => releases++);
  arena.dispose();
  assert.equal(releases, 1);
  assert.equal(arena.scene.children.length, 0);
});

test('the existing lathed pieces align with physics, keep each seat color, and survive restart', () => {
  const state = createElimination(5);
  state.puck.x = 0.37;
  state.puck.z = -0.26;
  state.seats[3].remaining = 0;
  for (let play = 0; play < 2; play++) {
    const arena = buildEliminationArena(5, 2);
    arena.resize(390, 844);
    arena.update(state, 1 / 60);
    const puck = arena.scene.getObjectByName('Match puck');
    near(puck.position.x, state.puck.x);
    near(puck.position.z, state.puck.z);
    const get = (i) => arena.scene.getObjectByName('Seat mallet ' + i);
    state.seats.forEach((seat, i) => {
      const mallet = get(i);
      assert.equal(mallet.children[0].geometry.type, 'LatheGeometry');
      assert.equal(mallet.children[0].geometry, get(0).children[0].geometry);
      assert.equal('#' + mallet.children[0].material.color.getHexString(), SEAT_COLORS[i]);
      assert.equal(mallet.visible, seat.remaining > 0);
      near(mallet.position.x, seat.x);
      near(mallet.position.z, seat.z);
    });
    arena.dispose();
  }
});
