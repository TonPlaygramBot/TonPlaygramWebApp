// Rrethi 27. A shared inflatable and a painted rally circle on the pavement.
// The rig's sweep, the release and the sound all use the same campaign clock.
import { releaseTime } from './artActions.mjs';
import { keepInLane } from './streetLayout.mjs';

export const ballRadius = .23;
export const circleRadius = 1.48;
const pickupRadius = 1.85;
const passRadius = 7.8;
const gravity = 14;
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function createInteraction(police = false) {
  const direction = police ? 1 : -1;
  const start = police ? -14 : 0;
  return {
    phase: /** @type {'loose' | 'packed' | 'equipped' | 'passing' | 'air' | 'celebrate'} */ ('loose'),
    ball: { x: -.86 * direction, y: ballRadius, z: start + 1.14 * direction, vx: 0, vy: 0, vz: 0 },
    pad: { x: 2.65, z: start + 4.8 * direction },
    poseAge: -1, age: 0, time: 0, nudge: 0, score: 0,
    carried: false, ready: false, prompt: 'Pick up', hint: 'Rally ball'
  };
}

function reset(s, frame, success) {
  // Recycle the same ball. After a miss the station stays put for another try.
  const p = frame.player;
  if (success) {
    const forward = p.z < -60 ? 1 : -1;
    s.pad.x = s.score % 2 ? -2.65 : 2.65;
    s.pad.z = p.z + forward * 10;
  }
  const side = p.x < 0 ? 1 : -1;
  Object.assign(s.ball, {
    x: p.x + .86 * side, z: Math.min(2.7, Math.max(-71.7, p.z + (s.pad.z > p.z ? 1.14 : -1.14))),
    y: ballRadius, vx: 0, vy: 0, vz: 0
  });
  keepInLane(s.ball, frame.stage, frame.trucks);
  s.phase = 'loose';
  s.age = s.nudge = 0;
}

function pass(s, frame) {
  const b = s.ball;
  const dx = s.pad.x - b.x, dz = s.pad.z - b.z;
  const d = Math.hypot(dx, dz);
  // Recheck the distance at release. The player may have moved since
  // tapping Pass, and the circle might now be beyond reach.
  const duration = .81 + .032 * Math.min(d, passRadius);
  const fraction = Math.min(1, passRadius / Math.max(.01, d)) / duration;
  // Preserve some of the carrier's momentum. Walking is forgiving but a
  // sprint across the circle can still carry the ball past the paint.
  b.vx = dx * fraction + (frame.player.vx ?? 0) * .31;
  b.vz = dz * fraction + (frame.player.vz ?? 0) * .31;
  b.vy = .5 * gravity * duration - (b.y - ballRadius) / duration;
  s.phase = 'air';
  s.age = 0;
}

function bounce(s, frame, dt) {
  const b = s.ball;
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  b.y += b.vy * dt - .5 * gravity * dt * dt;
  b.vy -= gravity * dt;

  // Use the same moving truck envelope as the actors. Vanished trucks
  // leave an open lane. The ball doesn't damage anything or move people.
  const before = b.x;
  keepInLane(b, frame.stage, frame.trucks);
  if (before !== b.x && Math.sign(b.vx) === Math.sign(before)) b.vx *= -.55;
  if (b.z < -72 || b.z > 3) {
    if (Math.sign(b.vz) === Math.sign(b.z)) b.vz *= -.55;
    b.z = Math.max(-72, Math.min(3, b.z));
  }

  // A soft touch by the crowd puts a little air under the ball. Check
  // the centre of the body only, with a timeout to avoid juggling loops.
  s.nudge = Math.max(0, s.nudge - dt);
  if (!s.nudge && s.age > .2 && b.y < 1.8 && b.y > .5 && b.vy < 0) {
    for (const person of frame.agents) {
      if (Math.abs(person.x - b.x) > .52 || gap(b, person) > .52) continue;
      s.nudge = .55;
      b.vy += 1.45;
      b.vx *= .85;
      b.vz *= .85;
      break;
    }
  }

  if (b.y > ballRadius) return false;
  b.y = ballRadius;
  if (gap(s.pad, b) <= circleRadius) return true;
  b.vy = b.vy < -1 ? b.vy * -.51 : 0;
  const drag = b.vy ? .73 : Math.exp(-4.4 * dt);
  b.vx *= drag;
  b.vz *= drag;
  return false;
}

