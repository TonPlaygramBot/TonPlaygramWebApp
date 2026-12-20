import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compileStemClearance} from '../webapp/scripts/tirana/compileStemClearance.mjs';
import {CITY_COMPLETION} from '../webapp/src/games/tirana-city-completion/data.mjs';
import {CANOPY_TREES} from '../webapp/src/games/tirana-street-life/canopyRegistry.mjs';
import {URBAN_SOURCE,URBAN_SIGNAL_NODES,URBAN_TREE_NODES,URBAN_TRUNK_FIXES} from '../webapp/src/games/tirana-street-life/urbanStreetNodes.mjs';
import {SIGNALS,VERIFIED_SIGNALS,onCarriageway,signalPhase,phaseForSoloSignal} from '../webapp/src/games/tiranastreets-november/shared/streetLayout.mjs';
import {StreetWorld} from '../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs';
import {royaleFixtureSolids,visibleSignalPoles} from '../webapp/src/games/tiranastreets-november/street-career/royaleFixtureSolids.mjs';

const solids=Array.from(royaleFixtureSolids());
const index=new Map(solids.map(p=>[p.id,p]));
const center=p=>({x:(p.p[0][0]+p.p[2][0])/2,z:(p.p[0][1]+p.p[2][1])/2});

test('new OSM controls and trees retain node coordinates, one visible owner and a physical stem',()=>{
 assert.equal(URBAN_SOURCE.sha256.length,64);
 assert.ok(URBAN_TREE_NODES.length);
 assert.ok(URBAN_SIGNAL_NODES.length>=50);
 const trees=[...CANOPY_TREES,...CITY_COMPLETION.trees];
 assert.ok(URBAN_TRUNK_FIXES.length>=20);
 for(const [id,v,x,z] of [...URBAN_TREE_NODES,...URBAN_TRUNK_FIXES]){
  const hits=trees.filter(t=>t.id==='node/'+id);
  assert.deepEqual(hits.map(t=>[t.mapVersion,t.x,t.z]),[[v,x,z]]);
  const q=center(index.get('trunk:node/'+id));
  assert.ok(Math.hypot(q.x-x,q.z-z)<1e-6);
 }
 const poles=visibleSignalPoles();
 const ids=new Set(poles.map(p=>p.id));
 assert.equal(ids.size,poles.length);
 const legacy=SIGNALS.filter(p=>!p.source);
 for(const [id,v,x,z,tags,file] of URBAN_SIGNAL_NODES){
  const ref='node/'+id;
  const s=VERIFIED_SIGNALS.find(s=>s.id===ref);
  assert.deepEqual([s.version,s.x,s.z,s.tags,s.source],[v,x,z,tags,file]);
  assert.equal(file,URBAN_SOURCE.file);
  assert.ok(ids.has(ref));
  assert.equal(phaseForSoloSignal(ref,11.3),signalPhase(s,11.3));
  assert.ok(legacy.every(p=>Math.hypot(p.x-x,p.z-z)>=46));
  const p=center(index.get('signal:'+ref));
  assert.ok(Math.hypot(p.x-s.poleX,p.z-s.poleZ)<1e-6);
  assert.equal(onCarriageway(p.x,p.z,.28),false);
 }
});

test('road, path, crossing, furniture, water and perimeter masks reproduce from the shipped city',t=>{
 const {code,counts}=compileStemClearance();
 assert.equal(code,readFileSync(new URL('../webapp/src/games/tiranastreets-november/street-career/fixtureExclusions.mjs',import.meta.url),'utf8'));
 t.diagnostic(JSON.stringify(counts));
 assert.ok(counts.trunk>7500&&counts.signal>170);
 assert.ok(counts.perimeter>0&&counts.path>0&&counts.crossing>0);
 assert.equal(index.size,solids.length);
 assert.equal(solids.length,counts.trunk+counts.signal);
});

test('stems prevent crossing at eye level but are never floors, vault targets or fracturable buildings',()=>{
 for(const type of ['trunk:','signal:']){
  const p=solids.find(q=>q.id.startsWith(type));
  const {x,z}=center(p);
  const world=new StreetWorld([p],false);
  const y=world.surface(x,z);
  assert.ok(y<world.solids[0].h);
  assert.equal(world.clearance({x,z,y},1.7),false);
  assert.equal(world.clearance({x:x+1,z,y},1.7),true);
  assert.equal(world.clearance({x,z,y:y+4},1.7),true);
  const hit=world.cast({x:x-1,z,y:y+1.2},{x:1,y:0,z:0},2);
  assert.equal(hit.objectId,p.id);
  assert.equal(world.vault({x:x-.86,z,y},-Math.PI/2,1.7),null);
  const start={x:x-1.5,z,y};
  world.move(start,3,0,1.7);
  assert.ok(start.x<x-.34);
  assert.equal(world.fracture(p.id,{x,y:y+.6,z},.15),null);
 }
});
