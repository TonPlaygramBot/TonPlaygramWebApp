import test from 'node:test';
import assert from 'node:assert/strict';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {mappedApartmentWindowRows} from '../webapp/src/games/tirana-neighbourhood/mappedApartmentWindowRows.mjs';
import {OBSERVED_HEIGHTS} from '../webapp/src/games/tirana-city-source/neighbourhoodProfiles.mjs';
import {WORLD as streets} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../webapp/src/games/kartroyale/racingWorld.mjs';

const source = id => NEIGHBOURHOOD.buildings.find(b => b.id === id);
test('restored Petro Nini apartment mass keeps one ODbL footprint and five visible game storeys',()=>{
 const id='1210708943', b=source(id), correction=OBSERVED_HEIGHTS[id];
 assert.equal(b.h,3.2); assert.equal(b.tags['building:levels'], undefined);
 assert.equal(mappedApartmentWindowRows(b),null);
 assert.equal(mappedApartmentWindowRows({...b,h:correction.height}).length,5);
 for(const world of [streets,november,racing]){
  const entries=world.buildings.filter(x=>x.id===id);
  assert.equal(entries.length,1);
  assert.deepEqual(entries[0].p,b.p);
  assert.equal(entries[0].h,16);
  assert.equal(entries[0].originalHeight,3.2);
  assert.equal(entries[0].tags['building:levels'], undefined);
 }
});
test('Dalip Zavalani apartment facades show their source-tagged rows without changing mass',()=>{
 for(const [id,levels] of [['620371024',5],['620371611',5],['620369881',9]]){
  const b=source(id);
  const rows=mappedApartmentWindowRows(b);
  assert.equal(rows.length,levels);
  assert.ok(rows.every(r=>r.y-r.height/2>=0&&r.y+r.height/2<b.h));
  assert.equal(mappedApartmentWindowRows({...b,id:'unverified-address'}), null);
  assert.equal(mappedApartmentWindowRows({...b,tags:{...b.tags,'building:levels':'3'}}), null);
  assert.equal(mappedApartmentWindowRows({...b,tags:{...b.tags,government:'municipality',amenity:'townhall'}}), null);
  for(const world of [streets,november,racing])assert.equal(world.buildings.find(x=>x.id===id).h,b.h);
 }
});
