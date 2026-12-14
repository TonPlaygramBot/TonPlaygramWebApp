import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNativeModel } from '../webapp/src/games/tirana-landmarks/nativeModels.mjs';
import { boulevardStorefronts, LAGUNA_BOULEVARD_ID, BAR_WEST_ID, TOWER_SUSHI } from '../webapp/src/games/tirana-street-life/boulevardBusinesses.mjs';
import { buildStreetModel } from '../webapp/src/games/tirana-street-life/streetModels.mjs';

test('Pyramid colour rooms remain present on both model levels; small budget and no asset fetch',()=>{
 for(const lod of ['near','far']){
  const p=buildNativeModel('pyramid',lod);
  assert.equal(p.meshes.length,5);
  for(const color of ['coral','blue','gold']){
   const positions=p.meshes.find(m=>m.material===color).positions;
   assert.ok(positions.some((v,i)=>i%3===1&&v>19));
   assert.ok(positions.some((v,i)=>i%3===1&&v<5.5));
  }
  assert.ok(p.triangles<(lod==='near'?4400:1250),p.triangles);
 }
});

test('only the exact Laguna kiosk is restyled; Bar West mapped point resolves once',()=>{
 const exact={id:LAGUNA_BOULEVARD_ID,name:'Laguna',x:53.111,z:455.621,width:4.8};
 const other={...exact,id:'node/4464777460'};
 const sites=boulevardStorefronts([exact,other]);
 assert.deepEqual(sites[1],other);
 assert.notEqual(sites[0],exact);
 const west=sites[2];
 assert.equal(west.id,BAR_WEST_ID);
 assert.equal(west.buildingId,'pavilion/bar-west');
 assert.equal(TOWER_SUSHI.buildingId,'295492165');
 assert.ok(Math.hypot(TOWER_SUSHI.x-67.93,TOWER_SUSHI.z-528.55)<.01);
 const sushi=buildStreetModel(TOWER_SUSHI,'storefront');
 assert.deepEqual(sushi.signs.map(s=>s.text),['AMO SUSHI']);
 assert.ok(sushi.parts.every(p=>!p.westFurniture&&p.p[2]+p.s[2]/2<.35));
 assert.deepEqual(west.point,[65.413,529.661]);
 assert.ok(west.z<TOWER_SUSHI.z-9&&Math.hypot(west.x-west.point[0],west.z-west.point[1])<12);
 const stale={...west,buildingId:TOWER_SUSHI.buildingId,x:TOWER_SUSHI.x,z:TOWER_SUSHI.z};
 assert.deepEqual(boulevardStorefronts([stale]),[west]);
 assert.equal(boulevardStorefronts(sites).length,3);
});

test('kiosk and terrace use distinct authentic silhouettes and the existing shared atlas',()=>{
 const [laguna,west]=boulevardStorefronts([{id:LAGUNA_BOULEVARD_ID,name:'Laguna',x:53.111,z:455.621,width:4.8}]);
 const kiosk=buildStreetModel(laguna,'storefront'), terrace=buildStreetModel(west,'storefront');
 assert.equal(kiosk.signs[0].text,'Laguna  ·  PIZZA & ICE CREAM');
 assert.equal(kiosk.parts.some(p=>p.shape==='glass'),true);
 assert.ok(kiosk.parts.every(p=>p.p[1]+p.s[1]/2<3.25));
 assert.equal(terrace.signs[0].text,'BAR WEST');
 assert.equal(terrace.parts.filter(p=>p.shape==='cone').length,2);
 for(const model of [kiosk,terrace]){
  assert.ok(model.parts.length<(model===kiosk?45:135));
  assert.ok(model.parts.every(p=>p.p.every(Number.isFinite)&&p.s.every(s=>s>0)));
 }
});
