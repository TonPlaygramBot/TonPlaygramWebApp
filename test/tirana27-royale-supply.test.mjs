import assert from 'node:assert/strict';
import {test} from 'node:test';
import {RoyaleSupply,RoyaleSupplySequence} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleSupply.mjs';
import {projectRoyaleMiniMap} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleMiniMap.mjs';

const zone={x:0,z:0,radius:47},terrain=()=>0;
const roads=[
 {a:[-20,2],b:[20,2],w:8,bridge:true},
 {a:[-20,6],b:[20,6],w:8,tunnel:true},
 {a:[-20,12],b:[28,12],w:8},
];
const world={surface:()=>.08,clearance:()=>true,move:()=>false,clear:()=>true};

test('single local crate is announced only at one minute; it falls and grants bounded benefits only once',()=>{
 const crate=new RoyaleSupply(),p={x:0,z:0,health:84,armor:90},body={y:.08,grounded:true};
 crate.step(59.99,zone,roads,world,terrain,p);assert.equal(crate.view(59.99,p,body),undefined);
 crate.step(60,zone,roads,world,terrain,p);
 const s=crate.view(60,p,body);
 assert.equal(s.status,'incoming');assert.equal(s.z,12);assert.equal(s.elevation,13);
 Object.assign(p,{x:s.x,z:s.z});assert.equal(crate.claim(p,body),false);
 crate.step(64,zone,roads,world,terrain,p);
 assert.equal(crate.view(64,p,{...body,y:7}).canClaim,false);
 assert.equal(crate.view(64,{...p,carId:'car'},body).canClaim,false);
 assert.equal(crate.view(64,p,body).canClaim,true);
 assert.equal(crate.claim(p,body),true);
 assert.deepEqual([p.health,p.armor],[100,100]);
 crate.step(67,zone,roads,world,terrain,p);
 assert.equal(crate.claim(p,body),false);assert.equal(crate.view(67,p,body),undefined);
});
test('no ineligible ground site, and an expired cache does not reappear when ring center moves',()=>{
 const p={x:0,z:0,health:100},body={y:.08,grounded:true};
 for(const blocked of [{...world,move:()=>true},{...world,surface:()=>4},{...world,clearance:()=>false}]){
  const crate=new RoyaleSupply();crate.step(60,zone,roads,blocked,terrain,p);
  assert.equal(crate.view(60,p,body),undefined);
 }
 const crate=new RoyaleSupply();crate.step(60,zone,roads,world,terrain,p);
 crate.step(61,{...zone,x:-80},roads,world,terrain,p);assert.equal(crate.view(61,p,body),undefined);
 crate.step(64,zone,roads,world,terrain,p);assert.equal(crate.view(64,p,body),undefined);
});
test('moving zone does not move the north-up map origin or player marker',()=>{
 const z={...zone,anchorX:0,anchorZ:0},p={x:0,z:0,heading:0};
 const a=projectRoyaleMiniMap(p,z),b=projectRoyaleMiniMap(p,{...z,x:12,z:-6});
 assert.deepEqual([a.x,a.y],[b.x,b.y]);assert.notEqual(a.ringX,b.ringX);assert.notEqual(a.ringY,b.ringY);
});

test('independent bonus window expires and does not consume the standard one-minute supply',()=>{
 const supply=new RoyaleSupplySequence(),p={x:0,z:0,health:40,armor:0},body={y:.08,grounded:true};
 supply.step(41.99,zone,roads,world,terrain,p);
 assert.equal(supply.view(41.99,p,body),undefined);
 supply.step(42,zone,roads,world,terrain,p);
 const bonus=supply.view(42,p,body);
 assert.equal(bonus.kind,'bonus');assert.equal(bonus.status,'incoming');
 supply.step(45,zone,roads,world,terrain,p);
 Object.assign(p,{x:bonus.x,z:bonus.z});assert.equal(supply.claim(p,body),true);
 assert.deepEqual([p.health,p.armor],[60,18]);
 assert.equal(supply.claim(p,body),false);
 supply.step(55,zone,roads,world,terrain,p);
 assert.equal(supply.view(55,p,body),undefined);
 supply.step(60,zone,roads,world,terrain,p);
 assert.equal(supply.view(60,p,body).kind,'standard');
});

