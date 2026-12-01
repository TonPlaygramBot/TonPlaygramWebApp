import assert from 'node:assert/strict';
import {test} from 'node:test';
import {businessFrontageSites} from '../webapp/src/games/tirana-city-source/businessFrontages.mjs';
import {BUSINESS_SIGNS} from '../webapp/src/games/tirana-city-source/businessSignRegistry.mjs';
import {REFERENCE_BUILDINGS} from '../webapp/src/games/tirana-city-source/profiles.mjs';
import {signReferenceFor} from '../webapp/src/games/tirana-street-life/signReferences.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/registry.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {EAST} from '../webapp/src/games/tirana-east/data.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {facadeEdges} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {buildStreetModel} from '../webapp/src/games/tirana-street-life/streetModels.mjs';
import {ribbonExclusion} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';

const originals=new Map(BUSINESS_SIGNS.map(s=>[s.id,s]));
const occupied=new Set([...Object.keys(REFERENCE_BUILDINGS),...[...STREET_LIFE.storefronts,...NEIGHBOURHOOD.storefronts,...EAST.storefronts].map(s=>String(s.buildingId))]);
const plan=(blocked)=>businessFrontageSites(BUSINESS_SIGNS,WORLD,occupied,signReferenceFor,blocked);
const results=plan(),changed=results.filter(s=>s.facadeEntrance);

test('real business registry retains identity, placement owners and unique frontage per building',()=>{
 assert.equal(results.length,BUSINESS_SIGNS.length);
 assert.ok(changed.length>=55);
 assert.equal(new Set(changed.map(s=>s.buildingId)).size,changed.length);
 for(const site of results){
  if(!site.facadeEntrance){assert.equal(site,originals.get(site.id));continue;}
  const old=originals.get(site.id),b=WORLD.buildings.find(b=>String(b.id)===String(site.buildingId));
  assert.equal(site.name,old.name);assert.equal(site.sourceId,old.sourceId);assert.equal(site.buildingId,old.buildingId);
  assert.ok(!occupied.has(String(site.buildingId))&&!signReferenceFor(site.name));
  assert.ok(Math.hypot(old.x-site.x,old.z-site.z)<=1.4+.00001);
  assert.ok(facadeEdges(b.p).some(e=>{
   const dx=site.x-e.a[0],dz=site.z-e.a[1],u=e.ux*dx+e.uz*dz;
   return Math.abs(e.nx*dx+e.nz*dz)<1e-5&&u>=site.width/2&&e.length-u>=site.width/2&&e.yaw===site.yaw;
  }));
 }
 assert.ok(changed.some(x=>x.name==='Hotel Vila 15'));
 assert.ok(changed.some(x=>x.name==='Arté Boutique Hotel'));
 assert.ok(changed.some(x=>x.name==='Hotel Capital Bruçi'));
 assert.ok(changed.filter(x=>x.category==='bank').length>=4);
 console.info('Wall-mounted named storefronts',changed.length,changed.filter(x=>x.category==='bank').map(x=>x.name));
});

test('track clearance keeps existing identity and suppresses the new entrance, without mutating source',()=>{
 const at=changed.find(x=>x.name==='Arté Boutique Hotel');
 const track={width:8,points:[{x:at.x-10,z:at.z},{x:at.x+10,z:at.z},{x:at.x+10,z:at.z+15},{x:at.x-10,z:at.z+15}]};
 const blocked=plan(ribbonExclusion(track));
 assert.equal(blocked.find(x=>x.id===at.id),originals.get(at.id));
 assert.equal(at,results.find(x=>x.id===at.id));
});

test('entry models add a single legible identity with bounded geometry and no trade-mark artwork',()=>{
 for(const s of changed){
  const m=buildStreetModel(s,'storefront');
  assert.equal(m.signs.length,1);
  assert.equal(m.signs[0].text,s.name);assert.ok(m.signs[0].plain);
  assert.ok(['HOTEL','SHËRBIME','QENDËR TREGTARE'].includes(m.signs[0].caption));
  assert.ok(m.parts.length>=12&&m.parts.length<=24);
  for(const p of m.parts)assert.ok(p.shape==='box'&&p.p[2]+p.s[2]/2<=.18&&p.p[1]-p.s[1]/2>=0);
  assert.ok(m.parts.some(p=>p.s[1]>2.3));
 }
});

test('existing shop families retain their names and ownership but have distinct door/window layout',()=>{
 const sample=(shop,kind='shop')=>buildStreetModel({name:'Mapped name',id:'test',x:0,z:0,width:4.5,yaw:0,kind,shop},'storefront');
 const pharma=sample('chemist'),retail=sample('clothes'),grocery=sample('supermarket'),phone=sample('mobile_phone');
 assert.equal(pharma.parts.filter(p=>p.shape==='glass').length,3);
 assert.equal(grocery.parts.filter(p=>p.shape==='glass').length,3);
 assert.equal(retail.parts.filter(p=>p.shape==='glass').length,2);
 for(const m of [pharma,retail,grocery,phone])assert.equal(m.signs[0].text,'Mapped name');
 assert.notDeepEqual(pharma.parts,grocery.parts);
 assert.notDeepEqual(retail.parts,phone.parts);
 assert.equal(buildStreetModel({id:'s',name:'Kept legacy',kind:'building-sign',width:3,mountHeight:3,signHeight:.5},'storefront').parts.length,0);
});
