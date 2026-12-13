import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PARK_FITTINGS} from '../webapp/src/games/tirana-environment/parkFittings.mjs';
import {MAPPED_PARKS} from '../webapp/src/games/tirana-environment/mappedAmenitiesCore.mjs';
import {publicRealmSeatingZone} from '../webapp/src/games/tirana-environment/publicRealmCore.mjs';
import {roofClearance} from '../webapp/src/games/tirana-city-source/housingCore.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {RIVER_PATHS} from '../webapp/src/games/tiranastreets/shared/landscape.mjs';
import {segmentDistance} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {CANOPY_TREES} from '../webapp/src/games/tirana-street-life/canopyRegistry.mjs';

test('the full surface of every play or seating pad stays inside its own mapped way',()=>{
  const parkMap=new Map(MAPPED_PARKS.map(p=>[p.id,p]));
  const used=new Set();
  let seats=0,small=0,large=0,shifted=0;
  for(const [id,x,z,yaw,r] of PARK_FITTINGS){
    const site=parkMap.get('way/'+id);
    assert.ok(site?.ring&&site.furnishingAnchor&&!used.has(id),String(id));
    used.add(id);
    const delta=Math.hypot(site.furnishingAnchor.x-x,site.furnishingAnchor.z-z);
    if(delta>.01)shifted++;
    assert.ok(delta<19.1&&Math.abs(yaw)<=3.142);
    assert.ok(roofClearance(x,z,site.ring)>=r,site.id);
    if(site.category==='park'){
      seats++;
      assert.equal(r,1.2);
      assert.equal(publicRealmSeatingZone(x,z,RIVER_PATHS[0].line),null);
    }else if(r===1.75)small++;
    else {large++;assert.equal(r,3.1);}
  }
  assert.deepEqual({seats,small,large,shifted},{seats:214,small:4,large:70,shifted:58});
});

test('park furniture clears paths, road margins, tree trunks and other pads',()=>{
  for(const [i,[id,x,z,,r]] of PARK_FITTINGS.entries()){
    for(const road of WORLD.roads){
      const gap=r+road.w/2+(road.walk?.22:2.5);
      const {a,b}=road;
      if(x<Math.min(a[0],b[0])-gap||x>Math.max(a[0],b[0])+gap||
         z<Math.min(a[1],b[1])-gap||z>Math.max(a[1],b[1])+gap)continue;
      assert.ok(segmentDistance(x,z,a,b)>=gap,String(id));
    }
    for(const t of CANOPY_TREES)assert.ok((t.x-x)**2+(t.z-z)**2>=(r+.52)**2,String(id));
    for(const [,u,v,,pad] of PARK_FITTINGS.slice(0,i))assert.ok(Math.hypot(u-x,v-z)>=r+pad);
  }
});
