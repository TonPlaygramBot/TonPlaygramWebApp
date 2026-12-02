import test from 'node:test';
import assert from 'node:assert/strict';
import {auditInventory} from '../scripts/tirana-street-coverage.mjs';
import {buildReviewSpans} from '../scripts/tirana-review-spans.mjs';
const r=(a,b,name,extra={})=>({a,b,name,...extra});
const a=[0,0],b=[1,0],c=[2,0],d=[3,0],e=[2,1];
const spans=roads=>buildReviewSpans(auditInventory({roads}).segments);
test('follows a same-name path up to, never through, a junction; grade-separated roads do not create a junction',()=>{
 const complete=spans([r(a,b,'A'),r(b,c,'A'),r(c,d,'A'),r(c,e,'B'),r(b,[1,1],'Bridge',{layer:1,bridge:true})]);
 assert.deepEqual(complete.map(s=>s.members.length).sort(),[1,1,1,2]);
 assert.equal(complete.filter(s=>s.names[0]==='A').length,2);
});
test('keeps different street names and unknown unjoined unlabeled ownership separate',()=>{
 assert.equal(spans([r(a,b,'A'),r(b,c,'B')]).length,2);
 assert.equal(spans([r(a,b,''),r(b,c,'')]).length,2);
 assert.equal(spans([r(a,b,'',{id:'41:0'}),r(b,c,'',{id:'41:1'})]).length,1);
});
test('closed named loop stays one batch, each unique edge once; orientation is retained',()=>{
 const roads=[r(a,b,'Ring'),r(b,e,'Ring'),r(e,a,'Ring')];
 const p=spans(roads);assert.equal(p.length,1);assert.equal(p[0].loop,true);assert.equal(p[0].members.length,3);
 assert.deepEqual(p,spans(roads.toReversed()));
 assert.equal(new Set(p[0].members.map(m=>m.id)).size,3);
 assert.equal(p[0].fullReference,0);
});
