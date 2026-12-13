import assert from 'node:assert/strict';
import {test} from 'node:test';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {LOCAL_HOSTS,LOCAL_SHOPS} from '../webapp/src/games/tirana-street-life/districtShops.mjs';
import {DISTRICT_SOURCE} from '../webapp/src/games/tirana-street-life/districtShopData.mjs';
import {ARTERIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/arterialFrontageData.mjs';
import {arterialFrontageModel} from '../webapp/src/games/tirana-street-life/arterialFrontageModel.mjs';
import {facadeEdges,segmentDistance} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {inside} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';

test('local businesses retain source, host and public sign across districts',()=>{
 const used=new Set(ARTERIAL_FRONTAGES.map(s=>s.source));
 const buildings=new Map(WORLD.buildings.map(b=>[String(b.id),b]));
 assert.match(DISTRICT_SOURCE.sha256,/^[a-f0-9]{64}$/);
 assert.ok(LOCAL_SHOPS.length>=122);
 assert.ok(new Set(LOCAL_SHOPS.map(s=>s.street)).size>=85);
 for(const s of LOCAL_SHOPS){
  assert.ok(s.name.trim()&&s.street&&s.version>=1,s.id);
  assert.match(s.source,/^https:\/\/www\.openstreetmap\.org\/node\/\d+$/);
  assert.ok(!used.has(s.source),s.id);
  used.add(s.source);
  const b=buildings.get(s.buildingId);
  assert.ok(LOCAL_HOSTS.has(s.buildingId)&&b&&inside(s.px,s.pz,b.p,b.holes||[]),s.id);
  assert.ok(arterialFrontageModel(s).signs.some(sign=>sign.text===s.name),s.name);
 }
});

test('mounted windows fit the wall, face outwards and leave the centre entrance open',()=>{
 const buildings=new Map(WORLD.buildings.map(b=>[String(b.id),b]));
 for(const s of LOCAL_SHOPS){
  const edges=facadeEdges(buildings.get(s.buildingId).p);
  const edge=edges.find(e=>Math.cos(s.yaw-e.yaw)>.9999&&segmentDistance(s.x,s.z,e.a,e.b)<.132);
  assert.ok(edge,s.id);
  const u=(s.x-edge.a[0])*edge.ux+(s.z-edge.a[1])*edge.uz;
  assert.ok(Math.min(u,edge.length-u)>=s.width/2+.218,s.id);
  if(edge.length>5&&edge===edges.reduce((a,b)=>a.length>=b.length?a:b)){
   assert.ok(Math.abs(u-edge.length/2)>=s.width/2+1.598,s.id);
  }
 }
});
