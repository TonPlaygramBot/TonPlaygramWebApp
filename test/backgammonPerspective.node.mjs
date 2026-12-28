import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { createMoldedTokenGeometry } from '../webapp/src/games/fourinrow/boardVisuals.mjs';
import { BAR, BED, OFF, checkerPosition, localPoint } from '../webapp/src/games/backgammon/layout.mjs';
import { createGame } from '../webapp/src/games/backgammon/rules.mjs';
import { BOARD_SCALE, fitCamera, pickPoint } from '../webapp/src/games/backgammon/perspective.mjs';

// Full phone frames, the shorter area between the HUD and the controls,
// landscape and split-screen. Reuse one lens as a real orientation change does.
const sizes = [
  [360, 800],
  [390, 844],
  [430, 932],
  [360, 490],
  [390, 570],
  [430, 652],
  [844, 332],
  [520, 520]
];
const camera = new T.PerspectiveCamera(60, 1, 0.025, 50);
function eachView(check) {
  for (const [w, h] of sizes)
    for (const angle of [0, 1, 2]) {
      fitCamera(camera, w, h, angle);
      camera.updateMatrixWorld();
      assert.equal(camera.aspect, w / h);
      check(w + '×' + h + ' view ' + angle);
    }
}

const project = (local) => local.clone().multiplyScalar(BOARD_SCALE).project(camera);
function visible(point, label) {
  const p = project(point);
  assert.ok(
    Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 && Math.abs(p.z) <= 1,
    label + ' outside clip space at ' + p.toArray()
  );
}
const worldRay = new T.Raycaster();
function tap(local, seat, game) {
  worldRay.setFromCamera(project(local), camera);
  return pickPoint(worldRay, seat, game);
}

test('Backgammon keeps the smaller folding case and all 15 checker positions in the frustum', () => {
  // Physical width of the framed Chess board in metres, including the inlay.
  assert.ok(Math.abs(1.4 * BOARD_SCALE - 0.95) < 0.001);
  // Same molded checker profile, rotation and off-tray scale as board.js.
  const disc = createMoldedTokenGeometry(0.044, 0.0198, 1, 36);
  disc.computeBoundingBox();
  const half = disc.boundingBox.getSize(new T.Vector3()).multiplyScalar(0.5);
  disc.dispose();
  const offHalf = new T.Vector3(half.x, half.z, half.y).multiplyScalar(0.65);
  const bound = new T.Vector3();
  eachView((label) => {
    for (const x of [-0.7, 0.7])
      for (const z of [-0.56, 0.56])
        for (const y of [0, 0.079]) visible(new T.Vector3(x, y, z), label + ' corner');
    // The outer files bound every inner file, for either seat. Include both
    // bars because a full stack there is higher than the rim.
    for (const p of [0, 11, 12, 23, BAR, OFF])
      for (const owner of [0, 1])
        for (let i = 0; i < 15; i++) {
          const center = new T.Vector3(...checkerPosition(0, owner, p, i));
          const extent = p === OFF ? offHalf : half;
          for (let k = 0; k < 8; k++) {
            bound
              .set(
                k & 1 ? extent.x : -extent.x,
                k & 2 ? extent.y : -extent.y,
                k & 4 ? extent.z : -extent.z
              )
              .add(center);
            visible(bound, label + ' stack ' + p + ' #' + i);
          }
        }
  });
});

test('Ray picks track the near player after camera changes on all 24 points for either seat', () => {
  eachView((label) => {
    for (const seat of [0, 1]) {
      const first = project(new T.Vector3(...checkerPosition(seat, seat, localPoint(seat, 0), 0)));
      const last = project(new T.Vector3(...checkerPosition(seat, seat, localPoint(seat, 23), 0)));
      assert.ok(first.x > 0 && first.y < last.y && last.x > 0, label + ' point one must be near right');
      const game = createGame();
      for (let p = 0; p < 24; p++) {
        game.points.fill(0);
        game.points[p] = seat ? -15 : 15;
        for (let i = 0; i < 15; i++) {
          const center = new T.Vector3(...checkerPosition(seat, seat, p, i));
          const message = label + ' seat ' + seat + ' point ' + p + ' checker ' + i;
          assert.equal(tap(center, seat), p, message);
          // Top faces on the third layer are appreciably above the felt.
          if (i >= 10) {
            center.y += 0.0105;
            assert.equal(tap(center, seat, game), p, message + ' crown');
          }
        }
      }
    }
  });
});

test('Both bars and only the local bearing tray accept projected taps. Surrounding table misses.', () => {
  eachView((label) => {
    for (const seat of [0, 1]) {
      const game = createGame();
      game.points.fill(0);
      game.bar = [15, 15];
      for (const owner of [0, 1])
        for (let i = 0; i < 15; i++) {
          const bar = new T.Vector3(...checkerPosition(seat, owner, BAR, i));
          const off = new T.Vector3(...checkerPosition(seat, owner, OFF, i));
          assert.equal(tap(bar, seat, game), BAR, label + ' bar ' + i);
          assert.equal(tap(off, seat), seat === owner ? OFF : null, label + ' tray ' + i);
        }
      for (const [x, z] of [
        [0.85, 0.2],
        [-0.85, 0.2],
        [0.41, 0.73],
        [0, -0.74]
      ])
        assert.equal(tap(new T.Vector3(x, BED, z), seat), null, label + ' outside');
    }
  });
});
