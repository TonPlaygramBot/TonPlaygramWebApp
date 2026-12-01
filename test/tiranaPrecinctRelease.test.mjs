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
