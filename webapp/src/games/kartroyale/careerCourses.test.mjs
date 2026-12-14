import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {KARTS,TRACKS,STEP,createRacer,makeTrack,nearestPoint,stepRace,aiInput} from './simulation.mjs';
import {makeCareerCourse,CAREER_COURSES,CITY_CUP,RETURN_LEGS} from './careerCourses.mjs';
import {CUP_ROUTES} from './careerCupRoutes.mjs';
import {careerStages,normalizeStreetCareer,finishStreetStage,stageUnlocked,challengeProgress} from './streetCareer.mjs';
import {WORLD} from './racingWorld.mjs';
import {buildingClearance,courseRoadSurface} from './raceCourse.mjs';
import {circuitSides} from './trackEdges.mjs';
import {urbanRouteStatistics} from './urbanRouteQuality.mjs';
import {boostPads} from './arcadeRules.mjs';
import {circuitNotes} from './raceNavigation.mjs';
import {drivingLinePlan} from './drivingLine.mjs';
import {rivalPace} from './rivalPace.mjs';

const stages=careerStages(CAREER_COURSES);
const fresh=()=>normalizeStreetCareer({},CAREER_COURSES,KARTS);
const outcome=(id,place=1,telemetry={})=>({
  playerId:'you',trackId:id,online:false,
  racers:[...Array.from({length:place-1},(_,i)=>({id:'ai-'+i,finished:true,finishTime:90})),
    {id:'you',finished:true,finishTime:91,health:100,telemetry}]
});
const run=(profile,id,result)=>finishStreetStage(profile,CAREER_COURSES,KARTS,id,result);

test('City Cup and paired returns preserve legacy stage progress and keep goals replay-safe',()=>{
  const forward=TRACKS[0].id,reverse=RETURN_LEGS[0].id,cup=CITY_CUP[0].id;
  const legacy=finishStreetStage(fresh(),TRACKS,KARTS,forward,outcome(forward)).profile;
  let p=normalizeStreetCareer(JSON.parse(JSON.stringify(legacy)),CAREER_COURSES,KARTS);
  assert.equal(p.xp,200);
  assert.equal(stageUnlocked(p,stages,reverse),true);
  assert.equal(stageUnlocked(p,stages,RETURN_LEGS[1].id),false);
  assert.equal(stageUnlocked(fresh(),stages,cup),true);
  const won=run(p,cup,outcome(cup,1,{topSpeed:36}));
  assert.equal(won.bonus,stages.find(s=>s.id===cup).reward+150);
  assert.equal(run(won.profile,cup,outcome(cup,1,{topSpeed:36})).bonus,0);
  assert.equal(run(won.profile,cup,outcome(cup,4)).completed,false,'a failed replay must not be described as a win');
  assert.equal(run(won.profile,cup,outcome(cup,4)).profile.completed[cup],true);
  assert.equal(run(won.profile,reverse,outcome(reverse,1)).profile.best[forward],91);
  for(const {id} of CITY_CUP){
    assert.ok(stageUnlocked(p,stages,id));
    p=run(p,id,outcome(id)).profile;
  }
  assert.equal(stageUnlocked(p,stages,TRACKS[2].id),false);
  assert.equal(stageUnlocked(p,stages,RETURN_LEGS[1].id),false);
  assert.deepEqual(normalizeStreetCareer(p,CAREER_COURSES,KARTS),p);
  assert.equal(normalizeStreetCareer({challenges:{[forward]:'speed'}},CAREER_COURSES,KARTS).xp,0);
});

test('five telemetry challenges need real observations and a matching offline finish',()=>{
  const lap=(time,valid=true)=>({time,clean:true,valid});
  const measurements=[{topSpeed:35},{driftDistance:25},{laps:[lap(16)]},{draftSeconds:1},{laps:[lap(18),lap(17)]}];
  for(const [i,measurement] of measurements.entries()){
    assert.equal(challengeProgress(stages[i],measurement).met,true);
    assert.equal(challengeProgress(stages[i],{topSpeed:Infinity,laps:[lap(18,false),lap(17,false)]}).met,false);
  }
  const id=TRACKS[0].id,good=outcome(id,1,measurements[0]);
  for(const bad of [{online:true},{timeTrial:true},{trackId:'other'},{racers:[]},{racers:[{...good.racers[0],retired:true}]}])
    assert.deepEqual(run(fresh(),id,{...good,...bad}).profile,fresh());
});

test('reverse starts use a dedicated ordered course and leave cached multiplayer geometry intact',()=>{
  assert.equal(RETURN_LEGS.length,20);
  for(const {id,requires} of RETURN_LEGS){
    const original=makeTrack(requires),before=structuredClone(original.points),reverse=makeCareerCourse(id);
    assert.equal(reverse.length,original.length);
    assert.equal(makeCareerCourse(id),reverse);
    assert.throws(()=>makeTrack(id));
    const index=before.findIndex(p=>p.x===reverse.points[0].x&&p.z===reverse.points[0].z);
    for(const [i,p] of reverse.points.entries()){
      const forward=before[(index-i+before.length)%before.length],q=reverse.points[(i+1)%before.length];
      assert.deepEqual([p.x,p.z,p.width],[forward.x,forward.z,forward.width]);
      assert.equal(p.yaw,Math.atan2(q.x-p.x,q.z-p.z));
      if(i)assert.ok(p.distance>reverse.points[i-1].distance);
    }
    assert.deepEqual(original.points,before);
  }
});

