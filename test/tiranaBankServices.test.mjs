import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BANK_SERVICES,ATM_MOUNTS,BANK_MOUNTS} from '../webapp/src/games/tirana-city-source/bankServiceData.mjs';
import {BUSINESS_SIGNS} from '../webapp/src/games/tirana-city-source/businessSignRegistry.mjs';
import {BUSINESS_SITES} from '../webapp/src/games/tirana-city-source/businessSites.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {facadeEdges,segmentDistance} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {pointInUrbanBounds} from '../webapp/src/games/tiranastreets/shared/urbanBounds.mjs';
import {buildStreetModel} from '../webapp/src/games/tirana-street-life/streetModels.mjs';
import {inside,bounds,spatialIndex} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';

const current=new Map(BANK_SERVICES.map(p=>[p.id,p]));
test('the OSM inventory keeps independently located ATMs separate from ATM availability',()=>{
 assert.equal(current.size,306);
 for(const s of current.values()){
  assert.ok(pointInUrbanBounds(s)&&s.version>=1);
  assert.match(s.id,/^(node|way)\/\d+$/);
 }
 assert.equal(BANK_SERVICES.filter(s=>s.category==='bank').length,162);
 assert.equal(BANK_SERVICES.filter(s=>s.category==='atm').length,128);
 assert.equal(BANK_SERVICES.filter(s=>s.atm&&s.category!=='facility').length,156);
 assert.equal(current.get('way/725968281').buildingId,current.get('node/11081913690').buildingId);
 assert.equal(current.get('node/9124938863').name,'OTP Bank');
 assert.equal(current.get('node/11386381422').category,'atm');
 assert.ok(!ATM_MOUNTS.some(s=>s.id==='node/11386381422'));
});

test('both cities support the revised full bay widths and clear all mapped road and footpath widths',()=>{
 assert.equal(ATM_MOUNTS.length,35);
 assert.equal(BANK_MOUNTS.length,119);
 for(const w of [WORLD,november]){
  const hosts=new Map(w.buildings.map(b=>[String(b.id),b]));
  const roads=spatialIndex(w.roads.filter(r=>!r.bridge&&!r.tunnel),s=>bounds([s.a,s.b]));
  for(const m of [...BANK_MOUNTS,...ATM_MOUNTS]){
   const s=current.get(m.id),b=hosts.get(m.buildingId);
   assert.ok(b,m.id);
   assert.ok(facadeEdges(b.p).some(e=>Math.abs(e.yaw-m.yaw)<1e-6&&
    segmentDistance(m.x,m.z,e.a,e.b)<1e-6&&[e.a,e.b].every(p=>Math.hypot(p[0]-m.x,p[1]-m.z)>=m.width/2+.1999)),m.id);
   assert.equal(Number(s.level||0),0);
   if(s.category==='bank')assert.ok(inside(s.x,s.z,b.p,b.holes));
   else assert.equal(s.category,'atm');
   assert.ok(Math.hypot(s.x-m.x,s.z-m.z)<=(s.category==='bank'?8:1.2),m.id);
   for(let j=0;j<=20;j++){
    const u=(j/20-.5)*m.width,x=m.x+Math.cos(m.yaw)*u+Math.sin(m.yaw)*.17,z=m.z-Math.sin(m.yaw)*u+Math.cos(m.yaw)*.17;
    assert.ok(!roads(x,z,20).some(r=>segmentDistance(x,z,r.a,r.b)<r.w/2+.04),m.id);
   }
  }
 }
});

test('one sign per corrected branch, no obsolete or duplicated gallery signs, and no invented ATM labels',()=>{
 const old=new Map(BUSINESS_SITES.sites.map(s=>[s.sourceId,s]));
 let added=0,plates=0;
 for(const m of BANK_MOUNTS){
  const matches=BUSINESS_SIGNS.filter(s=>s.sourceId===m.id);
  assert.equal(matches.length,1);
  const s=matches[0],source=current.get(m.id),previous=old.get(m.id);
  if(previous)assert.ok(m.offset<Math.hypot(previous.x-source.x,previous.z-source.z));
  else added++;
  assert.equal(source.name,s.name);
  const model=buildStreetModel(s,'storefront');
  assert.equal(model.signs[0].text,s.name);
  assert.equal(model.signs.length,s.atmPlate?2:1);
  if(s.atmPlate){plates++;assert.equal(source.atm,true);assert.equal(model.signs[1].text,'ATM');}
  for(const part of model.parts){
   assert.ok(part.p[1]+part.s[1]/2+.12<=s.height);
   assert.ok(part.p[1]-part.s[1]/2+.12>=2);
  }
 }
 assert.equal(added,5);
 assert.ok(plates>90);
 for(const id of ['node/5030917633','node/6883759787','node/4405609589','node/4568853152'])
  assert.ok(!BUSINESS_SIGNS.some(s=>s.sourceId===id));
 console.info('ATM availability plates',plates);
});
