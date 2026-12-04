import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {URBAN_RACE_ROUTES} from '../webapp/src/games/kartroyale/urban-race-routes.mjs';
import {TRACKS,makeTrack,normalizeTrack,CUPS,TRACK_ALIASES,createRacer,nearestPoint,stepRace,STEP} from '../webapp/src/games/kartroyale/simulation.mjs';
import {MAIN_ROAD_ROUTES} from '../webapp/src/games/kartroyale/main-road-routes.mjs';
import {WORLD} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {buildingClearance,courseRoadSurface} from '../webapp/src/games/kartroyale/raceCourse.mjs';
import {urbanRouteStatistics,URBAN_ROUTE_LAYOUT_VERSION} from '../webapp/src/games/kartroyale/urbanRouteQuality.mjs';
import {parallelRoadOverlap} from '../webapp/src/games/kartroyale/raceRouteAudit.mjs';
import {circuitSides} from '../webapp/src/games/kartroyale/trackEdges.mjs';
const key=(a,b)=>[a.join(','),b.join(',')].sort().join('|');
const roads=new Map(WORLD.roads.map(r=>[key(r.a,r.b),r]));

// Pinned v1 ordered IDs and unordered geometric fingerprints; progress and cup keys must survive,
 // but no course may merely keep, rotate, or reverse its previous geometry.
const v1Fingerprints = {
  "tirana-prokop-mima": "a366c68e0b594065",
  "tirana-myslym-shyri": "a21e935829c2b25e",
  "tirana-sulejman-delvina": "52df8a24c4b4ab66",
  "tirana-kavaja-center": "512399b72cc027ff",
  "tirana-zogu-pare": "10233299a08863d4",
  "tirana-gurakuqi": "9ab0d22369547675",
  "tirana-riza-abazi": "5fd04a8ad4e6a2c2",
  "tirana-sadik-petrela": "787f60d3ca7f4279",
  "tirana-marie-kraja": "e6e63cd4ea95a1d5",
  "tirana-nesheraku": "32c29218284a7a0c",
  "tirana-kavaja-gjollesha": "d06a06483f821705",
  "tirana-gjollesha-lana": "7b05c52089e44183",
  "tirana-kastriot-feska": "b6af74d5099dff78",
  "tirana-brryli": "97179b0bca455f81",
  "tirana-andrea-kushi": "2ff209dfead8b89d",
  "tirana-shqiponja": "3d01c089e454a8fe",
  "tirana-riglata": "c085d67dd366b8d6",
  "tirana-pese-maji": "1c700738201c2309",
  "tirana-vangjel-noti": "0b7b8cf9d553e3f3",
  "tirana-don-bosko": "d575d29d909028d0"
};
const fingerprint=points=>createHash('sha256').update(points.map((p,i)=>key(p,points[(i+1)%points.length])).sort().join(';')).digest('hex').slice(0,16);
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
test('every historical route slot has a genuinely different, simple, sourced city circuit',()=>{
  assert.equal(URBAN_RACE_ROUTES.length,20);assert.deepEqual(TRACKS.map(t=>t.id),Object.keys(v1Fingerprints));
  const retired=new Set([...Object.values(v1Fingerprints),...MAIN_ROAD_ROUTES.map(t=>fingerprint(t.points))]);
  const signatures=new Set();
  for(const route of TRACKS){
   const edges=route.points.map((p,i)=>key(p,route.points[(i+1)%route.points.length]));
   assert.equal(new Set(route.points.map(p=>p.join(','))).size,route.points.length,route.id+' repeated junction');
   const signature=fingerprint(route.points);
   assert.ok(!signatures.has(signature)&&!retired.has(signature),route.id+' repeated course');
   signatures.add(signature);
   const source=edges.map(edge=>roads.get(edge));
   for(const edge of source){
    assert.ok(edge&&!edge.walk&&!edge.tunnel&&edge.w>=6.2&&!['no','private'].includes(edge.access)
      &&!['no','private'].includes(edge.motorVehicle),route.id+' unsafe/unsourced road');
   }
   assert.deepEqual(urbanRouteStatistics(source),route.routeStats);
   assert.ok(route.routeStats.mainRoadShare>=.75&&route.routeStats.longestNamedArterial>=240,route.id);
   assert.ok(parallelRoadOverlap(route.points,source.map(e=>e.w))<.1,route.id+' overlapping carriageways');
   for(let i=0;i<route.points.length;i++)for(let j=i+2;j<route.points.length;j++){
    const [a,b]=[route.points[i],route.points[(i+1)%route.points.length]];
    const [c,d]=[route.points[j],route.points[(j+1)%route.points.length]];
    assert.ok(!(cross(a,b,c)*cross(a,b,d)<-1e-7&&cross(c,d,a)*cross(c,d,b)<-1e-7),route.id+' self-crossing');
   }
  }
  for(const id of ['farke','surrel','liqeni',...MAIN_ROAD_ROUTES.map(t=>t.id)])assert.ok(!TRACKS.some(t=>t.id===id));
 });

