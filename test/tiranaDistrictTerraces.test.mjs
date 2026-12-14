import test from 'node:test';
import assert from 'node:assert/strict';
import {STREET_LIFE} from '../webapp/src/games/tirana-street-life/registry.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGES} from '../webapp/src/games/tirana-street-life/arterialFrontageData.mjs';
import {LOCAL_SHOPS} from '../webapp/src/games/tirana-street-life/districtShops.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {COURTYARD_ROWS,OUTDOOR_ROWS} from '../webapp/src/games/tirana-street-life/outdoorRows.mjs';
import {courtyardTerraces,districtTerraces} from '../webapp/src/games/tirana-street-life/districtTerraces.mjs';
import {reviewedRetailSites} from '../webapp/src/games/tirana-street-life/reviewedRetailSites.mjs';
import {terraceClearance,curbConflict} from '../webapp/src/games/tirana-street-life/terraceClearance.mjs';
import {clearStreetPoint} from '../webapp/src/games/tiranastreets/shared/streetSafety.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {ribbonExclusion,segmentDistance} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {makeTrack,TRACKS} from '../webapp/src/games/kartroyale/simulation.mjs';

const central=reviewedRetailSites([...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES]);
const arterial=reviewedRetailSites([...ARTERIAL_FRONTAGES,...LOCAL_SHOPS]);
const regional=reviewedRetailSites(NEIGHBOURHOOD.storefronts);
const fronts=new Map([...central,...arterial,...regional].map(f=>[f.id,f]));
const clearance=terraceClearance(central,arterial,regional);
const tables=districtTerraces();

test('outdoor tables are traceable to the correct host and leave shops, doors, other tables and walkways clear',()=>{
 assert.equal(tables.length,131);
 assert.equal(new Set(tables.map(p=>p.id)).size,61);
 const paths=WORLD.roads.filter(r=>r.walk&&!r.bridge&&!r.tunnel);
 for(const [i,p] of tables.entries()){
  const [id,source,v,building,x,z,yaw,fx,fz,width]=OUTDOOR_ROWS[i];
  const f=fronts.get(id);
  assert.ok(f&&!f.terrace&&!f.visualStyle&&v>0,id);
  assert.equal(f.source?.split('org/').at(-1)??f.id,source);
  assert.deepEqual([building,yaw,fx,fz,width],[f.buildingId,f.yaw,f.x,f.z,Math.max(4,f.width)]);
  assert.ok(clearStreetPoint(p,p.radius));
  assert.ok(!clearance.blocked(x,z,p.radius),id);
  assert.ok(paths.every(r=>segmentDistance(x,z,r.a,r.b)>=(r.w??2.4)/2+p.radius),id);
  assert.ok(Math.abs((x-fx)*Math.cos(yaw)-(z-fz)*Math.sin(yaw))>=p.radius+.6);
  assert.ok(tables.slice(i+1).every(q=>Math.hypot(x-q.x,z-q.z)>=2.25));
 }
});

test('stale rows and café decks on the inner pavement no longer reserve scenery',()=>{
 const [id,,,host,,,,x,z]=OUTDOOR_ROWS[0];
 const allow=(...args)=>args[0]!==id&&clearance.matches(...args);
 assert.deepEqual(districtTerraces(null,[],[],allow),tables.filter(t=>t.id!==id));
 assert.ok(!clearance.matches(id,host,x+.1,z,OUTDOOR_ROWS[0][6]));
 // Previously admitted deck at Back Home on Rruga Shenasi Dishnica.
 assert.ok(curbConflict(482.30,-238.44,1.05));
 assert.ok(!tables.some(t=>Math.hypot(t.x-482.30,t.z+238.44)<.02));
 // Patio seating is not proof of kerbside tables.
 assert.ok(!tables.some(t=>t.id==='node/4527199791'));
 assert.ok(!courtyardTerraces().some(t=>t.id==='node/10101347145'));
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

test('bespoke tables and active counters exclude only the pockets inside their own clearance',()=>{
 // A counter reserves more space than a table. Check isolated sites and
 // rows where one counter overlaps another table at the same venue.
 const removed=new Set();
 for(const p of tables){
  const others=tables.filter(q=>q!==p);
  assert.deepEqual(districtTerraces(null,[p]),others);
  const afterCounter=tables.filter(q=>Math.hypot(q.x-p.x,q.z-p.z)>=1.4+q.radius);
  removed.add(tables.length-afterCounter.length);
  assert.deepEqual(districtTerraces(null,[],[p]),afterCounter);
  assert.deepEqual(districtTerraces((x,z)=>x===p.x&&z===p.z),others);
  const host=fronts.get(p.id);
  assert.deepEqual(districtTerraces((x,z)=>x===host.x&&z===host.z),tables.filter(q=>p.id!==q.id));
 }
 assert.ok(removed.has(1)&&removed.has(2));
});

test('expanded terraces respect the same hosting limits and point venues have clear standalone seats',()=>{
 const standalone=courtyardTerraces(null,tables);
 assert.equal(standalone.length,31);
 assert.equal(new Set(standalone.map(p=>p.id)).size,standalone.length);
 const paths=WORLD.roads.filter(r=>r.walk&&!r.bridge&&!r.tunnel);
 for(const [i,p] of standalone.entries()){
  const [id,version,x,z,yaw,kind,name]=COURTYARD_ROWS[i];
  assert.ok(id.startsWith('node/')&&version>0&&kind&&name);
  assert.deepEqual([p.id,p.x,p.z,p.yaw,p.buildingId],[id,x,z,yaw,'']);
  assert.ok(clearStreetPoint(p,p.radius));
  assert.ok(!clearance.blocked(x,z,p.radius),id);
  assert.ok(paths.every(r=>segmentDistance(x,z,r.a,r.b)>=(r.w??2.4)/2+p.radius),id);
  assert.ok([...tables,...standalone.slice(i+1)].every(q=>Math.hypot(x-q.x,z-q.z)>=2.25));
 }
 const counts=new Map();
 for(const p of tables)counts.set(p.id,1+(counts.get(p.id)??0));
 assert.equal(Math.max(...counts.values()),4);
 const first=standalone[0];
 assert.deepEqual(courtyardTerraces(null,[first]),standalone.slice(1));
 assert.deepEqual(courtyardTerraces(null,[],[first]),standalone.slice(1));
 for(const {id} of TRACKS){
  const blocked=ribbonExclusion(makeTrack(id));
  assert.deepEqual(courtyardTerraces(blocked),standalone.filter(p=>!blocked(p.x,p.z,p.radius)));
 }
});