test('mounts separate recoveries only on wide supported rooftop landings, never from street or air',()=>{
 const routes=[
  {id:'valid',start:{x:-12,y:0,z:0},roof:{x:0,y:6,z:0}},
  {id:'narrow',start:{x:-12,y:0,z:30},roof:{x:0,y:6,z:30}},
  {id:'blocked',start:{x:-12,y:0,z:60},roof:{x:0,y:6,z:60}}
 ];
 const roofWorld={...world,royaleRoofStairs:routes,
  surface:(x,z,below)=>below>=6&&Math.abs(x)<6&&
   (Math.abs(z)<6||Math.abs(z-30)<.25||Math.abs(z-60)<6)?6:.08,
  clearance:({z})=>Math.abs(z-60)>6
 };
 const cache=new RoyaleSupplySequence(), body={y:6,grounded:true},p={x:2.6,z:0,health:65,armor:94}, ring={x:0,z:0,radius:90};
 cache.step(1,ring,roads,roofWorld,terrain,p);
 assert.equal(cache.view(1,p,body).kind,'roof');
 assert.equal(cache.view(1,p,body).canClaim,true);
 assert.equal(cache.view(1,{...p,z:30},body),undefined);
 assert.equal(cache.view(1,{...p,z:60},body),undefined);
 for(const wrong of [{...body,y:.08},{...body,y:4},{...body,grounded:false}]){
  assert.equal(cache.view(1,p,wrong),undefined);
  assert.equal(cache.claim(p,wrong),false);
 }
 assert.equal(cache.claim({...p,carId:'x'},body),false);
 assert.equal(cache.claim({...p,aircraftId:'plane'},body),false);
 cache.step(2,{...ring,x:200},roads,roofWorld,terrain,p);
 assert.equal(cache.claim(p,body),false);
 cache.step(3,ring,roads,roofWorld,terrain,p);
 assert.equal(cache.claim(p,body),true);
 assert.deepEqual([p.health,p.armor],[89,100]);
 assert.equal(cache.claim(p,body),false);
 assert.equal(cache.view(3,p,body),undefined);
 const p2={...p,health:60};
 const other=new RoyaleSupplySequence();other.step(1,ring,roads,roofWorld,terrain,p2);
 assert.equal(other.view(1,{...p2,x:8},body).canClaim,false);
 assert.equal(other.view(1,{...p2,health:100},body).canClaim,false);
 assert.equal(other.claim({...p2,health:100},body),false);
 assert.equal(other.claim(p2,body),true);
 cache.step(60,ring,roads,roofWorld,terrain,p);
 assert.equal(cache.view(60,p,{y:.08,grounded:true}).kind,'standard');
});

test('circulating drops alternate carrier, announce each type, and keep different eligible locations',()=>{
 const supply=new RoyaleSupplySequence(),player={x:0,z:0,health:20,armor:0,inventory:{},weapon:'test',reloadAt:6,carriedSlots:['test']};
 const body={y:.08,grounded:true},sites=[];
 for(const [at,carrier,cache] of [[24,'plane','medical'],[42,'helicopter','medical'],[60,'plane','gear'],[80,'helicopter','gear']]){
  supply.step(at,zone,roads,world,terrain,player);
  const s=supply.view(at,player,body);
  assert.equal(s.status,'incoming');assert.equal(s.carrier,carrier);assert.equal(s.cache,cache);
  assert.equal(s.flyby,0);assert.equal(s.canClaim,false);
  assert.ok(sites.every(p=>Math.hypot(p.x-s.x,p.z-s.z)>=11));
  sites.push(s);
  supply.step(at+2,zone,roads,world,terrain,player);
  assert.ok(supply.view(at+2,player,body).flyby>0);
  supply.step(at+4,zone,roads,world,terrain,player);
  Object.assign(player,{x:s.x,z:s.z});
  assert.equal(supply.view(at+4,player,body).flyby,undefined);
  assert.equal(supply.claim(player,body),true);
  assert.equal(supply.claim(player,body),false);
 }
 assert.equal(Object.keys(player.inventory).length,2);
 assert.deepEqual([player.weapon,player.reloadAt,player.carriedSlots],['test',6,['test']]);
});

test('missed windows are not queued, blocked overhead never spawns, and gear is claimable at full health',()=>{
 const p={x:0,z:0,health:100,armor:100,inventory:{}}, body={y:.08,grounded:true};
 const sequence=new RoyaleSupplySequence();
 sequence.step(61,zone,roads,world,terrain,p);
 assert.equal(sequence.view(61,p,body).kind,'standard');
 const s=sequence.view(61,p,body);
 const covered=new RoyaleSupply();
 covered.step(60,zone,roads,{...world,surface:(_x,_z,y)=>y>2?8:.08},terrain,p);
 assert.equal(covered.view(60,p,body),undefined);
 sequence.step(65,zone,roads,world,terrain,p);
 Object.assign(p,{x:s.x,z:s.z});
 assert.equal(sequence.view(65,p,body).canClaim,true);
 assert.equal(sequence.claim(p,body),true);
 assert.equal(Object.keys(p.inventory).length,1);
});
