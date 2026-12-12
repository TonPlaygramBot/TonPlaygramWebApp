import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin, step, saveKey, readProgress, saveProgress } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { fixedClock, tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { nextCamera } from '../webapp/src/games/tiranastreets-november/revolucion/sessionCamera.mjs';

const idle = { x: 0, y: 0, action: false, sprint: false };
const run = (s, n, input = idle) => {
  for (let i = 0; i < n; i++) step(s, input, tick);
};
const start = (mode, extra) => begin(0, false, {...preset(mode), ...extra});

test('the clock is frame-rate independent, skips paused time and caps long frames', () => {
  function replay(rate) {
    const s = start('sandbox');
    const consume = fixedClock();
    const advance = dt => step(s, idle, dt);
    for (let i = 0; i < rate * 8; i++) {
      if (i === rate) {
        const snapshot = structuredClone(s);
        assert.equal(consume(0, advance), 0);
        assert.deepEqual(s, snapshot);
      }
      consume(1 / rate, advance);
    }
    assert.equal(s.session.crowd.tick, 480);
    return s;
  }
  const reference = replay(60);
  assert.deepEqual(replay(30), reference);
  assert.deepEqual(replay(144), reference);
  const consume = fixedClock();
  assert.equal(consume(.001, () => assert.fail()), 0);
  assert.equal(consume(17, () => {}), 9);
});

test('sandbox event overrides are consumed once and rain returns to the selected sky', () => {
  const s = start('sandbox', { weather: 'fog', seed: 12345 });
  run(s, 1, {...idle, event:'rain'});
  assert.equal(s.session.weather, 'rain');
  run(s, 80);
  assert.equal(s.session.director.count, 1);
  run(s, 1, {...idle, event:'clash'});
  assert.equal(s.session.weather, 'fog');
  run(s, 10);
  assert.equal(s.session.crowd.event, 'clash');
  assert.ok(s.hazards.some(h => h.type === 'water'));
  const replay = start('sandbox', s.session.config);
  assert.deepEqual(replay, start('sandbox', { weather:'fog', seed:12345 }));
  assert.notEqual(replay.session.crowd.agents[0].phase, start('sandbox').session.crowd.agents[0].phase);
  assert.equal(replay.session.director.count, 0);
  assert.equal(replay.session.crowd.tick, 0);
  assert.equal(replay.hazards.length, 0);
});

test('free mode has no expiry, an autonomous gathering and no director overrides', () => {
  const s = start('free');
  const pos = s.session.crowd.agents[0].x;
  s.seconds = .05;
  run(s, 60, { ...idle, event: 'rain' });
  assert.equal(s.session.director.event, 'gather');
  assert.notEqual(s.session.crowd.agents[0].x, pos);
  assert.equal(s.seconds, .05);
  assert.equal(s.outcome, '');
  run(s, 1, {...idle, dodge:true});
  const stamina = s.stamina;
  assert.ok(stamina < 85 && s.session.dash > 0);
  run(s, 6, {...idle, dodge:true});
  assert.ok(s.stamina >= stamina);
  run(s, 20, {...idle, guard:true});
  assert.ok(s.session.guard);
  assert.ok(s.player.x < -.5);
  run(s, 360);
  assert.ok(s.session.director.count > 0);
});

test('spectating moves the camera independently and ignores all actor buttons', () => {
  const s = start('sandbox');
  for (let i=0;i<4;i++) nextCamera(s.session.camera);
  run(s, 30, { ...idle, y:1, action:true, sprint:true, use:true, guard:true, dodge:true });
  assert.equal(s.session.camera.kind, 'spectator');
  assert.ok(s.session.camera.z < -6);
  assert.equal(s.session.action, false);
  assert.equal(s.session.guard, false);
  assert.equal(s.session.item.phase, 'loose');
  assert.equal(s.player.z, 0);
  assert.equal(s.session.crowd.tick, 30);
});

test('a police shift requires movement, escort, and a final calm gathering', () => {
  const s = start('police'), u = s.session;
  run(s, 60 * 6, { ...idle, action: true });
  assert.equal(u.rounds, 1);
  const id = u.escort.id;
  assert.equal(u.crowd.agents[id].faction, 'marcher');
  const startZ = u.crowd.agents[id].z;
  for (let i = 0; i < 60 * 100 && !s.outcome; i++) {
    const escort = u.escort.id >= 0;
    step(s, {
      x: -(u.target.x - s.player.x) * .82, y: (u.target.z - s.player.z) * .82,
      action: u.near && !escort, guard: u.near && escort, sprint: !u.near
    }, tick);
  }
  assert.ok(Math.abs(startZ - u.crowd.agents[id].z) > 5);
  assert.equal(u.escort.id, -1);
  assert.ok(u.rounds >= 3);
  assert.ok(u.tension < 55);
  assert.equal(s.outcome, 'win');
  const final = structuredClone(s);
  run(s, 1);
  assert.deepEqual(s, final);
});

test('police timeout and dispersal end only the current shift', () => {
  const session = start('police');
  session.seconds = .01;
  run(session, 2);
  assert.equal(session.outcome, 'timeout');
  const loss = start('police');
  loss.session.tension = 100;
  loss.session.strain = 11.999;
  run(loss, 2);
  assert.equal(loss.outcome, 'dispersed');
  assert.equal(start('police').session.strain, 0);
});

test('campaign and bonus retain the original storage format and start without a session', () => {
  const saved = new Map();
  const store = { getItem: k => saved.get(k), setItem: (k,v) => saved.set(k,v) };
  const progress = {completed: 4, prints: 43};
  saveProgress(store, progress);
  assert.equal(saveKey, 'tirana27.revolucion.v1');
  assert.deepEqual(JSON.parse(saved.get(saveKey)), progress);
  assert.equal(begin(4).session, null);
  assert.equal(begin(0,true,preset('free')).session, null);
  assert.deepEqual(readProgress(store), progress);
});

test('a close push exchanges momentum once per press and uses player stamina', () => {
  const s = start('free'), u = s.session;
  const officer = u.crowd.agents[0];
  Object.assign(officer, { x:0, z:-.8, vx:0, vz:0 });
  run(s, 1, { ...idle, action:true });
  assert.equal(u.crowd.metrics.pushed, true);
  assert.ok(officer.vz < 0 && s.player.vz > 0);
  assert.ok(s.stamina <= 88);
  run(s, 60, { ...idle, action:true });
  assert.equal(s.events.filter(e => e === 'clashCall').length, 1);
});
