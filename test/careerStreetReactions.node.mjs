import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCityTraffic } from '../webapp/src/games/tiranastreets-november/street-career/city/events.mjs';
import { pedestrianIntent, rememberCafePlace } from '../webapp/src/games/tiranastreets-november/shared/pedestrianBehavior.mjs';

const point = x => ({ x, z: 0 });
const intent = (person, state, roads = []) => pedestrianIntent(person, state, [], [], { roads });
const person = (motion, x) => ({
  kind: 'civilian', motion, ...point(x), health: 100,
  path: [point(-4), point(90)], pathIndex: 1, panicUntil: 0
});
const active = { ...point(5), phase: 'riot' };
const quiet = { ...point(1), phase: 'recovery' };

test('a venue host tracks a visible visitor and turns back when the view is blocked', () => {
  const host = { ...person('idle', 0), role:'cafe-guest', cityHost:true, homeHeading:.7, heading:1.2 };
  const visitor = { ...point(5), health:100 };
  const state = { elapsed:1, players:{local:visitor} };
  const look = clear => pedestrianIntent(host,state,[],[],{roads:[]},[],[visitor],()=>clear);
  assert.equal(look(true).glance,-Math.PI/2);
  assert.equal(look(false).glance,.7);
  visitor.x = 0;
  assert.equal(look(true).glance,1.2);
  visitor.x = 9;
  assert.equal(look(true).glance,.7);
  assert.equal(host.heading,1.2);
});

test('Career bikes and pedestrians choose the safe end of a block and avoid doubling back at a junction', () => {
  for (const events of [[active, quiet], [quiet, active]]) {
    const state = { mode: 'solo', elapsed: 1, players: {}, traffic: [point(0)], npcs: [person('walk', 0), person('cycle', 0)] };
    applyCityTraffic(state, events);
    assert.equal(state.traffic[0].cityPace, 2);
    const roads = [{ a: [-4,0], b: [90,0], walk: true }, { a: [-4,0], b: [-12,0], walk: true }];
    for (const n of state.npcs) {
      const first = intent(n, state, roads);
      assert.equal(first.anim, n.motion === 'cycle' ? 'ride' : 'run');
      assert.equal(first.goal.x, -4);
      n.x = -4;
      assert.equal(intent(n, state, roads).goal.x, -12);
    }
    applyCityTraffic(state, [quiet]);
    assert.equal(state.traffic[0].cityPace, 5);
  }
});

test('café regulars wait outside the affected area, return after recovery and leave hosts in place', () => {
  const guest = { ...person('idle', -34), role: 'cafe-guest', heading: 1.1 };
  const host = { ...guest, cityHost: true };
  const seated = { ...guest, health: 0 };
  const state = { elapsed: 1, players: {}, traffic: [], npcs: [guest, host, seated] };
  for (const n of state.npcs) rememberCafePlace(n, { a: [-50,0], b: [10,0], walk: true }, () => true);
  applyCityTraffic(state, [active]);
  assert.equal(intent(guest, state).goal.x, -39);
  assert.equal(host.panicUntil, 0);
  assert.equal(seated.panicUntil, 0);
  guest.x = -39;
  state.elapsed = 2.5;
  applyCityTraffic(state, [active]);
  state.elapsed = 4;
  assert.equal(intent(guest, state).speed, 0);
  assert.equal(guest.behavior, 'wait');
  applyCityTraffic(state, [quiet]);
  state.elapsed = 5;
  assert.equal(intent(guest, state).goal.x, -34);
  assert.equal(guest.behavior, 'return');
  guest.x = -34;
  assert.equal(intent(guest, state).glance, 1.1);
  assert.equal(guest.behavior, 'chat');
});

test('a crowded exit diverts a fleeing walker onto a clear connected pavement, but not back through the event', () => {
  const n = person('walk', -4);
  const state = { mode:'solo', elapsed:1, players:{}, traffic:[], npcs:[n] };
  applyCityTraffic(state, [active]);
  const roads = [[90,0],[-55,0],[-12,8]].map(b=>({a:[-4,0],b,walk:true}));
  const obstacle = person('idle',-9);
  const turn = pedestrianIntent(n,state,[],[obstacle],{roads});
  assert.deepEqual(turn.goal,{x:-12,z:8});
  Object.assign(n,turn.goal);
  const stop = pedestrianIntent(n,state,[],[],{roads});
  assert.equal(stop.speed,0);
  assert.equal(n.behavior,'wait');
  state.elapsed=6;
  assert.equal(pedestrianIntent(n,state,[],[],{roads}).goal.x,-4);
});
