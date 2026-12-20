import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { commandArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { sweep } from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import { walkOut, joinDistrict } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { markStreet, statusLabel } from '../webapp/src/games/tiranastreets-november/revolucion/streetStatus.mjs';
import { moveTrucks, nextTruck, serviceSeconds, supplyWave, truckCapacity, truckStatus } from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';

const play = () => begin(0,false,preset('free'));
function hit(s,kind,vehicle=0,action={}) {
  return markStreet(s,{author:-1,id:++s.duel.serial,kind,...action},{vehicle});
}
function deplete(s,vehicle=0) {
  for (const kind of ['chalk','pad','flare','chalk']) hit(s,kind,vehicle);
}

test('a live display registers twenty-four pulses and spends two vehicle segments once',()=>{
  const s=play(), t=s.trucks[0];
  s.nextEffect=Infinity;
  Object.assign(t,{x:0,z:-6,yaw:0});
  for (const a of s.duel.actors) {
    if (a.faction==='marcher') a.duel.ammo.nova=0;
  }
  commandArcade(s,{type:'select',kind:'nova'});
  commandArcade(s,{type:'down'});
  commandArcade(s,{type:'up'});
  for (let i=0; i<275; i++) step(s,{x:0,y:0},1/60);
  assert.equal(s.events.filter(e=>e==='novaPulse').length,24);
  assert.equal(s.duel.last.vehicle,0);
  assert.equal(s.duel.last.result,'hit');
  assert.equal(t.energy,truckCapacity-2);
  assert.equal(t.flash,0);
  assert.equal(s.duel.score,0);
});

test('interleaved support and player displays each have an independent cap per unit',()=>{
  const s=play(), t=s.trucks[0];
  const author=s.duel.actors.find(a=>a.faction==='marcher').id;
  const wave={volley:{id:4,scored:false}};
  const group={author,group:true,round:4,volley:{id:5,scored:false}};
  for (let i=0; i<12; i++) {
    assert.ok(hit(s,'nova',0,wave));
    assert.ok(hit(s,'nova',0,group));
  }
  assert.equal(t.energy,2);
  hit(s,'nova',1,wave);
  assert.equal(s.trucks[1].energy,3);
  for (let i=0; i<7; i++) hit(s,'flare',0,{author,group:true,round:6});
  assert.equal(t.energy,2);
  assert.equal(t.flareContacts.length,0);
  assert.equal(s.duel.zones.length,1);
  assert.equal(s.duel.zones[0].author,author);
  for (let i=0; i<8; i++) hit(s,'bloom',0,{author,group:true,round:7});
  assert.equal(t.colour,1);
  assert.equal(hit(s,'chalk',0,{author}),false);
  assert.equal(hit(s,'chalk',0,{author:-1,group:true,round:8}),false);
  hit(s,'chalk',0,{author,group:true,round:9});
  hit(s,'chalk',0,{author,group:true,round:10});
  hit(s,'chalk',0,{author,group:true,round:11});
  assert.equal(t.energy,0);
  assert.equal(s.duel.score,0);
});

test('prior ordinary wear remains visible and does not lower the six distinct Flaka requirement',()=>{
  const s=play(), t=s.trucks[0];
  hit(s,'chalk');
  hit(s,'chalk');
  for (let i=0;i<5;i++) hit(s,'flare');
  assert.equal(t.energy,1);
  assert.equal(truckStatus(t),'Flaka 5/6 · 1/5');
  hit(s,'flare');
  assert.equal(t.state,'offline');
  assert.equal(s.duel.score,1);
});

test('only the affected unit cancels water; the parked twin recovers in place without taking a turn',()=>{
  const s=play(), [t,other]=s.trucks;
  const index=s.trucks.findIndex(a=>a.model===t.model && a.reserveUnit);
  const parked=s.trucks[index];
  const pending={type:'water',source:t.model,age:-1};
  const active={type:'water',source:t.model,age:1};
  const unrelated={type:'water',source:other.model,age:-1};
  const mist={type:'mist',source:t.model,age:-1};
  s.hazards.push(pending,active,unrelated,mist);
  supplyWave(t,1,1);
  deplete(s,index);
  assert.equal(s.hazards.length,4);
  deplete(s);
  assert.deepEqual(s.hazards,[unrelated,mist]);
  assert.equal(supplyWave(t,2,1),false);
  assert.equal(nextTruck(s.trucks),other);
  assert.equal(t.water,0);
  assert.equal(statusLabel(s,{vehicle:0}),'Ujë · Rikthim 24s');
  moveTrucks(s.trucks,6);
  assert.equal(t.state,'leaving');
  assert.ok(t.z<t.homeZ);
  assert.equal(parked.state,'offline');
  assert.equal(parked.z,parked.homeZ);
  const before=t.recovery;
  hit(s,'pad');
  assert.equal(t.recovery,before);
  assert.equal(s.duel.score,2);
  moveTrucks(s.trucks,3);
  assert.equal(t.state,'refill');
  assert.equal(hit(s,'ink'),false);
  assert.notEqual(sweep(s,{x:t.x,z:t.z+3},{x:t.x,z:t.z})?.vehicle,0);
  moveTrucks(s.trucks,serviceSeconds-10);
  assert.equal(t.state,'returning');
  assert.equal(nextTruck([t]),undefined);
  moveTrucks(s.trucks,1);
  assert.equal(t.recovery,0);
  assert.equal(t.z,t.homeZ);
  assert.equal(nextTruck([t]),t);
  assert.equal(nextTruck([parked]),undefined);
  assert.equal(parked.energy,truckCapacity);
  assert.equal(supplyWave(t,0,1/60),true);
  deplete(s);
  assert.equal(s.duel.score,2);
});

test('mid-route service resumes at the same location across updates and district transitions',()=>{
  const s=play(), t=s.trucks[0];
  supplyWave(t,3,3);
  moveTrucks([t],1.5);
  const start=t.z;
  deplete(s);
  const reference=structuredClone(t);
  assert.equal(t.z,start);
  for (const duration of [4,1.5,2.5,12,2,2]) {
    moveTrucks([reference],duration);
    for (let i=0; i<duration*60; i++) moveTrucks([t],1/60);
    assert.equal(t.state,reference.state);
    assert.ok(Math.abs(t.z-reference.z)<1e-8);
    assert.ok(Math.abs(t.recovery-reference.recovery)<1e-8);
    assert.equal(t.energy,reference.energy);
    if (duration===1.5) {
      assert.ok(walkOut(s));
      assert.ok(joinDistrict(s,begin));
      const restored=s.trucks.find(a=>a.id===t.id);
      assert.equal(restored.z,t.z);
      assert.equal(restored.recovery,t.recovery);
      assert.equal(restored.scored,true);
      const clock=restored.recovery;
      hit(s,'ink');
      assert.equal(restored.painted,false);
      assert.equal(restored.recovery,clock);
      // The vehicle is shared with its district. Check the future service
      // state separately so the live clock keeps its stepped comparison.
      const future=structuredClone(restored);
      moveTrucks([future],serviceSeconds);
      assert.equal(truckStatus(future),'5/5');
      assert.equal(future.state,'parked');
      assert.equal(future.z,future.homeZ);
      assert.equal(future.recovery,0);
    }
  }
  assert.equal(t.state,'parked');
  assert.equal(truckStatus(t),'5/5');
  assert.equal(play().trucks[0].scored,false);
});

test('a shared display never double-scores across vehicles or other scored contacts',()=>{
  const s=play();
  const volley={id:7,scored:false};
  s.trucks[0].energy=s.trucks[1].energy=1;
  for (let i=0;i<2;i++) hit(s,'nova',i,{volley});
  assert.equal(volley.scored,true);
  assert.equal(s.duel.score,1);
  assert.equal(s.events.filter(e=>e==='objective').length,1);
  const story=begin(0);
  assert.equal(hit(story,'chalk'),false);
  assert.equal(story.trucks[0].energy,truckCapacity);
});
