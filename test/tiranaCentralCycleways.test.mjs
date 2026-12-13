import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/centralWorld.mjs';
import {CITY_SOURCE} from '../webapp/src/games/tirana-city-source/sourceData.mjs';
import {mappedCycling} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';
import {buildCyclePath,cycleContext,cyclePaths,detailedPath,reconcileCycling} from '../webapp/src/games/tirana-street-detail/centralCycleways.mjs';
import {ribbonExclusion,segmentDistance} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';

function finish(generator){
 let result=generator.next();
 while(!result.done)result=generator.next();
 return result.value;
}
const old=mappedCycling(WORLD,CITY_SOURCE).segments;
const revised=reconcileCycling(old);
const paths=cyclePaths(revised);

test('Luigj Gurakuqi keeps its seven eastern estimates and uses one surveyed line in the west',()=>{
 const estimate=s=>s.way==='way/174414678';
 assert.equal(old.filter(estimate).length,12);
 assert.deepEqual(revised.filter(estimate),old.filter(estimate).slice(0,7));
 for(const s of old.filter(s=>!estimate(s)))assert.ok(revised.includes(s));
 const path=revised.filter(s=>s.way==='way/1569568051');
 assert.deepEqual([path[0].a,...path.map(s=>s.b)],[[476.8,-193.11],[469.25,-187.83],[449.63,-180.94],[350.24,-152.74],[268.34,-128.93]]);
 assert.deepEqual(path.map(s=>s.nodes[1]),['14298073679','14298073680','14298073681','14298073682']);
 assert.ok(path.every(s=>s.tags.lanes==='2'&&s.oneway===0&&s.widthAccuracy==='estimated'&&detailedPath(s)));
 assert.deepEqual(reconcileCycling(revised),revised);
 assert.ok(revised.filter(estimate).every(s=>!detailedPath(s)));
});

test('separate mapped asphalt paths stay on the right winding, bounded to two textures and a small static mesh budget',()=>{
 assert.equal(paths.length,9);
 assert.deepEqual(paths.filter(p=>!p.twoWay).map(p=>p.way).sort(),['way/670005929','way/670005947','way/733619423']);
 const index=finish(cycleContext(WORLD,paths,[]));
 let triangles=0,covered=0,edging=0;
 for(const path of paths){
  const {positions,uv,kerbs,tiles}=finish(buildCyclePath(path,index));
  covered+=tiles;triangles+=positions.length/9;edging+=kerbs.length;
  assert.equal(positions.length/3,uv.length/2);
  assert.ok(positions.length>0&&positions.every(Number.isFinite));
  assert.ok(uv.every((v,i)=>Number.isFinite(v)&&(i%2||v>=0&&v<=1)));
  for(let i=0;i<positions.length;i+=9){
   const [x,y,z,a,b,c,d,e,f]=positions.slice(i,i+9);
   assert.equal(y,b);assert.equal(y,e);
   assert.ok((a-x)*(f-z)-(d-x)*(c-z)<1e-6,'front faces must point up');
  }
  for(const k of kerbs){
   for(const offset of [-.5,0,.5])for(const side of [-.09,.09]){
    const x=k.x+Math.sin(k.yaw)*offset*k.length+Math.cos(k.yaw)*side;
    const z=k.z+Math.cos(k.yaw)*offset*k.length-Math.sin(k.yaw)*side;
    assert.ok(index.roads(x,z,.5).every(r=>!r.asphalt||segmentDistance(x,z,r.a,r.b)>r.w/2));
   }
  }
 }
 assert.ok(covered>1100&&triangles<7000&&edging>200&&edging<500);
});

const fixture=(z=3.6)=>cyclePaths([{way:'way/1569568051',kind:'path',a:[0,z],b:[40,z],width:2.4,oneway:0,nodes:['a','b'],surface:'asphalt'}])[0];
const road={a:[-10,0],b:[55,0],name:'Existing road',w:6};
test('edge between a raised footway and asphalt splits paint in place while preserving UVs',()=>{
 const p=fixture(),c=finish(cycleContext({roads:[road],buildings:[]},[p],[]));
 const {positions,uv}=finish(buildCyclePath(p,c));
 const boundary=new Map();
 for(let i=0;i<positions.length;i+=3){
  const [x,y,z]=positions.slice(i,i+3);
  if(Math.abs(z-3.02)>.0001)continue;
  const key=x.toFixed(3);
  if(!boundary.has(key))boundary.set(key,new Set());
  boundary.get(key).add(y);
  assert.ok(Math.abs(uv[i/3*2]-(z-2.4)/2.4)<.0001);
 }
 assert.ok(boundary.size>10);
 for(const heights of boundary.values())assert.deepEqual(heights,new Set([.111,.235]));
});

test('crossings, a service access, a building and the Racing ribbon leave independent gaps without floating kerbs',()=>{
 const p=fixture(5);
 const world={roads:[road,{a:[10,2],b:[10,8],w:2}],buildings:[{p:[[15,4],[17,4],[17,6],[15,6]]}]};
 const c=finish(cycleContext(world,[p],[{kind:'mapped-zebra',x:25,z:5,w:.4,d:2.5}]));
 const blocked=ribbonExclusion({points:[[34,0],[34,10]],width:2});
 const {positions,kerbs,skipped}=finish(buildCyclePath(p,c,blocked));
 assert.ok(positions.length&&skipped>8);
 for(const x of [...positions.filter((_,i)=>i%3===0),...kerbs.map(k=>k.x)]){
  assert.ok(x<9||x>11);assert.ok(x<15||x>17);assert.ok(x<23||x>27);assert.ok(!blocked(x,5,0));
 }
 assert.deepEqual(finish(buildCyclePath(p,c,()=>true)).positions,[]);
 assert.deepEqual(finish(buildCyclePath(p,c,()=>true)).kerbs,[]);
});

test('9 Katëshet keeps its shelter, waste containers and tree bases clear with a continuous stencil between the gaps',()=>{
 const path=paths.find(p=>p.way==='way/670005929');
 const index=finish(cycleContext(WORLD,[path],[]));
 const {positions,kerbs,uv}=finish(buildCyclePath(path,index));
 // Actual rendered furniture centres from transitData, city completion and
 // the tree source. Check triangle edges as well as the tile endpoints.
 const furniture=[[226.51,-214.458,2.65],[239.8,-187.03,1.04],[234.6,-197.88,.43],
  [232.82,-202.45,.43],[234.51,-199.29,.88],[241.69,-183.02,.88],[232.98,-203.35,.43]];
 for(const [x,z,r] of furniture){
  for(let i=0;i<positions.length;i+=9){
   const [a,,b,c,,d,e,,f]=positions.slice(i,i+9);
   assert.ok(segmentDistance(x,z,[a,b],[c,d])>=r);
   assert.ok(segmentDistance(x,z,[c,d],[e,f])>=r);
   assert.ok(segmentDistance(x,z,[e,f],[a,b])>=r);
  }
  assert.ok(kerbs.every(k=>Math.hypot(k.x-x,k.z-z)>r+k.length/2));
 }
 const stations=uv.filter((_,i)=>i%2===1);
 assert.ok(stations.some(v=>Math.abs(v-2.5)<.025),'the glyph at 50 m remains on the path');
});
