import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { beginSwipe, sampleSwipe, readSwipe } from '../shared/tennis/swipe.js';
import {
  BALL_RADIUS,
  createMatch,
  advance,
  setInput,
  neutralInput,
  side
} from '../shared/tennis/engine.js';
import { planAiShot } from '../shared/tennis/ai.js';

const bundle = await build({
  stdin: {
    contents:
      "export { BallProjection, CAMERA_VIEWS, playerCamera, fingerDirection, tapPlacement } from './camera'; export * as THREE from 'three';",
    resolveDir: fileURLToPath(
      new URL('../webapp/src/games/tennis', import.meta.url)
    )
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false
});
const { BallProjection, CAMERA_VIEWS, playerCamera, fingerDirection, tapPlacement, THREE } =
  await import(
    'data:text/javascript;base64,' +
      Buffer.from(bundle.outputFiles[0].text).toString('base64')
  );

test('tapping a visible court target selects its location in every camera and seat', () => {
  for (const seat of [0, 1]) {
    for (const view of Object.keys(CAMERA_VIEWS)) {
      const camera = new THREE.PerspectiveCamera(64, 390 / 700, 0.1, 160);
      playerCamera(camera, seat, { x: 1.4, z: side(seat) * 12 }, 10, view);
      for (const [x, depth, height] of [
        [-2, 4, 0],
        [2.8, 9, 0.052],
        [6, 4, 0],
        [0, -2, 0]
      ]) {
        const z = -side(seat) * depth;
        const screen = new THREE.Vector3(x, height, z).project(camera);
        const selected = tapPlacement(
          camera,
          seat,
          (screen.x + 1) / 2,
          (1 - screen.y) / 2,
          height
        );
        if (x > 4.115 || depth < 0) assert.equal(selected, null);
        else {
          assert.ok(Math.abs(selected.x - x) < 1e-8);
          assert.ok(Math.abs(selected.z - z) < 1e-8);
        }
      }
    }
  }
});

test('close player camera keeps both seats visible on narrow and tall phones', () => {
  for (const width of [320, 390, 480])
    for (const height of [360, 460, 650])
      for (const seat of [0, 1])
        for (const x of [-4, 0, 4]) {
          const camera = new THREE.PerspectiveCamera(
            64,
            width / height,
            0.1,
            160
          );
          const p = { x, z: side(seat) * 12.4 };
          playerCamera(camera, seat, p, 10);
          assert.ok(camera.position.y < 5);
          for (const y of [0, 1.87]) {
            const point = new THREE.Vector3(x, y, p.z).project(camera);
            assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1);
          }
        }
});

test('short-wide Close is closer while player, service box and baseline remain readable', () => {
  for (const aspect of [667 / (375 - 56), 844 / (390 - 56), 932 / (430 - 56)]) {
    for (const seat of [0, 1]) {
      for (const x of [-4, 0, 4]) {
        const sign = side(seat);
        const player = { x, z: sign * 12.4 };
        const camera = new THREE.PerspectiveCamera(64, aspect, 0.1, 160);
        playerCamera(camera, seat, player, 10, 'close');
        assert.equal(camera.fov, 56);
        // #26981 shortened the compact follow boom from 5.50 m by 0.65 m.
        assert.ok(Math.abs(Math.abs(camera.position.z - player.z) - 4.85) < 1e-9);
        for (const point of [
          [x, 0, player.z], [x, 1.87, player.z], [0, 0, sign * 11.885],
          [-4.115, 0, -sign * 11.885], [4.115, 0, -sign * 11.885],
          [-2, 0.08, -sign * 5.2], [2, 0.08, -sign * 5.2]
        ]) {
          const screen = new THREE.Vector3(...point).project(camera);
          assert.ok(Math.abs(screen.x) < 0.98 && Math.abs(screen.y) < 0.98, `${aspect} ${seat} ${point} ${screen.y}`);
        }
        const target = new THREE.Vector3(2, 0, -sign * 5).project(camera);
        const selected = tapPlacement(camera, seat, (target.x + 1) / 2, (1 - target.y) / 2);
        assert.ok(Math.abs(selected.x - 2) < 1e-8 && Math.abs(selected.z + sign * 5) < 1e-8);
      }
    }
  }
});

test('screen vectors retain their angle and sign in all directions, for both seats', () => {
  for (const seat of [0, 1])
    for (const view of Object.keys(CAMERA_VIEWS)) {
      const player = { x: 3, z: side(seat) * 10 };
      const camera = new THREE.PerspectiveCamera(64, 390 / 460, 0.1, 160);
      playerCamera(camera, seat, player, 10, view);
      const anchor = {
        ...player,
        y: 1.2,
        z: player.z - (view === 'eyes' ? 2 * side(seat) : 0)
      };
      for (const [dx, dy] of [
        [0, -1],
        [0, 1],
        [-1, 0],
        [1, 0],
        [-0.3, -1],
        [0.3, -1]
      ]) {
        const direction = fingerDirection(camera, anchor, dx, dy);
        const start = new THREE.Vector3(anchor.x, anchor.y, anchor.z).project(
          camera
        );
        const end = new THREE.Vector3(
          anchor.x + direction.x * 0.0001,
          anchor.y,
          anchor.z + direction.z * 0.0001
        ).project(camera);
        const sx = (end.x - start.x) * camera.aspect,
          sy = -(end.y - start.y);
        assert.ok(
          (sx * dx + sy * dy) / (Math.hypot(sx, sy) * Math.hypot(dx, dy)) >
            0.99999
        );
      }
    }
});

