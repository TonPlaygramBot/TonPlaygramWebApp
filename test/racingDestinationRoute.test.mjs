import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {verifyDestinationRace} from '../webapp/src/games/kartroyale/destinationRaceCore.mjs';
import {ALI_DEMI_ASTIR_NORTH} from '../webapp/src/games/kartroyale/destinationRaceRoutes.mjs';
const key = p => p.join(',');
test('Ali Demi to Astir north has two distinct, fully mapped directed options',()=>{
  const result=verifyDestinationRace(WORLD,ALI_DEMI_ASTIR_NORTH);
  assert.deepEqual(result.map(r=>[r.id,Math.round(r.distance),r.minWidth,r.edges,r.exclusiveBranchEdges]),[
    ['via-myslym-shyri',5197,6.2,245,142],
    ['via-lana',6467,6.2,351,248]
  ]);
});
test('refuses an invented connection even with the correct start and finish',()=>{
  const race=structuredClone(ALI_DEMI_ASTIR_NORTH);
  race.routes[0].points[1]=[10000,10000];
  assert.throws(()=>verifyDestinationRace(WORLD,race),/No eligible directed edge/);
});
test('refuses to start through a one-way connection in reverse',()=>{
  const [a,b]=ALI_DEMI_ASTIR_NORTH.routes[0].points;
  const directions=WORLD.graph.directions.slice();
  for (const [i,[u,v]] of WORLD.graph.edges.entries()) {
    const from=key(WORLD.graph.nodes[u]),to=key(WORLD.graph.nodes[v]);
    if (from===key(a)&&to===key(b)) directions[i]=-1;
    if (from===key(b)&&to===key(a)) directions[i]=1;
  }
  assert.throws(()=>verifyDestinationRace({...WORLD,graph:{...WORLD.graph,directions}},ALI_DEMI_ASTIR_NORTH),/at 0:/);
});
test('cannot relabel shared traversal as the route fork or rejoin',()=>{
  const race=structuredClone(ALI_DEMI_ASTIR_NORTH);
  race.rejoin=race.routes[0].points.at(-2);
  assert.throws(()=>verifyDestinationRace(WORLD,race),/declared fork and rejoin/);
});
test('rejects a locked route on restricted, narrow, or non-driving road edges',()=>{
  const [a,b]=ALI_DEMI_ASTIR_NORTH.routes[0].points;
  const isFirst=r=>(key(r.a)===key(a)&&key(r.b)===key(b))||(key(r.a)===key(b)&&key(r.b)===key(a));
  for (const properties of [{motorVehicle:'private'},{w:6.19},{walk:true}]){
    const roads=WORLD.roads.map(r=>isFirst(r)?{...r,...properties}:r);
    assert.throws(()=>verifyDestinationRace({...WORLD,roads},ALI_DEMI_ASTIR_NORTH),/at 0:/);
  }
});
