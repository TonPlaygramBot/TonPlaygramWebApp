import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CITY_COMPLETION} from '../webapp/src/games/tirana-city-completion/data.mjs';
import {STREET_DETAILS} from '../webapp/src/games/tirana-street-detail/sharedRoadDetails.mjs';
import {PAINTED_CROSSINGS,NODE_ZEBRAS} from '../webapp/src/games/tirana-street-detail/nodeZebraData.mjs';
import {ROAD_BANDS} from '../webapp/src/games/tirana-street-detail/roadBandData.mjs';
import {touchesCrossing} from '../webapp/src/games/tirana-street-detail/nodeZebras.mjs';
import {spatialIndex} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';

test('the full city adds paired crossings and road bands on exact archive nodes without covering older paint',t=>{
 const {decals}=STREET_DETAILS;
 const source=new Map([...PAINTED_CROSSINGS,...ROAD_BANDS].map(([node,...data])=>[node,data]));
 const pairs=decals.filter(p=>p.kind==='marked-walk');
 const bumps=decals.filter(p=>p.kind==='road-bump');
 const strips=decals.filter(p=>p.kind==='rumble-strip');
 const streets=new Set(pairs.map(p=>source.get(p.node)[2]));
 const runs=new Map(pairs.map(p=>[p.node,p.reserved]));
 t.diagnostic(JSON.stringify({runs:runs.size,streets:streets.size,bumps:bumps.length,strips:strips.length}));
 assert.equal(source.size,328);
 // Gramoz Pashko is mapped as both a zebra and a bump. Never draw a second
 // crossing or profile over that source, regardless of the underlying tags.
 const zebraIds=new Set(NODE_ZEBRAS.map(([node])=>node));
 assert.deepEqual(ROAD_BANDS.filter(([node])=>zebraIds.has(node)).map(([node])=>node),['4621152918']);
 for(const [node] of PAINTED_CROSSINGS)assert.ok(!zebraIds.has(node));
 for(const p of [...pairs,...bumps,...strips])assert.ok(!zebraIds.has(p.node));
 assert.equal(runs.size,122);
 assert.equal(streets.size,85);
 assert.equal(bumps.length,27);
 assert.equal(strips.length,9);
 for(const [node,c] of runs){
  const pair=pairs.filter(p=>p.node===node);
  assert.equal(pair.length,2);
  const [a,b]=pair;
  assert.equal(a.reserved,b.reserved);
  assert.ok(Math.abs(a.x+b.x-2*c.x)<1e-6);
  assert.ok(Math.abs(a.z+b.z-2*c.z)<1e-6);
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>2);
 }
 const sites=[...runs.values(),...bumps.map(b=>b.reserved),...strips.map(s=>s.reserved)];
 for(const p of [...pairs,...bumps,...strips]){
  const [x,z]=source.get(p.node);
  assert.equal(p.reserved.x,x);assert.equal(p.reserved.z,z);
  assert.equal(p.evidence,'osm-node:'+p.node);
 }
 const near=spatialIndex(sites,c=>[c.x-10,c.z-10,c.x+10,c.z+10],24);
 const arrows=CITY_COMPLETION.arrows.map(p=>({...p,w:1.1,d:3.5}));
 for(const batch of [decals,arrows])for(const p of batch){
  for(const c of near(p.x,p.z,Math.max(p.w,p.d))){
   if(c===p.reserved)continue;
   assert.ok(!touchesCrossing(c,p,0),JSON.stringify({c,p}));
  }
 }
});