test('camera modes distinguish a close follow, eye height and full-court framing', () => {
  for (const seat of [0, 1])
    for (const aspect of [320 / 650, 390 / 460, 480 / 360]) {
      const camera = new THREE.PerspectiveCamera(64, aspect, 0.1, 160);
      const p = { x: 1.8, z: side(seat) * 12.4 };
      playerCamera(camera, seat, p, 10);
      assert.ok(Math.abs(camera.position.z - p.z) < 7);
      playerCamera(camera, seat, p, 10, 'eyes');
      assert.equal(camera.position.x, p.x);
      assert.ok(camera.position.y >= 1.6 && camera.position.y <= 1.75);
      playerCamera(camera, seat, p, 10, 'wide');
      for (const x of [-4.115, 4.115])
        for (const z of [-11.885, 11.885]) {
          const v = new THREE.Vector3(x, 0, z).project(camera);
          assert.ok(Math.abs(v.x) < 1 && Math.abs(v.y) < 1);
        }
    }
});

test('gesture direction depends on motion, not start or release location, including last-moment turns', () => {
  for (const startX of [30, 150, 290]) {
    const swipe = beginSwipe(startX, 400, 0, 390);
    sampleSwipe(swipe, startX + 30, 300, 80);
    const result = readSwipe(swipe);
    assert.ok(result.dx > 0 && result.dy < 0);
    assert.ok(Math.abs(result.dx / -result.dy - 0.3) < 1e-10);
    sampleSwipe(swipe, startX - 20, 250, 240);
    assert.ok(readSwipe(swipe).dx < 0);
  }
});

test('queued direction and power survive later input; slow touches produce much less pace', () => {
  function hit(power, direction, seat) {
    const s = createMatch({ ai: false });
    s.phase = 'rally';
    s.time = 2;
    s.players[seat].x = 0;
    s.players[seat].z = side(seat) * 9;
    Object.assign(s.ball, {
      x: 0,
      y: 1.2,
      z: side(seat) * 9,
      vx: 0,
      vy: 0,
      vz: 0,
      serve: false,
      bounces: 1,
      last: 1 - seat
    });
    setInput(s, seat, {
      ...neutralInput(),
      assist: false,
      swing: 1,
      power,
      direction
    });
    setInput(s, seat, {
      ...neutralInput(),
      assist: false,
      swing: 1,
      power: 0.5,
      direction: { x: -1, z: 0 }
    });
    advance(s, 1 / 120);
    return s;
  }
  for (const seat of [0, 1])
    for (const dir of [
      { x: 0.1, z: -side(seat) },
      { x: -0.1, z: -side(seat) },
      { x: 1, z: 0 },
      { x: 0, z: side(seat) }
    ]) {
      const slow = hit(0.1, dir, seat),
        fast = hit(1, dir, seat);
      assert.equal(fast.ball.last, seat);
      const pace = (s) => Math.hypot(s.ball.vx, s.ball.vz);
      assert.ok(pace(fast) > pace(slow) * 1.6);
      assert.ok(
        (fast.ball.vx * dir.x + fast.ball.vz * dir.z) /
          (pace(fast) * Math.hypot(dir.x, dir.z)) >
          0.999999
      );
    }
});

test('the default Pro opponent attacks open court, lobs a net player and drops against a deep defender', () => {
  const s = createMatch();
  assert.equal(s.config.difficulty, 2);
  s.players[1] = { ...s.players[1], x: 0, z: -7 };
  s.ball.x = 0;
  s.ball.z = -7;
  s.ball.y = 1.2;
  s.players[0].x = 3;
  s.players[0].z = 8;
  assert.ok(planAiShot(s, 0).aim < -0.8);
  s.players[0].x = -3;
  assert.ok(planAiShot(s, 0).aim > 0.8);
  s.players[0].z = 4;
  assert.equal(planAiShot(s, 0).shot, 'lob');
  s.players[0].z = 11.5;
  const drop = planAiShot(s, 0.4);
  assert.equal(drop.shot, 'slice');
  assert.ok(drop.depth < 0.2);
});

