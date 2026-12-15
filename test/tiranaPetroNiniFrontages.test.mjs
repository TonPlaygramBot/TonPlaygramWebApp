import assert from 'node:assert/strict';
import test from 'node:test';
import {petroNiniFrontages} from '../webapp/src/games/tirana-tabakeve/petroNiniFrontages.mjs';
import {petroMarketSteps, PETRO_VJOSA_ID} from '../webapp/src/games/tirana-tabakeve/petroMarketRow.mjs';
import {QUARTER} from '../webapp/src/games/tirana-tabakeve/quarterData.mjs';

test('the mapped bakery bay and Century 21 are vertically aligned',()=>{
 const p=petroNiniFrontages();
 assert.ok(p);
 assert.equal(p.bakery.buildingId,'620371610');
 assert.equal(p.bakery.elevation,'basement');
 assert.equal(p.office.elevation,'upper');
 assert.ok(p.office.y-p.bakery.y>=3);
 assert.equal(p.office.x,p.bakery.x);
 assert.equal(p.office.z,p.bakery.z);
 assert.equal(p.office.yaw,p.bakery.yaw);
 const b=QUARTER.buildings.find(b=>b.id===p.bakery.buildingId);
 const e=b.edges.find(e=>e.yaw===p.bakery.yaw);
 const s=(p.bakery.x-e.a[0])*e.ux+(p.bakery.z-e.a[1])*e.uz;
 assert.ok(s>p.bakery.width/2&&s<e.length-p.bakery.width/2);
 assert.ok(p.office.y+1<b.h);
});
test('KMY and Vjosa retain existing frontage identities rather than adding duplicates',()=>{
 const p=petroNiniFrontages();
 assert.equal(p.market.buildingId,p.bakery.buildingId);
 assert.equal(p.restaurant.buildingId,'651919189');
 assert.equal(p.opposite.buildingId,'443994901');
 const vx=p.restaurant.x-p.bakery.x,vz=p.restaurant.z-p.bakery.z;
 const along=((p.market.x-p.bakery.x)*vx+(p.market.z-p.bakery.z)*vz)/(vx*vx+vz*vz);
 assert.ok(along>0&&along<1);
 assert.equal(petroNiniFrontages({...QUARTER,storefronts:[]}),null);
});

test('recessed descent to Byrektore and separate ascent to Century 21 preserve neighboring flights',()=>{
 const lower={buildingId:'651919189',elevation:'basement',base:.22,width:3.12};
 const bakery=petroMarketSteps({...lower,name:'BYREKTORE'});
 assert.equal(bakery.length,6);
 assert.ok(bakery.every(s=>s.direction==='down'&&s.x<0));
 const office=petroMarketSteps({...lower,name:'CENTURY 21 WEST',elevation:'upper',base:1.80});
 assert.ok(office.length===10&&office.every(step=>step.direction==='up'&&step.x>0));
 const restaurant=petroMarketSteps({...lower,name:'RESTORANT VJOSA',sourceId:PETRO_VJOSA_ID});
 assert.ok(restaurant.length>=3&&restaurant.every(step=>step.direction==='down'));
 assert.ok(petroMarketSteps({...lower,name:'Celular.al'}).length);
 assert.ok(petroMarketSteps({...lower,name:'SWISS ECO CLEANING'}).length);
});
