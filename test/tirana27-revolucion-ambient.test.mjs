import test from 'node:test';
import assert from 'node:assert/strict';
import { ambientRoutes, nearMarch, streetPosition } from '../webapp/src/games/tiranastreets-november/revolucion/ambientRoutes.mjs';
import { createAmbientLife, limits, updateLife } from '../webapp/src/games/tiranastreets-november/revolucion/ambientLife.mjs';
import { toLocal } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';

const bridge = { x:71,z:411 };
const tour = {walking:true,district:0,traffic:{car:null}};
function run(life, viewer, hz, seconds) {
  const start = life.clock + life.remainder;
  for (let i=1; i<=hz*seconds; i++) updateLife(life,tour,viewer,1/hz,start+i/hz);
}

test('civilian routes leave all seven gatherings clear, including the articulated bus footprint', () => {
  const { lanes,walks } = ambientRoutes();
  assert.ok(lanes.length >= 16);
  assert.ok(walks.length > 250);
  for (const lane of lanes) {
    for (let at=0; at<=lane.length; at+=.5) {
      const p=streetPosition(lane,at);
      assert.equal(nearMarch(p,lane.bus ? 21.5 : 15),false,lane.name);
      assert.ok(Number.isFinite(p.heading) && p.y>0 && p.leg.width>=5.5);
    }
  }
  for (const w of walks) {
    for (let i=0; i<=w.length; i++) {
      assert.equal(nearMarch({ x:w.x+i*w.dx,z:w.z+i*w.dz }),false);
    }
  }
});

test('the same seed at 30 and 60 Hz advances the same buses, cars and pavement walkers, pausing without a jump', () => {
  const slow=createAmbientLife(2027),fast=createAmbientLife(2027);
  run(slow,bridge,30,3);
  run(fast,bridge,60,3);
  const snapshot = life => life.vehicles.map(v=>[v.id,v.at,v.speed,v.visible]);
  assert.deepEqual(snapshot(slow),snapshot(fast));
  assert.equal(slow.bus.route.name,'Bulevardi Bajram Curri');
  assert.ok(slow.bus.speed>0 && slow.cars.some(c=>c.speed>0));
  assert.equal(slow.visibleWalkers.length,limits.walkers);
  assert.ok(slow.visibleWalkers.some(w=>w.speed>0));
  for (const w of slow.visibleWalkers) {
    const other=fast.visibleWalkers.find(p=>p.i===w.i);
    assert.ok(other && Math.hypot(w.x-other.x,w.z-other.z)<1e-6);
  }
  const paused=snapshot(slow);
  updateLife(slow,tour,bridge,0,3);
  assert.deepEqual(snapshot(slow),paused);
  assert.notDeepEqual(snapshot(createAmbientLife(2028)),snapshot(createAmbientLife(2027)));
  updateLife(slow,tour,{x:1100,z:1400},0,3);
  assert.equal(slow.bus,null);
  assert.equal(slow.visibleWalkers.length,0);
});

test('Career drivers yield to Turi and to a local-frame event car, then continue', () => {
  for (const event of [false,true]) {
    const life=createAmbientLife(2027), car=life.cars[0];
    life.vehicles=[car];
    const target=streetPosition(car.route,car.at+12);
    const pavement={x:target.x+20,z:target.z-12};
    const local=toLocal(0,target);
    const encounter=event ? {walking:true,district:0,traffic:{car:{ ...local, yaw:0, length:5 }}} : tour;
    for (let i=1;i<=120;i++) updateLife(life,encounter,event ? pavement : target,.05,i*.05);
    const d=Math.hypot(car.x-target.x,car.z-target.z);
    assert.ok(car.speed<.3 && d>3 && d<12);
    run(life,pavement,20,3);
    assert.ok(car.speed>3);
  }
});

