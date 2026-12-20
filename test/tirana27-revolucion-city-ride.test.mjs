import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin, joinTour, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { fixedClock, tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { createRide, rideHUD } from '../webapp/src/games/tiranastreets-november/revolucion/cityRide.mjs';
import { districts, openParking, toLocal, toWorld } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { markStreet } from '../webapp/src/games/tiranastreets-november/revolucion/streetStatus.mjs';
import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';

// Retain the physics contract for the old driver module in isolation.
// The game itself only ever constructs an empty foot-travel context.
function play(district=0) {
  const run = begin(0,false,{...preset('free'),district});
  run.tour.ride = createRide(district);
  return run;
}
const idle={x:0,y:0};
const toggle={...idle,drive:true};
const gas={...idle,gas:true};
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function run(s,command,ticks=1) {
  for (let i=0; i<ticks; i++) step(s,command,tick);
}

test('all gatherings keep the police pair but no playable karts or boarding shortcut',()=>{
  for(const i of districts.keys()) {
    const s=begin(0,false,{...preset('free'),district:i}), t=s.tour;
    run(s,idle);
    assert.equal(s.session.field.supportKarts.length,2);
    assert.deepEqual(t.ride.parked,[]);
    assert.deepEqual(t.ride.near,[]);
    assert.equal(rideHUD(s).available,false);
    run(s,toggle);
    assert.equal(t.ride.active,-1);
    assert.equal(t.walking,false);
    assert.equal(joinTour(s),false);
    assert.equal(t.joinSerial,0);
    assert.equal(t.district,i);
  }
  for(const s of [begin(0),begin(0,true),begin(0,false,preset('sandbox'))]) {
    assert.equal(rideHUD(s),null);
    run(s,toggle);
    assert.ok(!s.tour?.ride);
  }
});

test('Dajti to Piramida in one drive keeps world coordinates, kit and per-district progress',()=>{
  const s=play(2), t=s.tour, r=t.ride;
  const original={...r.parked[4]};
  s.duel.player.selected='chalk';
  s.duel.player.ammo.chalk=7;
  s.duel.score=3;
  run(s,toggle);
  run(s,gas,780);
  assert.equal(r.active,4);
  assert.equal(t.district,2);
  assert.equal(rideHUD(s).district,'Piramida');
  assert.ok(r.escaped>0);
  assert.ok(r.distance>225 && r.distance<240);
  assert.equal(t.tags[2],3);
  assert.equal(t.traffic.car,null);
  assert.ok(r.trail.length<=160 && r.near.length<=5);
  assert.ok(gap(toWorld(2,s.player),r.parked[4])<1e-6);
  run(s,toggle);
  assert.equal(r.braking,true);
  run(s,idle,68);
  assert.equal(t.district,1);
  assert.equal(t.walking,false);
  assert.equal(t.joinSerial,1);
  assert.equal(r.active,-1);
  assert.equal(s.duel.score,0);
  assert.equal(s.duel.player.selected,'chalk');
  assert.equal(s.duel.player.ammo.chalk,7);
  assert.ok(gap(toWorld(1,s.player),r.parked[4])<2);
  assert.ok(gap(original,r.parked[4])>225);
  assert.deepEqual(play(2).tour.ride.parked[4],original);
  assert.equal(r.chasers.length+r.trail.length,0);
});

test('both units take turns in the kart and patrol fleet, steering follows input and rear bearings flip',()=>{
  for(let lap=0;lap<3;lap++) {
    const s=play(5), r=s.tour.ride;
    r.runs=lap;
    run(s,toggle);
    run(s,gas,216);
    assert.equal(r.chasers.length,2);
    const [first,second]=r.chasers;
    assert.equal(first.kind,'kart');
    assert.equal(first.unit,lap%2?'Operacionalja':'Shqiponja');
    assert.notEqual(first.unit,second.unit);
    assert.equal(second.kind,['sedan','van','hatch'][lap]);
    assert.ok(first.distance>second.distance);
    const before=rideHUD(s).units[0].angle;
    run(s,{...idle,rear:true});
    assert.ok(Math.cos(rideHUD(s).units[0].angle-before)<-.99);
    const x=s.player.x;
    run(s,{...gas,x:1},18);
    assert.ok(s.player.x>x);
    assert.ok(s.session.camera.yaw>0);
    assert.equal(r.rear,false);
    assert.ok(r.chasers.every(car=>[car.x,car.y,car.z,car.yaw].every(Number.isFinite)));
  }
});

test('a slow patrol stop is finite and a paused clock cannot advance the chase',()=>{
  const s=play(),r=s.tour.ride;
  run(s,toggle);
  run(s,gas,180);
  assert.ok(r.chasers.length);
  const held=structuredClone(r);
  step(s,gas,0);
  assert.deepEqual(r,held);
  run(s,{...idle,brake:true},260);
  assert.ok(r.contact>0 && r.contact<=1);
  run(s,idle,180);
  assert.equal(r.active,-1);
  assert.equal(r.chasers.length,0);
  assert.equal(s.outcome,'');
});

test('no remote pickup, action interruption, held contact bypass or spectator boarding',()=>{
  for(const cause of ['distance','action','contact','camera']) {
    const s=play();
    if(cause==='distance') s.player.z=-10;
    if(cause==='action') s.duel.player.action={kind:'chalk',phase:'wind',age:0,wind:.5};
    if(cause==='contact') s.contact.risk=.4;
    if(cause==='camera') s.session.camera.kind='spectator';
    assert.equal(rideHUD(s)?.available??false,false);
    if (cause==='action') continue;
    run(s,toggle);
    assert.equal(s.tour.ride.active,-1);
  }
});

test('a curbside kart off the original paths stays put across attempts and reaches the street guide',()=>{
  const s=play(),r=s.tour.ride;
  const spot=r.parked.at(-1);
  walkOut(s);
  Object.assign(s.player,toLocal(0,spot));
  run(s,toggle);
  assert.equal(r.active,spot.id);
  const guide=rideHUD(s).guide;
  assert.ok(guide.name.length && Number.isFinite(guide.angle) && Number.isFinite(guide.meters));
  run(s,gas,12);
  assert.ok(r.distance>.01);
  assert.deepEqual(play().tour.ride.parked[spot.id],spot);
});

test('the same chase at 30, 60 and 120 Hz yields identical vehicle positions and clocks',()=>{
  function simulate(hz) {
    const clock=fixedClock(),s=play(5);
    run(s,toggle);
    for(let frame=0;frame<5*hz;frame++) clock(1/hz,dt=>step(s,gas,dt));
    const {active,speed,distance,chasers,near}=s.tour.ride;
    return {active,speed,distance,chasers,near,player:s.player};
  }
  const at60=simulate(60);
  assert.equal(at60.chasers.length,2);
  assert.deepEqual(simulate(30),at60);
  assert.deepEqual(simulate(120),at60);
});

test('personal chalk and Flaka have separate, bounded condition feedback',()=>{
  for(const [kind,energy] of [['chalk',3],['flare',5]]) {
    const s=play(),t=s.trucks[0];
    assert.ok(markStreet(s,{id:1,kind,author:-1},{vehicle:0}));
    assert.equal(t.energy,energy);
    assert.equal(t.flareContacts.length,kind==='flare'?1:0);
    if(kind==='flare') assert.equal(s.duel.zones[0].life,9);
    assert.equal(s.duel.score,0);
    assert.equal(s.trucks[1].energy,5);
  }
});
