import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin, distance, joinTour, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { cityReadings, scoreTour, walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { districts, toWorld } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { nextCamera, turnCamera } from '../webapp/src/games/tiranastreets-november/revolucion/sessionCamera.mjs';
import { fixedClock, tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { commandArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { cheerStatus } from '../webapp/src/games/tiranastreets-november/revolucion/cheer.mjs';

const start = (mode = 'free', options = {}) => begin(0, false, { ...preset(mode), count: 30, ...options });
const idle = { x: 0, y: 0, action: false, sprint: false };
const home = { x: 0, z: 0 };
const world = s => toWorld(s.tour.district, s.player);
const heading = s => s.session.camera.yaw - districts[s.tour.district].yaw;
function tap(s, input, frames = 1) {
  step(s, { ...idle, ...input }, tick);
  for (let i = 1; i < frames; i++) step(s, idle, tick);
}

// Use the same relative bearing as the HUD and the same screen axes as the stick.
function follow(s) {
  const { heading } = cityReadings(s);
  step(s, { ...idle, x: Math.sin(heading), y: Math.cos(heading), sprint: true }, tick);
}

function arrive(s, target) {
  assert.ok(walkOut(s, target));
  const origin = s.tour.district;
  const budget = (cityReadings(s).distance / 3 + 4) / tick;
  for (let i = 0; i < budget && s.tour.nearby !== target; i++) follow(s);
  assert.equal(cityReadings(s).nearby, target);
  assert.equal(s.tour.district, origin);
  assert.equal(s.tour.walking, true);
  const before = world(s), bearing = heading(s), elapsed = s.elapsed;
  assert.ok(distance(before, districts[target]) < 3);
  assert.ok(joinTour(s));
  assert.equal(s.tour.district, target);
  assert.equal(s.tour.walking, false);
  assert.equal(s.tour.destination, -1);
  assert.equal(s.elapsed, elapsed);
  assert.ok(distance(world(s), before) < 1e-6);
  assert.ok(Math.cos(heading(s) - bearing) > .999999);
  assert.equal(joinTour(s), false);
}

function approach(s, target, done, action = false) {
  for (let i = 0; i < 480 && !done(); i++) {
    const gap = distance(s.player, target);
    const angle = Math.atan2(target.x - s.player.x, s.player.z - target.z) - s.session.camera.yaw;
    const x = gap > .35 ? Math.sin(angle) : 0, y = gap > .35 ? Math.cos(angle) : 0;
    step(s, { ...idle, x, y, action: action && gap < 2.9 }, tick);
  }
  assert.ok(done(), 'reach ' + JSON.stringify(target));
}

function cheerAndPaint(s) {
  approach(s, home, () => distance(s.player, home) < .8);
  tap(s, { cheer: true }, 130);
  tap(s, { neon: 'laser' }, 44);
  commandArcade(s, { type: 'select', kind: 'ink' });
  commandArcade(s, { type: 'aim', x: 0, y: -.7 });
  commandArcade(s, { type: 'down' });
  commandArcade(s, { type: 'up' });
  tap(s, {}, 85);
}

test('Sandbox allows a continuous walk through each district with explicit joins and stable seeds', () => {
  const config = { district: 2, seed: 973, weather: 'fog', hour: 'night' };
  const s = start('sandbox', config);
  const originalSeed = s.session.config.seed;
  nextCamera(s.session.camera);
  turnCamera(s.session.camera, 1.77, .24);
  for (const i of [1, 2, 3, 6, 4, 5, 0]) {
    arrive(s, i);
    assert.equal(s.session.camera.kind, 'first');
    assert.equal(s.session.weather, config.weather);
    assert.equal(s.session.hour, config.hour);
    assert.equal(s.session.crowd.agents.length, 30);
    if (i === config.district) assert.equal(s.session.config.seed, originalSeed);
  }
  assert.equal(s.session.config.seed, config.seed);
  assert.equal(s.seconds, 120);
  assert.equal(s.outcome, '');
});

test('gear follows Turi, while calls, passes, stars, cheer and paint rewards stay with each district', () => {
  const s = start();
  for (let i = 0; i < 3; i++) tap(s, { use: true });
  tap(s, {}, 110);
  assert.equal(s.session.item.score, 1);
  const vest = s.gearPickups.find(item => item.id === 'vest');
  const helmet = s.gearPickups.find(item => item.id === 'motorbike');
  const first = s.starMist.stars[0];
  for (const item of [s.cheer, s.starMist.glove, first, vest, helmet]) {
    approach(s, item, () => item.taken || item.cleared >= 0);
  }
  approach(s, s.session.target, () => s.session.rounds === 1, true);
  cheerAndPaint(s);
  assert.equal(s.starMist.score, 1);
  assert.deepEqual(s.tour.completed, [0]);
  assert.equal(s.cheer.usedAt, 1);
  assert.equal(s.neon.usedAt, 1);
  const armor = s.armor, ink = s.duel.player.ammo.ink;
  assert.ok(armor > 0);

  arrive(s, 3);
  tap(s, {});
  assert.equal(s.armor, armor);
  assert.equal(s.duel.player.armor, armor);
  assert.equal(s.duel.player.ammo.ink, ink);
  assert.ok(s.equipped.vest && s.equipped.motorbike);
  assert.ok(s.gearPickups.every(item => item.taken === s.equipped[item.id]));
  assert.equal(s.session.rounds, 0);
  assert.equal(s.session.item.score, 0);
  assert.equal(s.starMist.glove.taken, true);
  assert.equal(s.starMist.score, 0);
  assert.equal(cheerStatus(s), 'ready');
  assert.equal(s.neon.usedAt, -1);
  cheerAndPaint(s);
  assert.equal(s.cheer.usedAt, 0);
  assert.equal(s.neon.usedAt, 0);
  assert.ok(s.events.includes('neon'));

  arrive(s, 0);
  assert.equal(s.session.rounds, 1);
  assert.equal(s.session.item.score, 1);
  assert.equal(s.session.relief, 1);
  assert.equal(s.starMist.score, 1);
  assert.equal(s.starMist.stars[0].cleared, first.cleared);
  assert.equal(cheerStatus(s), 'spent');
  assert.equal(s.neon.usedAt, 1);
  cheerAndPaint(s);
  assert.ok(s.events.includes('paint'));
  assert.ok(!s.events.includes('neon') && !s.events.includes('encore'));
  assert.deepEqual(s.tour.completed, [0]);
  assert.equal(s.prints, 0);

  const fresh = start();
  assert.deepEqual(fresh.tour.completed, []);
  assert.equal(fresh.starMist.glove.taken, false);
  assert.equal(fresh.starMist.score, 0);
  assert.ok(fresh.gearPickups.every(item => !item.taken));
  assert.equal(fresh.session.rounds, 0);
  assert.equal(fresh.session.item.score, 0);
  assert.equal(fresh.neon.usedAt, -1);
  assert.equal(cheerStatus(fresh), 'missing');
});

test('travel pauses on the fixed clock and allows changing destination without a remote join', () => {
  const s = start(), clock = fixedClock();
  tap(s, { use: true });
  tap(s, { use: true });
  assert.equal(s.session.item.phase, 'equipped');
  assert.ok(walkOut(s, 6));
  for (let i = 0; i < 180; i++) clock(tick, () => follow(s));
  assert.equal(joinTour(s), false);
  const previous = { ...s.player }, elapsed = s.elapsed;
  assert.equal(clock(0, () => follow(s)), 0);
  assert.deepEqual(s.player, previous);
  assert.equal(s.elapsed, elapsed);
  assert.ok(walkOut(s));
  assert.equal(cityReadings(s).destination, -1);
  assert.deepEqual(s.player, previous);
  arrive(s, 3);
  assert.ok(s.elapsed > elapsed);
  assert.equal(s.session.item.phase, 'packed');
  assert.equal(s.duel.player.selected, null);
});

test('a completed call and a tag count once, and an unfinished district keeps its calls', () => {
  const s = start();
  s.duel.score = 1;
  scoreTour(s);
  assert.deepEqual(s.tour.completed, []);
  s.session.rounds = 1;
  scoreTour(s);
  scoreTour(s);
  assert.deepEqual(s.tour.completed, [0]);
  arrive(s, 3);
  assert.equal(s.duel.score, 0);
  s.session.rounds = 1;
  scoreTour(s);
  arrive(s, 0);
  assert.equal(s.duel.score, 1);
  arrive(s, 3);
  assert.equal(s.session.rounds, 1);
  assert.deepEqual(s.tour.completed, [0]);
  s.session.rounds++;
  scoreTour(s);
  assert.deepEqual(cityReadings(s).completed, [0, 3]);
});

test('legacy officer settings rejoin the same district on foot as Turi', () => {
  for (const mode of ['police', 'sandbox']) {
    const s = start('free', {mode, police:true, district:3});
    assert.equal(cityReadings(s).district, 3);
    assert.ok(walkOut(s));
    assert.ok(joinTour(s));
    assert.equal(s.session.mode, mode === 'sandbox' ? 'sandbox' : 'free');
    assert.equal(cityReadings(s).district, 3);
    assert.equal('police' in s.session.config, false);
  }
});

test('tour controls are unavailable in Story, bonus, practice, observer and blocked states', () => {
  for (const s of [begin(0), begin(0, true), start('sandbox', { practice: 'contact' })]) {
    assert.equal(cityReadings(s), null);
    assert.equal(walkOut(s, 1), false);
    assert.equal(joinTour(s), false);
  }
  const s = start();
  for (const invalid of [-2, .5, districts.length]) assert.equal(walkOut(s, invalid), false);
  for (let i = 0; i < 4; i++) nextCamera(s.session.camera);
  assert.equal(walkOut(s, 1), false);
  nextCamera(s.session.camera);
  s.contact.risk = .25;
  assert.equal(walkOut(s, 1), false);
  assert.equal(s.tour.walking, false);
});
