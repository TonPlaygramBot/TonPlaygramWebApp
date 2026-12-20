import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import {
  CHECKER_PIECE_SURFACE_OFFSET_MULTIPLIER, createCheckerMesh, setCrowningProgress
} from '../webapp/src/games/checkers/checkerToken.js';
import { measureCaptureLift, placeCapturedPiece } from '../webapp/src/games/chess/captureTravel.js';

const chipSet = { light: '#f59e0b', dark: '#0f766e' };

test('checker finishes retain the original footprint, table contact and an unobstructed metal rim', () => {
  for (const side of ['light', 'dark']) {
    for (const tile of [0.049, 1, 4.2]) {
      const token = createCheckerMesh({ tile, side, king: false, chipSet,
        checkerHeadPreset: { roughness: 0.61 } });
      token.position.y = tile * CHECKER_PIECE_SURFACE_OFFSET_MULTIPLIER;
      const bounds = new THREE.Box3().setFromObject(token);
      assert.ok(Math.abs(bounds.min.y) < 1e-7);
      assert.ok(Math.abs(bounds.max.x - tile * 0.368 * 0.92) < 1e-7);
      assert.equal(token.children.length, 2, 'only two draws per ordinary checker');
      assert.equal(token.getObjectByName('checker').material.roughness, 0.61);
      assert.equal(token.getObjectByName('checker').material.color.getHexString(), chipSet[side].slice(1));
      const ray = new THREE.Raycaster(new THREE.Vector3(tile * 0.235 * 0.92, tile, 0), new THREE.Vector3(0, -1, 0));
      assert.equal(ray.intersectObject(token)[0].object.name, 'rim');
    }
  }
});

test('promotion emerges only after landing and finishes identically when frames skip', () => {
  for (const side of ['light', 'dark']) {
    const args = { tile: 1, side, king: true, chipSet };
    const token = createCheckerMesh(args);
    const final = createCheckerMesh(args);
    const crown = token.getObjectByName('crown');
    const rim = token.getObjectByName('rim');
    assert.notEqual(crown.geometry, final.getObjectByName('crown').geometry);
    assert.notEqual(rim.material, final.getObjectByName('rim').material);
    for (const t of [0, 0.4, 0.82]) {
      setCrowningProgress(token, t);
      assert.equal(crown.visible, false);
      assert.equal(rim.material.color.getHexString(), 'e1e8ef');
    }
    setCrowningProgress(token, 0.91);
    assert.ok(crown.visible && crown.scale.y > 0 && crown.scale.y < 1);
    for (const t of [1, 0, 1]) setCrowningProgress(token, t);
    assert.ok(crown.scale.equals(final.getObjectByName('crown').scale));
    assert.ok(rim.material.color.equals(final.getObjectByName('rim').material.color));
    const bounds = new THREE.Box3().setFromObject(token);
    assert.ok(bounds.max.y > 0.178 * 0.92 && bounds.max.y <= 0.224 * 0.92);
    assert.ok(Math.abs(bounds.min.y + CHECKER_PIECE_SURFACE_OFFSET_MULTIPLIER) < 1e-7);
  }
});

// Exercise the exact procedural fallback used when a selected chess asset
// cannot load. Keep the test independent of browser and online matchmaking.
const source = readFileSync(new URL('../webapp/src/pages/Games/ChessBattleRoyal.jsx', import.meta.url), 'utf8');
const slice = (a, b) => source.slice(source.indexOf(a), source.indexOf(b));
const piece = new Function('THREE', 'clamp01',
  slice('function buildLathe(', 'function makePieceMaterialFromStyle(') +
  slice('function buildBeautifulGamePiece(', 'function buildBeautifulGameFallback(') +
  'return buildBeautifulGamePiece;'
)(THREE, v => Math.max(0, Math.min(v, 1)));

test('fallback chess pieces have connected upper assemblies and a recognizable castellated rook', () => {
  for (const type of 'KQBNRP') {
    const model = piece(type, '#ffffff', '#cc9955');
    model.position.set(0, 0, 0);
    model.updateMatrixWorld();
    const solid = new THREE.Box3();
    model.traverse(node => {
      if (!node.isMesh) return;
      const bounds = new THREE.Box3().setFromObject(node);
      if (!solid.isEmpty()) assert.ok(solid.intersectsBox(bounds), type + ' detached part');
      solid.union(bounds);
    });
    assert.ok(Math.abs(solid.min.y) < 1e-6);
    if (type === 'R') {
      const top = model.children.at(-1).geometry;
      assert.equal(top.parameters.shapes.length, 6);
    }
  }
});

test('chess carry clears a rotated, non-uniform board, tall blockers and existing tray pieces at any frame rate', () => {
  const board = new THREE.Group();
  board.position.set(2, 3, -4);
  board.scale.set(0.2, 0.3, 0.4);
  board.rotation.y = 1.1;
  function add(x, z, type) {
    const model = piece(type, '#111111', '#cc9955');
    model.position.set(x, 0.1, z);
    board.add(model);
    return model;
  }
  const mesh = add(0, -2, 'P');
  const start = mesh.position.clone();
  const target = new THREE.Vector3(0, 0.1, 4);
  const blocker = add(0.54, 1, 'K');
  const tray = add(0, 3, 'R');
  const offPath = add(2, 0, 'Q');
  offPath.scale.setScalar(2);
  const beyond = add(0, 6, 'N');
  beyond.scale.y = 3;
  const lift = measureCaptureLift(mesh, target, board.children, 1);
  assert.ok(lift > 1.7 && lift < 2, 'only intervening pieces set the height');
  blocker.visible = false;
  const trayLift = measureCaptureLift(mesh, target, board.children, 1);
  assert.ok(trayLift < lift && trayLift > 0.9);
  blocker.visible = true;
  for (const frames of [1, 30, 60, 120]) {
    for (let i = 0; i <= frames; i++) {
      placeCapturedPiece({ mesh, start, target, lift }, i / frames);
      if (!i) assert.ok(mesh.position.equals(start));
      if (i === frames) assert.ok(mesh.position.equals(target));
      if (mesh.position.z > start.z && mesh.position.z < target.z) {
        assert.ok(Math.abs(mesh.position.y - start.y - lift) < 1e-9);
      }
    }
  }
  assert.equal(blocker.position.z, 1);
  assert.equal(tray.position.z, 3);
});
