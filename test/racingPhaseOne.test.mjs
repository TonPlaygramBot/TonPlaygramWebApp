import test from 'node:test';
import assert from 'node:assert/strict';
import {TRACKS,STEP,createRacer,makeTrack,stepRace} from '../webapp/src/games/kartroyale/simulation.mjs';
import {localBattleRival,localTrackRival} from '../webapp/src/games/kartroyale/localRaceRivals.mjs';
import {landingPuffCount,landingPuffPose} from '../webapp/src/games/kartroyale/landingTyreVfx.mjs';

test('the full circuit catalogue has deterministic varied local grids and each grid completes',()=>{
  assert.equal(TRACKS.length,20);
  const grids=new Set();
  for (const {id} of TRACKS) {
    const track=makeTrack(id);
    const racers=Array.from({length:6},(_,i)=>createRacer(track,`ai-${i+1}`,'Rival',i+1,true));
    const styles=racers.slice(0,5).map(r=>localTrackRival(r,id));
    assert.deepEqual(styles,racers.slice(0,5).map(r=>localTrackRival(r,id)));
    assert.equal(new Set(styles).size,3);
    grids.add(styles.join(','));
    assert.equal(localTrackRival({...racers[0],ai:false},id),undefined);
    assert.equal(localTrackRival({...racers[0],id:'remote'},id),undefined);
    assert.equal(localBattleRival(racers[0],true),'inside');
    for(let tick=1;tick<=60*620&&!racers.every(r=>r.finished);tick++)
      stepRace(racers,track,STEP,tick*STEP,'pro',{localTrackRivals:true});
    assert.ok(racers.every(r=>r.finished&&!r.retired&&r.lapTimes.length===3&&Number.isFinite(r.finishTime)),id);
  }
  assert.ok(grids.size>=3);
});

test('landing launches a small bounded burst only on live contact, respecting motion settings',()=>{
  const r={x:4,z:5,groundY:8,yaw:0,airborne:false,speed:18,landingImpact:.66};
  assert.equal(landingPuffCount(true,r),4);
  assert.equal(landingPuffCount(true,{...r,landingImpact:1}),8);
  assert.equal(landingPuffCount(false,r),0);
  assert.equal(landingPuffCount(true,r,true),0);
  for(const flags of [{airborne:true},{landingImpact:NaN},{speed:0},{retired:true},{rollTime:.2},{disconnected:true},{finished:true}])
    assert.equal(landingPuffCount(true,{...r,...flags}),0);
  for (const yaw of [0,Math.PI/2]) {
    const a=landingPuffPose({...r,yaw},0),b=landingPuffPose({...r,yaw},1);
    assert.equal(a[1],8.09);
    assert.ok((a[0]-b[0])*Math.cos(yaw)-(a[2]-b[2])*Math.sin(yaw)<0);
    assert.ok(a[3]*Math.sin(yaw)+a[5]*Math.cos(yaw)<0);
  }
});
