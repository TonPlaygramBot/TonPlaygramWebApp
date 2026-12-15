import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {clearStreetPoint} from '../webapp/src/games/tiranastreets/shared/streetSafety.mjs';
import {STREET_DETAILS as details} from '../webapp/src/games/tirana-street-detail/sharedRoadDetails.mjs';
import {segmentDistance} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {buildCyclePath,cycleContext,cyclePaths} from '../webapp/src/games/tirana-street-detail/centralCycleways.mjs';
import {myslymTrack} from '../webapp/src/games/tirana-street-detail/myslymCycleway.mjs';
import {TRANSIT_SITES} from '../webapp/src/games/tirana-street-life/transitRows.mjs';
import {CANOPY_TREES} from '../webapp/src/games/tirana-street-life/canopyRegistry.mjs';
import {MYSLYM_CANOPY} from '../webapp/src/games/tirana-street-life/myslymCanopy.mjs';
import {LAMPS} from '../webapp/src/games/tirana-environment/urbanLampRegistry.mjs';

const track=details.sideTracks;
function finish(job){
 let r;
 do r=job.next();while(!r.done);
 return r.value;
}

test('Myslym right track covers only its four reviewed ways, including bends and excluding the shared busway',()=>{
 assert.equal(track.length,36);
 assert.deepEqual(cyclePaths(track).map(p=>[p.way,p.sections.length,p.twoWay]),[
  ['way/457933456',9,false],['way/173691260',17,false],['way/458689204',6,false],['way/674375241',4,false]
 ]);
 assert.equal(track[0].nodes[0],'4539917009');
 assert.equal(track.at(-1).nodes[1],'4539916527');
 const roads=WORLD.roads.filter(r=>r.name==='Rruga Myslym Shyri'&&r.w===6.2);
 for(const [i,s] of track.entries()){
  if(i>0){
   assert.deepEqual(s.a,track[i-1].b);
   assert.equal(s.nodes[0],track[i-1].nodes[1]);
  }
  assert.equal(s.widthAccuracy,'estimated');
  assert.ok(roads.some(({a,b})=>{
   const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
   const right=([x,z])=>(dx*(z-a[1])-dz*(x-a[0]))/len;
   return Math.abs(right(s.a)-4.1)<1e-6&&Math.abs(right(s.b)-4.1)<1e-6&&
     Math.hypot(a[0]-s.a[0],a[1]-s.a[1])<4.2&&Math.hypot(b[0]-s.b[0],b[1]-s.b[1])<4.2;
  }));
 }
 assert.deepEqual(myslymTrack([],[]),[]);
 assert.deepEqual(myslymTrack(roads,track),[]);
 assert.equal(myslymTrack(roads,[track[0]]).length,27);
});

test('the shared path builder leaves real crossings and racing exclusions clear',t=>{
 const paths=cyclePaths(track);
 const context=finish(cycleContext(WORLD,paths,details.decals,TRANSIT_SITES,details.cycles));
 let tiles=0,gaps=0,faces=0,edges=0;
 for(const path of paths){
  const plan=finish(buildCyclePath(path,context));
  assert.ok(plan.positions.length>0&&plan.positions.every(Number.isFinite),path.way);
  assert.equal(plan.positions.length/3,plan.uv.length/2);
  assert.ok(plan.uv.every(Number.isFinite));
  assert.equal(finish(buildCyclePath(path,context,()=>true)).positions.length,0);
  tiles+=plan.tiles;gaps+=plan.skipped;faces+=plan.positions.length/9;edges+=plan.kerbs.length;
 }
 t.diagnostic(JSON.stringify({tiles,gaps,faces,edges}));
 assert.ok(tiles>350&&gaps>20&&faces<2400);
});

test('estimated canopy and lamp bases leave the right track open',()=>{
 const byId=new Map(CANOPY_TREES.map(p=>[p.id,p]));
 assert.equal(MYSLYM_CANOPY.length,107);
 for(const [i,t] of MYSLYM_CANOPY.entries()){
  assert.deepEqual(byId.get(t.id),t);
  assert.ok(clearStreetPoint(t,.85));
  assert.ok(MYSLYM_CANOPY.slice(i+1).every(q=>Math.hypot(t.x-q.x,t.z-q.z)>8.8));
  assert.ok(track.every(s=>segmentDistance(t.x,t.z,s.a,s.b)>s.width/2+1.5));
 }
 for (const lamp of LAMPS){
  if(lamp.x < -1200||lamp.x > -150||lamp.z < 200||lamp.z > 460)continue;
  assert.ok(track.every(s=>segmentDistance(lamp.x,lamp.z,s.a,s.b)>s.width/2+.19));
 }
});

test('estimated verge trunks leave room for sign panels on both sides of Myslym',()=>{
 for(const signs of [details.streetNames,details.junctionNames,details.urbanSigns,details.guideSigns]){
  const clearance=signs===details.guideSigns?4:3;
  for(const [key,x,z] of signs){
   if(x< -1200||x> -150||z<198||z>460)continue;
   assert.ok(MYSLYM_CANOPY.every(t=>Math.hypot(t.x-x,t.z-z)>=clearance),String(key));
  }
 }
});

test('verge signs leave the strip clear, including both feet of each directional guide',async()=>{
 const {cycleClearMount}=await import('../webapp/src/games/tirana-street-detail/roadDetailCore.mjs');
 const moved=[];
 for(const rows of [details.guideSigns,details.streetNames,details.junctionNames,details.urbanSigns]){
  const guide=rows===details.guideSigns;
  let count=0;
  for(const row of rows){
   const {x,z}=cycleClearMount(row,track,guide);
   if(x===row[1]&&z===row[2])continue;
   assert.deepEqual(cycleClearMount(row,[],guide),{row,x:row[1],z:row[2]});
   assert.ok(Math.hypot(x-row[1],z-row[2])<2,row[0]);
   assert.ok(clearStreetPoint({x,z},.18),row[0]);
   for(const u of guide?[-.86,.86]:[0]){
    const yaw=guide?row[3]:0;
    const q=x+u*Math.cos(yaw),r=z-u*Math.sin(yaw);
    assert.ok(track.every(s=>segmentDistance(q,r,s.a,s.b)>s.width/2+.18),row[0]);
   }
   assert.ok(MYSLYM_CANOPY.every(t=>Math.hypot(x-t.x,z-t.z)>(guide?4:3)),row[0]);
   count++;
  }
  moved.push(count);
 }
 assert.deepEqual(moved,[4,3,0,4]);
});