test('a bus brakes at a mapped curb, dwells with its doors open and resumes service', () => {
  const life=createAmbientLife(2027);
  const bus=life.buses.find(v=>v.route.name==='Rruga Myslym Shyri');
  life.vehicles=[bus];
  const viewer={x:-219,z:201};
  let opened=0,resumed=false;
  for (let n=1; n<=1500; n++) {
    updateLife(life,tour,viewer,.05,n*.05);
    if (bus.doorsUntil) {
      assert.equal(bus.speed,0);
      opened++;
    } else if (opened && bus.speed>.5) {
      resumed=true;
      break;
    }
  }
  assert.ok(opened>=99 && opened<=101);
  assert.ok(resumed);
});

test('street traffic reaches additional named approaches with a four-source Career cache',()=>{
  const life=createAmbientLife(2027);
  const routes=ambientRoutes().lanes;
  assert.ok(routes.length>=27);
  assert.ok(routes.some(l=>l.name==='Rruga Vorpsi'));
  assert.ok(routes.some(l=>l.name==='Rruga Fortuzi'));
  assert.ok(!routes.some(l=>l.name==='Rruga Murat Toptani'));
  const models=[...new Set(life.cars.map(car=>car.collectionVehicle))].sort();
  assert.deepEqual(models,['benz','fiat','ford','golf-gti']);
  assert.equal(new Set(life.walkers.map(w=>w.i)).size,life.walkers.length);
  assert.ok(life.walkers.filter(w=>w.side===1).length>=50);
  for (const w of life.walkers) {
    if (!w.side) continue;
    assert.ok(w.path.paired);
    assert.ok(!w.path.stop);
    for (let d=0;d<=w.path.length;d++) {
      const p=w.path;
      assert.equal(nearMarch({x:p.x+p.dx*d-p.dz*w.side*.54,z:p.z+p.dz*d+p.dx*w.side*.54}),false);
    }
  }
});

test('companions stroll side by side, face each other over a short pause, then resume together',()=>{
  const slow=createAmbientLife(2027), fast=createAmbientLife(2027);
  const viewer={x:-213.385,z:-170.705};
  for (const [life,hz] of [[slow,30],[fast,60]]) {
    run(life,viewer,hz,.1); // Before their shared turn back along the pavement.
    const both=life.visibleWalkers.filter(w=>w.talking);
    assert.equal(both.length,2);
    const [a,b]=both;
    assert.equal(a.path,b.path);
    assert.equal(a.speed+b.speed,0);
    assert.ok(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-1.08)<1e-6);
    assert.ok(Math.cos(a.heading-b.heading)<-.99);
    const snapshot={x:a.x,z:a.z,heading:a.heading,glance:a.glance};
    updateLife(life,tour,viewer,0,999);
    assert.deepEqual({x:a.x,z:a.z,heading:a.heading,glance:a.glance},snapshot);
    run(life,viewer,hz,2);
    assert.ok(!a.talking && !b.talking && a.speed>0 && a.speed===b.speed);
    assert.ok(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-1.08)<1e-6);
    assert.equal(a.heading,b.heading);
    assert.ok(life.visibleWalkers.length<=limits.walkers);
  }
  const position=life=>life.visibleWalkers.filter(w=>w.side).map(w=>[w.i,w.x.toFixed(5),w.z.toFixed(5)]);
  assert.deepEqual(position(slow),position(fast));
});

test('commuters wait by mapped stops and walk onward without moving the shelter or entering a march',()=>{
  const life=createAmbientLife(2027),stations=life.walkers.filter(w=>w.path.stop);
  assert.equal(new Set(stations.map(w=>w.path.stop.id)).size,stations.length);
  assert.ok(stations.length>=7);
  const viewer={x:35.326,z:233.416};
  updateLife(life,tour,viewer,0,0);
  const customer=life.visibleWalkers.find(w=>w.waiting);
  assert.equal(customer.path.stop.id,'node/11189565329');
  const {x,z}=customer;
  assert.equal(customer.speed,0);
  run(life,viewer,30,15);
  assert.ok(!customer.waiting && customer.speed>0);
  assert.ok(Math.hypot(customer.x-x,customer.z-z)>1);
  assert.equal(nearMarch(customer),false);
});
