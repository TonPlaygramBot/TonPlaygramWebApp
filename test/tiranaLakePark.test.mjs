import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {STREET_DETAILS} from '../webapp/src/games/tirana-street-detail/sharedRoadDetails.mjs';
import {cyclePaths,cycleContext,buildCyclePath} from '../webapp/src/games/tirana-street-detail/centralCycleways.mjs';
import {LAKE_CYCLE_WAYS} from '../webapp/src/games/tirana-street-detail/lakeCycleData.mjs';
import {LAKE_TREES,lakeTreeSolids} from '../webapp/src/games/tirana-street-life/lakeTrees.mjs';
import {CANOPY_TREES} from '../webapp/src/games/tirana-street-life/canopyRegistry.mjs';
import {fitLakeWoods} from '../webapp/scripts/fit-tirana-lake-woods.mjs';
import {WOOD_STEMS} from '../webapp/src/games/tirana-street-life/lakeTreeData.mjs';
import {inside} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';

const paths=cyclePaths(STREET_DETAILS.parkCycles);
function finish(job){
 let result;
 do result=job.next();while(!result.done);
 return result.value;
}

test('Grand Park cycle paths match surveyed node order, widths and use',()=>{
 assert.equal(paths.length,LAKE_CYCLE_WAYS.length);
 for(const [id,first,last,count,digest] of LAKE_CYCLE_WAYS){
  const path=paths.find(p=>p.way==='way/'+id);
  assert.ok(path,id);
  const rows=path.sections;
  assert.equal(rows.length,count);
  assert.equal(rows[0].nodes[0],first);
  assert.equal(rows.at(-1).nodes[1],last);
  const shared=['620571650','1163866755','1571788787'].includes(id);
  assert.equal(path.shared,shared);
  assert.equal(path.twoWay,!['1132533703','1132533707'].includes(id));
  const chain=[[first,...rows[0].a]];
  for(const s of rows){
   assert.equal(s.width,['38151169','1163866756'].includes(id)?2:2.4);
   assert.deepEqual([s.nodes[0],...s.a],chain.at(-1));
   chain.push([s.nodes[1],...s.b]);
  }
  const points=chain.map(([n,x,z])=>[n,Math.round(x*100),Math.round(z*100)]);
  assert.equal(createHash('sha256').update(JSON.stringify(points)).digest('hex'),digest,id);
 }
});

test('park paint respects water, access gaps and race exclusions without adding dividers',t=>{
 const context=finish(cycleContext(WORLD,paths,STREET_DETAILS.decals,[],STREET_DETAILS.cycles));
 const lake=WORLD.waterAreas.find(w=>w.id==='way/249196321').polygons;
 let tiles=0,skipped=0,triangles=0,shared=0,cycle=0;
 for(const path of paths){
  const plan=finish(buildCyclePath(path,context));
  assert.equal(plan.kerbs.length,0);
  assert.ok(plan.tiles>0,path.way);
  assert.equal(finish(buildCyclePath(path,context,()=>true)).tiles,0);
  for(const s of path.sections)if(path.shared)shared+=s.length;else cycle+=s.length;
  for(let i=0;i<plan.positions.length;i+=3){
   const x=plan.positions[i],z=plan.positions[i+2];
   assert.ok(!lake.some(p=>inside(x,z,p.outer,p.holes)),path.way);
  }
  tiles+=plan.tiles;skipped+=plan.skipped;triangles+=plan.positions.length/9;
 }
 t.diagnostic(JSON.stringify({shared,cycle,tiles,skipped,triangles}));
 assert.ok(tiles>2400&&skipped>100);
});

test('woodland fit clears paths, buildings, water and other trunks, with one ground collision per tree',()=>{
 assert.deepEqual(fitLakeWoods(),WOOD_STEMS);
 const actual=CANOPY_TREES.filter(t=>t.id.startsWith('lake-wood/'));
 assert.deepEqual(actual,LAKE_TREES);
 const solids=lakeTreeSolids();
 assert.equal(solids.length,actual.length);
 for(const [i,t] of actual.entries()){
  const b=solids[i];
  assert.equal(b.id,'trunk:'+t.id);
  assert.ok(b.fixture&&b.h>=2&&b.minY===0&&inside(t.x,t.z,b.p));
 }
});
