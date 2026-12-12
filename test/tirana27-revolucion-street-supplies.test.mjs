import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, distance, joinTour, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { districts, gatheringAt, toLocal } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { walkOut } from '../webapp/src/games/tiranastreets-november/revolucion/cityTour.mjs';
import { tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { clearPath } from '../webapp/src/games/tiranastreets-november/revolucion/arcadePhysics.mjs';
import { collectSupplies, createSupplies, supplyLimits, supplySites } from '../webapp/src/games/tiranastreets-november/revolucion/streetSupplies.mjs';

const start = (district = 0) => begin(0,false,{...preset('free'), district});
const idle = {x:0, y:0};
function stand(s, p) {
  Object.assign(s.player, {x:p.x,z:p.z,vx:0,vz:0});
}

test('all district supplies stay on the encounter pavement, clear of gear, stars, parked karts and trucks', () => {
  for (const i of districts.keys()) {
    const s = start(i), row = supplySites[i];
    const other = [...s.gearPickups,s.cheer,s.starMist.glove,...s.starMist.stars,s.session.item.ball,
      s.session.item.pad,...s.tour.ride.parked.map(k => toLocal(i,k))];
    for (const p of row) {
      assert.equal(gatheringAt(i,p), i);
      assert.ok(clearPath(s,p,p));
      assert.ok(other.every(q => distance(p,q) > 2.3));
      other.push(p);
    }
    for (const kind of Object.keys(supplyLimits)) {
      assert.equal(s.duel.player.ammo[kind],supplyLimits[kind]);
      assert.ok(row.filter(p=>p.kind===kind).length>=5);
    }
  }
});

test('fixed simulation collects each type up to capacity, saving partial piles and emitting a single cue', () => {
  for (const kind of Object.keys(supplyLimits)) {
    const s = start(), stock = s.duel.player.ammo, cap = stock[kind];
    const i = supplySites[0].findIndex(p => p.kind===kind);
    const piles = s.tour.supplies[0], amount = piles[i];
    stand(s,supplySites[0][i]);
    step(s,idle,tick);
    assert.equal(piles[i],amount);
    stock[kind]--;
    step(s,idle,tick);
    assert.equal(stock[kind],cap);
    assert.equal(piles[i],amount-1);
    assert.ok(s.gearNotice.includes('+1'));
    step(s,idle,tick);
    assert.equal(s.events.filter(e=>e==='pickup').length,1);
    stock[kind] = 0;
    step(s,idle,tick);
    assert.equal(stock[kind],amount-1);
    assert.equal(piles[i],0);
    step(s,idle,tick);
    assert.equal(s.events.filter(e=>e==='pickup').length,2);
  }
});

test('claims belong to a single free run and district, surviving both departures and rejoins', () => {
  const s = start(), site = supplySites[0][0];
  s.duel.player.ammo.chalk = 0;
  stand(s,site);
  step(s,idle,tick);
  const count = s.duel.player.ammo.chalk;
  assert.ok(count>0);
  for (const i of [1,0]) {
    assert.ok(walkOut(s,i));
    stand(s,toLocal(s.tour.district,districts[i]));
    assert.ok(joinTour(s));
    assert.equal(s.duel.player.ammo.chalk,count);
    assert.equal(s.tour.supplies[0][0],0);
    assert.equal(s.tour.supplies[1][0],count);
  }
  stand(s,site);
  step(s,idle,tick);
  assert.equal(s.duel.player.ammo.chalk,count);
  assert.deepEqual(start().tour.supplies,createSupplies());
  assert.equal(begin(0,false,preset('sandbox')).tour.supplies,null);
  assert.equal(begin(0).tour,null);
});

test('no collection through a wall, in an arrest, while observing, paused, driving, or between gatherings', () => {
  const s = start(), item = supplySites[0][0];
  stand(s,{x:item.x+.8,z:item.z});
  const stock = s.duel.player.ammo;
  stock.chalk=0;
  s.duel.walls.push({minX:item.x+.2,maxX:item.x+.3,minZ:item.z-1,maxZ:item.z+1,minY:0,maxY:2,material:'wall'});
  collectSupplies(s,tick);
  s.duel.walls.length=0;
  s.contact.risk=.2;
  collectSupplies(s,tick);
  s.contact.risk=0;
  s.session.camera.kind='spectator';
  collectSupplies(s,tick);
  s.session.camera.kind='follow';
  collectSupplies(s,0);
  s.tour.ride.active=0;
  collectSupplies(s,tick);
  s.tour.ride.active=-1;
  s.tour.walking=true;
  collectSupplies(s,tick);
  assert.equal(stock.chalk,0);
  s.tour.walking=false;
  collectSupplies(s,tick);
  assert.ok(stock.chalk>0);
});
