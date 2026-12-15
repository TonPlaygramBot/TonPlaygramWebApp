// Exercise two selectable circuits offline with ordinary player input.
// No checkpoint jumps, AI path placement, or changes to the race clock.
import assert from 'node:assert/strict';
import {
  TRACKS,
  makeTrack,
  createRacer,
  stepRace,
  STEP,
  nearestPoint
} from '../../src/games/kartroyale/simulation.mjs';
import { pointAhead } from '../../src/games/kartroyale/circuitMetrics.mjs';
import { WORLD } from '../../src/games/kartroyale/racingWorld.mjs';
import { WORLD as city } from '../../src/games/tiranastreets-november/shared/world.mjs';

assert.equal(city.roads.length, WORLD.roads.length);
assert.ok(city.roads.every((road, i) => road === WORLD.roads[i]));
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
for (const route of [TRACKS[0], TRACKS.at(-1)]) {
  const track = makeTrack(route.id);
  const r = createRacer(track, 'you', 'You', 0, false);
  const cells = new Set();
  let distance = 0,
    peak = 0;
  for (let t = STEP; t < 240; t += STEP) {
    const n = nearestPoint(track, r.x, r.z, r.index);
    const target = pointAhead(track, n, 7.5),
      ahead = pointAhead(track, n, 19);
    const delta = angle(Math.atan2(target.x - r.x, target.z - r.z) - r.yaw);
    const steer = Math.max(-1, Math.min(1, -3.1 * delta + 0.08 * r.yawRate));
    const cap = Math.abs(angle(ahead.yaw - r.yaw)) > 0.32 ? 8 : 18;
    const braking = r.lap >= 2;
    r.input = { steer, throttle: !braking && r.speed < cap, brake: braking || r.speed > cap + 1.4 };
    const { x, z } = r;
    stepRace([r], track, STEP, t, 'pro', { localSteeringPolish: true });
    assert.ok([r.x, r.z, r.speed, r.yaw].every(Number.isFinite));
    assert.ok(!r.wallContact, track.id);
    distance += Math.hypot(r.x - x, r.z - z);
    peak = Math.max(peak, r.speed);
    cells.add(Math.floor(r.x / 240) + ':' + Math.floor(r.z / 240));
    if (braking && !r.speed) break;
  }
  assert.ok(r.telemetry.completed >= 1 && r.speed === 0 && cells.size >= 2, track.id);
  console.log(track.id, { cells: cells.size, distance, peak, completed: r.telemetry.completed });
}
