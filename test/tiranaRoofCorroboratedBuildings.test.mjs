import assert from 'node:assert/strict';
import {test} from 'node:test';
import {WORLD as shared} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as standalone} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {ROOF_CORROBORATED_BUILDINGS as infill} from '../webapp/src/games/tirana-city-source/roofCorroboratedBuildings.mjs';

test('both world variants receive the same 86 actual exterior shells, once each',()=>{
 assert.equal(infill.length,86);
 assert.equal(new Set(infill.map(b=>b.id)).size,infill.length);
 assert.equal(new Set(infill.map(b=>b.sourceFootprint)).size,infill.length);
 for (const world of [shared,standalone]){
  const ids=new Set(); let found=0;
  for (const b of world.buildings) if (infill.includes(b)){
   assert(!ids.has(b.id));ids.add(b.id);found++;
  }
  const picked=new Set(infill.map(b=>b.id));
  assert.equal(world.buildings.filter(b=>picked.has(String(b.id))).length,86);
  assert.equal(found,86);
 }
});

test('new records are bounded numeric renderer inputs with estimates marked and no special routing',()=>{
 const sectors=new Set();
 for(const b of infill){
  assert(Number.isSafeInteger(Number(b.id)));
  assert.equal(b.heightSource,'visual_estimate');
  assert.equal(b.special,'');
  assert.equal(b.neighbourhood,undefined);
  assert(b.h>0 && b.h<=6.4);
  assert(b.p.length>=3);
  for(const [x,z] of b.p){
   assert(Number.isFinite(x)&&Number.isFinite(z));
   assert(x>shared.bounds[0]&&x<shared.bounds[2]&&z>shared.bounds[1]&&z<shared.bounds[3]);
  }
  const [x,z]=b.p[0];sectors.add((x<0?0:1)+(z<0?0:2));
 }
 assert.equal(sectors.size,4);
 assert.equal(infill.filter(b=>b.zone==='citywide-third-pass').length,32);
 assert.equal(infill.filter(b=>b.zone==='Petro Nini–Todi').length,3);
});

 test('the fourth pass adds exactly two accepted shells in each reviewed block',()=>{
  const rows=infill.filter(b=>b.zone==='citywide-block-fill-pass-4');
  assert.equal(rows.length,4);
  assert.deepEqual(rows.map(b=>[Math.floor(b.p[0][0]/500),Math.floor(b.p[0][1]/500)]),[[-10,-7],[-10,-7],[1,6],[1,6]]);
 });
