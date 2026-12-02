import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildTiranaRouteBatches as plan,selectTiranaReviewLane,summarizeTiranaLaneEvidence} from '../scripts/tirana-route-batches.mjs';
const road=(name,a,b,id,extra={})=>({name,a,b,id,...extra});
const world=roads=>({origin:[41.3275,19.8188],roads});
const primary=road('Rruga e Kavajës',[0,0],[10,0],'1:0');
const next=road('Rruga e Kavajës',[10,0],[20,0],'1:1');
const unnamed=road('',[500,0],[510,0],2);
const other=road('Rruga Bardhyl',[0,1],[10,1],3);
const runs=([a,b],n=3) => plan(world(a),world(b),{count:n});
const items=p=>p.batches.flatMap(b=>b.routes.flatMap(r=>r.segments));
test('opposite direction stable, alias retained, one larger named street packet',()=>{
 const p=runs([[primary,next],[{...primary,a:primary.b,b:primary.a,name:'Kavaja'},next]]);
 assert.equal(p.totals.both,2);
 assert.equal(p.totals.namedGroups,1);
 assert.ok(p.batches.some(b=>b.routes.some(r=>r.names.includes('Rruga e Kavajës'))));
 assert.equal(items(p).length,2);
 assert.equal(new Set(items(p).map(s=>s.id)).size,2);
});
test('reports exclusivity between game worlds without inventing runtime comparisons',()=>{
 const p=runs([[primary,next,unnamed],[primary,next,other]]);
 assert.deepEqual([p.totals.both,p.totals.streets,p.totals.racing],[2,1,1]);
 assert.equal(p.totals.visualVerified,0);assert.equal(p.totals.runtimeVerified,0);
 for(const r of items(p))assert.deepEqual(r.streetView,{left:'pending',right:'pending'});
});
test('same output independent of input row ordering, named and unnamed separated',()=>{
 assert.deepEqual(runs([[primary,next,unnamed],[primary,other]]),
   runs([[unnamed,next,primary],[other,primary]]));
 const p=runs([[primary,next,unnamed],[]]);
 assert.equal(p.totals.namedGroups,1);assert.equal(p.totals.routeGroups,2);
});
test('different grade separated at coincident geometry and mismatched origin rejected',()=>{
 const p=runs([[primary],[{...primary,bridge:true}]]);
 assert.equal(p.totals.both,0);
 assert.throws(()=>plan(world([]),{origin:[0,0],roads:[]}),/origins/);
 assert.throws(()=>runs([[],[]],0),/batch count/);
});

test('every segment is dispatched exactly once, with stable numbered lane IDs',()=>{
 const worldInputs=[[primary,unnamed],[other,primary,next]];
 const p=runs(worldInputs);
 const lanes=[1,2,3].map(id=>selectTiranaReviewLane(p,id,p.planId));
 assert.match(p.planId,/^[a-f0-9]{64}$/);
 assert.deepEqual(lanes.map(x=>x.lane.assignmentId),[1,2,3].map(id=>p.planId+':'+id));
 assert.equal(new Set(lanes.flatMap(x=>items({batches:[x.lane]}).map(s=>s.id))).size,4);
 assert.equal(lanes.reduce((n,x)=>n+x.lane.segments,0),4);
 assert.equal(lanes.reduce((n,x)=>n+x.lane.unnamed,0),1);
 assert.deepEqual(lanes.map(x=>x.lane),p.batches);
 assert.equal(p.planId,runs(worldInputs.map(a=>[...a].reverse())).planId);
});
test('rejects mismatched snapshots and invalid lane IDs',()=>{
 const p=runs([[primary],[other]]);
 assert.notEqual(p.planId,runs([[primary],[other]],4).planId);
 assert.notEqual(p.planId,runs([[primary],[{...other,id:'new'}]]).planId);
 assert.notEqual(p.planId,runs([[primary,other],[]]).planId);
 assert.throws(()=>selectTiranaReviewLane(p,1,'f'.repeat(64)),/snapshot/);
 for(const id of [0,4,1.5])assert.throws(()=>selectTiranaReviewLane(p,id),/lane must be/);
});

test('side evidence checks ownership, source metadata and verification counts independently',()=>{
 const p=runs([[primary],[primary]],1);
 const dispatch=selectTiranaReviewLane(p,1,p.planId);
 const checks=Object.fromEntries(dispatch.evidenceSchema.categories.map(k=>[k,'no-reliable-coverage']));
 assert.equal(Object.keys(checks).length,8);
 const [segment]=items(p);
 const left={segmentId:segment.id,side:'left',checks:{...checks,trees:'observed-match',facades:'difference',signs:'not-visible'},source:{captureDate:'2026-07',panoramaId:'demo'},note:'Façade color differs.'};
 const right={segmentId:segment.id,side:'right',checks};
 assert.deepEqual(summarizeTiranaLaneEvidence(dispatch,[left,right]),{
  recordedSides:2,unrecordedSides:0,categoriesByState:{'observed-match':1,'difference':1,'not-visible':1,'no-reliable-coverage':13}
 });
 assert.equal(summarizeTiranaLaneEvidence(dispatch,[]).unrecordedSides,2);
 assert.throws(()=>summarizeTiranaLaneEvidence(dispatch,[left,left]),/Duplicate/);
 assert.throws(()=>summarizeTiranaLaneEvidence(dispatch,[{...left,segmentId:'other'}]),/outside lane/);
 assert.throws(()=>summarizeTiranaLaneEvidence(dispatch,[{...left,source:null}]),/capture date/);
 assert.throws(()=>summarizeTiranaLaneEvidence(dispatch,[{...left,source:{...left.source,captureDate:'2026-02-30'}}]),/capture date/);
 assert.throws(()=>summarizeTiranaLaneEvidence(dispatch,[{...left,note:' '}]),/Describe/);
 assert.throws(()=>summarizeTiranaLaneEvidence(dispatch,[{...left,checks:{trees:'observed-match'}}]),/one evidence state/);
 assert.equal(p.totals.visualVerified,0);
 assert.equal(p.totals.runtimeVerified,0);
 assert.equal(segment.runtime,'pending');
});