function celebrate(s, frame) {
  s.score++;
  s.phase = 'celebrate';
  s.age = 0;
  s.ball.vx = s.ball.vy = s.ball.vz = 0;
  for (const person of frame.agents) {
    if (gap(person, s.pad) > 7) continue;
    person.morale = Math.min(100, person.morale + 12);
    person.resolve = Math.min(100, person.resolve + 8);
    person.tension = Math.max(0, person.tension - 14);
  }
}

function direction(p, item, yaw) {
  const turn = Math.atan2(item.x - p.x, p.z - item.z) - yaw;
  return '↑↗→↘↓↙←↖'[Math.round(turn * 4 / Math.PI) & 7];
}

function describe(s, p, yaw) {
  const d = gap(p, s.pad);
  s.carried = s.phase === 'packed' || s.phase === 'equipped' || s.phase === 'passing';
  s.ready = s.carried && d <= passRadius;
  s.prompt = '';
  switch (s.phase) {
    case 'loose':
      if (gap(p, s.ball) <= pickupRadius) s.prompt = 'Pick up';
      s.hint = s.prompt ? 'Rally ball' : 'Ball ' + direction(p, s.ball, yaw) + ' ' + Math.ceil(gap(p, s.ball)) + ' m';
      break;
    case 'packed':
      s.prompt = 'Equip';
      s.hint = 'Rally ball';
      break;
    case 'equipped':
      if (s.ready) s.prompt = 'Pass';
      s.hint = s.ready ? (Math.hypot(p.vx, p.vz) > 5 ? 'Slow for pass' : 'Turquoise circle')
        : 'Circle ' + direction(p, s.pad, yaw) + ' ' + Math.ceil(d) + ' m';
      break;
    case 'celebrate':
      s.hint = 'Team morale +12';
      break;
    default:
      s.hint = 'Rally pass';
  }
}

/**
 * One input edge per tap. The caller drives this with the same fixed step
 * as the crowd and may send the returned cue to MarchAudio.
 * @returns {'pickup' | 'toss' | 'encore' | undefined}
 */
export function stepInteraction(s, frame, use, dt) {
  if (!(dt > 0)) return;
  const { player: p, yaw } = frame;
  const b = s.ball;
  let cue;
  s.time += dt;
  s.age += dt;
  if (s.poseAge >= 0) {
    s.poseAge += dt;
    if (s.poseAge >= .96) s.poseAge = -1;
  }
  // A returning truck may cover a former pickup position.
  if (s.phase === 'loose') keepInLane(b, frame.stage, frame.trucks);
  if (use) {
    if (s.phase === 'loose' && gap(p, b) <= pickupRadius) {
      s.phase = 'packed';
      cue = 'pickup';
    } else if (s.phase === 'packed') {
      s.phase = 'equipped';
      s.poseAge = 0;
    } else if (s.phase === 'equipped' && gap(p, s.pad) <= passRadius) {
      s.phase = 'passing';
    }
  }
  if (s.phase === 'equipped') s.poseAge = Math.min(s.poseAge, .19);
  if (s.phase === 'packed' || s.phase === 'equipped' || s.phase === 'passing') {
    const packed = s.phase === 'packed';
    const reach = packed ? -.18 : .53;
    b.x = p.x + .4 * Math.cos(yaw) + reach * Math.sin(yaw);
    b.z = p.z + .4 * Math.sin(yaw) - reach * Math.cos(yaw);
    b.y = packed ? .94 : 1.29;
    if (s.phase === 'passing' && s.poseAge >= releaseTime) {
      pass(s, frame);
      cue = 'toss';
    }
  } else if (s.phase === 'air') {
    if (bounce(s, frame, dt)) {
      celebrate(s, frame);
      cue = 'encore';
    } else if (s.age >= 3) reset(s, frame, false);
  } else if (s.phase === 'celebrate' && s.age >= 1.5) reset(s, frame, true);
  describe(s, p, frame.cameraYaw ?? yaw);
  return cue;
}
