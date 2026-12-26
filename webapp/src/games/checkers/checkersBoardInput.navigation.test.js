import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createInitialBoard } from '../../../../shared/checkersRules.js';
import { applyMoveToBoard, getMovesForSide } from '../../pages/Games/shared/checkersAi.js';
import { checkersPortraitFov, CHECKERS_HUMAN_CAMERA_TARGET_HEIGHT } from './checkersHumanActors.ts';
import { addCheckersHints, bindCheckersPointer, checkersSurfaceY, pickCheckerCell } from './checkersBoardInput.js';

const scale = 0.48 * 0.68;
const tile = (8 * 4.2 + 6) * 0.049 * scale * 0.62 / 8;
// Measurements are relative to table height. Offsets exercise non-fullscreen canvases.
const origin = { x: 0, y: 0.022, z: 0, tile };
const colors = { selection: '#fde047', forced: '#ff8e6e', capture: '#ff8e6e', move: '#7ef9a1' };

function setup(width, height, board = origin, overhead = false) {
  const bounds = { width, height, top: 34, left: 12 };
  const camera = new THREE.PerspectiveCamera(checkersPortraitFov(width / height), width / height, 0.1, 5000);
  if (overhead) {
    camera.position.set(0, 9.2 * scale * 1.06, 0.001);
    camera.lookAt(0, 0, 0);
  } else {
    camera.position.set(0, 2.05 * scale, 2.6 * 0.75 * scale * 0.98 * 1.06);
    camera.lookAt(0, CHECKERS_HUMAN_CAMERA_TARGET_HEIGHT * scale, 0);
  }
  camera.updateMatrixWorld(true);
  const pieces = new THREE.Group();
  function project(point) {
    const p = point.clone().project(camera);
    return { clientX: bounds.left + (p.x + 1) * width / 2, clientY: bounds.top + (1 - p.y) * height / 2 };
  }
  return {
    pieces, project, bounds, camera,
    pick: point => pickCheckerCell(project(point), bounds, camera, pieces, board)
  };
}

describe.each([[360, 800], [390, 844], [430, 932]])('Checkers at %i×%i', (width, height) => {
  it.each([1, 1.14 / 1.44])('places all seven opening targets on the tappable square at scale %f', ratio => {
    const board = createInitialBoard();
    const moves = getMovesForSide(board, 'light');
    expect(moves).toHaveLength(7);
    const surface = { ...origin, tile: tile * ratio };
    const { pick } = setup(width, height, surface);
    for (const { from, r, c } of moves) {
      const hints = new THREE.Group();
      addCheckersHints(hints, surface, moves, from, colors);
      const marker = hints.children.find(m => m.userData.kind === 'move' && m.userData.c === c);
      const oldTop = marker.position.clone();
      oldTop.y = surface.y + surface.tile * 0.02 + 0.06 / 2;
      expect(pick(oldTop)).toEqual({ r: r - 1, c }); // former raised cylinder
      const bounds = new THREE.Box3().setFromObject(marker);
      const top = bounds.getCenter(new THREE.Vector3());
      top.y = bounds.max.y;
      const dest = pick(top);
      expect(dest).toEqual({ r, c });
      expect(applyMoveToBoard(board, { from, ...dest }).board[r][c].side).toBe('light');
    }
  });

  it.each([true, false])('maps all 64 cells, rejecting the surround (overhead %s)', overhead => {
    const { pick, bounds, pieces, camera } = setup(width, height, origin, overhead);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      expect(pick(new THREE.Vector3((c - 3.5) * tile, origin.y, (r - 3.5) * tile))).toEqual({ r, c });
    }
    expect(pick(new THREE.Vector3(0, origin.y, -4.1 * tile))).toBeNull();
    expect(pickCheckerCell({ clientX: 0, clientY: 120 }, bounds, camera, pieces, origin)).toBeNull();
    expect(pickCheckerCell({ clientX: 140, clientY: 170 }, { ...bounds, width: 0 }, camera, pieces, origin)).toBeNull();
  });
});

it('picks the visible face of a raised chip before the square behind it', () => {
  const { pieces, pick } = setup(390, 844);
  const piece = new THREE.Group();
  piece.userData = { r: 2, c: 3, side: 'dark' };
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.252 * tile, 0.28 * tile, 0.077 * tile));
  piece.add(cap);
  piece.position.set(-0.5 * tile, origin.y + tile * 0.216, -1.5 * tile);
  const rim = piece.position.clone().add(new THREE.Vector3(0, 0.0385 * tile, -0.235 * tile));
  expect(pick(rim)).toEqual({ r: 1, c: 3 });
  pieces.add(piece);
  expect(pick(rim)).toEqual({ r: 2, c: 3 });
});

