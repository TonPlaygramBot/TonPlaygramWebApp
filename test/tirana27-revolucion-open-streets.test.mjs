import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { WORLD } from '../webapp/src/games/tiranastreets-november/shared/centralWorld.mjs';
import { bounds, inside, distance, spatialIndex } from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import {
  directionsTo, districts, leavesLane, openParking, openStreetAt, toLocal, toWorld, walkCity
} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';

const gap = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);

test('open streets continue beyond the Piramida lane and allow real side exits', () => {
  const start = {x:0,z:-72}, goal = {x:0,z:-380};
  const result = walkCity(1,start,goal,true);
  assert.ok(gap(result,goal)<1e-6);
  assert.equal(openStreetAt(1,result),'Bulevardi Dëshmorët e Kombit');
  assert.ok(leavesLane(1,{x:8.8,z:-35},true));
  assert.equal(leavesLane(1,{x:8.8,z:-35}),false);
  assert.ok(gap(walkCity(1,start,goal),{x:0,z:-84})<1e-6);
  assert.equal(leavesLane(6,{x:8.8,z:-15},true),false);
});

test('central streets are connected beyond the district paths and carry bridge heights', () => {
  const names = new Set();
  for (const r of WORLD.roads) {
    const [x,z] = r.a;
    const pos = toLocal(3,{x:(x+r.b[0])*.5,z:(z+r.b[1])*.5});
    const step = walkCity(3,pos,pos,true);
    if (gap(pos,step)<.001 && r.name) names.add(r.name);
  }
  for (const name of ['Rruga e Kavajës','Rruga Myslym Shyri','Rruga Sami Frashëri','Rruga e Dibrës']) {
    assert.ok(names.has(name),name);
  }
  assert.ok(names.size>=100);
  const bridge = WORLD.roads.find(r=>r.bridge && r.name==='Rruga Sami Frashëri');
  const pos = toLocal(5,{x:(bridge.a[0]+bridge.b[0])/2,z:(bridge.a[1]+bridge.b[1])/2});
  const moved = walkCity(5,pos,pos,true);
  assert.ok(gap(moved,pos)<1e-6);
  assert.ok(Math.abs(toWorld(5,moved).y-.18)<1e-6);
});

test('parking bays follow mapped streets away from buildings, bridges and the seven crowds', () => {
  const spots = openParking();
  assert.equal(openParking(),spots);
  assert.ok(spots.length>=120);
  const near = spatialIndex(WORLD.buildings,b=>bounds(b.p));
  for (const [i,p] of spots.entries()) {
    const {x,z,y,yaw} = p;
    assert.ok(Number.isFinite(yaw) && y===.11);
    assert.ok(WORLD.roads.some(r=>!r.walk && !r.bridge && distance([x,z],r.a,r.b)<=r.w*.5 &&
      Math.cos(yaw-Math.atan2(r.a[0]-r.b[0],r.a[1]-r.b[1]))>.9999));
    for (const b of near(x,z,2)) {
      assert.ok(!inside(x,z,b.p));
      for (const [j,v] of b.p.entries()) {
        assert.ok(distance([x,z],v,b.p[(j+1)%b.p.length])>=1.5,b.id);
      }
    }
    for (const id of districts.keys()) {
      const q = toLocal(id,p);
      assert.ok(distance([q.x,q.z],[0,6],[0,-75])>=13);
    }
    for (let j=0;j<i;j++) assert.ok(gap(p,spots[j])>=82);
  }
});

test('a walker can follow the compass back from every parked kart without teleporting', () => {
  for (const [i,spot] of openParking().entries()) {
    const from = (i+1)%districts.length, destination = i%districts.length;
    let p = toLocal(from,spot);
    let hint = directionsTo(from,p,destination,true);
    assert.ok(Number.isFinite(hint.distance));
    assert.ok(hint.distance+1e-6>=gap(spot,districts[destination]));
    const limit = Math.ceil(hint.distance*1.5);
    for(let step=0;step<limit && hint.distance>.01;step++) {
      const stride = Math.min(hint.distance,1);
      const moved = walkCity(from,p,{
        x:p.x+stride*Math.sin(hint.yaw),z:p.z-stride*Math.cos(hint.yaw)
      },true);
      assert.ok(gap(p,moved)<=stride+1e-6);
      p = moved;
      hint = directionsTo(from,p,destination,true);
    }
    assert.ok(gap(toWorld(from,p),districts[destination])<.01,'parking bay '+i);
  }
});

