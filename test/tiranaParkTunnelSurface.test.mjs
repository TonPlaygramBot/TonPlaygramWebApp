import assert from 'node:assert/strict';
import test from 'node:test';
import {polygonHas} from '../webapp/src/games/tirana-environment/surfaceCore.mjs';
import {clipParkSurfaces} from '../webapp/src/games/tirana-environment/parkClip.mjs';

test('buried roads leave park foliage ground intact without clearing at-grade or explicit exclusions', () => {
 const rect=(a,b,c,d)=>[[a,b],[c,b],[c,d],[a,d]];
 const parks=[rect(-20,-20,20,20),rect(100,100,110,110)];
 const tunnel={a:[-30,0],b:[30,0],w:4,tunnel:true};
 const roads=[{a:[-10,-30],b:[-10,30],w:2,tunnel:false},
   {a:[10,-30],b:[10,30],w:2,walk:true},{a:[-30,10],b:[30,10],w:2,bridge:true}];
 const cuts=[rect(1,4,4,7)];
 const before=JSON.stringify({parks,cuts,roads,tunnel});
 const baseline=clipParkSurfaces(parks,cuts,roads);
 const result=clipParkSurfaces(parks,cuts,[roads[0],tunnel,...roads.slice(1)]);
 assert.deepEqual(result.failures,[]);
 assert.deepEqual(result,baseline);
 const has=point=>result.polygons.some(p=>polygonHas(point,p));
 assert.ok(has([0,0]));assert.ok(has([105,105]));
 for(const p of [[-10,0],[10,0],[0,10],[2,5]])assert.ok(!has(p));
 const reserved=clipParkSurfaces(parks,[rect(-3,-30,3,30)],[tunnel]);
 assert.ok(reserved.polygons.every(p=>!polygonHas([0,0],p)));
 assert.equal(JSON.stringify({parks,cuts,roads,tunnel}),before);
});
