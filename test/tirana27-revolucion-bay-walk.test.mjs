import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { stepCrowd } from '../webapp/src/games/tiranastreets-november/revolucion/crowdSim.mjs';
import { fixedClock, tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { toptaniIndex } from '../webapp/src/games/tiranastreets-november/revolucion/toptani.mjs';

function start(count = 30, district = 0, mode = 'free') {
  const s = begin(0,false,{...preset(mode),count,district});
  s.nextEffect = Infinity;
  return s;
}

function idleStreet(s,steps=1) {
  const frame = {
    blockers:s, player:s.player, stage:s.stage, trucks:s.trucks, hazards:[],
    focus:s.session.director.focus, event:'gather', tension:45, time:0
  };
  for(let i=0;i<steps;i++) {
    frame.time = s.elapsed += tick;
    stepCrowd(s.session.crowd,frame,tick);
  }
}

test('Free Protest reuses a small part of the live cast at parked vehicles in all seven districts',()=>{
  for (let district=0;district<7;district++) for (const count of [30,60,100]) {
    const s=start(count,district);
    idleStreet(s);
    const actors = s.session.crowd.agents;
    const visitors = actors.filter(a=>a.bayIndex>=0);
    assert.equal(actors.length,count);
    assert.ok(actors.some(a=>a.unit==='fnsh' && a.bayIndex<0));
    if(district===toptaniIndex) {
      // Only the two permanent attendants work the separate fixed posts.
      assert.equal(visitors.length,0);
      const crew=actors.filter(a=>a.attendingBay);
      assert.deepEqual(crew.map(a=>a.fleetSlot).sort(),[0,1]);
      for (const a of crew) {
        assert.equal(a.unit,'fnsh');
        assert.equal(s.duel.actors[a.id],a);
        const t=s.trucks[a.fleetSlot];
        assert.ok(t.fixedPost && t.state==='parked' && a.x*t.x>0);
      }
      continue;
    }
    assert.ok(visitors.length>0 && visitors.length<=2);
    assert.equal(new Set(visitors.map(a=>a.bayIndex)).size,visitors.length);
    for (const a of visitors) {
      assert.equal(a.unit,'fnsh');
      assert.equal(s.duel.actors[a.id],a);
      const t = s.trucks[a.bayIndex];
      assert.equal(t.state,'parked');
      assert.ok(a.x*t.x>0);
    }
  }
  const s=start(30,0,'sandbox');
  idleStreet(s);
  assert.ok(s.duel.actors.every(a=>a.bayIndex<0));
});

test('the real campaign walks, pauses, looks around and keeps vehicle clearance on the fixed clock',()=>{
  function replay(hz) {
    const s = start();
    const a = s.duel.actors.find(a=>a.baySide===1);
    const clock = fixedClock(), states = new Set(), trace = [];
    for (let i=0;i<hz*5;i++) clock(1/hz,dt=>{
      const {x,z} = a;
      step(s,{x:0,y:0},dt);
      assert.ok(Math.hypot(x-a.x,z-a.z)<.15);
      assert.ok(Math.abs(a.z-s.trucks[1].z)>3.85 || a.x<=6.05);
      if (s.session.crowd.tick%15===0) trace.push([a.x,a.z,a.yaw,a.state,a.bayIndex]);
      states.add(a.state);
    });
    assert.ok(states.has('walk') && states.has('idle'));
    assert.ok(Math.hypot(a.x-s.trucks[1].x,a.z-s.trucks[1].z)<3.6);
    assert.ok(Math.abs(a.x-a.goal.x)>2);
    const before = structuredClone(a);
    clock(0,assert.fail);
    assert.deepEqual(a,before);
    return trace;
  }
  const baseline = replay(60);
  assert.deepEqual(replay(30),baseline);
  assert.deepEqual(replay(120),baseline);
});

test('a departure releases the visitor to the ordinary moving goal and a later stop can use a reserve bay',()=>{
  const s=start(), a=s.duel.actors.find(a=>a.baySide===1);
  idleStreet(s,300);
  assert.equal(a.bayIndex,1);
  const before = a.x;
  s.trucks[1].state='leaving';
  idleStreet(s);
  assert.equal(a.bayIndex,-1);
  assert.ok(Math.abs(a.x-before)<.1);
  idleStreet(s,180);
  assert.ok(a.x<before-2);
  s.session.director.focus.z=-45;
  Object.assign(a,{x:5,z:-44});
  idleStreet(s);
  assert.equal(a.bayIndex,3);
  assert.equal(s.trucks[3].reserveUnit,true);
});

test('paths, player encounters, cues and recovery take precedence over a vehicle visit',()=>{
  const s = start();
  idleStreet(s);
  for (const [reason,interrupt] of Object.entries({
    hidden:s=>{s.trucks[1].visible=false;},
    service:s=>{s.trucks[1].state='refill';},
    divider:s=>s.duel.walls.push({minX:3,maxX:3,minY:0,maxY:2,minZ:-30,maxZ:0,material:'wall'}),
    signal:(s,a)=>Object.assign(s.duel.light,{phase:'signal',emitterId:a.id}),
    nearby:(s,a)=>Object.assign(s.player,{x:a.x,z:a.z+1.3}),
    contact:(s,a)=>{s.contact.ownerId=a.id;},
    partner:(_,a)=>{a.paired=true;},
    retreat:(_,a)=>{a.duel.withdraw=2;},
    return:(_,a)=>{a.duel.rejoin=1;},
    tired:(_,a)=>{a.stamina=15;},
    stumble:(_,a)=>{a.state='stumble';}
  })) {
    const t = structuredClone(s), a=t.duel.actors.find(a=>a.baySide===1);
    assert.equal(a.bayIndex,1);
    interrupt(t,a);
    idleStreet(t);
    assert.equal(a.bayIndex,-1,reason);
  }
});
