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
 assert.equal(models.length,3);
 for(const model of models){
  assert.ok(Math.hypot(model.x-935.39,model.z-195.68)<3);
  assert.ok(clearStreetPoint(model,1.22));
  assert.ok(!avoid(model.x,model.z,1.22));
  assert.equal(model.parts.filter(p=>p.shape==='cone').length,1);
 }
});
test('Motta seats skip race ribbon, crossing and stale geography',()=>{
 for(const invalid of [{blocked:()=>true},{avoid:()=>true},{clear:()=>false}])assert.deepEqual(mottaGardenModels(racing,{...rules,...invalid}),[]);
 assert.deepEqual(mottaGardenModels({...racing,roads:[{a:[925,194.88],b:[945,194.88],walk:true,w:2.4}]},rules),[]);
 assert.deepEqual(mottaGardenModels({...racing,buildings:[]},rules),[]);
 assert.deepEqual(mottaGardenModels({...racing,origin:[]},rules),[]);
});