it('measures the playing surface beneath a raised frame, with a safe fallback', () => {
  const root = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.BoxGeometry(tile * 9, tile * 2, tile));
  rim.position.z = tile * 4.5;
  root.add(rim);
  expect(checkersSurfaceY(root, tile, origin.y)).toBe(origin.y);
  const squares = new THREE.Mesh(new THREE.BoxGeometry(tile * 8, tile, tile * 8));
  root.add(squares);
  root.position.y = 0.12;
  expect(checkersSurfaceY(root, tile, 0)).toBeCloseTo(0.12 + tile / 2);
});

it('shows only mandatory sources once each, then only the selected jump and its legal continuation', () => {
  const board = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (const c of [2, 6]) board[5][c] = { side: 'light' };
  for (const c of [1, 3, 5]) board[4][c] = { side: 'dark' };
  board[2][5] = { side: 'dark' };
  const moves = getMovesForSide(board, 'light');
  const markers = (options, selected) => {
    const group = new THREE.Group();
    addCheckersHints(group, origin, options, selected, colors);
    return group.children.map(m => m.userData);
  };
  expect(markers(moves)).toEqual([{ r: 5, c: 2, kind: 'forced' }, { r: 5, c: 6, kind: 'forced' }]);
  const from = { r: 5, c: 2 };
  expect(new Set(markers(moves, from))).toEqual(new Set([
    { ...from, kind: 'selection' },
    { r: 3, c: 0, kind: 'capture' },
    { r: 3, c: 4, kind: 'capture' }
  ]));
  const next = applyMoveToBoard(board, { from, r: 3, c: 4 });
  expect(markers(next.chainCaptures, next.requiredFrom)).toEqual([
    { r: 3, c: 4, kind: 'selection' }, { r: 1, c: 6, kind: 'capture' }
  ]);
});

it('accepts one clean touch, cancels on drags in either view, interruption, changed board, view or unmount', () => {
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  let board = createInitialBoard(), view = '3d', surface = origin;
  const tap = vi.fn(), look = vi.fn();
  const dispose = bindCheckersPointer(canvas, {
    activeBoard: () => board, surface: () => surface, view: () => view, look, tap
  });
  const send = (type, x = 90) => {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: 130 });
    Object.assign(event, { pointerId: 1, pointerType: 'touch', isPrimary: true });
    canvas.dispatchEvent(event);
  };
  try {
    send('pointerdown'); send('pointerup', 92); send('click');
    expect(tap).toHaveBeenCalledOnce();
    send('pointerdown'); send('pointermove', 110); send('pointerup');
    expect(look).toHaveBeenCalledWith(20, 0);
    send('pointerdown'); view = '2d'; send('pointerup');
    send('pointerdown'); send('pointermove', 130); send('pointermove'); send('pointerup');
    expect(look).toHaveBeenCalledOnce();
    send('pointerdown'); board = createInitialBoard(); send('pointerup');
    send('pointerdown'); surface = { ...origin, tile: tile * 1.14 / 1.44 }; send('pointerup');
    board = null;
    send('pointerdown'); board = createInitialBoard(); send('pointerup');
    send('pointerdown'); window.dispatchEvent(new Event('blur')); send('pointerup');
    send('pointerdown'); send('lostpointercapture'); send('pointerup');
    send('pointerdown'); dispose(); send('pointerup');
    expect(tap).toHaveBeenCalledOnce();
  } finally {
    dispose();
    canvas.remove();
  }
});

it('does not select a reprojected checker when the canvas changes size mid-touch', () => {
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  let bounds = {left:0, top:0, right:390, bottom:844};
  vi.spyOn(canvas, 'getBoundingClientRect').mockImplementation(() => bounds);
  const board = createInitialBoard(), tap = vi.fn(), look = vi.fn();
  const dispose = bindCheckersPointer(canvas, {
    activeBoard: () => board, surface: () => origin, view: () => '3d', look, tap
  });
  const send = type => {
    const event = new MouseEvent(type, {bubbles:true, clientX:90, clientY:130, button:0});
    Object.assign(event,{pointerId:1,pointerType:'touch',isPrimary:true});
    canvas.dispatchEvent(event);
  };
  try {
    send('pointerdown');
    bounds = {left:0, top:0, right:844, bottom:390};
    send('pointerup');
    expect(tap).not.toHaveBeenCalled();
    expect(look).not.toHaveBeenCalled();
    send('pointerdown');send('pointerup');
    expect(tap).toHaveBeenCalledOnce();
  } finally { dispose();canvas.remove();vi.restoreAllMocks(); }
});
