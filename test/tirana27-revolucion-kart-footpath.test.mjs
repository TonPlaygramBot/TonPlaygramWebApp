import assert from 'node:assert/strict';
import test from 'node:test';
import { KART_LENGTH, KART_WIDTH } from '../webapp/src/games/kartroyale/racingDimensions.mjs';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { districts, toLocal } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';

const play=(district,count=100)=>begin(0,false,{...preset('free'),district,count});
const idle={x:0,y:0}, drive={...idle,drive:true}, gas={...idle,gas:true}, reverse={x:0,y:-1};
const walkers=s=>s.session.crowd.agents.filter(a=>a.side>0);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

// Measure against the actual world-space kart, independent of the
// pedestrian solver's district cache and any private motion targets.
function clearance(district,kart,people) {
  const yaw=kart.yaw-districts[district].yaw,c=Math.cos(yaw),s=Math.sin(yaw);
  const p=toLocal(district,kart);
  let nearest=Infinity;
  for (const a of people) {
    const x=a.x-p.x,z=a.z-p.z;
    nearest=Math.min(nearest,Math.max(Math.abs(c*x-s*z)-KART_WIDTH/2,Math.abs(s*x+c*z)-KART_LENGTH/2));
  }
  return nearest;
}

test('the first pose in every gathering leaves both the starter kart and neighbouring walkers clear',()=>{
  for (const district of districts.keys()) for (const count of [30,60,100]) {
    const s=play(district,count), people=walkers(s);
    assert.ok(clearance(district,s.tour.ride.parked[2*district],people)>.35);
    for (const a of people) {
      assert.equal(a.gait.x,a.x);
      assert.equal(a.gait.z,a.z);
      assert.ok(people.every(b=>b===a || distance(a,b)>.77));
    }
  }
});

test('the moving boulevard crowd opens a path in both directions before the kart reaches it',()=>{
  const s=play(1), people=walkers(s), ride=s.tour.ride;
  step(s,drive,tick);
  const kart=ride.parked[ride.active];
  const prev=people.map(({x,z})=>({x,z}));
  for (const [input,ticks] of [[gas,145],[reverse,350]]) {
    for (let i=0;i<ticks;i++) {
      step(s,input,tick);
      assert.ok(clearance(1,kart,people)>.24);
      for (const [j,a] of people.entries()) {
        assert.ok(distance(a,prev[j])<.38,'a pedestrian jumped to the side');
        prev[j].x=a.x;
        prev[j].z=a.z;
      }
    }
    if (input===gas) assert.ok(s.player.z< -24);
  }
  assert.ok(ride.speed< -5 && s.player.z> -13);
  assert.equal(s.tour.joinSerial,0);
  assert.equal(s.session.crowd.metrics.pressure,0);
});

test('walkers account for the inside of a sharp turn and the straight exit',()=>{
  for (const x of [-1,1]) {
    const s=play(0), people=walkers(s), ride=s.tour.ride;
    step(s,drive,tick);
    const kart=ride.parked[ride.active];
    for (let i=0;i<95;i++) {
      step(s,i>=25 && i<50 ? {...gas,x} : gas,tick);
      assert.ok(clearance(0,kart,people)>0,'the turning kart crossed a walker');
    }
    assert.ok(Math.abs(kart.yaw-districts[0].yaw)>.8);
  }
});

test('a march splits around a diagonally parked kart and keeps moving through rejoin',()=>{
  const s=play(1), ride=s.tour.ride, people=walkers(s);
  step(s,drive,tick);
  const kart=ride.parked[ride.active];
  for (let i=0;i<68;i++) step(s,i>=32 && i<49 ? {...gas,x:-1} : gas,tick);
  step(s,drive,tick);
  for (let i=0;i<32;i++) step(s,idle,tick);
  assert.equal(ride.active,-1);
  assert.equal(s.tour.joinSerial,1);
  assert.equal(s.tour.walking,false);
  assert.ok(people.every(a=>a===s.session.crowd.agents[a.id]));
  assert.ok(Math.abs(kart.yaw-districts[1].yaw)>.5);
  const p=toLocal(1,kart);
  const approaching=people.filter(a=>a.z>p.z+1.4 && Math.abs(a.x-p.x)<1);
  const side=new Map(),passed=new Set();
  for (let i=0;i<300;i++) {
    step(s,idle,tick);
    assert.ok(clearance(1,kart,people)>.35);
    for (const a of approaching) {
      if (Math.abs(a.z-p.z)<.2) side.set(a,Math.sign(a.x-p.x));
      if (side.has(a) && a.z<p.z-1.8) passed.add(side.get(a));
    }
  }
  assert.deepEqual(passed,new Set([-1,1]));
  const paused=structuredClone(people);
  step(s,idle,0);
  assert.deepEqual(people,paused);
  // The next pickup must release this space for the following rows.
  const oldBay={...kart};
  step(s,drive,tick);
  assert.equal(ride.active,kart.id);
  for (let i=0;i<60;i++) step(s,gas,tick);
  assert.ok(clearance(1,oldBay,people)<0);
});
