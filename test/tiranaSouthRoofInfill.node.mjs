import assert from 'node:assert/strict';
import {test} from 'node:test';
import {OSM_SOUTH_ROOF_INFILL as candidates} from '../webapp/src/games/tirana-city-source/osmSouthRoofInfill.mjs';

const expected=['1572368039','1572368040','1572368049','1572368050','1572368051','1572368052','1572368055','1572368056','1572445874','1572445875','1572445876','1572445877','1572445878','1572445879'];
test('only the fourteen fully visible, clearance-screened OSM IDs are included',()=>{
 assert.deepEqual(candidates.map(b=>b.id),expected);
 assert.equal(new Set(candidates.map(b=>b.sourceFootprint)).size,14);
 for(const b of candidates){
   assert.equal(b.heightSource,'visual_estimate');
   assert.equal(b.h,3.2);
   assert.equal(b.heightBasis,'Unknown height; one-storey visual placeholder');
   assert.equal(b.special,'');
   assert.ok(b.sourceFootprint===`osm-way:${b.id}`);
   assert.ok(b.p.length>=3);
   const cx=b.p.reduce((s,p)=>s+p[0],0)/b.p.length,cz=b.p.reduce((s,p)=>s+p[1],0)/b.p.length;
   assert.deepEqual([Math.floor(cx/250),Math.floor(cz/250)],[1,11],b.id);
   for(const [x,z] of b.p)assert(Number.isFinite(x)&&Number.isFinite(z));
 }
});
