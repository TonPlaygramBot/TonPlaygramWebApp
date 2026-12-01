import test from 'node:test';
import assert from 'node:assert/strict';
import {CITY_COMPLETION} from '../webapp/src/games/tirana-city-completion/data.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {clearStreetPoint} from '../webapp/src/games/tiranastreets/shared/streetSafety.mjs';
import {distance} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import {todiWasteRestorations} from '../webapp/src/games/tirana-city-completion/todiWasteRestorations.mjs';
import {ribbonExclusion} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';

test('both retained waste records mount outside the carriageway and do not narrow any mapped pedestrian width',()=>{
 const fixtures=todiWasteRestorations(CITY_COMPLETION.fixtures);
 assert.deepEqual(fixtures.map(f=>f.id),['node/11787852559','node/12103386208']);
 for(const f of fixtures){
  const source=NEIGHBOURHOOD.places.find(p=>p.id===f.id);
  assert.equal(source.tags.amenity,'waste_disposal');
  assert.deepEqual(f.point,source.point);
  assert.ok(clearStreetPoint(f,1.15));
  assert.ok(!clearStreetPoint({x:f.point[0],z:f.point[1]},1.15));
  assert.ok(Math.hypot(f.x-f.point[0],f.z-f.point[1])<=1.81);
  assert.ok(!WORLD.roads.some(r=>r.walk&&distance([f.x,f.z],r.a,r.b)<r.w/2+1.15));
  assert.ok(!CITY_COMPLETION.fixtures.some(p=>p.id===f.id||Math.hypot(p.x-f.x,p.z-f.z)<1.75));
 }
});

test('a race corridor or existing fixture can suppress placement without moving it',()=>{
 const [first,second]=todiWasteRestorations(CITY_COMPLETION.fixtures);
 const blocked=ribbonExclusion({width:8,points:[{x:first.x-10,z:first.z},{x:first.x+10,z:first.z}]});
 assert.deepEqual(todiWasteRestorations(CITY_COMPLETION.fixtures,blocked).map(f=>f.id),[second.id]);
 assert.deepEqual(todiWasteRestorations([...CITY_COMPLETION.fixtures,first]).map(f=>f.id),[second.id]);
 assert.deepEqual(todiWasteRestorations(CITY_COMPLETION.fixtures,()=>true),[]);
});
