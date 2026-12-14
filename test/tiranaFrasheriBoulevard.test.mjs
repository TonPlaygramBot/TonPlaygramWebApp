import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {CANOPY_TREES} from '../webapp/src/games/tirana-street-life/canopyRegistry.mjs';
import {MAPPED_PARKS} from '../webapp/src/games/tirana-environment/mappedAmenitiesCore.mjs';
import {roofClearance} from '../webapp/src/games/tirana-city-source/housingCore.mjs';
import {frasheriParkFeatures,FRASHERI_PARK_ID} from '../webapp/src/games/tirana-environment/frasheriPark.mjs';
import {LAGUNA_FRONT_EDGE,LAGUNA_INTERSECTION,LAGUNA_BOULEVARD_ID,BAR_WEST_ID,boulevardStorefronts} from '../webapp/src/games/tirana-street-life/boulevardBusinesses.mjs';
import {buildStreetModel} from '../webapp/src/games/tirana-street-life/streetModels.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/streetLifeData.mjs';

const features=(world=WORLD,trees=CANOPY_TREES,excluded)=>frasheriParkFeatures(MAPPED_PARKS,world,trees,excluded);
const park=MAPPED_PARKS.find(s=>s.id===FRASHERI_PARK_ID);
const existingLaguna=STREET_LIFE.storefronts.find(s=>s.id===LAGUNA_BOULEVARD_ID);

test('Laguna service wall points to the actual road junction and not into the mapped building',()=>{
 const fit=boulevardStorefronts([existingLaguna])[0];
 const host=WORLD.buildings.find(s=>s.id===fit.buildingId);
 const [a,b]=LAGUNA_FRONT_EDGE;
 assert.ok(host.p.some((p,i)=>String(p)===String(a)&&String(host.p[(i+1)%host.p.length])===String(b)));
 const via=WORLD.roads.filter(r=>[r.a,r.b].some(p=>String(p)===String(LAGUNA_INTERSECTION)));
 assert.ok(via.some(r=>r.name==='Bulevardi Dëshmorët e Kombit'));
 assert.ok(via.some(r=>r.name==='Bulevardi Bajram Curri'));
 const dx=LAGUNA_INTERSECTION[0]-fit.x,dz=LAGUNA_INTERSECTION[1]-fit.z;
 const nx=Math.sin(fit.yaw),nz=Math.cos(fit.yaw);
 assert.ok((dx*nx+dz*nz)/Math.hypot(dx,dz)>.97);
 assert.equal(roofClearance(fit.x,fit.z,host.p),0);
 assert.equal(fit.buildingId,existingLaguna.buildingId);
 assert.deepEqual(fit.point,existingLaguna.point);
 assert.ok(roofClearance(fit.x-nx*.25,fit.z-nz*.25,host.p)>.04);
 assert.equal(buildStreetModel(fit,'storefront').parts.filter(p=>p.shape==='glass').length,2);
});

test('West faces Frashëri park with a separate awning, outdoor seating and clear aisle',()=>{
 const storefronts=boulevardStorefronts([existingLaguna]);
 const west=storefronts.find(s=>s.id===BAR_WEST_ID);
 assert.deepEqual(west.point,[65.413,529.661]);
 const model=buildStreetModel(west,'storefront');
 assert.equal(model.signs[0].text,'BAR WEST');
 assert.equal(model.parts.filter(p=>p.shape==='glass').length,2);
 const canopies=model.parts.filter(p=>p.shape==='cone');
 assert.equal(canopies.length,2);
 assert.ok(canopies.every(p=>p.color===0xe7dac1&&p.s[1]<.20));
 const planters=model.parts.filter(p=>p.color===0xe0dfd6);
 assert.equal(planters.length,8);
 const roof=model.parts.find(p=>p.pitch&&p.s[2]>3);
 assert.ok(roof&&roof.s[0]>8.9&&roof.p[1]>2.5);
 const tables=model.parts.filter(p=>p.color===0x976342);
 assert.equal(tables.length,12);
 assert.equal(model.parts.filter(p=>p.color===0x313837).length,24);
 assert.equal(new Set(tables.map(p=>p.p[2])).size,3);
 assert.ok(planters.every(p=>Math.abs(p.p[0])-p.s[0]/2>1.5&&Math.abs(p.p[0])+p.s[0]/2<west.width/2));
 assert.ok(planters.every(p=>p.p[2]-p.s[2]/2>0.9&&p.p[2]+p.s[2]/2<7.3));
 assert.equal(boulevardStorefronts(storefronts).filter(s=>s.id===BAR_WEST_ID).length,1);
});

test('one compact court and one play pad fit inside the mapped park clear of existing routes and trees',()=>{
 const visible=features();
 assert.deepEqual(visible.map(p=>p.kind),['court','playground']);
 for(const p of visible){
  assert.ok(roofClearance(p.x,p.z,park.ring)>p.radius+.32);
  assert.ok(CANOPY_TREES.every(t=>Math.hypot(p.x-t.x,p.z-t.z)>=p.radius+.8));
  assert.ok(Math.hypot(p.x-park.furnishingAnchor.x,p.z-park.furnishingAnchor.z)>=p.radius+1.04);
 }
 const [court,play]=visible;
 assert.ok(Math.hypot(court.x-play.x,court.z-play.z)>court.radius+play.radius);
});

test('court and playground are skipped independently for racing clearance or future path/tree conflict',()=>{
 const [court,play]=features();
 assert.deepEqual(features(WORLD,CANOPY_TREES,(x,z,r)=>x===court.x&&z===court.z&&r===court.radius),[play]);
 assert.deepEqual(features({...WORLD,roads:[...WORLD.roads,{a:[court.x-5,court.z],b:[court.x+5,court.z],w:3}]},CANOPY_TREES),[play]);
 assert.deepEqual(features(WORLD,[...CANOPY_TREES,play]),[court]);
 assert.deepEqual(frasheriParkFeatures([{...park,ring:null}],WORLD,CANOPY_TREES),[]);
});
