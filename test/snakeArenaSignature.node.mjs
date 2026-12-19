import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';

const board = fs.readFileSync(new URL('../webapp/src/components/SnakeBoard3D.jsx', import.meta.url), 'utf8');
const page = fs.readFileSync(new URL('../webapp/src/pages/Games/SnakeAndLadder.jsx', import.meta.url), 'utf8');

test('Snake owns its table and chairs without a vendor-model loader or post-start model replacement', () => {
  assert.doesNotMatch(board, /loadPolyhavenModel|\/ph-assets\/Models/);
  assert.match(board, /buildArenaSignatureChair\(signatureSet, dimensions\)/);
  assert.match(board, /shapeOption,\s+rotationY: 0/);
  assert.match(board, /tableRadius: TABLE_RADIUS \* TABLE_VISUAL_SCALE,\s+tableHeight: TABLE_HEIGHT/);
  assert.match(board, /boardGroup\.position\.set\(0, info\.surfaceY \+ BOARD_FOOT_RISE, 0\)/);
  assert.match(board, /floorY: -SEAT_HEIGHT, seatY: 0, backHeight: CHAIR_BACK_HEIGHT/);
});

test('Snake passes the authenticated match snapshot into its actual arena appearance without changing matchup state', () => {
  assert.match(page, /<ArenaSignatureScene readAccountId=\{snakeAccountId\}>/);
  assert.match(page, /resolveAppearance\(appearance\), signatureSet/);
  assert.match(page, /appearance=\{resolvedAppearance\}/);
  assert.match(page, /isRetiredArenaFurniture\(\{ slug: 'snake', type: key, optionId: option.id \}\)/);
});
