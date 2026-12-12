import assert from 'node:assert/strict';
import { test } from 'node:test';
import { effects } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { createCrowd, stepCrowd } from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import { createTrucks } from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';

function scenario(count = 60, seed = 2027) {
  return {
    crowd: createCrowd(count, seed, 45),
    frame: {
      player: { x: 0, z: 0, vx: 0, vz: 0 }, police: false, guard: false, action: false,
      focus: { x: 0, z: -10 }, time: 0, event: 'gather', tension: 45,
      stage: 0, trucks: createTrucks(0), hazards: [], effects
    }
  };
}

function run({ crowd, frame }, ticks) {
  for (let i = 0; i < ticks; i++) {
    frame.time += 1 / 60;
    stepCrowd(crowd, frame, 1 / 60);
  }
}

test('a seeded crowd replays exactly across a pause, a snapshot and a fresh start', () => {
  const s = scenario();
  const initial = structuredClone(s);
  assert.notDeepEqual(s.crowd.agents, scenario(60, 8).crowd.agents);
  run(s, 40);
  const checkpoint = structuredClone(s);
  stepCrowd(s.crowd, s.frame, 0);
  assert.deepEqual(s, checkpoint);
  for (const snap of [s, checkpoint]) {
    snap.frame.event = 'clash';
    run(snap, 180);
  }
  assert.deepEqual(s, checkpoint);
  assert.deepEqual(scenario(), initial);
});

test('neighbours across grid cells make contact once and the active shield changes their separation', () => {
  const s = scenario(30);
  // Straddle the cell boundary at -40 away from the rest of the crowd.
  const officer = s.crowd.agents[0];
  const marcher = s.crowd.agents.find(a => a.faction === 'marcher');
  Object.assign(officer, { x: 0, z: -40.3, shield: 1 });
  Object.assign(marcher, { x: 0, z: -39.7 });
  const relaxed = structuredClone(s);
  relaxed.crowd.agents[0].shield = 0;
  run(s, 1);
  run(relaxed, 1);
  assert.notEqual(officer.cell, marcher.cell);
  assert.equal(s.crowd.metrics.contacts, 1);
  assert.equal(officer.state, 'contact');
  assert.equal(marcher.state, 'contact');
  assert.ok(marcher.z - officer.z > 1);
  const other = relaxed.crowd.agents;
  assert.ok(other[marcher.id].z - other[0].z < .8);
  assert.ok(marcher.vz > officer.vz);
});

test('player pressure responds to faction and guarding while preserving actor collisions', () => {
  const plain = scenario();
  Object.assign(plain.frame.player, { x: 0, z: -40 });
  Object.assign(plain.crowd.agents[0], { x: 0, z: -40.37 });
  const guarded = structuredClone(plain);
  const friendly = structuredClone(plain);
  guarded.frame.guard = true;
  Object.assign(friendly.crowd.agents[0], { faction: 'marcher', side: 1, unit: 'civilian' });
  for (const s of [plain, guarded, friendly]) run(s, 1);
  assert.ok(plain.frame.player.z > guarded.frame.player.z);
  assert.ok(plain.crowd.metrics.pressure > guarded.crowd.metrics.pressure);
  assert.equal(friendly.crowd.metrics.pressure, 0);
  assert.equal(friendly.crowd.metrics.nearby, 1);
  assert.ok(friendly.frame.player.z - friendly.crowd.agents[0].z >= .77);
});

test('an active slick produces one fall, a neighbour reaction, recovery and a return to the march', () => {
  const s = scenario();
  const [a, b] = s.crowd.agents;
  Object.assign(a, { x: 0, z: -40 });
  Object.assign(b, { x: 0, z: -41.36 });
  const patch = { type: 'water', x: 0, z: -40, age: -.2 };
  s.frame.hazards.push(patch);
  run(s, 1);
  assert.equal(s.crowd.metrics.stumbles, 0);
  patch.age = .1;
  run(s, 2);
  assert.equal(a.state, 'stumble');
  assert.equal(b.state, 'react');
  assert.equal(s.crowd.metrics.stumbles, 1);
  assert.ok(b.wet > 0 && a.wet > 0);
  s.frame.hazards.length = 0;
  run(s, 36);
  assert.equal(a.state, 'recover');
  s.frame.event = 'march';
  run(s, 60);
  assert.equal(a.state, 'walk');
  assert.ok(a.z > -40);
});

