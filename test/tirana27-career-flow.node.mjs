import test from 'node:test';
import assert from 'node:assert/strict';
import {DistrictFlow, closestGate, nextGathering} from '../webapp/src/games/tiranastreets-november/street-career/city/districtFlow.mjs';
import {CareerMarch} from '../webapp/src/games/tiranastreets-november/street-career/city/careerMarch.mjs';
import {openCityEvents,meters} from '../webapp/src/games/tiranastreets-november/street-career/city/events.mjs';
import {routePreview,toWorld} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {stepLine} from '../webapp/src/games/tiranastreets-november/revolucion/supportLine.mjs';
const events=openCityEvents(5400000);
const from=i=>new CareerMarch(events.find(e=>e.district===i),60);
test('routes through an open gathering progressively closer to the Pyramid and picks a civic gate on every street',()=>{
  for (const e of events) {
    const i=e.district, next=nextGathering(i,events);
    const distance=k=>routePreview(k,{x:0,z:0},1,false).guide.distance;
    if (i!==1) assert.ok(distance(next)<distance(i));
    else assert.equal(next,1);
    const gate=closestGate(i,{x:0,z:-24});
    assert.ok(gate.name && gate.points.length>=2);
    assert.ok(gate.points.every(p=>Number.isFinite(p.x+p.z)));
  }
  assert.equal(nextGathering(5,events),2);
  assert.equal(nextGathering(2,events),1);
  assert.equal(nextGathering(5,events.filter(e=>e.district!==2)),1);
  assert.equal(closestGate(4,{x:0,z:-44}).name,'Kuvendi');
  assert.equal(closestGate(5,{x:0,z:-22}).name,'Bashkia');
});

test('six distinct casualties recall a single detail, leave helpers in place and release a marching group',()=>{
  const m=from(2), s=m.state, u=s.session, c=u.crowd;
  m.join(m.target(),0,0);
  const party=new DistrictFlow();
  party.events=events;
  const frame={blockers:s,focus:u.director.focus,trucks:s.trucks,hazards:s.hazards};
  const officers=c.agents.filter(a=>a.side<0);
  for (const a of officers.slice(0,5)) a.duel.health=34;
  stepLine(c,frame,1/60);
  party.depart(m);
  assert.equal(party.walkers.length,0);
  officers[5].duel.health=31;
  stepLine(c,frame,1/60);
  party.depart(m);
  const size=party.walkers.length;
  assert.ok(party.walkers.some(w=>w.police));
  assert.ok(party.walkers.some(w=>!w.police && w.dest===1));
  assert.ok(c.agents.filter(a=>a.inTransit).every(a=>a.hidden&&!a.helper&&!a.evac));
  assert.equal(c.agents.filter(a=>a.inTransit).length,size);
  party.depart(m);
  assert.equal(party.walkers.length,size);
  for(let j=0;j<40;j++) stepLine(c,frame,.75);
  assert.ok(c.line.time>0);
  const player=toWorld(2,{x:14,z:-7});
  let probes=0;
  const sim={player,world:{clearance(q){probes++;return q.x<900;}}};
  for(let j=0;j<180;j++) {
    party.step(sim,1/15,m,[]);
    for(const a of party.walkers) for(const b of party.walkers)
      if(a!==b) assert.ok(meters(a,b)>.71,'no pair occupies one slot');
  }
  assert.ok(probes>0);
  assert.ok(party.walkers.some(w=>meters(w,toWorld(2,c.agents[w.pose.id]))>4));
});

