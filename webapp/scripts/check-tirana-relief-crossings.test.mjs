import assert from 'node:assert/strict';
import test from 'node:test';
import { WORLD as streets } from '../src/games/tiranastreets-november/shared/world.mjs';
import { WORLD as racing } from '../src/games/tiranastreets/shared/world.mjs';
import { isRoadReliefCandidate, urbanRoadReliefTriangles } from '../src/games/tirana-east/urbanRoadRelief.mjs';
import { auditCrossings, interiorIntersection, protectedKinds } from './check-tirana-relief-crossings.mjs';

const road=(a,b,patch={})=>({a,b,w:5,...patch});
test('classifies strict interior crossings, not endpoints, T-junctions or overlapping segments',()=>{
 const mid=road([-2,0],[2,0]), bridge=road([0,-2],[0,2],{bridge:true});
 assert.deepEqual(interiorIntersection(mid,bridge),[0,0]);
 assert.equal(interiorIntersection(mid,road([2,-2],[2,2])),null);
 assert.equal(interiorIntersection(mid,road([0,0],[0,2])),null);
 assert.equal(interiorIntersection(mid,road([-1,0],[1,0])),null);
 assert.equal(interiorIntersection(mid,road([0,0],[0,0])),null);
});
test('protects positive source tags despite stale negative flattened flags',()=>{
 const metadata=road([-2,0],[2,0],{bridge:false,layer:0,tags:{bridge:'yes',layer:1}});
 assert.deepEqual(protectedKinds(metadata),['bridge','layer']);
 assert.equal(isRoadReliefCandidate(metadata),false);
 assert.deepEqual([...urbanRoadReliefTriangles(metadata)],[]);
 assert.equal(isRoadReliefCandidate(road([-2,0],[2,0],{bridge:false,tags:{bridge:'no'}})),true);
});
test('bucket overlap does not duplicate a segment pair and overlapping flags are separate counters',()=>{
 const worlds={roads:[road([-130,-130],[130,130]),road([-130,130],[130,-130],{bridge:true,layer:1}),road([2,3],[4,7],{walk:true})]};
 const out=auditCrossings(worlds);
 assert.equal(out.eligibleRoads,1);
 assert.equal(out.interiorPairs,1);
 assert.equal(out.byKind.bridge.interiorPairs,1);
 assert.equal(out.byKind.layer.interiorPairs,1);
});
test('real pinned Streets and Racing have equivalent unresolved offset crossings',()=>{
 const a=auditCrossings(streets), b=auditCrossings(racing);
 assert.deepEqual(a,b);
 assert.equal(a.interiorPairs,125);
 assert.equal(a.over1m,125);
 assert.equal(a.byKind.bridge.interiorPairs,84);
 assert.equal(a.byKind.tunnel.interiorPairs,41);
 assert.equal(a.eligibleRoads,66810);
 assert.equal(a.protectedRoads,702);
});
