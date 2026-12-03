import {test} from 'node:test';
import assert from 'node:assert/strict';
import {audit} from '../scripts/audit-tirana-city-cells.mjs';
const sq=(x,z,n=4)=>[[x,z],[x+n,z],[x+n,z+n],[x,z+n]];
const world={origin:[0,0],bounds:[-500,-500,500,500],buildings:[{id:'b',p:sq(248,0),heightBasis:'Unknown height; one-storey visual placeholder'}],roads:[{a:[250,100],b:[250,-100],highway:'primary'}]};
const input=features=>({name:'Open Test Dataset',license:'Test fixture only',captureDate:'2026-11-10',worldOrigin:world.origin,sourceUrl:'https://example.invalid/map',features});
test('labels inventory and coordinates but never geometry output',()=>{
  const x=audit(world);
  assert.equal(x.totals.documentedHeightPlaceholders,1);
  assert.deepEqual(x.rows.map(r=>r.cell),['1:0']);
  assert.equal(x.productionGeometryWritten,0);
  assert.equal(x.source,null);
});
test('nearby building across cell boundaries prevents a missing guess',()=>{
  const x=audit(world,input([{id:'ref',p:sq(253,0)}]));
  assert.equal(x.queue[0].state,'near-existing-review');
  assert.deepEqual(x.queue[0].nearbyGameRecords,['b']);
  assert.equal(x.totals.sourceCandidates,0);
});
test('no match inside and beyond declared review rectangle are distinct',()=>{
  const x=audit(world,input([{id:'ref',p:sq(50,0)},{id:'other',p:sq(498,0)}]));
  assert.deepEqual(x.queue.map(r=>r.state), ['candidate-no-nearby-game-envelope','outside-review-bounds']);
  assert.equal(x.totals.sourceCandidates,1);
});
test('trusted ID linkage retains displaced flag instead of proposing duplication',()=>{
  const x=audit(world,input([{id:'ref',gameId:'b',p:sq(50,0)}]));
  assert.equal(x.queue[0].state,'same-id-displaced');
  assert.equal(x.totals.sourceCandidates,0);
});
test('rejects untracked sources, duplicate reference IDs and Google data inputs',()=>{
  assert.throws(()=>audit(world,{name:'unknown'}),/license/);
  assert.throws(()=>audit(world,{...input([]),name:'Street View'}),/manual visual/);
  assert.throws(()=>audit(world,input([{id:'r',p:sq(70,0)},{id:'r',p:sq(71,0)}])),/duplicate/);
});

test('rejects an unaligned grid or impossible acquisition date before comparing',()=>{
  assert.throws(()=>audit(world,{...input([]),worldOrigin:[41,19]}),/origin/);
  assert.throws(()=>audit(world,{...input([]),captureDate:'2026-02-30'}),/date/);
  assert.throws(()=>audit(world,{...input([]),sourceUrl:'https://maps.google.com'}),/manual visual/);
});

test('compares rotated and reversed closed rings without mislabeling missing geometry',()=>{
 const p=[[248,0],[248,4],[252,4],[252,0],[248,0]];
 const custom={...world,buildings:[{...world.buildings[0],h:3.2}]};
 const result=audit(custom,input([{id:'ref',gameId:'b',p}]));
 const row=result.queue[0];
 assert.equal(row.state,'same-id-outline-compatible');
 assert.equal(row.boundaryDistanceMetres,0);
 assert.equal(row.height.state,'placeholder-no-source-height');
 assert.equal(result.evidenceCounts.height['placeholder-no-source-height'],1);
});

test('catches a different contour with the same bounding box without matching heights',()=>{
 const p=[[248,0],[252,0],[252,4],[248,4],[251.5,2]];
 const row=audit(world,input([{id:'ref',gameId:'b',p,heightMetres:23}])).queue[0];
 assert.equal(row.state,'same-id-outline-review');
 assert(row.boundaryDistanceMetres>1);
 assert.equal(row.height,undefined);
});

test('keeps source storeys separate from metres and never borrows from an adjacent ID',()=>{
 const custom={...world,buildings:[{...world.buildings[0],h:3.2},{id:'separate',p:sq(255,0),h:28.8}]};
 const source=input([{id:'frontage',gameId:'b',p:sq(248,0)},{id:'wing',gameId:'separate',p:sq(255,0),buildingLevels:9}]);
 const results=audit(custom,source).queue;
 assert.equal(results[0].height.state,'placeholder-no-source-height');
 assert.equal(results[1].height.state,'source-levels-review');
 assert.equal(results[1].height.sourceHeightMetres,null);
 assert.equal(results[1].height.sourceBuildingLevels,9);
});

test('does not choose between two records sharing the same game ID',()=>{
 const custom={...world,buildings:[...world.buildings,{...world.buildings[0],p:sq(260,1)}]};
 const row=audit(custom,input([{id:'ref',gameId:'b',p:sq(248,0),heightMetres:23}])).queue[0];
 assert.equal(row.state,'same-id-multiple-game-records-review');
 assert.equal(row.height,undefined);
});

test('records differently sized source measurements for review without changing world height',()=>{
 const building={...world.buildings[0],h:3.2};
 const result=audit({...world,buildings:[building]},input([{id:'ref',gameId:'b',p:building.p,heightMetres:24.1}]));
 assert.equal(result.queue[0].height.state,'placeholder-source-metres-review');
 assert.equal(result.queue[0].height.deltaMetres,20.9);
 assert.equal(building.h,3.2);
 assert.equal(result.productionGeometryWritten,0);
});
