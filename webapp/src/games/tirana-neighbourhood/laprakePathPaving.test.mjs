import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD as sharedCity} from '../tiranastreets/shared/world.mjs';
import {WORLD as streetsCity} from '../tiranastreets-november/shared/world.mjs';
import {corridorRoadMaterialId} from './streetCorridorMaterial.mjs';

for (const [label, city] of [['shared Racing city', sharedCity], ['Tirana Streets city', streetsCity]]) {
 test(label + ': style only the documented Laprakë foot/cycle path', () => {
  const records = city.roads.filter(r => r.id === '458174363:15');
  assert.equal(records.length, 1);
  const [path] = records;
  assert.equal(path.tags['check_date:footway:surface'], '2023-11-02');
  assert.equal(corridorRoadMaterialId(path, true), 8);
  assert.equal(corridorRoadMaterialId(path), 0);
  for (const id of ['458174363:14', '1160388191:28', '458265889:14']) {
   const other = city.roads.find(r => r.id === id);
   assert.ok(other, id);
   assert.equal(corridorRoadMaterialId(other, true), 0, id);
  }
  for (const change of [{walk:false}, {bridge:true}, {tunnel:true}, {way:'458174364'}, {tags:{...path.tags, surface:'asphalt'}}]) {
   assert.equal(corridorRoadMaterialId({...path, ...change}, true), 0);
  }
 });
}
