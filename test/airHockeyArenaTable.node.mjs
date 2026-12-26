import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { buildAirHockeyArenaPieces, buildAirHockeyArenaTable, arenaTableMetrics, rinkDecalMetrics } from '../webapp/src/components/airHockey/arenaTable.mjs';
import { bindAirHockeyPointer } from '../webapp/src/components/airHockey/pointer.mjs';
import { AIR_HOCKEY_DIMENSIONS as D, SOURCE_FIELD as S } from '../webapp/src/components/airHockey/model.ts';
import { resolveAirHockeyRails } from '../webapp/src/components/airHockey/collisions.ts';

const field = { w: D.playfieldWidth, h: D.playfieldHeight, goalW: D.playfieldWidth * S.goalHalfWidth / S.halfWidth };
const bounds = (object) => new THREE.Box3().setFromObject(object);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < .00005, `${actual} differs from ${expected}`);

test('rink perforations use a square physical pitch and circular holes on the existing atlas', () => {
  for (const size of [[768, 1536], [512, 1024], [1440, 900]]) {
    const [width, height] = size;
    const { yPerX, columnPitch, rowPitch } = rinkDecalMetrics(field, width, height);
    near(columnPitch * field.w / width, rowPitch * field.h / height);
    near(1.55 * field.w / width, 1.55 * yPerX * field.h / height);
  }
});

test('authored table aligns with the simulation surface, end openings, side rails and floor', () => {
  const goalMaterial = new THREE.MeshStandardMaterial();
  const table = buildAirHockeyArenaTable(field, goalMaterial);
  const find = (name) => table.group.children.filter((o) => o.name === name);
  const deck = bounds(find('air-hockey-playing-plane')[0]);
  near(deck.min.x, -field.w / 2);
  near(deck.max.z, field.h / 2);
  near(deck.min.y, 0);
  const { rail, floorY } = arenaTableMetrics(field);
  const radius = field.w * .0285;
  for (const end of [-1, 1]) {
    const colliders = find('inner end bumper').filter((m) => Math.sign(m.position.z) === end);
    const [left, right] = colliders.sort((a, b) => a.position.x - b.position.x).map(bounds);
    near(left.max.x, -field.goalW / 2);
    near(right.min.x, field.goalW / 2);
    near(end > 0 ? left.min.z : left.max.z, end * field.h / 2);
    assert.equal(resolveAirHockeyRails({ x: right.min.x - radius - .03, z: end * field.h / 2 }, { x: 0, z: end * 4 }, field, radius), end > 0 ? 'south-goal' : 'north-goal');
    assert.equal(resolveAirHockeyRails({ x: right.min.x - radius + .03, z: end * field.h / 2 }, { x: 0, z: end * 4 }, field, radius), 'post');
    assert.equal(resolveAirHockeyRails({ x: right.min.x + radius + .03, z: end * field.h / 2 }, { x: 0, z: end * 4 }, field, radius), 'rail');
    const returnBed = find('dark goal return bed').find((m) => Math.sign(m.position.z) === end);
    const returnBounds = bounds(returnBed);
    near(end > 0 ? returnBounds.min.z : returnBounds.max.z, end * field.h / 2);
  }
  const [left, right] = find('inner side bumper').map(bounds);
  near(left.max.x, -field.w / 2);
  near(right.min.x, field.w / 2);
  near(bounds(table.group).min.y, floorY);
  assert.ok(rail > radius);
  assert.equal(find('goal target strip').length, 2);
  assert.ok(find('goal target strip').every((m) => m.material === goalMaterial));
  const geometries = new Set(table.group.children.map((mesh) => mesh.geometry));
  const disposals = new Map();
  for (const geometry of geometries) geometry.addEventListener('dispose', () => disposals.set(geometry, (disposals.get(geometry) || 0) + 1));
  let externalDisposals = 0;
  goalMaterial.addEventListener('dispose', () => externalDisposals++);
  table.dispose();
  assert.equal(disposals.size, geometries.size);
  assert.ok([...disposals.values()].every((count) => count === 1));
  assert.equal(externalDisposals, 0);
});

test('new mallets and puck sit on the deck with geometry matching exact hit radii', () => {
  const m = field.w * .072, p = field.w * .0285;
  const a = new THREE.Group(), b = new THREE.Group(), material = new THREE.MeshStandardMaterial();
  const pieces = buildAirHockeyArenaPieces(m, p, [a, material], [b, material], material);
  for (const mallet of [a, b]) {
    near(bounds(mallet).min.y, 0);
    near(bounds(mallet).max.x, m);
    near(bounds(mallet).max.y, pieces.gripHeight);
  }
  near(bounds(pieces.puckGroup).min.y, 0);
  near(bounds(pieces.puckGroup).max.x, p);
  assert.ok(bounds(pieces.puckGroup).max.y < pieces.gripHeight * .3);
  pieces.dispose();
});

test('touch drag holds one pointer across halfway, then stops and recovers after every cancellation path', () => {
  class Surface extends EventTarget {
    captured = null;
    setPointerCapture(id) { this.captured = id; }
    hasPointerCapture(id) { return id === this.captured; }
    releasePointerCapture(id) {
      this.captured = null;
      this.emit('lostpointercapture', { pointerId: id });
    }
    emit(type, attrs) {
      this.dispatchEvent(Object.assign(new Event(type), { pointerType: 'touch', pointerId: 7, button: 0, buttons: 1, clientY: 600, ...attrs }));
    }
  }
  const surface = new Surface(), moves = [];
  let stops = 0;
  const binding = bindAirHockeyPointer(surface, { canStart: (e) => e.clientY > 422, onMove: (e) => moves.push(e.clientY), onStop: () => stops++ });
  surface.emit('pointermove', {});
  surface.emit('pointerdown', { clientY: 300 });
  assert.deepEqual(moves, []);
  surface.emit('pointerdown', {});
  assert.equal(surface.captured, 7);
  surface.emit('pointermove', { pointerId: 8, clientY: 722 });
  surface.emit('pointermove', { clientY: 390 });
  assert.deepEqual(moves, [600, 390]);
  surface.emit('pointercancel', { pointerId: 8 });
  assert.equal(stops, 0);
  surface.emit('pointercancel', {});
  assert.equal(surface.captured, null);
  assert.equal(stops, 1);
  surface.emit('pointermove', { clientY: 450 });
  assert.equal(moves.length, 2);
  surface.emit('pointerdown', { pointerId: 8 });
  binding.cancel();
  assert.equal(stops, 2);
  surface.emit('pointerdown', {});
  // Swipe and release in the same turn, before the fixed-step loop can move.
  surface.emit('pointermove', { clientY: 475 });
  surface.emit('pointerup', {});
  assert.equal(moves.at(-1), 475, 'fast final swipe reaches the simulation target');
  assert.equal(stops, 2, 'normal release holds final swipe target without cancelling it');
  surface.emit('pointermove', { pointerType: 'mouse', buttons: 0, clientY: 580 });
  assert.equal(moves.at(-1), 580);
  binding.dispose();
  surface.emit('pointerdown', {});
  assert.equal(moves.at(-1), 580);
});
