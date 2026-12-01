import {test} from 'node:test';
import assert from 'node:assert/strict';
import {audit} from '../webapp/scripts/audit-tirana-datasets.mjs';

const r=(id,opts={})=>({id, layer:'buildings',bounds:[1,1,2,2],tags:{building:'yes'},geometryHash:'0'.repeat(64),status:'mapped',...opts});
const snapshot=(asOf,rows)=>({schema:1,asOf,source:'authorized local fixture',origin:[41.3275,19.8188],coverage:[{bounds:[0,0,10,10],layers:['buildings','places']}],rows});
const cfg={districts:[{id:'a',bounds:[0,0,10,10]},{id:'b',bounds:[5,0,10,10]}],protectedIds:['way/5'],protectedZones:[{bounds:[7,7,8,8],reason:'authored fixture'}]};
const run=(a,b)=>audit(snapshot('2026-09-12',a),snapshot('2026-11-30',b),cfg);
test('distinguishes added/modified/missing/uncovered and preserves actual status',()=>{
 const res=run([r('way/1'),r('way/2'),r('way/3',{bounds:[12,12,13,13]})],[r('way/1',{tags:{building:'yes','building:levels':'3'}}),r('way/4',{status:'approved'})]);
 assert.deepEqual(res.counts,{added:1,modified:1,unchanged:0,unverified:2,conflict:0});
 assert.deepEqual(res.details.map(d=>[d.id,d.kind,d.candidateStatus]),[['way/1','modified','mapped'],['way/2','unverified',null],['way/3','unverified',null],['way/4','added','approved']]);
 assert.equal(res.outsideListedDistricts.unverified,1);
});
test('protected IDs and zones are conflicts; overlapping districts do not inflate totals',()=>{
 const res=run([r('way/5')],[r('way/5',{status:'approved'}),r('way/6',{bounds:[7,7,8,8]})]);
 assert.deepEqual(res.counts,{added:0,modified:0,unchanged:0,unverified:0,conflict:2});
 assert.equal(res.districts[1].counts.conflict,1);
});
test('stable IDs differentiate kind and layer; duplicates conflict; tags order not changes',()=>{
 const base=[r('way/1',{tags:{building:'yes',name:'X'}}),r('node/1',{layer:'places'})];
 const candidate=[r('way/1',{tags:{name:'X',building:'yes'}}),r('node/1',{layer:'places'}),r('node/1',{layer:'places'}),r('node/1')];
 assert.deepEqual(run(base,candidate).counts,{added:1,modified:0,unchanged:1,unverified:0,conflict:1});
});
test('rejects stale snapshots and built without dated observation',()=>{
 assert.throws(()=>run([], [r('way/1',{status:'built'})]),/dated observation/);
 assert.throws(()=>audit(snapshot('2026-11-30',[]),snapshot('2026-11-29',[]),cfg),/must be newer/);
 assert.doesNotThrow(()=>run([], [r('way/1',{status:'built',evidence:{kind:'dated-observation',date:'2026-11-20',ref:'licensed visual record'}})]));
});
