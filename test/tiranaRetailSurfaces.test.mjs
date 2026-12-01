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

test('three derived CC0 maps are bounded and provenance matches packaged bytes',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {createHash}=await import('node:crypto');
 const base=new URL('../webapp/public/assets/tirana-streets/materials/',import.meta.url);
 const manifest=JSON.parse(await readFile(new URL('storefront-scan-sources.json',base),'utf8'));
 assert.equal(manifest.license,'CC0-1.0');assert.equal(manifest.maps.length,3);
 assert.match(manifest.source,/polyhaven\.com\/a\/plastered_wall_02$/);
 let total=0;
 for(const m of manifest.maps){
  const buf=await readFile(new URL(m.file,base));
  assert.equal(buf.toString('ascii',8,12),'WEBP');
  assert.equal(buf.length,m.bytes);total+=m.bytes;
  assert.equal(createHash('sha256').update(buf).digest('hex'),m.sha256);
 }
 assert.ok(total<24_000);
});

test('only an existing qualifying awning strip receives warm light, without moving the fixture',()=>{
 const same=buildStreetModel({...row,shallowMount:true},'storefront');
 const asLamp=buildStreetModel(row,'storefront').parts.filter(p=>p.awningGlow);
 const strip=buildStreetModel({...row,placementMatch:'estimated-adjacent-footprint'},'storefront').parts.find(p=>p.color===0xffe1b0);
 assert.equal(asLamp.length,1);
 assert.deepEqual({...asLamp[0],awningGlow:undefined},{...strip,awningGlow:undefined});
 assert.ok(!same.parts.some(p=>p.awningGlow));
 assert.ok(!buildStreetModel({...row,kind:'jewelry'},'storefront').parts.some(p=>p.awningGlow));
 assert.ok(!buildStreetModel(row,'store-detail').parts.some(p=>p.awningGlow));
});
