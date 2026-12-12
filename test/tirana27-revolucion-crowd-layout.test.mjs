import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCrowd, crowdCount, officerCount, stepCrowd } from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import { preset, startSession } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { districts } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { createTrucks } from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';

const police = a => a.faction === 'police';
const tick = 1/60;
function setup(district, count = 30) {
  return {
    crowd:createCrowd(count,2027,45,district),
    frame:{player:{x:0,z:0,vx:0,vz:0}, time:0, event:'clash', tension:45, focus:{x:0,z:-10},
      stage:0, trucks:createTrucks(0), hazards:[]}
  };
}
function run({crowd, frame}, ticks) {
  for (let i=0; i<ticks; i++) {
    frame.time += tick;
    stepCrowd(crowd,frame,tick);
  }
}

test('all district setup counts match the simulated cast and always leave a majority of marchers', () => {
  for (const [request, size] of [[1,30],[30,30],[60,60],[100,100],[200,100],[NaN,60]]) {
    assert.equal(crowdCount(request),size);
    for (let district=0; district<districts.length; district++) {
      const {agents, next} = createCrowd(request,2027,45,district);
      assert.equal(next.length,size);
      assert.equal(agents.length,size);
      const officers = agents.filter(police);
      assert.equal(officers.length,officerCount(request,district));
      assert.ok(officers.length < size/2);
      assert.equal(new Set(officers.map(a=>a.unit)).size,3);
      assert.ok(agents.every((a,id) => a.id === id && (police(a) || a.unit === 'civilian')));
      const fnsh = officers.filter(a=>a.unit === 'fnsh').length;
      if ([0,4,5].includes(district)) assert.ok(fnsh > officers.length/2);
      else assert.ok(fnsh < officers.length/2);
    }
  }
});

test('the original square is the fallback, and live sessions apply the selected district layout', () => {
  const square = createCrowd(60,2027,48);
  for (const district of [0,-1,99,1.5]) {
    assert.deepEqual(createCrowd(60,2027,48,district),square);
  }
  const width = crowd => Math.max(...crowd.agents.filter(police).map(a=>Math.abs(a.x)));
  const plaza = setup(4,60), street = setup(2,60);
  assert.ok(width(plaza.crowd) < width(street.crowd));
  for (let district=0; district<districts.length; district++) {
    const session = startSession({...preset('sandbox'),district,seed:2027,count:100});
    assert.deepEqual(session.crowd,createCrowd(100,2027,48,district));
  }
});

test('each type of crowd responds locally, regroups and replays identically after a pause', () => {
  for (const district of [0,1,4]) {
    const s = setup(district,100);
    const active = new Set();
    let contacts = 0;
    for (let i=0; i<100; i++) {
      run(s,1);
      for (const a of s.crowd.agents) if (a.surge > 0) active.add(a.unit);
      contacts += s.crowd.metrics.contacts;
    }
    assert.ok(contacts > 0);
    assert.ok(active.has('civilian') && active.size > 1);
    assert.ok(s.crowd.agents.some(a=>a.regroup > 0));
    const snapshot = structuredClone(s);
    stepCrowd(s.crowd,s.frame,0);
    assert.deepEqual(s,snapshot);
    for (const state of [s,snapshot]) {
      state.frame.event = 'calm';
      run(state,200);
      assert.equal(state.crowd.metrics.contacts,0);
      assert.ok(state.crowd.agents.every(a=>!a.surge && !a.regroup && !a.touching));
      assert.ok(state.crowd.agents.every(a=>Math.abs(a.x)<=8.7 && a.z>=-70 && a.z<=3));
    }
    assert.deepEqual(s,snapshot);
  }
});

function isolatedCall() {
  const s = setup(2);
  s.frame.action = true;
  s.frame.focus.z = -32;
  s.frame.player.z = -30.4;
  const responder = s.crowd.agents.find(a=>a.unit==='shqiponjat');
  Object.assign(responder, {x:0, z:-32, offset:0, depth:0});
  return { ...s, responder };
}

test('a nearby call increases pressure briefly, then the actor returns to the moving group', () => {
  const s = isolatedCall(), idle = isolatedCall();
  idle.frame.action = false;
  run(s,45);
  run(idle,45);
  assert.ok(s.responder.z > idle.responder.z);
  assert.ok(s.responder.surge > 0);
  assert.ok(s.crowd.metrics.pressure > idle.crowd.metrics.pressure);
  assert.equal(s.crowd.metrics.pushedId,-1);
  run(s,45);
  assert.equal(s.responder.surge,0);
  assert.ok(s.responder.regroup > 0);
  s.frame.event = 'calm';
  s.frame.focus.z -= 1;
  s.frame.player.z = 0;
  run(s,220);
  const a = s.responder;
  assert.ok(Math.hypot(a.x-a.goal.x,a.z-a.goal.z) < .55);
  assert.equal(s.crowd.metrics.pressure,0);
});

test('only one actor answers a player call, and contact poses or a crowd break interrupt the response', () => {
  const s = isolatedCall();
  const other = s.crowd.agents.find(a=>a.unit==='operacionalja');
  Object.assign(other,{x:1.1,z:-32,offset:1.1,depth:0});
  run(s,4);
  assert.ok(s.responder.surge > 0);
  assert.equal(other.surge,0);
  for (const interrupt of [a=>{a.duel={reach:.7};},a=>{a.starBreak=1;},a=>{a.state='stumble';}]) {
    const copy = structuredClone(s);
    interrupt(copy.responder);
    run(copy,1);
    assert.equal(copy.responder.surge,0);
    assert.ok(copy.responder.regroup>0);
  }
});
