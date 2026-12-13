import test from 'node:test';
import assert from 'node:assert/strict';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/registry.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/arterialFrontageData.mjs';
import {LOCAL_SHOPS} from '../webapp/src/games/tirana-street-life/districtShops.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {OUTDOOR_ROWS} from '../webapp/src/games/tirana-street-life/outdoorRows.mjs';
import {districtTerraces} from '../webapp/src/games/tirana-street-life/districtTerraces.mjs';
import {clearStreetPoint} from '../webapp/src/games/tiranastreets/shared/streetSafety.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {ribbonExclusion,segmentDistance} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {makeTrack,TRACKS} from '../webapp/src/games/kartroyale/simulation.mjs';

const fronts=new Map([...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES,
 ...ARTERIAL_FRONTAGES,...LOCAL_SHOPS,...NEIGHBOURHOOD.storefronts].map(f=>[f.id,f]));
const tables=districtTerraces();

test('outdoor tables are traceable to the correct host and leave shops, doors, other tables and walkways clear',()=>{
 assert.equal(tables.length,122);
 assert.equal(new Set(tables.map(p=>p.id)).size,66);
 const paths=WORLD.roads.filter(r=>r.walk&&!r.bridge&&!r.tunnel);
 for(const [i,p] of tables.entries()){
  const [id,source,v,building,x,z,yaw,fx,fz,width]=OUTDOOR_ROWS[i];
  const f=fronts.get(id);
  assert.ok(f&&!f.terrace&&!f.visualStyle&&v>0,id);
  assert.equal(f.source?.split('org/').at(-1)??f.id,source);
  assert.deepEqual([building,yaw,fx,fz,width],[f.buildingId,f.yaw,f.x,f.z,Math.max(4,f.width)]);
  assert.ok(clearStreetPoint(p,p.radius));
  assert.ok(paths.every(r=>segmentDistance(x,z,r.a,r.b)>=(r.w??2.4)/2+p.radius),id);
  assert.ok(Math.abs((x-fx)*Math.cos(yaw)-(z-fz)*Math.sin(yaw))>=p.radius+.6);
  assert.ok(tables.slice(i+1).every(q=>Math.hypot(x-q.x,z-q.z)>=2.25));
 }
});

test('each race hides furniture on the ribbon or at excluded entrances, without affecting other modes',()=>{
 for(const {id} of TRACKS){
  const blocked=ribbonExclusion(makeTrack(id));
  const allowed=tables.filter(p=>{
   const f=fronts.get(p.id);
   return !blocked(p.x,p.z,p.radius)&&!blocked(f.x,f.z,Math.max(4,f.width));
  });
  assert.deepEqual(districtTerraces(blocked),allowed,id);
 }
 assert.deepEqual(districtTerraces(()=>true),[]);
 assert.deepEqual(districtTerraces(),tables);
});

test('a bespoke table or an active counter only excludes its own pocket',()=>{
 const p=tables[0],others=tables.slice(1);
 assert.deepEqual(districtTerraces(null,[p]),others);
 assert.deepEqual(districtTerraces(null,[],[p]),others);
 assert.deepEqual(districtTerraces((x,z)=>x===p.x&&z===p.z),others);
 const host=fronts.get(p.id);
 assert.deepEqual(districtTerraces((x,z)=>x===host.x&&z===host.z),tables.filter(q=>p.id!==q.id));
});
