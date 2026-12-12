import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin, step, saveKey, readProgress, saveProgress } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { crowdSizes, modes, normalizeConfig, preset, startSession } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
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

test('only Turi can start or resume a live session, including legacy officer saves', () => {
  assert.deepEqual(Object.keys(modes), ['story', 'free', 'sandbox']);
  assert.deepEqual(preset('police'), preset('free'));
  for (const mode of ['police', 'free', 'sandbox']) {
    const old = Object.freeze({ ...preset('sandbox'), mode, police: true, district: 4, count: 200 });
    const config = normalizeConfig(old);
    assert.equal(config.mode, mode === 'sandbox' ? 'sandbox' : 'free');
    assert.equal('police' in config, false);
    assert.deepEqual(normalizeConfig(config), config);
    assert.deepEqual(startSession(old).config, config);
    const s = begin(0, false, old), u = s.session;
    const clean = begin(0, false, config);
    assert.deepEqual(u.config, clean.session.config);
    assert.equal(u.crowd.agents[0].phase, clean.session.crowd.agents[0].phase);
    assert.equal(u.mode, config.mode);
    assert.equal(u.crowd.agents.length, 100);
    assert.equal(u.config.district, 4);
    assert.equal('police' in u, false);
    assert.equal('escort' in u, false);
    assert.equal('strain' in u, false);
    assert.equal(s.player.z, 0);
    assert.ok(s.tour && s.gearPickups.length && s.starMist);
    assert.ok(u.item.ball.z < 0);
    assert.ok(u.crowd.agents.some(a => a.faction === 'police'));
    assert.ok(u.crowd.agents.some(a => a.faction === 'marcher'));
  }
});

test('live crowds use supported totals and district mixes, even for malformed settings', () => {
  assert.deepEqual(crowdSizes, [30, 60, 100]);
  for (const [count, expected] of [[-50,30],[0,30],[30,30],[36,30],[60,60],[78,60],[95,100],[100,100],
    [200,100],[99999999,100],[NaN,60],[Infinity,60],['200',60],[undefined,60]]) {
    const u = startSession({ ...preset('sandbox'), count });
    assert.equal(u.config.count, expected);
    assert.equal(u.crowd.agents.length, expected);
    assert.equal(u.crowd.next.length, expected);
  }
  const marchers = district => startSession({...preset('sandbox'), count: 100, district})
    .crowd.agents.filter(a => a.faction === 'marcher').length;
  assert.equal(marchers(0), 70);
  assert.notEqual(marchers(1), marchers(4));
  assert.equal(marchers(-1), marchers(0));
  assert.equal(marchers(999), marchers(0));
  assert.deepEqual(normalizeConfig({ mode:'unknown', seed:NaN, tension:NaN, practice:'guard',
    hour:'moon', weather:'ice', district:-1 }), preset('free'));
  const practice = {...preset('sandbox'), practice:'guard', weather:'fog', hour:'night', seed:0, tension:0};
  assert.deepEqual(normalizeConfig(practice), practice);
});

test('migrated sessions lead rallies without a shift timer or escort objective', () => {
  const s = begin(0, false, { ...preset('free'), mode:'police', police:true });
  s.seconds = .01;
  const u = s.session;
  // Walk toward the active circle in the same screen coordinates as the stick.
  for (let i = 0; i < 480 && !u.rounds; i++) {
    const x = u.target.x - s.player.x, y = s.player.z - u.target.z;
    step(s, { ...idle, x: x * .7, y: y * .7, action: u.near }, tick);
  }
  assert.equal(u.rounds, 1);
  assert.equal(s.outcome, '');
  assert.equal(s.seconds, .01);
  assert.ok(s.events.includes('rally') && s.events.includes('objective'));
  assert.ok(u.director.target.z < u.director.focus.z);
  assert.equal('escort' in u, false);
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
