import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shopRoom, shopTrim, windowPlan, storefrontOpenings} from '../webapp/src/games/tirana-street-life/shopWindows.mjs';
import {buildStreetModel} from '../webapp/src/games/tirana-street-life/streetModels.mjs';
import {arterialFrontageModel} from '../webapp/src/games/tirana-street-life/arterialFrontageModel.mjs';
import {regionalMarketFrontage} from '../webapp/src/games/tirana-neighbourhood/marketFrontages.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/streetLifeData.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/arterialFrontageData.mjs';

const cafe=STREET_LIFE.storefronts.find(s=>s.id==='node/6882349785');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6, a+' vs '+b);

test('business use chooses the room, reviewed and estimated entrances keep their own finish',()=>{
  assert.equal(cafe.name,'Mulliri');
  assert.ok(shopRoom(cafe).tile<=1);
  assert.equal(shopRoom({...cafe,shop:'bakery'}).tile,4);
  assert.equal(shopRoom({...cafe,shop:'pharmacy'}).tile,8);
  for (const patch of [{buildingId:null},{visualStyle:'bar-west-terrace'},{facadeEntrance:true},
    {placementMatch:'estimated-adjacent-footprint'},{kind:'kiosk',shop:null},{kind:'church',shop:null}]) {
    assert.equal(shopRoom({...cafe,...patch}),null);
  }
  assert.deepEqual(shopRoom(cafe),shopRoom({...cafe,x:0,z:0,name:'renamed'}));
});

test('every full and shallow display follows its glass and spans a single continuous room',()=>{
  const tiles = new Set();
  for(const s of [...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES]) {
    const {parts}=buildStreetModel(s,'storefront');
    const plan=windowPlan(s,parts);
    if (!plan) continue;
    tiles.add(plan.tile);
    const glass=parts.filter(p=>p.shape==='glass');
    assert.equal(plan.panes.length,glass.length);
    for(const [i,p] of plan.panes.entries()){
      const item=glass[i];
      near(p.z,item.p[2]+item.s[2]/2+.003);
      assert.ok(p.w>0&&p.h>0&&p.z<=.29);
      assert.ok(p.u>=-1e-6&&p.v>=-1e-6&&p.u+p.du<=1.000001&&p.v+p.dv<=1.000001);
      near(p.w/plan.width,p.du);
      near(p.h/plan.height,p.dv);
    }
    const trim=shopTrim(s,plan,parts);
    assert.ok(trim.length<=21);
    for(const part of trim) {
      assert.ok(part.s.every(v=>v>0),s.id);
      assert.ok(Math.abs(part.p[0])+part.s[0]/2<=s.width/2+.0001,s.id);
      assert.ok(part.p[2]+part.s[2]/2<=(s.shallowMount?.25:1.19),s.id);
    }
  }
  assert.deepEqual([...tiles].sort((a,b)=>a-b),Array.from({length:12},(_,i)=>i));
});

test('arterial, recovered markets and Blender kits match their distinct openings',()=>{
  const restaurant=ARTERIAL_FRONTAGES.find(s=>s.kind==='restaurant');
  const arterial=arterialFrontageModel(restaurant).display;
  assert.equal(arterial.panes.length,3);
  for(const p of arterial.panes) assert.ok(p.z<=.15);
  const market={...cafe,kind:'supermarket',shop:'supermarket'};
  const plan=windowPlan(market,regionalMarketFrontage(market,4.2).parts);
  assert.equal(plan.tile,7);
  assert.equal(plan.panes.length,3);
  const blender=windowPlan(cafe);
  near(blender.width,3.37*cafe.width/4);
  near(blender.panes[0].z,.123);
  near(blender.panes[0].u,0);
  near(blender.panes[1].u+blender.panes[1].du,1);
});

test('Racing reserves the matching wall for the salon, leaving other sills and culled sites alone',()=>{
  const salon=STREET_LIFE.storefronts.find(s=>s.id==='node/11497169926');
  assert.equal(shopRoom(salon).tile,10);
  const {x,z,buildingId:id,yaw}=salon,nx=Math.sin(yaw),nz=Math.cos(yaw);
  const overlaps=storefrontOpenings([salon]);
  assert.ok(overlaps(id,x,z,nx,nz,2));
  assert.ok(!overlaps(id,x+4*nz,z-4*nx,nx,nz,2));
  assert.ok(!overlaps(id,x,z,-nx,-nz,2));
  assert.ok(!overlaps('other',x,z,nx,nz,2));
  assert.ok(!storefrontOpenings([salon],()=>true)(id,x,z,nx,nz,2));
});

test('specialty merchandise keeps the existing room atlas IDs and opening restrictions',()=>{
  for (const [shop,tile,fitting] of [['mobile_phone',11,1],['books',7,2],['jewelry',9,3]]) {
    const site={...cafe,shop};
    const plan=windowPlan(site);
    assert.equal(plan.tile,tile);
    assert.equal(plan.fitting,fitting);
    assert.deepEqual(windowPlan(site),plan);
    assert.equal(shopRoom({...site,placementMatch:'estimated-adjacent-footprint'}),null);
    assert.equal(shopRoom({...site,visualStyle:'custom'}),null);
  }
  assert.equal(shopRoom(cafe).fitting,undefined);
  const rows=[...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES,...ARTERIAL_FRONTAGES];
  assert.ok(rows.filter(s=>shopRoom(s)?.fitting).length>=200);
});
