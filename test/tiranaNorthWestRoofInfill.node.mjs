import {test} from 'node:test';
import assert from 'node:assert/strict';
import {OSM_NORTH_WEST_ROOF_INFILL as selected} from '../webapp/src/games/tirana-city-source/osmNorthWestRoofInfill.mjs';
import {WORLD as streets} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';

const ids=['1558799740','1558799742','1559971084'];
test('include only three reviewed rings, with provenance and explicitly unverified height',()=>{
  assert.deepEqual(selected.map(r=>r.id),ids);
  for(const r of selected){
    assert.equal(r.sourceFootprint,'osm-way:'+r.id);
    assert.equal(r.h,3.2);
    assert.equal(r.heightSource,'visual_estimate');
    assert.match(r.heightBasis,/Unknown height/);
    assert.equal(r.p.length,4);
    const area=Math.abs(r.p.reduce((sum,a,i)=>{const b=r.p[(i+1)%r.p.length];return sum+a[0]*b[1]-b[0]*a[1];},0)/2);
    assert.ok(area>100 && area<2000);
  }
});
for(const [label,world] of [['Streets',streets],['November',november]]){
  test(label+' includes the three exact shared rings, once apiece',()=>{
    assert.deepEqual(world.buildings.filter(b=>ids.includes(b.id)),selected);
  });
}
