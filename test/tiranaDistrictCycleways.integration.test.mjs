import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {STREET_DETAILS as details} from '../webapp/src/games/tirana-street-detail/sharedRoadDetails.mjs';
import {TRANSIT_SITES} from '../webapp/src/games/tirana-street-life/transitSites.ts';
import {CYCLE_CORRIDORS} from '../webapp/src/games/tirana-street-detail/districtCycleData.mjs';
import {cycleContext,cyclePaths,buildCyclePath} from '../webapp/src/games/tirana-street-detail/centralCycleways.mjs';

const paths=cyclePaths(details.cycles),districts=paths.filter(p=>p.district);
function finish(job){
 let r;
 do r=job.next();while(!r.done);
 return r.value;
}

test('every district centre line reproduces its original node IDs, order and centimetre coordinates',()=>{
 assert.equal(paths.length,48);
 assert.equal(districts.length,39);
 assert.equal(districts.length,CYCLE_CORRIDORS.length);
 const backed=new Set(WORLD.roads.filter(r=>r.cycle).map(r=>'way/'+r.way));
 let length=0,segments=0;
 for(const [id,first,last,count,width,oneway,digest] of CYCLE_CORRIDORS){
  const p=districts.find(p=>p.way==='way/'+id);
  assert.ok(p,id);
  assert.equal(p.sections.length,count);
  assert.equal(p.twoWay,oneway===0);
  const a=p.sections[0],records=[[a.nodes[0],...a.a]];
  assert.equal(a.nodes[0],first);
  for(const s of p.sections){
   assert.equal(s.nodes[0],records.at(-1)[0]);
   assert.deepEqual(s.a,records.at(-1).slice(1));
   assert.equal(s.kind,'path');assert.equal(s.surface,'asphalt');
   if(width>0)assert.equal(s.width,width);
   assert.equal(s.widthAccuracy,width?'source-tag':'estimated');
   records.push([s.nodes[1],...s.b]);
   length+=s.length;segments++;
  }
  assert.equal(records.at(-1)[0],last);
  const chain=records.map(([id,x,z])=>[id,Math.round(x*100),Math.round(z*100)]);
  assert.equal(createHash('sha256').update(JSON.stringify(chain)).digest('hex'),digest,id);
 }
 assert.equal(segments,848);
 assert.equal(Math.round(length),19263);
 assert.ok(districts.filter(p=>backed.has(p.way)).length>=23);
 assert.ok(!details.decals.some(p=>p.source&&districts.some(path=>path.way===p.source)));
});

test('real crossing masks, boarding areas and street furniture leave gaps with a finite triangle budget',t=>{
 const paint=details.decals.filter(p=>p.kind.endsWith('zebra')||p.kind==='marked-walk'||p.kind==='road-bump'||p.kind==='rumble-strip'||p.kind==='crossing-bed'||p.kind==='stop'||p.kind.endsWith('stencil'));
 const context=finish(cycleContext(WORLD,paths,paint,TRANSIT_SITES,details.cycles));
 let tiles=0,gaps=0,faces=0,edges=0;
 for(const path of districts){
  const plan=finish(buildCyclePath(path,context));
  const {positions:p,uv,kerbs}=plan;
  assert.ok(p.length>0&&p.every(Number.isFinite),path.way);
  assert.equal(p.length/3,uv.length/2);
  assert.ok(uv.every((v,i)=>Number.isFinite(v)&&(i%2||v>=0&&v<=1)));
  for(let i=0;i<p.length;i+=9){
   const x=p[i],z=p[i+2];
   assert.ok((p[i+3]-x)*(p[i+8]-z)-(p[i+5]-z)*(p[i+6]-x)<0,path.way);
   assert.equal(p[i+1],p[i+4]);assert.equal(p[i+1],p[i+7]);
  }
  for(const k of kerbs)for(const obs of context.obstructions(k.x,k.z,2))
    assert.ok(Math.hypot(k.x-obs.x,k.z-obs.z)>obs.radius+k.length/2);
  tiles+=plan.tiles;gaps+=plan.skipped;faces+=p.length/9;edges+=kerbs.length;
 }
 t.diagnostic(JSON.stringify({tiles,gaps,faces,edges}));
 assert.ok(tiles>7900&&gaps>1000&&faces<30000&&edges<3400);
});
