import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as SOLO_WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/streetLifeData.mjs';
import {ARTERIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/arterialFrontageData.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {facadeSites} from '../webapp/src/games/tirana-region/facadeCore.mjs';
import {reviewedMyslymModels,REVIEWED_MYSLYM_FRONTS} from '../webapp/src/games/tirana-street-life/reviewedMyslymFronts.mjs';
const registry=[...STREET_LIFE.storefronts,...ARTERIAL_FRONTAGES,...ADDITIONAL_COMMERCIAL_FRONTAGES];
const expected=['Burger Heaven','Beautyline'];
test('both world entry points retain the exact mapped hosts and mount each reviewed front once',()=>{
  const racing=reviewedMyslymModels(WORLD,registry),solo=reviewedMyslymModels(SOLO_WORLD,registry);
  assert.deepEqual(racing.map(m=>m.signs[0].text),expected);assert.deepEqual(solo,racing);
  for(const m of racing){
    assert.ok(m.parts.length<=12); assert.ok(m.parts.some(p=>p.shape==='glass'));
    assert.equal(m.signs[0].plain,true);assert.ok(m.parts.every(p=>p.p[2]+p.s[2]/2<=.27));
  }
});
test('no synthetic facade owners on the two visually reviewed hosts',()=>{
  const generic=new Set(facadeSites(WORLD).map(s=>s.id));
  for(const s of REVIEWED_MYSLYM_FRONTS)assert.equal(generic.has(s.host),false);
});
test('stale host geometry or duplicate host ids fail closed',()=>{
  const buildings=WORLD.buildings.filter(b=>b.id!==REVIEWED_MYSLYM_FRONTS[0].host);
  assert.deepEqual(reviewedMyslymModels({...WORLD,buildings},registry).map(m=>m.signs[0].text),['Beautyline']);
  const original=WORLD.buildings.find(b=>b.id===REVIEWED_MYSLYM_FRONTS[0].host);
  assert.equal(reviewedMyslymModels({...WORLD,buildings:[...WORLD.buildings,original]},registry).length,1);
  assert.equal(reviewedMyslymModels({...WORLD,origin:[41,19]},registry).length,0);
});
test('race exclusion and newly occupied wall win without suppressing other places',()=>{
  const [burger]=reviewedMyslymModels(WORLD,registry);
  const blocked=(x,z)=>Math.hypot(x-burger.x,z-burger.z)<1;
  assert.deepEqual(reviewedMyslymModels(WORLD,registry,blocked).map(m=>m.signs[0].text),['Beautyline']);
  const another={...burger,buildingId:REVIEWED_MYSLYM_FRONTS[0].host,name:'New tenant'};
  assert.deepEqual(reviewedMyslymModels(WORLD,[...registry,another]).map(m=>m.signs[0].text),['Beautyline']);
  const addedPath={a:[burger.x-6,burger.z],b:[burger.x+6,burger.z],w:2,walk:true};
  assert.deepEqual(reviewedMyslymModels({...WORLD,roads:[...WORLD.roads,addedPath]},registry).map(m=>m.signs[0].text),['Beautyline']);
});
