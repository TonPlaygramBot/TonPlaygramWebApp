import test from 'node:test';
import assert from 'node:assert/strict';
import {BUSINESS_BUILDING_PROFILES as profiles,BUSINESS_OBSERVED_HEIGHTS as heights,BUSINESS_BUILDING_PARTS as parts} from '../webapp/src/games/tirana-city-source/businessBuildingProfiles.mjs';
import {CITY_SOURCE} from '../webapp/src/games/tirana-city-source/sourceData.mjs';
test('Xheko exterior pigments retain the reviewed public hotel and existing geometry',()=>{
 const source=CITY_SOURCE.buildings.find(b=>b.id==='way/400647876');
 assert.equal(source.version,10);
 assert.equal(source.tags.name,'Xheko Imperial Luxury Hotel & Spa');
 assert.equal(source.tags['addr:street'],'Rruga Ibrahim Rugova');
 const ids=['400647876','visual-part/400647876/tower'];
 for(const id of ids){
  const p=profiles[id];
  assert.match(p.source,/^https:\/\/www\.studiomim\.com\//);
  assert.match(p.date,/2026-12-31/);
  assert.match(p.features,/brick pigment/);
  const red=(p.color>>16)&255,green=(p.color>>8)&255,blue=p.color&255;
  assert.ok(red>green&&green>blue&&red-green>=40);
  assert.deepEqual(p.front,[.97564,-.21936]);
 }
 assert.equal(profiles[ids[0]].height,19.2);
 assert.equal(profiles[ids[1]].height,44.8);
 assert.equal(heights['400647876'].height,19.2);
 assert.equal(parts.find(b=>b.id===ids[1]).h,44.8);
 assert.equal(profiles[ids[0]].trim,0xeee5d3);
 assert.equal(profiles[ids[1]].trim,0xf0e8d7);
});
