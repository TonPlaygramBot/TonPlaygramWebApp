import test from 'node:test';
import assert from 'node:assert/strict';
import {cafeTerraceSites,cafeFabric} from '../webapp/src/games/tirana-street-life/outdoorCafeCore.mjs';
import {isArtistiTerraceSite} from '../webapp/src/games/tirana-street-life/artistiTerrace.mjs';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/streetLifeData.mjs';
import {MAPPED_TREES} from '../webapp/src/games/tirana-city-source/registry.mjs';
import {clearStreetPoint} from '../webapp/src/games/tiranastreets/shared/streetSafety.mjs';
import {pointInUrbanBounds} from '../webapp/src/games/tiranastreets/shared/urbanBounds.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {ribbonExclusion,segmentDistance} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {makeTrack,TRACKS} from '../webapp/src/games/kartroyale/simulation.mjs';

const rules={
 clear:(q,pad)=>pointInUrbanBounds(q,pad)&&clearStreetPoint(q,pad),
 avoid:(x,z,pad)=>STREET_LIFE.stops.some(s=>Math.hypot(x-s.x,z-s.z)<pad+1.3)||
  MAPPED_TREES.some(t=>Math.hypot(x-t.x,z-t.z)<pad+.45),
 walks:WORLD.roads
};

test('verified café pockets leave mapped footpaths, doors and all race ribbons clear',()=>{
 const stores=STREET_LIFE.storefronts.filter(s=>pointInUrbanBounds(s,4)&&!isArtistiTerraceSite(s));
 const active=cafeTerraceSites(stores,rules);
 assert.equal(active.length,24);
 const paths=WORLD.roads.filter(r=>r.walk&&!r.bridge&&!r.tunnel);
 for(const site of active){
  const {x,z,radius}=site;
  assert.ok(paths.every(r=>segmentDistance(x,z,r.a,r.b)>=r.w/2+radius));
  assert.ok(rules.clear(site,radius)&&!rules.avoid(x,z,radius));
  const door=stores.find(s=>s.id===site.id);
  const offset=(x-door.x)*Math.cos(door.yaw)-(z-door.z)*Math.sin(door.yaw);
  assert.ok(Math.abs(offset)-radius>=.6);
 }
 assert.ok(new Set(active.map(site=>cafeFabric(site.id))).size>=4);
 for(const {id} of TRACKS){
  const blocked=ribbonExclusion(makeTrack(id));
  for(const site of active)assert.equal(blocked(site.x,site.z,site.radius),false,id+' '+site.id);
 }
});

test('a blocked forecourt can move back, but never onto a path or track',()=>{
 const store={id:'fixture',terrace:true,buildingId:'host',width:4,x:0,z:0,yaw:0,kind:'cafe'};
 const walks=[{walk:true,a:[-10,4],b:[10,4],w:2}];
 const placed=cafeTerraceSites([store],{clear:()=>true,walks});
 assert.equal(placed.length,1);
 assert.ok(placed[0].z+placed[0].radius<=3);
 assert.deepEqual(cafeTerraceSites([store],{clear:()=>true,walks,blocked:(x,z)=>z<2}),[]);
 assert.deepEqual(cafeTerraceSites([{...store,x:NaN}],{clear:()=>true}),[]);
});