test('a kerb beside a parallel footpath cannot pull a kart further than a fixed movement step', () => {
  // The corner of two adjacent paths used to snap .57 m on a .30 m request.
  const start = {x:741.121994253872,z:56.64990079862913};
  const dx = -.09334104283916467, dz = -.28510953986441284;
  assert.ok(gap(start,walkCity(1,start,start,true))<1e-6);
  const moved = walkCity(1,start,{x:start.x+dx,z:start.z+dz},true);
  assert.ok(gap(moved,start)<=Math.hypot(dx,dz)+1e-6);
});

test('all seven gatherings allow an uninterrupted walk out and back through a side street', () => {
  // Each entry starts inside the lane. The stick alone crosses the kerb,
  // then the compass directs Turi back without marking a destination.
  const crossings = [
    [1,-30,18], [1,-30,13], [-1,-32,14], [1,-38,11],
    [-1,-2.5,18], [1,-33,15], [1,-41.6,18]
  ];
  assert.equal(crossings.length, districts.length);
  for (const [district, [side, z, reach]] of crossings.entries()) {
    const state = begin(0, false, { ...preset('free'), count: 30, district });
    const label = districts[district].short;
    Object.assign(state.player, {x: side * 7.1, z, vx: side * 4.2, vz: 0});
    for (let i = 0; i < 180; i++) {
      const before = toWorld(district, state.player);
      step(state, { x: side, y: 0 }, tick);
      assert.ok(gap(before, toWorld(district, state.player)) <= 4.2 * tick + 1e-6, label);
    }
    assert.ok(state.tour.walking && state.player.x * side > reach, label);
    assert.equal(state.tour.destination, -1);
    const budget = (directionsTo(district, state.player, district, true).distance / 3 + 1) / tick;
    for (let i = 0; i < budget && state.tour.walking; i++) {
      const hint = directionsTo(district, state.player, district, true);
      const yaw = hint.yaw - state.session.camera.yaw;
      step(state, { x: Math.sin(yaw), y: Math.cos(yaw) }, tick);
    }
    assert.equal(state.tour.district, district, label);
    assert.equal(state.tour.walking, false, label);
    assert.equal(state.tour.joinSerial, 1, label);
  }
});

test('paved plaza extensions end before facades and an offset turn stays clear of the mapped wall', () => {
  const nearby = spatialIndex(WORLD.buildings, b => bounds(b.p));
  for (const [district, z] of [[3, -6], [5, -33], [6, -41.6]]) {
    let p = { x: 8.7, z };
    for (let i = 0; i < 260; i++) {
      p = walkCity(district, p, { x: p.x + .07, z: p.z }, true);
      const {x, z: wz} = toWorld(district, p);
      for (const b of nearby(x, wz, 2)) {
        assert.ok(!inside(x, wz, b.p), b.id);
        for (const [j, v] of b.p.entries()) {
          assert.ok(distance([x, wz], v, b.p[(j+1) % b.p.length]) >= .85 - 1e-6, b.id);
        }
      }
    }
    if (district === 6) assert.ok(p.x > 24);
    else assert.ok(p.x > 10 && p.x < 17);
  }
  assert.equal(leavesLane(6, { x: -8.8, z: -40 }, true), false, 'thin strip at a wall');
  assert.equal(leavesLane(5, { x: 8.8, z: -33 }), false, 'classic path stays unchanged');
});

test('the compass can cross overlapping pavements between distant road junctions', () => {
  const from = {x: 14, z: -30};
  const hint = directionsTo(1, from, 1, true);
  assert.ok(hint.distance < 38, 'return through the nearby Piramida kerb');
  assert.ok(hint.x <= 9 + 1e-6 && Math.abs(hint.z - from.z) < 1e-6);
  assert.ok(gap(walkCity(1, from, hint, true), hint) < 1e-6);
});
