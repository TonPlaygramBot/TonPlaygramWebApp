import test from 'node:test';
import assert from 'node:assert/strict';
import {houseSurvey,genericSurvey} from '../webapp/scripts/tirana/houseSurvey.mjs';
import {WORLD as career} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {CITY_SOURCE} from '../webapp/src/games/tirana-city-source/sourceData.mjs';

test('the two active city worlds agree on distinct house, residential and archived generic candidates',()=>{
  const homes=houseSurvey(career), generic=genericSurvey(career);
  assert.deepEqual(homes,houseSurvey(racing));
  assert.deepEqual(generic,genericSurvey(racing));
  const central=new Map(CITY_SOURCE.buildings.map(b=>[b.id,b.tags.building]));
  let strict=0, restored=0;
  for (const [id,record] of homes) {
    assert(!generic.has(id));
    if (record.source==='central') {
      restored++;
      assert.equal(central.get('way/'+id),record.kind);
    }
    if(record.house) {
      strict++;
      assert.match(record.kind,/^(house|detached|semidetached_house|villa|terrace|bungalow)$/);
    } else assert.equal(record.kind,'residential');
  }
  for (const [id,record] of generic) {
    assert.deepEqual(record,{kind:'yes',source:'central',house:false});
    assert.equal(central.get('way/'+id),'yes');
  }
  assert.deepEqual([strict,homes.size-strict,restored,generic.size],[567,629,33,755]);
});

test('archived way tags require both the reviewed version and the complete projected ring',()=>{
  for (const [select,id] of [[houseSurvey,'519143463'],[genericSurvey,'55972715']]) {
    const shell=career.buildings.find(b=>String(b.id)===id);
    assert.equal(select({buildings:[shell]}).get(id).source,'central');
    const p=structuredClone(shell.p);
    p.at(-1)[1]+=.01;
    for(const patch of [{p},{footprintVersion:99},{part:true},{minHeight:1.2},{name:'Museum'},
        {tags:{building:'apartments'}},{tags:{shop:'convenience'}},{tags:{amenity:'clinic'}}]) {
      assert.equal(select({buildings:[{...shell,...patch}]}).size,0);
    }
  }
});

test('a generic or mixed-use building never becomes a verified house by area or height',()=>{
  const p=[[1,0],[10,0],[10,9],[1,9]];
  const select=tags=>houseSurvey({buildings:[{id:'sample',p,h:3.2,tags}]}).get('sample');
  for(const building of ['yes','hotel','retail','school','commercial','apartments','roof']) {
    assert.equal(select({building}),undefined);
  }
  for(const tag of ['shop','tourism','office','industrial','building:part','healthcare']) {
    assert.equal(select({building:'detached',[tag]:'yes'}),undefined);
  }
  assert.deepEqual(select({building:'house'}),{kind:'house',source:'world',house:true});
  assert.deepEqual(select({building:'residential'}),{kind:'residential',source:'world',house:false});
  assert.equal(genericSurvey({buildings:[{id:'sample',p,h:3.2,tags:{building:'yes'}}]}).size,0);
});