test('seeded match benchmark distinguishes Club, Tour and Pro with finite player timing', () => {
  const wins = [];
  for (const difficulty of [0, 1, 2]) {
    let aiWins = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = createMatch({ difficulty, seed });
      for (let i = 0; i < 72000 && s.phase !== 'over'; i++) {
        // A repeatable reference player: assisted movement, forehand to the right,
        // one input every 1.25 seconds, with real gaps between queued swings.
        if (i % 150 === 0)
          setInput(s, 0, { ...neutralInput(), swing: i + 1, aim: 0.85 });
        advance(s, 1 / 120);
      }
      assert.equal(s.phase, 'over');
      aiWins += s.winner === 1;
    }
    wins.push(aiWins);
  }
  assert.ok(
    wins[2] >= 24 && wins[2] >= wins[1] && wins[1] > wins[0],
    `AI wins / 30: ${wins}`
  );
});

// Match layout reserves 145px above and 79px below the court without a safe area.
const portraitCourts = [[360, 800], [390, 844], [430, 932]].map(([w, h]) => [w, h - 224]);

test('portrait rallies keep both sidelines tappable and players framed through lateral runs', () => {
  for (const [width, height] of portraitCourts) {
    for (const seat of [0, 1]) {
      const sign = side(seat);
      for (const view of Object.keys(CAMERA_VIEWS)) {
        const camera = new THREE.PerspectiveCamera(64, width / height, 0.1, 160);
        playerCamera(camera, seat, { x: 0, z: sign * 10 }, 10, view);
        const lens = camera.fov;
        for (const x of [-5.2, -4.115, 0, 4.115, 5.2]) {
          for (const depth of [1.8, 4, 7, 10.5, 13.3]) {
            const player = { x, z: sign * depth };
            for (const dt of [1 / 60, 10]) {
              playerCamera(camera, seat, player, dt, view);
              assert.equal(camera.fov, lens);
              for (const tx of [-4.114, 4.114]) {
                // A player right at the net cannot see both adjoining net
                // corners simultaneously from eye height.
                for (const distance of view === 'eyes' ? [6.4, 11.88] : [0.76, 6.4, 11.88]) {
                  const z = -distance * sign;
                  const v = new THREE.Vector3(tx, 0, z).project(camera);
                  assert.ok(Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1);
                  const point = tapPlacement(camera, seat, (v.x + 1) / 2, (1 - v.y) / 2);
                  assert.ok(point && Math.hypot(tx - point.x, z - point.z) < 1e-7);
                }
              }
              if (view !== 'eyes') {
                for (const y of [0, 1.87]) {
                  for (const dx of [-0.45, 0.45]) {
                    const local = new THREE.Vector3(x + dx, y, player.z).project(camera);
                    assert.ok(Math.abs(local.x) < 1 && Math.abs(local.y) < 1 && local.z < 1);
                    const far = new THREE.Vector3(-x + dx, y, -player.z).project(camera);
                    assert.ok(Math.abs(far.x) < 1 && Math.abs(far.y) < 1 && far.z < 1);
                  }
                }
              }
            }
          }
        }
      }
    }
  }
});

test('a POV ball outside the frame points toward the correct edge, including behind either seat', () => {
  const sample = new BallProjection();
  for (const seat of [0, 1]) {
    const sign = side(seat);
    const camera = new THREE.PerspectiveCamera(64, 360 / 576, 0.1, 160);
    playerCamera(camera, seat, { x: 0, z: 1.8 * sign }, 10, 'eyes');
    const offscreen = (x, y, z) =>
      sample.outside(camera, new THREE.Vector3(x * sign, y, z * sign), 360, 576);
    assert.equal(offscreen(0, 1.25, -6), false);
    for (const direction of [-1, 1]) {
      for (const z of [-0.75, 2.5]) {
        assert.equal(offscreen(direction * 4, 1.4, z), true);
        assert.equal(Math.sign(sample.x - 180), direction);
        assert.equal(Math.sign(Math.cos(sample.angle)), direction);
        assert.ok(sample.x >= 21 && sample.x <= 339);
        assert.ok(sample.y >= 54 && sample.y <= 548);
      }
    }
    assert.equal(offscreen(0, 5, 0.8), true);
    assert.equal(sample.y, 54);
    assert.equal(offscreen(0, 1, 3.5), true);
    assert.equal(sample.y, 548);
  }
});

test('rally ball size stays visible on portrait screens without enlarging close shots', () => {
  for (const [width, height] of portraitCourts) {
    const camera = new THREE.PerspectiveCamera(64, width / height, 0.1, 160);
    const sample = new BallProjection();
    playerCamera(camera, 0, { x: 0, z: 12 }, 10, 'wide');
    const ball = new THREE.Vector3(0, 0.9, -11.5);
    const original = ball.clone();
    assert.equal(sample.outside(camera, ball, width, height), false);
    const depth = -ball.clone().applyMatrix4(camera.matrixWorldInverse).z;
    const diameter = BALL_RADIUS * height * camera.projectionMatrix.elements[5] / depth;
    assert.ok(diameter * sample.scale >= 4.999);
    assert.ok(sample.scale <= 2);
    assert.deepEqual(ball, original);
    playerCamera(camera, 0, { x: 0, z: 12 }, 10, 'close');
    sample.outside(camera, new THREE.Vector3(0, 1.3, 12), width, height);
    assert.equal(sample.scale, 1);
  }
});
