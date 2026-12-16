import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD as november} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {facadeModules} from '../webapp/src/games/tirana-city-completion/facadeCore.mjs';
import {CENTRAL_STOREYS} from '../webapp/src/games/tirana-city-source/centralStoreyData.mjs';
import {centralStoreys, upperWindowCentres} from '../webapp/src/games/tirana-city-source/centralStoreys.mjs';
import {REFERENCE_BUILDINGS} from '../webapp/src/games/tirana-city-source/profiles.mjs';
import {AGED_HOUSING_IDS} from '../webapp/src/games/tirana-city-source/housingRegistry.mjs';
import {DEDICATED_ACCESS_BUILDING_IDS} from '../webapp/src/games/tiranastreets/shared/rooftopSiteConfig.mjs';

const shells = world => new Map(world.buildings.filter(b => !b.neighbourhood).map(b => [b.id,b]));
const career = shells(november), race = shells(racing);

test('each reviewed way matches both original outlines and full heights, leaving specialist models alone',()=>{
  let upper = 0;
  for (const [id,[version,kind,levels,h]] of Object.entries(CENTRAL_STOREYS)) {
    assert(version > 0 && kind && levels >= 2);
    assert(!REFERENCE_BUILDINGS[id] && !AGED_HOUSING_IDS.has(id) && !DEDICATED_ACCESS_BUILDING_IDS.has(id));
    const a = career.get(id), b = race.get(id);
    assert.equal(centralStoreys(a),levels,id);
    assert.equal(centralStoreys(b),levels,id);
    assert.equal(a.h,h);
    assert.equal(b.h,h);
    assert.deepEqual(a.p,b.p);
    const y = upperWindowCentres(a,4,h-1,3.3);
    assert.deepEqual(y,upperWindowCentres(b,3.2,h-.8,3.2));
    assert.equal(y.length,levels-1);
    y.forEach((mid,i)=>{
      assert(mid-1 > h*(i+1)/levels && mid+1 < h*(i+2)/levels);
    });
    upper += y.length;
  }
  // The five-storey Sheshi Austria office now has a dedicated façade.
  const office='236566885';
  assert.equal(REFERENCE_BUILDINGS[office].style,'austria-office');
  assert.equal(centralStoreys(career.get(office)),null);
  assert.equal(centralStoreys(race.get(office)),null);
  assert.equal(career.get(office).h/REFERENCE_BUILDINGS[office].floor,5);
  assert.equal(Object.keys(CENTRAL_STOREYS).length,188);
  assert.equal(upper,839);
});

test('measured heights keep the tagged floor count at near and far distances',()=>{
  for (const [id,levels,height,prevRows] of [['404972894',12,48,14],['459085876',10,38,11],['563375011',12,38.4,11]]) {
    const b = career.get(id), snapshot = structuredClone(b);
    assert.equal(b.h,height);
    const rows = upperWindowCentres(b,3.2,height-.8,3.2);
    assert.equal(upperWindowCentres({...b,id:'untagged'},3.2,height-.8,3.2).length,prevRows);
    assert.equal(rows.length,levels-1);
    const details = facadeModules(b).filter(m => m.model === 'window_bay');
    assert.deepEqual([...new Set(details.map(m => m.y))],rows);
    assert.deepEqual(b,snapshot);
  }
});

test('a changed footprint, updated tags or authored replacement returns to its original grid',()=>{
  const b = race.get('563375011');
  const p = structuredClone(b.p);
  p[0][0] += .01;
  for (const override of [{p},{h:b.h+.1},{neighbourhood:true},{name:'changed'},{special:'detail'},
    {part:true},{minHeight:3},{roofHeight:1},{visualLevels:8},{tags:{height:'46'}},
    {tags:{'building:levels':'14'}},{tags:{building:'office'}}]) {
    const changed = {...b,...override};
    assert.equal(centralStoreys(changed),null);
    assert.deepEqual(upperWindowCentres(changed,4,10,3.3),[4,7.3]);
  }
});
