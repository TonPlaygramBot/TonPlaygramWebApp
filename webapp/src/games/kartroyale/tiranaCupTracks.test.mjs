import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {STEP,LAPS,TRACKS,makeTrack,createRacer,aiInput,nearestPoint,stepRace,equipKart,standings} from './simulation.mjs';
import {defaultKartForSlot} from './vehicleCatalog.mjs';
import {CUP_GRID,CUP_NAMES,CUP_STAGES,cupGrid,classifyCup} from './tiranaCup.mjs';
import {CUP_ROUTES} from './careerCupRoutes.mjs';
import {TIRANA_CUP_TRACKS,makeCupTrack} from './tiranaCupTracks.mjs';
import {CUP_STREETS} from './tiranaCupStreets.mjs';
import {WORLD} from './racingWorld.mjs';
import {urbanRouteStatistics} from './urbanRouteQuality.mjs';
import {parallelRoadOverlap} from './raceRouteAudit.mjs';
import {courseRoadSurface,buildingClearance} from './raceCourse.mjs';
import {circuitSides} from './trackEdges.mjs';
import {boostPads} from './arcadeRules.mjs';
import {jumpRamps} from './jumpRamps.mjs';
import {raceItemPickups} from './raceItems.mjs';
import {circuitNotes} from './raceNavigation.mjs';

const edgeKey=(a,b)=>[a.join(','),b.join(',')].sort().join('|');
function edges({points}) {
  const lengths=new Map();
  let total=0;
  points.forEach((p,i)=>{
    const q=points[(i+1)%points.length];
    const length=Math.hypot(q[0]-p[0],q[1]-p[1]);
    lengths.set(edgeKey(p,q),length);
    total+=length;
  });
  return {lengths,total};
}

test('Cup legs use distinct, mapped road loops without adding lobby or server IDs',()=>{
  assert.equal(TIRANA_CUP_TRACKS.length,3);
  assert.equal(LAPS,3);
  assert.throws(()=>makeCupTrack(TRACKS[0].id));
  assert.throws(()=>makeCupTrack());
  const earlier=[...TRACKS,...CUP_ROUTES].map(edges);
  const roads=new Map(WORLD.roads.map(e=>[edgeKey(e.a,e.b),e]));
  for(const route of CUP_STREETS) {
    assert.throws(()=>makeTrack(route.id));
    const layout=edges(route);
    assert.equal(layout.lengths.size,route.points.length);
    for(const other of earlier) {
      let overlap=0;
      for(const [edge,length] of layout.lengths) if(other.lengths.has(edge)) overlap+=length;
      assert.ok(overlap/Math.min(other.total,layout.total)<.1,route.id);
    }
    earlier.push(layout);
    const source=[...layout.lengths.keys()].map(k=>roads.get(k));
    assert.ok(source.every(e=>e&&!e.walk&&!e.tunnel&&e.w>=6.2&&
      !['private','no'].includes(e.access)&&!['private','no'].includes(e.motorVehicle)),route.id);
    assert.deepEqual(route.routeStats,urbanRouteStatistics(source));
    const widths=source.map(e=>e.w);
    assert.ok(parallelRoadOverlap(route.points,widths)<.1);
    const surface=courseRoadSurface(route.points,widths);
    const track=makeCupTrack(route.id);
    assert.equal(track,makeCupTrack(route.id));
    assert.equal(track.lapLimit,1);
    assert.equal(Math.round(track.length),route.length);
    assert.ok(track.points.every(p=>p.width>=5.7&&buildingClearance(p.x,p.z)>p.width/2+1));
    const sides=circuitSides(track.points,track.width/2);
    for(const side of [sides.left,sides.right]) for(const [i,a] of side.entries()) {
      const b=side[(i+1)%side.length];
      for(const t of [0,.25,.5,.75]) assert.ok(surface.contains(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t),route.id);
    }
  }
});

test('Each leg has a usable six-kart grid, checkpoints and pickups with an alternating turn direction',()=>{
  for(const [i,stage] of TIRANA_CUP_TRACKS.entries()){
    const track=makeCupTrack(stage.id);
    assert.ok(track.startGrid.minimumWidth>=5.85&&track.startGrid.turn<.15);
    const {gates,turns}=circuitNotes(track);
    assert.ok(gates.length===4&&gates[0]===0&&gates.every((d,i)=>!i||d>gates[i-1]));
    assert.equal(Math.sign(turns.reduce((sum,turn)=>sum+turn.change,0)),i===1?1:-1);
    assert.ok(boostPads(track).length>=6&&jumpRamps(track).length>=1&&raceItemPickups(track).length>=5);
    const grid=startingGrid(track);
    for(const r of grid){
      const p=nearestPoint(track,r.x,r.z,r.index);
      assert.ok(p.distance+r.bodyWidth/2+.4<p.width/2);
      assert.ok(grid.every(q=>r===q||Math.hypot(q.x-r.x,q.z-r.z)>2));
    }
  }
});

function startingGrid(track,rounds=[]) {
  const grid=cupGrid(rounds);
  return CUP_GRID.map((id,i)=>{
    const r=createRacer(track,id,CUP_NAMES[i],grid.indexOf(id),i!==0);
    equipKart(r,defaultKartForSlot(i).id);
    return r;
  });
}

test('The player and five Pro rivals can complete all three one-lap legs via the real timing gates',()=>{
  let rounds=[];
  for(const stage of CUP_STAGES){
    const policy={localTrackRivals:true,localSteeringPolish:true,
      noRaceItems:stage.theme==='Rain',captureDraft:stage.theme==='Rain'};
    const track=makeCupTrack(stage.id);
    const racers=startingGrid(track,rounds);
    const [player]=racers;
    for(let tick=1;tick<=120/STEP&&racers.some(r=>!r.finished);tick++){
      const time=tick*STEP;
      // Drive slot zero with ordinary controls. No position or gate overrides.
      if(!player.finished)player.input=aiInput(player,track,time,'pro',racers,policy);
      stepRace(racers,track,STEP,time,'pro',policy);
    }
    for(const r of racers){
      assert.ok(r.finished&&Number.isFinite(r.finishTime),stage.id+' '+r.id);
      assert.equal(r.progress,1);
      assert.equal(r.telemetry.completed,1);
      assert.equal(r.lapTimes.length,1);
      assert.equal(r.telemetry.lastLap.sectors.length,4);
    }
    rounds=classifyCup(rounds,{playerId:'you',trackId:stage.id,online:false,racers:standings(racers)});
    assert.equal(rounds.at(-1).order.length,6);
  }
  assert.equal(rounds.length,3);
});
