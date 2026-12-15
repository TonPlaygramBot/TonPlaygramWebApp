import test from 'node:test';
import assert from 'node:assert/strict';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {petroMarketRow,petroMarketSteps,petroVjosaBay,PETRO_VJOSA_ID} from '../webapp/src/games/tirana-tabakeve/petroMarketRow.mjs';
import {mappedApartmentWindowRows} from '../webapp/src/games/tirana-neighbourhood/mappedApartmentWindowRows.mjs';

test('six known shop bays keep five separate stair runs and the concealed bakery entry',()=>{
 const bays=petroMarketRow(NEIGHBOURHOOD);
 assert.equal(bays.length,6);
 const counts={up:0,down:0};
 for(const bay of bays){
  const stairs=petroMarketSteps(bay);
  if(bay.name==='BYREKTORE'){assert.deepEqual(stairs,[]);continue;}
  assert.ok(stairs.length>=3);
  const dir=stairs[0].direction;
  counts[dir]++;
  for(const s of stairs){
   assert.ok(s.z+s.depth/2<1.03);
   assert.ok(Math.abs(s.x)+s.w/2<bay.width/2);
  }
  assert.ok(stairs.every((s,i)=>i===0||s.top>stairs[i-1].top));
  assert.ok(stairs.every((s,i)=>i===0||(dir==='down'?s.z>stairs[i-1].z:s.z<stairs[i-1].z)));
  assert.equal(stairs.at(-1).top,dir==='down'?.64:bay.base);
 }
 assert.deepEqual(counts,{up:3,down:2});
 assert.deepEqual(petroMarketSteps({...bays[0],buildingId:'736721581'}),[]);
});
test('five mapped residential tiers on Shyqyri Ishmi render without revising OSM fields',()=>{
 const b=NEIGHBOURHOOD.buildings.find(x=>x.id==='443995063');
 assert.equal(b.h,16);
 assert.equal(b.tags.building,'yes');
 const rows=mappedApartmentWindowRows(b);
 assert.equal(rows.length,5);
 assert.ok(rows.every(({y,height})=>y-height/2>=0&&y+height/2<b.h));
 assert.equal(mappedApartmentWindowRows({...b,id:'443995064'}),null);
});

test('Vjosa remains below the exterior approach and fits the separately mapped public bay',()=>{
 const bay=petroVjosaBay(NEIGHBOURHOOD);
 assert.equal(bay.sourceId,PETRO_VJOSA_ID);
 assert.equal(bay.buildingId,'651919189');
 assert.equal(bay.elevation,'basement');
 assert.equal(bay.base,.22);
 const stairs=petroMarketSteps(bay);
 assert.ok(stairs.every(s=>s.direction==='down'&&s.x===0&&s.z+s.depth/2<1.03));
 assert.equal(stairs.at(-1).top,.64);
 assert.ok(stairs.at(-1).top-bay.base>=.4);
 assert.ok(petroMarketRow(NEIGHBOURHOOD).filter(b=>b.elevation==='basement').every(b=>b.base>=.20&&b.base<.64));
 assert.equal(petroVjosaBay({...NEIGHBOURHOOD,storefronts:[]}),null);
 assert.equal(petroVjosaBay({...NEIGHBOURHOOD,roads:[]}),null);
});

test('Byrektore keeps the Vjosa recess without visible steps, and adjacent flights keep their separation',()=>{
 const bays=petroMarketRow(NEIGHBOURHOOD);
 const byrek=bays.find(b=>b.name==='BYREKTORE'),vjosa=petroVjosaBay(NEIGHBOURHOOD);
 const byrekStairs=petroMarketSteps(byrek),vjosaStairs=petroMarketSteps(vjosa);
 const profile=steps=>steps.map(({top,z,depth,direction})=>({top,z,depth,direction}));
 assert.equal(byrek.base,vjosa.base);
 // #26532 intentionally conceals the bakery flight. The other bay at
 // the same threshold still has its complete Vjosa-style descent.
 assert.deepEqual(byrekStairs,[]);
 assert.deepEqual(profile(petroMarketSteps(bays.find(b=>b.name==='Celular.al'))),profile(vjosaStairs));
 assert.equal(bays.find(b=>b.name==='SWISS ECO CLEANING').base,.20);
 assert.equal(bays.find(b=>b.name==='Celular.al').base,.22);
 const raised=petroMarketSteps(bays.find(b=>b.name==='CENTURY 21 WEST'))[0];
 assert.equal(raised.direction,'up');
 assert.ok(raised.x+raised.w/2<0);
 const upper=petroMarketSteps(bays.find(b=>b.name==='WESTERN UNION'))[0];
 const lower=petroMarketSteps(bays.find(b=>b.name==='SWISS ECO CLEANING'))[0];
 assert.ok(upper.x+upper.w/2<lower.x-lower.w/2);
});