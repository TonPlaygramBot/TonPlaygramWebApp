import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {buildingGround} from '../webapp/src/games/tirana-east/terrainCore.mjs';
import {allowsFacadeAirConditioner} from '../webapp/src/games/tirana-city-source/shopfrontClimate.mjs';
import {facadeModules} from '../webapp/src/games/tirana-city-completion/facadeCore.mjs';

test('mapped shops and stacked retail have no casings in the commercial tiers',()=>{
 for(const id of ['443994764','443994901','651919189','620371610','682723386']){
  const building=NEIGHBOURHOOD.buildings.find(b=>String(b.id)===id);
  assert.ok(building,id);
  assert.equal(allowsFacadeAirConditioner(building,1.15),false,id);
  assert.equal(allowsFacadeAirConditioner(building,7.1),true,id);
 }
 const todi=NEIGHBOURHOOD.buildings.find(b=>String(b.id)==='682723386');
 const parts=facadeModules(todi,{allowEstimatedHeight:true});
 assert.ok(parts.some(p=>p.model==='window_bay'));
 const units=parts.filter(p=>p.model==='air_conditioner');
 assert.ok(units.length>0,'keep upper residential units');
 assert.ok(units.every(p=>p.y-buildingGround(todi)-.35>=5.65));
});

test('unrelated housing and active legacy mixed-use frontage are handled separately',()=>{
 const house={id:'test-house',tags:{building:'apartments'}};
 assert.equal(allowsFacadeAirConditioner(house,1.15),true);
 assert.equal(allowsFacadeAirConditioner(house,2.9,3.2),false);
 assert.equal(allowsFacadeAirConditioner(house,3.25,3.2),true);
});
