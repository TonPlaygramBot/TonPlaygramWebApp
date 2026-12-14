import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WORLD as street} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {mottaGardenModels} from '../webapp/src/games/tirana-street-life/mottaGarden.mjs';
import {clearStreetPoint} from '../webapp/src/games/tiranastreets/shared/streetSafety.mjs';
import {MAPPED_TREES} from '../webapp/src/games/tirana-city-source/registry.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/streetLifeData.mjs';
const avoid=(x,z,r)=>MAPPED_TREES.some(t=>Math.hypot(x-t.x,z-t.z)<r+.45)||STREET_LIFE.stops.some(t=>Math.hypot(x-t.x,z-t.z)<r+1.3);
const rules={clear:clearStreetPoint,avoid};
test('both maps use only the same clear Motta yard positions',()=>{
 const models=mottaGardenModels(racing,rules);
 assert.deepEqual(mottaGardenModels(street,rules),models);
 // The existing venue has four table groups under one contiguous fabric
 // cover. Assert the exact retained locations and absence of old cones.
 const offsets=[-3.22,-1.07,1.07,3.22,0];
 assert.deepEqual(models.map(m=>m.id),[
  'motta-garden-review/0','motta-garden-review/1','motta-garden-review/2',
  'motta-garden-review/3','motta-garden-awning/0'
 ]);
 for(const [i,model] of models.entries()){
  assert.ok(Math.abs(model.x-(935.38705+offsets[i]))<.001);
  assert.ok(Math.abs(model.z-194.8804)<.001);
  assert.ok(clearStreetPoint(model,1.22));
  assert.ok(!avoid(model.x,model.z,1.22));
  assert.equal(model.parts.filter(p=>p.shape==='cone').length,0);
  if(i<4){
   assert.equal(model.parts.filter(p=>p.shape==='cylinder').length,3);
   assert.deepEqual(model.parts.filter(p=>p.p[1]===.45).map(p=>p.p[2]),[-.68,.68]);
  }
 }
 const roof=models[4],posts=roof.parts.filter(p=>p.shape==='cylinder');
 assert.equal(posts.length,4);
 assert.ok(Math.abs(roof.parts[0].s[0]-8.54)<.001);
 assert.deepEqual(roof.parts[0].s.slice(1),[.075,2.08]);
 assert.equal(roof.parts.filter(p=>p.pitch===.09).length,4);
 for(const post of posts){
  const point={x:roof.x+post.p[0],z:roof.z+post.p[2]};
  assert.ok(clearStreetPoint(point,.19));
  assert.ok(!avoid(point.x,point.z,.19));
 }
});
test('Motta never stretches fabric over a blocked table slot',()=>{
 const skip=934.31705;
 const rows=mottaGardenModels(racing,{...rules,blocked:x=>Math.abs(x-skip)<.02});
 const roofs=rows.filter(m=>m.id.startsWith('motta-garden-awning/'));
 assert.deepEqual(roofs.map(m=>m.id),['motta-garden-awning/0','motta-garden-awning/2']);
 assert.ok(roofs.every(m=>Math.abs(m.x-skip)>m.parts[0].s[0]/2));
});
test('Motta seats skip race ribbon, crossing and stale geography',()=>{
 for(const invalid of [{blocked:()=>true},{avoid:()=>true},{clear:()=>false}])assert.deepEqual(mottaGardenModels(racing,{...rules,...invalid}),[]);
 assert.deepEqual(mottaGardenModels({...racing,roads:[{a:[925,194.88],b:[945,194.88],walk:true,w:2.4}]},rules),[]);
 assert.deepEqual(mottaGardenModels({...racing,buildings:[]},rules),[]);
 assert.deepEqual(mottaGardenModels({...racing,origin:[]},rules),[]);
});
