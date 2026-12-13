import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CITY_COMPLETION as city} from '../webapp/src/games/tirana-city-completion/data.mjs';
import {STREET_DETAILS as details} from '../webapp/src/games/tirana-street-detail/sharedRoadDetails.mjs';
import {NODE_ZEBRAS} from '../webapp/src/games/tirana-street-detail/nodeZebraData.mjs';
import {URBAN_SIGNS} from '../webapp/src/games/tirana-street-detail/urbanSignsData.mjs';
import {footprint,touchesCrossing} from '../webapp/src/games/tirana-street-detail/nodeZebras.mjs';
import {spatialIndex} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';

test('citywide node paint matches the archived controls and stays clear of other markings',t=>{
 const bars=details.decals.filter(p=>p.kind==='node-zebra');
 const old=new Set(NODE_ZEBRAS.slice(0,205).map(row=>row[0]));
 const names=new Map(NODE_ZEBRAS.slice(205).map(([node,,,name])=>[node,name]));
 const fresh=bars.filter(p=>!old.has(p.node));
 const nodes=new Map(fresh.map(p=>[p.node,p.reserved]));
 const signed=new Set(URBAN_SIGNS.filter(row=>row[0].startsWith('crossing:')).map(row=>row[0].split(':')[1]));
 const streets=new Set([...nodes.keys()].map(k=>names.get(k)));
 const signedRuns=[...nodes.keys()].filter(k=>signed.has(k)).length;
 const marks=details.decals.filter(p=>p.kind==='stop-stencil'||p.kind==='yield-stencil');
 const fixtures=new Map(city.fixtures.map(f=>[f.id,f]));
 const roads=new Set();
 let unnamed=0;
 for(const p of marks){
  const plate=fixtures.get('node/'+p.node);
  assert.equal(plate.kind,p.kind==='stop-stencil'?'stop':'give_way');
  assert.ok(Math.cos(plate.yaw-p.yaw)>.98);
  if(plate.road)roads.add(plate.road);else unnamed++;
 }
 t.diagnostic(JSON.stringify({sites:nodes.size,added:fresh.length,streets:streets.size,signedRuns,
  marks:marks.length,roads:roads.size,unnamed,paint:details.decals.length}));
 assert.equal(bars.length-fresh.length,562);
 assert.equal(nodes.size,264);assert.equal(fresh.length,1614);
 assert.equal(streets.size,139);assert.equal(signedRuns,143);
 assert.equal(roads.size,93);
 assert.equal(unnamed,29);
 assert.equal(marks.filter(p=>p.kind==='stop-stencil').length,129);
 assert.equal(marks.filter(p=>p.kind==='yield-stencil').length,1);
 const here=[...nodes.values(),...marks.map(footprint)];
 const near=spatialIndex(here,c=>[c.x-10,c.z-10,c.x+10,c.z+10],24);
 for(const p of details.decals){
  for(const c of near(p.x,p.z,Math.max(p.w,p.d))){
   if(c===p.reserved||c.x===p.x&&c.z===p.z&&p.kind.endsWith('stencil'))continue;
   assert.ok(!touchesCrossing(c,p,0),JSON.stringify({c,p}));
  }
 }
});
