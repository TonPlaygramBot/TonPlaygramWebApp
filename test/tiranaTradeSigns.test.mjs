import {readFile} from 'node:fs/promises';
import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {localFoodSign,tradeSignFor,floraWallSign,TRADE_SIGN_LIMIT} from '../webapp/src/games/tirana-street-life/tradeSignStyle.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/streetLifeData.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {buildStreetModel} from '../webapp/src/games/tirana-street-life/streetModels.mjs';
const shops=[...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES];
const face={yaw:0,text:'Le Bon Tirana',p:[0,3.21,.218]};
test('exported Blender project uses a small, six-primitive GLB with both night materials and no external media',async()=>{
 const a=await readFile(new URL('../webapp/public/assets/tirana-streets/signs/night-trade-signs.glb',import.meta.url));
 assert.equal(a.toString('ascii',0,4),'glTF');assert(a.length<90000);assert.equal(a.readUInt32LE(8),a.length);
 const g=JSON.parse(a.subarray(20,20+a.readUInt32LE(12)));
 assert.equal(g.meshes.flatMap(m=>m.primitives).length,6);
 assert.equal(g.nodes.filter(n=>/^(Barber|Pharmacy)_/.test(n.name)).length,5);
 assert.equal(g.materials.filter(m=>m.emissiveFactor?.some(x=>x>0)).length,2);
 assert(g.buffers.every(b=>!b.uri));assert.equal(g.images,undefined);
});
test('pharmacy and barber mount only on matching, established public facades',()=>{
 const placements=shops.map(s=>[s,tradeSignFor(s,buildStreetModel(s,'storefront').signs[0])]).filter(([,t])=>t);
 for(const [s,t] of placements){
  assert(t.x< s.width/2);assert(t.y>=2.17);assert(t.depth<=1);
  assert.notEqual(s.placementMatch,'estimated-adjacent-footprint');
 }
 assert(placements.filter(([,t])=>t.kind==='Pharmacy').length>=20);
 assert(placements.filter(([,t])=>t.kind==='Barber').length>=4);
 assert(TRADE_SIGN_LIMIT.battery<=TRADE_SIGN_LIMIT.near);
 const b=shops.find(s=>s.name==='The Cut Barber Fredi');
 assert(buildStreetModel(b,'storefront').parts.some(p=>p.barberFallback));
 for(const s of [{name:'Farmaci',shop:'pharmacy',width:4,buildingId:'1',facadeEntrance:true},
  {name:'Sallon bukurie',shop:'hairdresser',width:4,buildingId:'1'},
  {name:'Distributor Farmacie',shop:'pharmacy',width:4,buildingId:'1'}])assert.equal(tradeSignFor(s,face),null);
});
test('food fascia preserves mapped business text, differentiates fast food and does not claim an official logo',()=>{
 assert.equal(localFoodSign({shop:'bakery'},face).caption,'FURRË & PASTIÇERI');
 assert.equal(localFoodSign({kind:'fast_food'},{...face,text:'Kebab'}).caption,'FAST FOOD');
 assert.equal(localFoodSign({shop:'florist'},{...face,text:'Flora'}),null);
 assert.equal(localFoodSign({shop:'bakery',visualStyle:'authored'},face),null);
 assert(shops.filter(s=>localFoodSign(s,buildStreetModel(s,'storefront').signs[0])?.caption==='FAST FOOD').length>=30);
});
test('Flora sign attaches to only its known building edge, not to missing or moved geometry',()=>{
 const a=[-366.83,-242.08],b=[-359.89,-251.81];
 const g={buildings:[{id:'478329155',p:[a,b]}]};
 const f=floraWallSign(g);
 assert.equal(f.signs[0].text,'Kafe Flora');
 assert(Math.hypot(f.x-(a[0]+b[0])/2,f.z-(a[1]+b[1])/2)<.2);
 assert.equal(floraWallSign({buildings:[]}),null);
 assert.equal(floraWallSign({buildings:[{id:'478329155',p:[b]}]}),null);
});
