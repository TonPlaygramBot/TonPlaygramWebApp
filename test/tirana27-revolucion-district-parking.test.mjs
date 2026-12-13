import test from 'node:test';
import assert from 'node:assert/strict';
import { CITY_COMPLETION } from '../webapp/src/games/tirana-city-completion/data.mjs';
import { SOLO_SIGNAL_FIXTURES, pavementHeight } from '../webapp/src/games/tiranastreets-november/shared/streetLayout.mjs';
import { collide } from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import { ambientRoutes } from '../webapp/src/games/tiranastreets-november/revolucion/ambientRoutes.mjs';
import { createRide } from '../webapp/src/games/tiranastreets-november/revolucion/cityRide.mjs';
import { districts, toWorld, walkCity } from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import { districtParking } from '../webapp/src/games/tiranastreets-november/revolucion/districtFleet.ts';
import { createTrucks, refillSpan } from '../webapp/src/games/tiranastreets-november/revolucion/waterCycle.mjs';

function distance(p,{a,b}) {
  const x=b.x-a.x,z=b.z-a.z;
  const t=Math.min(1,Math.max(0,((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z||1)));
  return Math.hypot(p.x-a.x-x*t,p.z-a.z-z*t);
}

test('additional parking stays off the playable route, clear of traffic, walkways and existing props',()=>{
  assert.deepEqual([...districtParking.keys()].map(i=>districts[i].short),['Piramida','Toptani','Bashkia']);
  const {lanes,walks}=ambientRoutes();
  const traffic=lanes.flatMap(r=>r.legs);
  const people=walks.map(w=>({a:w,b:{x:w.x+w.dx*w.length,z:w.z+w.dz*w.length}}));
  const fixtures=[...CITY_COMPLETION.fixtures,...CITY_COMPLETION.trees,...CITY_COMPLETION.shrubs,...SOLO_SIGNAL_FIXTURES];
  const parked=[...createRide(0).parked,...CITY_COMPLETION.parking.flatMap(p=>p.bays)];
  for(const [index,row] of districtParking) {
    assert.ok(row.length>0);
    for(const t of row) {
      const center=toWorld(index,t);
      const away=p=>Math.hypot(p.x-center.x,p.z-center.z);
      assert.ok(parked.every(p=>away(p)>6));
      assert.ok(fixtures.every(p=>away(p)>5));
      assert.ok(row.every(p=>p===t||away(toWorld(index,p))>8));
      for(const truck of createTrucks(0,index)) {
        const b={x:truck.x,z:truck.z-refillSpan(truck)};
        assert.ok(distance(t,{a:truck,b})>4.5);
      }
      const c=Math.cos(t.yaw),s=Math.sin(t.yaw);
      for(const u of [-1.45,0,1.45])for(const v of [-3.7,-1.85,0,1.85,3.7]) {
        const local={x:t.x+c*u+s*v,z:t.z-s*u+c*v};
        const point=toWorld(index,local);
        const projected=walkCity(index,local,local,true);
        const label=districts[index].short+' at '+local.x+', '+local.z;
        assert.ok(Math.hypot(local.x-projected.x,local.z-projected.z)>.45,label);
        assert.equal(collide(point,.3),false,label);
        assert.equal(pavementHeight(point.x,point.z),.08,label);
        assert.ok(traffic.every(v=>distance(point,v)>1.6),label);
        assert.ok(people.every(v=>distance(point,v)>1.2),label);
      }
    }
  }
});
