import {test} from 'node:test';
import assert from 'node:assert/strict';
import {districtCycling} from '../webapp/src/games/tirana-street-detail/districtCycleways.mjs';
import {cycleContext,cyclePaths,buildCyclePath,pathDistance,detailedPath} from '../webapp/src/games/tirana-street-detail/centralCycleways.mjs';

function finish(job){
 let r;
 do r=job.next();while(!r.done);
 return r.value;
}

const road={
 way:'12',cycle:true,walk:true,w:2.4,tags:{surface:'asphalt',highway:'cycleway',foot:'designated',segregated:'yes'},
 nodeA:'a',nodeB:'b',a:[0,4000],b:[60,4000]
};
const rows=[['12','a','b',1,1.5,0]];
const district=(roads=[road],base=[])=>districtCycling(base,roads,rows);
const path=cyclePaths(district())[0];

test('a single owner uses the original nodes, mapped cycle width, and no duplicate decals',()=>{
 const [s]=district();
 assert.equal(s.width,1.5);assert.equal(s.oneway,0);
 assert.deepEqual([s.a,s.b],[road.a,road.b]);
 assert.equal(detailedPath(s),true);
 const original={...s,district:false,width:2.4};
 assert.deepEqual(district([road],[original]),[s]);
 assert.equal(original.width,2.4);
 assert.equal(original.district,false);
 assert.deepEqual(district([road],[s]),[s]);
});

test('a missing node, a broken join, a shared path or a private road prevents a district upgrade',()=>{
 for(const patch of [{bridge:true},{tunnel:true},{cycle:false},{access:'private'},{nodeB:'other'},
  {tags:{...road.tags,segregated:'no'}},{tags:{...road.tags,surface:'paved'}}]){
  assert.deepEqual(district([{...road,...patch}]),[]);
 }
 const broken={...road,nodeA:'b',nodeB:'c',a:[65,4000],b:[85,4000]};
 assert.deepEqual(districtCycling([],[road,broken],[['12','a','c',2,1.5,0]]),[]);
});

test('both directions stay clear of a shelter, an older lane, a stop line and the race ribbon',()=>{
 const context=finish(cycleContext({roads:[road],buildings:[]},[path],
  [{kind:'stop-stencil',x:36,z:4000,w:2.2,d:3.84}],[[0,12,4000,0,'shelter']],
  [{a:[24,3994],b:[24,4005],width:1.8}]));
 const {positions,uv,skipped}=finish(buildCyclePath(path,context,(x,z,pad)=>Math.abs(x-48)<pad,.03));
 assert.ok(positions.length&&skipped>6);
 for(let i=0;i<positions.length;i+=3){
  assert.ok(positions[i+1]>.075,'surface must clear the regional walkway in Racing');
  for(const centre of [12,24,36,48])assert.ok(Math.abs(positions[i]-centre)>=1);
 }
 // Every run boundary lies away from the painted symbol at texture V=.5.
 const extents=new Map();
 for(let i=0;i<positions.length;i+=3){
  const run=[12,24,36,48].filter(x=>positions[i]>x).length,value=uv[i/3*2+1];
  const [a,b]=extents.get(run)??[Infinity,-Infinity];
  extents.set(run,[Math.min(a,value),Math.max(b,value)]);
 }
 assert.equal(extents.size,5);
 for(const edges of extents.values())for(const v of edges)assert.ok(Math.abs(v-Math.floor(v)-.5)>.1);
});

test('diagonal routes are selected by real lane distance instead of distant corners of a bounding box',()=>{
 const path=cyclePaths(district([{...road,b:[500,4500]}]))[0];
 assert.ok(pathDistance(path,{x:0,z:4500},200)>350);
 assert.ok(pathDistance(path,{x:0,z:3999},200)<2);
});