test('the six City Cup layouts use actual roads and preserve asphalt and building clearance',()=>{
  const key=(a,b)=>[a.join(','),b.join(',')].sort().join('|');
  const roads=new Map(WORLD.roads.map(e=>[key(e.a,e.b),e]));
  const routes=TRACKS.map(t=>t.points);
  const edges=pts=>new Map(pts.map((p,i)=>{
    const q=pts[(i+1)%pts.length];return [key(p,q),Math.hypot(p[0]-q[0],p[1]-q[1])];
  }));
  const sum=map=>[...map.values()].reduce((a,b)=>a+b,0);
  assert.equal(CUP_ROUTES.length,6);
  for(const route of CUP_ROUTES){
    const map=edges(route.points),source=[...map.keys()].map(k=>roads.get(k));
    assert.equal(new Set(route.points.map(p=>p.join(','))).size,route.points.length);
    assert.ok(source.every(r=>r&&!r.walk&&!r.tunnel&&r.w>=6.2&&!['private','no'].includes(r.access)&&!['private','no'].includes(r.motorVehicle)));
    assert.deepEqual(route.routeStats,urbanRouteStatistics(source));
    for(const old of routes){
      const other=edges(old);
      const shared=[...map].reduce((s,[k,d])=>s+(other.has(k)?d:0),0);
      assert.ok(shared/Math.min(sum(map),sum(other))<=.7);
    }
    routes.push(route.points);
    const track=makeCareerCourse(route.id);
    const surface=courseRoadSurface(route.points,source.map(r=>r.w));
    assert.ok(track.points.every(p=>p.width>=5.7&&buildingClearance(p.x,p.z)>p.width/2+1),route.id);
    const sides=circuitSides(track.points,track.width/2);
    for(const line of [sides.left,sides.right])for(const [i,a] of line.entries()){
      const b=line[(i+1)%line.length];
      for(const u of [0,.25,.5,.75])assert.ok(surface.contains(a.x+(b.x-a.x)*u,a.z+(b.z-a.z)*u),route.id);
    }
    assert.throws(()=>makeTrack(route.id));
  }
});

test('offline Pro planning anticipates corners without changing a server driver or ignoring a blocked lane',()=>{
  const track=makeCareerCourse('cup-llagami');
  const rival=createRacer(track,'ai-1','Rival',1,true),remote={...rival,id:'remote'};
  const policy={localTrackRivals:true,localSteeringPolish:true};
  assert.deepEqual(aiInput(remote,track,0,'pro',[remote],policy),aiInput(remote,track,0,'pro',[remote]));
  const at=nearestPoint(track,rival.x,rival.z,rival.index);
  const lead={...remote,x:rival.x+2.6*Math.sin(at.yaw),z:rival.z+2.6*Math.cos(at.yaw)};
  const blocked=aiInput({...rival,speed:20},track,1,'pro',[lead],policy);
  assert.equal(blocked.brake,true);
  assert.equal(blocked.boost,false);
  assert.equal(blocked.throttle,false);
  const speeds=track.points.map((p,index)=>rivalPace(track,{...p,index},rival,'inside').speed);
  assert.ok(Math.min(...speeds)<12&&Math.max(...speeds)>40);
  assert.deepEqual(speeds,track.points.map((p,index)=>rivalPace(track,{...p,index},rival,'inside').speed));
});

test('every alternate grid has legal spawn slots, cues, timing gates and five Pro finishers',()=>{
  const opts={localTrackRivals:true,localSteeringPolish:true};
  for(const {id} of [...CITY_CUP,...RETURN_LEGS]){
    const track=makeCareerCourse(id);
    assert.ok(track.startGrid.minimumWidth>=5.85&&track.startGrid.turn<.15,id);
    assert.ok(boostPads(track).length&&drivingLinePlan(track).stations.length);
    const gates=circuitNotes(track).gates;
    assert.ok(gates.length===4&&gates[0]===0&&gates.every((g,i)=>!i||g>gates[i-1]));
    const grid=Array.from({length:6},(_,i)=>createRacer(track,i?'ai-'+i:'you','Driver',i,!!i));
    for(const r of grid){
      const near=nearestPoint(track,r.x,r.z,r.index);
      assert.ok(near.distance+r.bodyWidth/2+.4<near.width/2,id);
      assert.ok(grid.every(q=>r===q||Math.hypot(q.x-r.x,q.z-r.z)>2));
    }
    const rivals=grid.slice(1);
    for(let tick=1;tick<=620*60&&rivals.some(r=>!r.finished);tick++)stepRace(rivals,track,STEP,tick*STEP,'pro',opts);
    assert.ok(rivals.every(r=>r.finished&&r.telemetry.completed===3&&r.lapTimes.length===3&&Number.isFinite(r.finishTime)),id);
  }
});
