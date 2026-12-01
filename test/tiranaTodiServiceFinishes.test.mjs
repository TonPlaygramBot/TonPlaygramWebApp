import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {corridorRoadMaterialId} from '../webapp/src/games/tirana-neighbourhood/streetCorridorMaterial.mjs';

test('source-tagged Todi service fragments retain concrete and mineral textures without touching asphalt',()=>{
 const rows=WORLD.roads.filter(r=>r.name==='Rruga Todi Shkurti');
 const counts=rows.reduce((t,r)=>{
  const style=corridorRoadMaterialId(r);
  const expected=r.tags.surface==='compacted'?17:r.tags.surface==='concrete'?12:8;
  assert.equal(style,expected,r.id);
  assert.equal(corridorRoadMaterialId(r,true),8,r.id);
  t[style]=(t[style]||0)+1;
  return t;
 },{});
 assert.deepEqual(counts,{8:129,12:1,17:8});
 for(const row of WORLD.roads.filter(r=>r.name==='Rruga Petro Nini Luarasi'))assert.equal(corridorRoadMaterialId(row),5);
});
test('same-name streets or inconsistent source records do not get the service treatment',()=>{
 const r=WORLD.roads.find(r=>r.way==='467735895');
 assert.ok(r);
 assert.equal(corridorRoadMaterialId({...r,way:'1234567'}),8);
 assert.equal(corridorRoadMaterialId({...r,tags:{...r.tags,surface:'asphalt'}}),8);
 assert.equal(corridorRoadMaterialId({...r,bridge:true}),8);
 assert.equal(corridorRoadMaterialId({...r,tunnel:true}),8);
 assert.equal(corridorRoadMaterialId({...r,walk:true}),8);
 assert.equal(corridorRoadMaterialId({...r,highway:'residential'}),8);
});
