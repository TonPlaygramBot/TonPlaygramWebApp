import test from 'node:test';
import assert from 'node:assert/strict';
import {gamePrecinctFor, modeledPrecinctRelease, POLICE_STATION} from '../webapp/src/games/tiranastreets-november/street-career/ArrestSimulation.mjs';
import {buildingAccessSites} from '../webapp/src/games/tiranastreets-november/shared/buildingAccess.mjs';
import {clearStreetPoint} from '../webapp/src/games/tiranastreets-november/shared/streetSafety.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';

test('committed map selection uses the original modeled doorway with a clear outward step',()=>{
  const access=buildingAccessSites(WORLD).find(site=>site.buildingId===POLICE_STATION.buildingId);
  assert.ok(access?.entrance);
  const e=access.entrance,release=gamePrecinctFor({x:e.x,z:e.z});
  assert.equal(release.buildingId,POLICE_STATION.buildingId);
  assert.equal(release.placement,'modeled game doorway');
  assert.equal(clearStreetPoint(release,.7),true);
  assert.ok(Math.hypot(release.x-e.doorX,release.z-e.doorZ)<3);
  assert.equal(clearStreetPoint({x:release.x+Math.sin(release.heading),z:release.z+Math.cos(release.heading)},.7),true);
});

test('an absent, malformed, or obstructed doorway declines without moving the fallback',()=>{
  assert.equal(modeledPrecinctRelease(null),null);
  assert.equal(modeledPrecinctRelease({x:0,z:0,nx:0,nz:0}),null);
  const e={x:4,z:8,nx:1,nz:0};
  assert.equal(modeledPrecinctRelease(e,point=>point.x<5),null);
  assert.deepEqual(modeledPrecinctRelease(e,()=>true),{x:4,z:8,heading:Math.PI/2,placement:'modeled game doorway'});
});

test('three distinct retained district hosts release to bounded frontage, not another station',()=>{
  const [minX,minZ,maxX,maxZ]=WORLD.bounds;
  const ids=['465230005','485200655','682555962'];
  const seen=new Set();
  for(const id of ids){
    const host=WORLD.buildings.find(b=>String(b.id)===id);assert.ok(host?.name);
    const x=host.p.reduce((sum,p)=>sum+p[0],0)/host.p.length,z=host.p.reduce((sum,p)=>sum+p[1],0)/host.p.length;
    const result=gamePrecinctFor({x,z});
    assert.equal(result.buildingId,id);
    assert.equal(result.placement,'authored public frontage proxy');
    assert.ok(result.x>minX&&result.x<maxX&&result.z>minZ&&result.z<maxZ);
    assert.ok(Math.hypot(result.x-x,result.z-z)<36);
    assert.ok(Number.isFinite(result.heading));
    assert.ok(clearStreetPoint(result,.7));
    assert.ok(clearStreetPoint({x:result.x+Math.sin(result.heading),z:result.z+Math.cos(result.heading)},.7));
    seen.add(result.buildingId);
  }
  assert.equal(seen.size,3);
});
