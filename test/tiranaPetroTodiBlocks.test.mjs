import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NEIGHBOURHOOD } from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import { corridorMaterialId } from '../webapp/src/games/tirana-neighbourhood/streetCorridorMaterial.mjs';
import { petroTodiBlockFacades, petroTodiBlockParts } from '../webapp/src/games/tirana-tabakeve/petroTodiBlocks.mjs';
test('locally authored facade trim attaches to six retained OSM footprints', () => {
 const expected={'620369881':9,'736721581':10,'682723386':11,'548100908':9,'548010392':2,'548611500':2};
 const blocks=petroTodiBlockFacades(NEIGHBOURHOOD.buildings);
 assert.equal(blocks.length,6);
 for(const b of blocks) {
  assert.equal(b.levels,expected[b.id]);
  assert.equal(b.h,NEIGHBOURHOOD.buildings.find(s=>s.id===b.id).h);
  const parts=petroTodiBlockParts(b);
  assert.equal(parts.length,b.id==='620369881'?99:b.lowRise?3:(b.levels-1)*3+1);
  for(const p of parts){
   const e=b.edge,dx=p.x-e.a[0],dz=p.z-e.a[1],along=dx*e.ux+dz*e.uz,offset=dx*e.nx+dz*e.nz;
   assert.ok(along-p.w/2>0&&along+p.w/2<e.length);
   assert.ok(offset-p.d/2>0&&offset+p.d/2<.25);
   assert.ok(p.y-p.h/2>0&&p.y+p.h/2<b.h);
  }
 }
 assert.deepEqual(petroTodiBlockFacades([]),[]);
 assert.ok(!petroTodiBlockFacades(NEIGHBOURHOOD.buildings.map(b=>b.id==='620369881'?{...b,tags:{'building:levels':10}}:b)).some(b=>b.id==='620369881'));
});
test('named Todi Shkurti segments receive a separate treatment, not neighboring roads', () => {
 const segments=NEIGHBOURHOOD.roads.filter(r=>r.name==='Rruga Todi Shkurti');
 assert.ok(segments.length>=100);
 assert.ok(segments.every(r=>corridorMaterialId(r.name)===8));
 assert.notEqual(corridorMaterialId('Rruga Petro Nini Luarasi'),8);
 assert.equal(corridorMaterialId('Rruga Todi Shkurti (service road)'),0);
});

test('low-rise additions stay on current mapped shells and never claim the ambiguous no. 55', () => {
 const buildings=NEIGHBOURHOOD.buildings;
 const low=petroTodiBlockFacades(buildings).filter(b=>b.lowRise);
 assert.deepEqual(low.map(b=>b.id),['548010392','548611500']);
 for(const b of low){
  const original=buildings.find(x=>x.id===b.id);
  assert.equal(original.tags['addr:street'],'Rruga Todi Shkurti');
  assert.equal(b.h,original.h);
  assert.ok(petroTodiBlockParts(b).every(p=>p.d<=.12));
 }
 assert.ok(!petroTodiBlockFacades(buildings).some(b=>b.id==='548608756'));
});

test('Petro Nini upper balcony relief avoids the commercial podium and preserves both world heights',async()=>{
 const {WORLD:street}=await import('../webapp/src/games/tiranastreets-november/shared/world.mjs');
 const {WORLD:racing}=await import('../webapp/src/games/tiranastreets/shared/world.mjs');
 for(const w of [street,racing]){
  const wing=w.buildings.filter(b=>b.id==='620369881');
  assert.equal(wing.length,1);
  assert.equal(wing[0].tags['building:levels'],'9');
  const podium=w.buildings.filter(b=>b.id==='620371610');
  assert.equal(podium.length,1);
  assert.equal(podium[0].tags['building:levels'],'3');
  const block=petroTodiBlockFacades(wing)[0],mesh=petroTodiBlockParts(block);
  assert.ok(mesh.length>90&&mesh.every(p=>p.y-p.h/2>6));
  assert.ok(mesh.some(p=>p.color===0x506b7b)&&mesh.some(p=>p.color===0xcbb173));
 }
});
