import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseFEN, enPassantCaptureSquare } from '../webapp/src/games/chess/chessRules.mjs';

const source = readFileSync(new URL('../webapp/src/pages/Games/ChessBattleRoyal.jsx', import.meta.url), 'utf8');
const start = source.indexOf('      const movingPiece = board[sel.r][sel.c];');
const end = source.indexOf('      // move board', start);
const capturePresentation = source.slice(start, end);
const blankGrid = () => Array.from({ length: 8 }, () => Array(8).fill(null));

function exerciseCapture({ fen, from, to, captureAt, captorIsWhite }) {
  const board = parseFEN(fen);
  const pieceMeshes = blankGrid();
  const capturedMesh = { position: { y: 10 } };
  const movingMesh = {};
  pieceMeshes[captureAt[0]][captureAt[1]] = capturedMesh;
  pieceMeshes[from[0]][from[1]] = movingMesh;
  const capturedByWhite = [], capturedByBlack = [], animated = [], canceled = [];
  class Vector3 { constructor(x, y, z) { Object.assign(this, { x, y, z }); } }
  vm.runInNewContext(capturePresentation, {
    board, pieceMeshes, capturedByWhite, capturedByBlack, enPassantCaptureSquare,
    sel: { r: from[0], c: from[1] }, rr: to[0], cc: to[1], PIECE_LABELS: {},
    resolveChessSquare: () => '', piecePosition: () => ({}), tile: 1, half: 4,
    currentPieceYOffset: 0.22, BOARD: { rim: 0.4 }, THREE: { Vector3 },
    cancelPieceAnimation: (mesh) => canceled.push(mesh),
    animatePieceTo: (...args) => animated.push(args),
  });
  assert.deepEqual(captorIsWhite ? capturedByWhite : capturedByBlack, [capturedMesh]);
  assert.deepEqual(captorIsWhite ? capturedByBlack : capturedByWhite, []);
  assert.deepEqual(canceled, [capturedMesh]);
  assert.equal(animated.length, 1);
  assert.equal(animated[0][0], capturedMesh);
  assert.equal(animated[0][1].y, 0.22);
  assert.ok(captorIsWhite ? animated[0][1].z > 4 : animated[0][1].z < -4);
  assert.equal(pieceMeshes[captureAt[0]][captureAt[1]], null);
  assert.equal(pieceMeshes[from[0]][from[1]], movingMesh);
}

test('white capture immediately moves the captured piece to the white tray', () => {
  exerciseCapture({ fen: '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', from: [4,4], to: [3,3], captureAt: [3,3], captorIsWhite: true });
});

test('black capture uses only the black tray', () => {
  exerciseCapture({ fen: '4k3/8/8/3p4/4P3/8/8/4K3 b - - 0 1', from: [3,3], to: [4,4], captureAt: [4,4], captorIsWhite: false });
});

test('en passant clears the captured pawn square, not the target square', () => {
  exerciseCapture({ fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', from: [3,4], to: [2,3], captureAt: [3,3], captorIsWhite: true });
});

test('Chess runtime has no combat asset preloads, parked weapon slots or combat animations', () => {
  assert.doesNotMatch(source, /playCaptureAnimation|rebuildParkedAirUnits|loadCaptureUnitTemplate|loadChessCaptureWeaponModel|createFx(?:Missile|Explosion)|firearmAim|chessCapturePresentation|ludoWeaponDirectorBridge/);
  assert.match(source, /updatePhysicalPieceMove\(entry\.rig, action/);
});
