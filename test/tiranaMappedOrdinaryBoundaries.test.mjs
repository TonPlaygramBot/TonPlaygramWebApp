import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD as STREETS} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as RACING} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {TRACKS,makeTrack} from '../webapp/src/games/kartroyale/simulation.mjs';
import {CLIPPED_WALL_PANELS} from '../webapp/src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {ORDINARY_BOUNDARY_SOURCE as S,ORDINARY_BOUNDARY_PANELS as P} from '../webapp/src/games/tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {buildWallCells,wallWorldMask,WALL_CELL} from '../webapp/src/games/tirana-environment/perimeterWallCore.mjs';
import {ribbonExclusion} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {compile,conflictsWithExisting,stripTouchesTrack,BOUNDARY_LIMITS} from '../webapp/scripts/compile-tirana-mapped-boundaries.mjs';

const empty={roads:[],buildings:[],water:[]}, stub=(id,a,b)=>[id,0,...a,...b,1.3,.18,'metal-rail',false];
const point=(r,i)=>r.slice(i,i+2);

test('pinned snapshot has a nonzero, city-bounded ordinary mapped shortlist',()=>{
 assert.deepEqual(S.sourceWays,{fence:764,wall:270});
 assert.equal(S.testedRaceRoutes,TRACKS.length);
 assert.ok(S.renderCompatible.fence.ways>=65&&S.renderCompatible.wall.ways>=1);
 assert.equal(P.length,S.renderCompatible.fence.panels+S.renderCompatible.wall.panels);
 assert.ok(S.streamCells>=100&&P.length<S.eligibleRows&&P.length<=BOUNDARY_LIMITS.cityTotal);
 const priorWays=new Set(CLIPPED_WALL_PANELS.map(r=>r[0]));
 const counts=new Map();
 for(const r of P){
  assert.ok(!priorWays.has(r[0]));
  assert.equal(conflictsWithExisting(point(r,2),point(r,4),r[7],CLIPPED_WALL_PANELS),false);
  assert.ok(Math.hypot(r[4]-r[2],r[5]-r[3])<=8.02);
  assert.ok(['metal-rail','wire-mesh','wood-rail','masonry','stone','concrete'].includes(r[8]));
  const key=[Math.floor((r[2]+r[4])/2/WALL_CELL),Math.floor((r[3]+r[5])/2/WALL_CELL)].join(':');
  counts.set(key,(counts.get(key)||0)+1);
 }
 assert.ok([...counts.values()].every(n=>n<=BOUNDARY_LIMITS.perCell));
 assert.equal(counts.size,S.streamCells);
});

test('runtime masks retain every rendered row on both exact game worlds and all real active tracks',()=>{
 assert.notEqual(STREETS,RACING);
 for(const world of [STREETS,RACING]){
  assert.equal([...buildWallCells(P,world,undefined,{preclipped:true}).values()].flat().length,P.length);
  const clear=wallWorldMask(world);
  assert.ok(P.every(r=>clear(point(r,2),point(r,4),r[7]+.055)));
 }
 for(const {id} of TRACKS){
  const track=makeTrack(id);
  assert.equal([...buildWallCells(P,RACING,ribbonExclusion(track),{preclipped:true}).values()].flat().length,P.length,id);
  assert.ok(P.every(r=>!stripTouchesTrack(point(r,2),point(r,4),r[7]+.055,track)),id);
 }
});

test('continuously excludes crossing strips even when endpoints clear the track',()=>{
 const track={bounds:[-4,-4,4,4],width:2,points:[{x:-4,z:-4},{x:4,z:-4},{x:4,z:4},{x:-4,z:4}]};
 assert.ok(stripTouchesTrack([-8,0],[0,0],.3,track));
 assert.ok(!stripTouchesTrack([8,0],[9,0],.3,track));
});

test('a capped shortlist preserves different cells and not a reversed duplicate',()=>{
 const input={provenance:{sha256:S.sha256},rows:[
  stub(1,[1,1],[7,1]),stub(2,[7,1],[1,1]),stub(3,[1,5],[7,5]),stub(4,[90,1],[95,1])
 ]};
 const C=compile(input,{streets:empty,racing:empty,tracks:[],established:[stub(5,[2,.95],[6,.95])],limits:{perCell:1,cityTotal:2}});
 assert.deepEqual(C.rows.map(r=>r[0]),[3,4]);
 assert.equal(C.stats.cutoff.existingOrParallel,1);
});

test('supplements fit remaining slots without evicting earlier mapped edges',()=>{
 const input={provenance:{sha256:S.sha256},rows:[
  stub(2,[1,5],[7,5]),stub(3,[90,1],[95,1]),stub(4,[150,1],[155,1])
 ]};
 const result=compile(input,{streets:empty,racing:empty,tracks:[],
  established:[stub(1,[1,1],[7,1])],limits:{perCell:1,cityTotal:2},reserveEstablished:true});
 assert.deepEqual(result.rows.map(r=>r[0]),[3]);
 assert.equal(result.stats.cutoff.perCell,1);
 assert.equal(result.stats.cutoff.cityTotal,1);
});