test('the twenty selectable laps are meaningfully distinct',()=>{
 const sets=TRACKS.map(route=>new Map(route.points.map((p,i)=>{const q=route.points[(i+1)%route.points.length];return [key(p,q),Math.hypot(q[0]-p[0],q[1]-p[1])];})));
 for(let i=0;i<sets.length;i++)for(let j=0;j<i;j++){
  const a=sets[i],b=sets[j],shared=[...a].reduce((sum,[k,length])=>sum+(b.has(k)?length:0),0);
  const length=x=>[...x.values()].reduce((a,b)=>a+b,0);
  assert.ok(shared/Math.min(length(a),length(b))<=.7,TRACKS[i].id+' substantially repeats '+TRACKS[j].id);
 }
});
const extendedCourses = new Map([
 ['tirana-myslym-shyri', 1253],
 ['tirana-riza-abazi', 1697],
 ['tirana-marie-kraja', 973],
 ['tirana-vangjel-noti', 2289],
]);
test('only the four extended routes advance layout version and each gains real distance',()=>{
 const extended = URBAN_RACE_ROUTES.filter(route=>route.mapVersion!==URBAN_ROUTE_LAYOUT_VERSION);
 assert.deepEqual(extended.map(route=>route.id).sort(),[...extendedCourses.keys()].sort());
 for(const route of extended){
  assert.equal(route.mapVersion,'tirana-urban-routes-v3',route.id);
  assert.ok(route.length>=extendedCourses.get(route.id)*1.075,route.id+' insufficient extension');
 }
});

test('new road ribbons retain actual asphalt and building clearance, with collision-free twelve-kart grids',()=>{
 for(const route of URBAN_RACE_ROUTES){
  const track=makeTrack(route.id),surface=courseRoadSurface(route.points,route.points.map((p,i)=>roads.get(key(p,route.points[(i+1)%route.points.length])).w));
  assert.equal(track.passingAudit.unresolved.length,0,route.id);
  assert.equal(track.mapVersion,route.mapVersion,route.id);
  assert.ok(track.startGrid.turn<.15&&track.startGrid.minimumWidth>=5.85,route.id+' unsuitable grid');
  const sides=circuitSides(track.points,track.width/2);
  for(const p of track.points){assert.ok(p.width>=5.7-1e-6,route.id+' bottleneck');assert.ok(buildingClearance(p.x,p.z)>p.width/2+1,route.id+' building');}
  for(const side of ['left','right'])for(let i=0;i<sides[side].length;i++){
   const p=sides[side][i],q=sides[side][(i+1)%sides[side].length];
   for(const t of [0,.25,.5,.75])assert.ok(surface.contains(p.x+(q.x-p.x)*t,p.z+(q.z-p.z)*t),route.id+' paved outside source road');
  }
  const racers=Array.from({length:12},(_,i)=>createRacer(track,'grid'+i,'Driver',i,true));
  for(const r of racers){const near=nearestPoint(track,r.x,r.z,r.index);assert.ok(near.distance+r.bodyWidth/2+.4<near.width/2,route.id+' grid boundary');for(const q of racers)if(q!==r)assert.ok(Math.hypot(q.x-r.x,q.z-r.z)>2,route.id+' grid overlap');}
 }
});

for(const route of URBAN_RACE_ROUTES)test(route.id+' AI completes the actual three-lap route',()=>{
 const track=makeTrack(route.id),r=createRacer(track,'ai','AI',0,true);
 for(let time=STEP;time<1000&&!r.finished;time+=STEP){stepRace([r],track,STEP,time,'pro');assert.ok([r.x,r.z,r.speed].every(Number.isFinite));const near=nearestPoint(track,r.x,r.z,r.index);assert.ok(near.distance+r.bodyWidth/2<=near.width/2+.05,route.id+' AI body leaves corridor');}
 assert.ok(r.finished,route.id+' AI did not finish');assert.equal(r.telemetry.completed,3);
});

test('twelve-rival packs finish all twenty courses without nonfinite state or blocked grids',()=>{
 for(const route of URBAN_RACE_ROUTES){
  const track=makeTrack(route.id),racers=Array.from({length:12},(_,i)=>createRacer(track,'ai'+i,'AI',i,true));
  for(let time=STEP;time<1000&&!racers.every(r=>r.finished);time+=STEP)stepRace(racers,track,STEP,time,'pro');
  assert.ok(racers.every(r=>r.finished),route.id+' pack stalled: '+racers.filter(r=>!r.finished).map(r=>r.id));
  assert.ok(racers.every(r=>[r.x,r.z,r.speed].every(Number.isFinite)),route.id);
 }
});

test('all historical IDs, defaults and cup entries resolve to selectable new geometry',()=>{
 for(const [old,id] of Object.entries(TRACK_ALIASES)){
  assert.equal(normalizeTrack(old),id);assert.equal(normalizeTrack(id),id);
  assert.equal(makeTrack(old),makeTrack(id));assert.ok(TRACKS.some(t=>t.id===id));
 }
 assert.equal(makeTrack().id,TRACKS[0].id);
 for(const cup of CUPS)assert.ok(TRACKS.some(t=>t.id===cup.track));
 assert.throws(()=>makeTrack('made-up-course'),/unavailable/);
});
