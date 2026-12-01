import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildStreetModel,retailSurfaceEligible} from '../webapp/src/games/tirana-street-life/streetModels.mjs';
const row={id:'store',name:'Dyqan',x:0,z:0,yaw:0,buildingId:'host',kind:'bakery',width:4};
test('recess, stone and shutter preserve sign transform and do not cover the door',()=>{
 const stock=buildStreetModel({...row,placementMatch:'estimated-adjacent-footprint'},'storefront');
 const rev=buildStreetModel(row,'storefront');
 const surfaces=rev.parts.filter(p=>p.surface!==undefined);
 assert.deepEqual(surfaces.map(p=>p.surface),[0,1]);
 assert.deepEqual(stock.signs,rev.signs);
 assert.ok(surfaces.every(p=>p.p[0]+p.s[0]/2<row.width*.30-row.width*.27/2));
 assert.ok(surfaces.every(p=>p.p[2]<.346&&p.p[0]-p.s[0]/2>-row.width/2));
 const newest=rev.parts.find(p=>p.shape==='glass'&&p.p[0]===row.width*.30);
 assert.equal(newest.p[2],.199);
});
test('no texture on estimated, original bespoke or alternate passes',()=>{
 for(const patch of [{buildingId:null},{width:1.7},{facadeEntrance:true},{visualStyle:'authored'},{kind:'building-sign'},{kind:'kiosk'},{placementMatch:'estimated-adjacent-footprint'}]){
   assert.ok(!retailSurfaceEligible({...row,...patch},'storefront'));
 }
 assert.ok(!retailSurfaceEligible(row,'store-detail'));
 assert.ok(!buildStreetModel(row,'store-detail').parts.some(p=>p.surface!==undefined));
});
