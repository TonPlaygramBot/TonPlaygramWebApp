import assert from 'node:assert/strict';
import test from 'node:test';
import { begin, step, goal, patrolDelay, chapters } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { createTrucks, drainSeconds, moveTrucks, nextTruck, previewBreakdown, previewTrucks, retireTruck, supplyWave } from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';
import { keepInLane } from '../webapp/src/games/tiranastreets-november/revolucion/streetLayout.mjs';

const idle = { x: 0, y: 0, action: false, sprint: false };
function push(s) {
  const index = s.index;
  for (let i = 0; i < 1200 && index === s.index; i++) {
    const {near, target} = goal(s);
    step(s, near ? {...idle, action:s.clash.window} : {
      ...idle, x:target.x - s.player.x, y:s.player.z - target.z
    }, 1/60);
  }
  assert.equal(s.index, index + 1);
}

test('each of the first two pushes removes one source in every chapter, never the bonus', () => {
  for (const stage of chapters.keys()) {
    const s = begin(stage);
    s.nextEffect = Infinity;
    push(s);
    assert.equal(s.trucks.filter(t => t.state === 'draining').length, 1);
    assert.ok(nextTruck(s.trucks));
    push(s);
    assert.equal(nextTruck(s.trucks), undefined);
    for (let i = 0; i < 360; i++) step(s, idle, 1/60);
    assert.equal(s.events.filter(e => e === 'drain').length, 2);
    assert.ok(s.trucks.every(t => !t.water && t.state === 'offline'));
    assert.ok(begin(stage).trucks.every(t => t.water === 1 && !t.reserve && !t.drainAge));
  }
  const bonus = begin(1, true);
  step(bonus, idle, .1);
  assert.equal(bonus.patrolAge, -1);
  assert.deepEqual(bonus.trucks, []);
});

test('a leak cancels only its own warning or wave, drains the remaining water and stays out of service', () => {
  for (const age of [-.7, .8, 2.97]) for (const fps of [10, 60, 120]) {
    const trucks = createTrucks(0);
    const tank = trucks[0];
    const hazards = [{type:'mist'}, {type:'water',source:tank.model,age}];
    assert.ok(supplyWave(tank, age, Math.max(0,age)));
    const before = tank.water;
    assert.equal(retireTruck(trucks, hazards), tank);
    assert.equal(tank.reserve, before);
    assert.deepEqual(hazards, [{type:'mist'}]);
    assert.equal(supplyWave(tank, 1, .1), false);
    for (let i = 0; i <= drainSeconds * fps; i++) {
      const prior = tank.water;
      moveTrucks(trucks, 1/fps);
      assert.ok(tank.water >= 0 && tank.water <= prior);
    }
    moveTrucks(trucks, 50);
    assert.equal(tank.water, 0);
    assert.equal(tank.z, tank.homeZ);
    assert.equal(tank.state, 'offline');
    assert.equal(nextTruck(trucks, trucks[1].model), trucks[1]);
  }
});

test('a retired offscreen vehicle never reappears, blocks the lane or creates water', () => {
  const trucks = createTrucks(0);
  for (const t of trucks) supplyWave(t, 3, 3);
  moveTrucks(trucks, 4);
  moveTrucks(trucks, 4);
  const tank = retireTruck(trucks, []);
  moveTrucks(trucks, 30);
  assert.equal(tank.state, 'offline');
  assert.equal(tank.reserve, 0);
  assert.ok(tank.offStreet);
  const point = {x: Math.sign(tank.x)*9, z: tank.z};
  keepInLane(point, 0, trucks);
  assert.equal(Math.abs(point.x), 8.7);
});

test('the gallery samples both breakdowns and resets independently of story and reduced motion', () => {
  const trucks = previewTrucks(1);
  const story = begin(1);
  previewBreakdown(trucks, 1.8, false);
  assert.deepEqual(trucks.map(t => t.state), ['draining','parked']);
  previewBreakdown(trucks, 9, false);
  assert.ok(trucks.every(t => t.state === 'offline'));
  previewBreakdown(trucks, 10, false);
  assert.ok(trucks.every(t => t.state === 'parked' && !t.reserve && t.water === 1));
  previewBreakdown(trucks, 11, true);
  const snapshot = structuredClone(trucks);
  previewBreakdown(trucks, 14, true);
  assert.deepEqual(trucks, snapshot);
  assert.deepEqual(story.trucks, createTrucks(1));
});

test('the patrol scene starts once on arrival, even if Turi steps out and returns', () => {
  const s = begin(0);
  s.nextEffect = Infinity;
  push(s);
  push(s);
  assert.equal(s.patrolAge, -1);
  Object.assign(s.player, {x:goal(s).stop.x,z:goal(s).stop.z});
  step(s, idle, .05);
  assert.equal(s.events.at(-1), 'crackle');
  s.player.z += 6;
  for (let i=0; i < 60*patrolDelay; i++) step(s, idle, 1/60);
  s.player.z -= 6;
  step(s, idle, .05);
  assert.equal(s.events.filter(e => e === 'crackle').length, 2);
  assert.equal(begin(0).patrolAge, -1);
});
