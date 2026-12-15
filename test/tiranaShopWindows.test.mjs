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

test('near-window stock follows the recorded trade and keeps offices and bespoke entrances clear',()=>{
  const uses=['cafe','restaurant','bakery','greengrocer','supermarket','pharmacy','barber','bar'];
  for(const [cell,shop] of uses.entries()) {
    const site={...cafe,shop,name:'Do not classify from the shop name'};
    assert.equal(windowPlan(site).showcase,cell);
    assert.equal(windowPlan(site,buildStreetModel(site,'storefront').parts).showcase,cell);
  }
  const chemist=windowPlan({...cafe,shop:'chemist'});
  assert.equal(chemist.tile,7);
  assert.equal(chemist.showcase,5);
  assert.equal(chemist.shelvesOnly,true);
  assert.equal(windowPlan({...cafe,shop:'pharmacy'}).shelvesOnly,undefined);
  assert.equal(windowPlan({...cafe,shop:'office'}).showcase,undefined);
  assert.equal(windowPlan({...cafe,shop:'mobile_phone'}).showcase,10);
  assert.equal(windowPlan({...cafe,shop:'camera'}).showcase,undefined);
  assert.equal(windowPlan({...cafe,id:'node/12779107687'}).showcase,undefined);
  assert.equal(windowPlan({...cafe,visualStyle:'laguna-kiosk'},undefined,{tile:5,flip:false}).showcase,undefined);
  assert.equal(windowPlan(cafe,[{shape:'glass',p:[0,1,0],s:[2,2,.1]}]).showcase,undefined);
  const market={...cafe,kind:'supermarket',shop:'supermarket'};
  assert.equal(windowPlan(market,regionalMarketFrontage(market,4.2).parts).showcase,4);
});

test('retail plan uses stable palettes, respects one-off displays and never gives florists cafe furniture',()=>{
  const palettes=new Set();
  for (const [index,kind] of ['clothes','shoes','mobile_phone','electronics','florist','beauty','books','jewelry'].entries()) {
    const s={...cafe,kind,shop:null};
    const planned=windowPlan(s);
    assert.equal(planned.showcase,index+8);
    assert.equal(planned.tile>5,true);
    assert.deepEqual(planned,windowPlan({...s,name:'Other',x:10,z:-20}));
    assert.equal(windowPlan(s,buildStreetModel(s,'storefront').parts).showcase,index+8);
    assert.equal(windowPlan(s,undefined,{tile:9,fitting:4,flip:true}).showcase,undefined);
    assert.equal(windowPlan({...s,facadeEntrance:true}),undefined);
    assert.equal(windowPlan({...s,placementMatch:'estimated-adjacent-footprint'}),undefined);
  }
  for(const site of [...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES,...ARTERIAL_FRONTAGES]) {
    const plan=windowPlan(site);
    if (plan?.showcase>=8) palettes.add(plan.palette);
  }
  assert.deepEqual([...palettes].sort(),[0,1,2,3]);
});

for (const page of [0,1,2,3]) test('procedural atlas '+page+' renders stock and a counter per trade, with transparent borders',async()=>{
  const {shopDisplaySVG}=await import('../webapp/src/games/tirana-street-life/shopDisplayArt.mjs');
  const {createRequire}=await import('node:module');
  const sharp=createRequire(new URL('../webapp/package.json',import.meta.url))('sharp');
  const svg=shopDisplaySVG(page);
  assert.equal(svg,shopDisplaySVG(page));
  if(page) assert.notEqual(svg,shopDisplaySVG());
  assert.doesNotMatch(svg,/href=|<image|<script|NaN|undefined/);
  const {data,info}=await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  assert.deepEqual([info.width,info.height,info.channels],[1024,1024,4]);
  const counts=new Uint32Array(16);
  for(let y=0;y<1024;y++)for(let x=0;x<1024;x++){
    const alpha=data[(y*1024+x)*4+3];
    if(!alpha) continue;
    const u=x%256,v=y%256;
    if (u<8||u>=248||v<8||v>=248) assert.fail('unprotected edge at '+x+','+y);
    counts[(y>>8)*4+(x>>8)]++;
  }
  for(const [index,pixels] of counts.entries())assert.ok(pixels>3000,'missing display cell '+index);
});

test('trade windows are driven by the recorded use and share an unbranded fallback',()=>{
  for(const [slot,shop] of ['bicycle','hardware','appliance','laundry','paint','lighting','houseware','sports'].entries()){
    const site={...cafe,shop};
    const plan=windowPlan(site,buildStreetModel(site,'storefront').parts);
    assert.equal(plan.workshop,slot);
    assert.equal(plan.showcase,undefined);
    assert.equal(plan.tile,11);
    assert.equal(plan.etching,undefined);
    assert.equal(plan.palette,windowPlan({...site,name:'Other name'}).palette);
    assert.equal(shopRoom({...site,facadeEntrance:true}),null);
    assert.equal(shopRoom({...site,visualStyle:'custom'}),null);
    assert.equal(shopRoom({...site,placementMatch:'estimated-adjacent-footprint'}),null);
    assert.equal(windowPlan(site,undefined,{tile:7,flip:false}).workshop,undefined);
  }
  const mounted=STREET_LIFE.storefronts.find(site=>site.id==='node/4464782049');
  assert.equal(windowPlan(mounted).shelvesOnly,true);
  assert.equal(windowPlan({...mounted,id:'another-bike'}).shelvesOnly,undefined);
  const generic=windowPlan({...cafe,shop:'retail',name:'Bicycle'});
  assert.equal(generic.workshop,undefined);
  assert.equal(generic.showcase,undefined);
  assert.equal(generic.tile,11);
  const sites=[...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES,...ARTERIAL_FRONTAGES];
  assert.ok(sites.filter(site=>shopRoom(site)?.workshop!==undefined).length>70);
});