test('marchers and officers respond to the moving event focus independently of the player', () => {
  const s = scenario();
  const { agents, metrics } = s.crowd;
  s.frame.player.z = -68;
  run(s, 90);
  assert.ok(agents.some(a => a.state === 'gather'));
  s.frame.event = 'chant';
  run(s, 30);
  assert.ok(agents.some(a => a.state === 'chant'));
  const before = metrics.tension;
  s.frame.event = 'clash';
  run(s, 170);
  assert.ok(metrics.contacts > 0 && metrics.tension > before);
  assert.ok(agents.some(a => a.shield > .75));
  s.frame.event = 'disperse';
  run(s, 240);
  assert.equal(metrics.contacts, 0);
  assert.ok(agents.some(a => a.state === 'disperse'));
  assert.ok(agents.every(a => a.shield < .02));
  s.frame.event = 'march';
  s.frame.focus.z = -19;
  run(s, 240);
  assert.ok(agents.some(a => a.state === 'walk'));
  assert.ok(agents.every(a => a.z > -30));
  assert.ok(agents.some(a => a.z < -17));
});

test('actors use the moving truck boundary and the lane is free while refilling', () => {
  const s = scenario();
  const a = s.crowd.agents[0], t = s.frame.trucks[0];
  const place = () => Object.assign(a, { x: -8, z: t.z, vx: 0, vz: 0 });
  t.z = -36;
  place();
  run(s, 1);
  assert.equal(a.x, -6.05);
  t.state = 'refill';
  place();
  run(s, 1);
  assert.ok(a.x < -7.9);
});

test('old Sandbox sizes load as the same seeded, capped crowd without oversized grid links', () => {
  const capped = scenario(100);
  for (const request of [101, 200, 9999]) {
    const s = scenario(request);
    assert.equal(s.crowd.next.length, 100);
    assert.deepEqual(s, capped);
  }
});

for (const count of [30, 60, 100]) {
  test(count + ' NPCs retain stable identities and stay within spatial and AI budgets', () => {
    const s = scenario(count);
    const { agents, heads, next, metrics } = s.crowd;
    assert.equal(agents.length, count);
    assert.equal(new Set(agents.map(a => a.id)).size, count);
    assert.equal(new Set(agents.map(a => a.unit)).size, 4);
    const identity = [...agents];
    s.frame.event = 'clash';
    s.frame.player.z = -68;
    run(s, 210);
    assert.equal(s.crowd.heads, heads);
    assert.equal(s.crowd.next, next);
    assert.ok(metrics.pairs > 0 && metrics.pairs < count * (count - 1) / 3);
    assert.ok(metrics.decisions > 0 && metrics.decisions <= Math.ceil(count / 7));
    for (const a of agents) {
      assert.equal(identity[a.id], a);
      assert.ok(Number.isFinite(a.yaw) && Math.abs(a.x) <= 8.7 && a.z >= -70 && a.z <= 3);
      for (const value of [a.stamina, a.resolve, a.tension, a.balance, a.morale]) {
        assert.ok(value >= 0 && value <= 100);
      }
      for (let j = 0; j < a.id; j++) {
        assert.ok(Math.hypot(a.x - agents[j].x, a.z - agents[j].z) > .64);
      }
    }
  });
}

// Optional timings without rendering or I/O. Normal CI asserts actual work
// bounds above, independent of machine speed or other tests sharing a CPU.
if (process.env.RV_BENCH === '1') {
  test('report crowd-only step time for the three Sandbox sizes', t => {
    const events = ['march', 'gather', 'clash', 'disperse', 'chant', 'arrival', 'rain', 'calm'];
    const warmup = 600, samples = 2400;
    for (const count of [30, 60, 100]) {
      const { frame } = scenario(count);
      frame.tension = 53;
      const crowd = createCrowd(count, 2027, frame.tension);
      const ms = [];
      let pairs = 0;
      for (let i = 0; i < warmup + samples; i++) {
        frame.time = i / 60;
        frame.event = events[Math.floor(i / 240) % events.length];
        const start = performance.now();
        stepCrowd(crowd, frame, 1 / 60);
        if (i >= warmup) {
          ms.push(performance.now() - start);
          pairs += crowd.metrics.pairs;
        }
      }
      ms.sort((a, b) => a - b);
      const median = ms[samples / 2].toFixed(3);
      const p95 = ms[samples * .95].toFixed(3);
      t.diagnostic(count + ' NPCs · median ' + median + ' ms · p95 ' + p95 + ' ms · ' +
        Math.round(pairs / samples) + ' mean candidate pairs');
    }
  });
}