test('a group arriving at the next gathering joins it once and cannot walk through solid geometry',()=>{
  const party=new DistrictFlow(),m=from(2),dest=from(1);
  party.events=events;
  const c=m.state.session.crowd;
  c.line.recallPatrols=true;
  for (const a of c.agents) a.hidden=true;
  const actor=c.agents.find(a=>a.side>0&&!a.helper);
  actor.hidden=false;actor.x=0;actor.z=-10;
  party.depart(m);
  const w=party.walkers[0];
  assert.ok(w);
  const p={x:w.x,z:w.z};
  const sim={player:{x:-300,z:-300},world:{clearance:()=>false}};
  for(let i=0;i<20;i++) party.step(sim,1/15,undefined,[]);
  assert.equal(meters(p,w),0);
  sim.world.clearance=()=>true;
  const ally=dest.state.session.crowd.agents.find(a=>a.side>0);
  ally.morale=40;
  for(let i=0;i<2200&&!w.arrived;i++) party.step(sim,1/15,undefined,[dest]);
  assert.ok(w.arrived,JSON.stringify([w.x,w.z,w.slot,w.stuck,w.points]));
  assert.equal(ally.morale,41.5);
  for(let i=0;i<60;i++) party.step(sim,1/15,undefined,[dest]);
  assert.equal(ally.morale,41.5);
});

test('Pyramid departure uses only reached exits, splits live identities onto active streets and respects both profiles',()=>{
  for (const [count,limit] of [[30,6],[60,12]]) {
    const m=new CareerMarch(events.find(e=>e.district===1),count,true);
    const flow=m.createFlow(), u=m.state.session, c=u.crowd;
    flow.events=events;
    c.line.advance=-1;
    c.line.regroup=1;
    flow.depart(m);
    assert.equal(flow.walkers.length,0);
    u.pyramidOpening.phase='disperse';
    flow.depart(m);
    assert.equal(flow.walkers.length,0);
    const candidates=c.agents.filter(a=>a.side>0 && !a.helper && !a.pole && !a.hidden);
    candidates.forEach((a,i)=>{
      a.x=((i+9)%12-5.5)*1.05;
      a.z=2;
    });
    candidates[0].duel.fall=1;
    candidates[1].duel.stun=.2;
    candidates[2].z=1.6;
    flow.depart(m);
    assert.equal(flow.walkers.length,limit);
    assert.equal(new Set(flow.walkers.map(w=>w.dest)).size,6);
    assert.equal(new Set(flow.walkers.map(w=>w.pose.id)).size,limit);
    assert.ok(candidates.slice(0,3).every(a=>!a.inTransit));
    for (const w of flow.walkers) {
      const actor=c.agents[w.pose.id];
      assert.ok(!w.police && w.dest!==1 && actor.hidden && actor.inTransit && !actor.visible);
      const path=routePreview(1,actor,w.dest,false).points.slice(1);
      // The approach to Toptani uses the pavement around the barricade.
      if (w.dest===4) assert.deepEqual(w.points.slice(0,-4),path.slice(0,-2));
      else assert.deepEqual(w.points.slice(0,-1),path);
      assert.equal(w.pose.pyramidHood,actor.pyramidHood);
    }
    flow.depart(m);
    u.pyramidOpening.phase='districts';
    flow.depart(m);
    assert.equal(flow.walkers.length,limit);
    if (count===60) {
      const walkers=flow.walkers.slice(), toptani=from(4);
      const sim={player:toWorld(1,{x:0,z:-8})};
      for (let i=0;i<7600 && flow.walkers.length;i++) flow.step(sim,1/15,undefined,[toptani]);
      assert.deepEqual(walkers.filter(w=>!w.arrived).map(w=>w.dest),[]);
    }
  }
});

test('Pyramid runners wait at the exit when there is no other live district',()=>{
  const m=new CareerMarch(events.find(e=>e.district===1),60,true);
  const flow=m.createFlow(), u=m.state.session;
  u.pyramidOpening.phase='disperse';
  for (const a of u.crowd.agents) if (a.side>0) a.z=2;
  flow.events=events.map(e=>({...e,phase:e.district===1?'riot':'recovery'}));
  flow.depart(m);
  assert.equal(flow.walkers.length,0);
  flow.events.find(e=>e.district===2).phase='riot';
  flow.depart(m);
  flow.depart(m);
  assert.deepEqual(flow.walkers.map(w=>w.dest),[2,2]);
});
