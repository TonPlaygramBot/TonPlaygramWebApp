import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRACKS, STEP, createRacer, makeTrack, stepRace, stepRacer
} from '../webapp/src/games/kartroyale/simulation.mjs';
import {resolveKartContact} from '../webapp/src/games/kartroyale/collisions.mjs';

const track=makeTrack(TRACKS[0].id);
const player=()=>createRacer(track,'you','You',0,false);

test('on-track recovery preserves race progress, kart and next checkpoint',()=>{
  const r=player();
  r.lap=2;
  r.index=Math.floor(track.points.length / 3);
  r.gates=6;
  r.nextGate=2;
  r.progress=1.32;
  r.lapStartedAt=90;
  r.lapTimes=[44,46];
  r.speed=2;
  r.x=0; r.z=0;
  const before={ lap:r.lap,gates:r.gates,nextGate:r.nextGate,progress:r.progress,index:r.index,
    lapTimes:[...r.lapTimes],lapStartedAt:r.lapStartedAt,kartId:r.kartId };
  stepRacer(r,{recover:true},track,STEP,92);
  const after=Object.fromEntries(Object.keys(before).map(key=>[key,r[key]]));
  assert.deepEqual(after,before);
  assert.equal(r.x,track.points[before.index].x);
  assert.equal(r.speed,0);
});

test('player steering is responsive at low speed, measured at boost speed, and unwinds',()=>{
  const approach=(speed,previous=0,steer=1)=>{
    const r=player();
    const p=track.points[r.index];
    r.x=p.x; r.z=p.z; r.yaw=r.velocityYaw=p.yaw;
    r.speed=speed; r.steering=previous;
    stepRacer(r,{ steer, throttle:true },track,STEP,4);
    return r;
  };
  const low=approach(7), fast=approach(31);
  assert.ok(low.steering>fast.steering+.04,'the low-speed rack should move faster');
  assert.ok(low.yawRate<0&&fast.yawRate<0,'right direction must remain screen-relative');
  assert.ok(approach(20,.25,-1).steering<0,'countersteer should correct without carrying a stale turn');
  assert.ok(approach(20,.4,0).steering<.28,'released steering should centre promptly');
});

test('pro AI field finishes and beats rookie pace without granting checkpoints',()=>{
  const field=(difficulty)=>{
    const six=Array.from({length:6},(_,i)=>createRacer(track,`ai-${i}`,`AI ${i}`,i,true));
    for(let tick=1;tick<250/STEP&&!six.every(r=>r.finished);tick++){
      if(tick%60===0) assert.ok(six.every(r=>r.gates<=13));
      stepRace(six,track,STEP,tick*STEP,difficulty);
    }
    assert.ok(six.every(r=>r.finished&&r.telemetry.completed===3),JSON.stringify(six.map(r=>[r.slot,r.lap])));
    return Math.max(...six.map(r=>r.finishTime));
  };
  assert.ok(field('pro')+10<field('rookie'));
});

test('hard off-axis contact moves lighter chassis farther; a paint rub does not hop',()=>{
  const narrow=player(), wide=player();
  Object.assign(narrow,{slot:0,x:0,z:0,yaw:0,velocityYaw:Math.PI/2,speed:22,bodyLength:2,bodyWidth:1.48});
  Object.assign(wide,{slot:1,x:1.5,z:0,yaw:0,velocityYaw:0,speed:0,bodyLength:2,bodyWidth:1.8});
  resolveKartContact(narrow,wide);
  const narrowVX=Math.sin(narrow.velocityYaw)*narrow.speed;
  const wideVX=Math.sin(wide.velocityYaw)*wide.speed;
  assert.ok(22-narrowVX>wideVX);
  assert.ok(Math.abs(22-narrowVX-wideVX*1.8/1.48)<1e-8,'planar momentum is conserved');
  assert.ok(Math.abs(narrow.x)>wide.x-1.5);
  assert.ok(narrow.damageSide>wide.damageSide&&wide.damageSide>0);
  assert.ok(narrow.hop>0);
  const fresh=player(), stationary=player();
  Object.assign(fresh,{x:0,z:0,yaw:0,velocityYaw:0,speed:1});
  Object.assign(stationary,{x:0,z:1.9,yaw:0,velocityYaw:0,speed:0});
  resolveKartContact(fresh,stationary);
  assert.equal(fresh.hop,0);
  assert.equal(fresh.health,100);
});

test('six pro rivals round the Riza Abazi opening hairpin without a forced retreat',()=>{
  const route=makeTrack('tirana-riza-abazi');
  const pack=Array.from({length:6},(_,i)=>createRacer(route,'ai-'+i,'AI '+i,i,true));
  const options={localTrackRivals:true,localSteeringPolish:true};
  for(let i=1;i<=15/STEP;i++)stepRace(pack,route,STEP,i*STEP,'pro',options);
  for(const r of pack){
    assert.ok(r.recoveryAt<0,r.id+' requested recovery at '+r.recoveryAt);
    assert.ok(r.progress*route.length>145,r.id+' stalled at '+r.progress*route.length);
  }
});

test('solo pro rivals straighten out before accelerating into the opposite barrier',()=>{
  // Without the exit correction all three driving styles crossed Kavaja's
  // narrow straight and struck the far wall at about 30 m/s near 1,250 m.
  const options={localTrackRivals:true,localSteeringPolish:true};
  for(const [id,slots,seconds] of [
    ['tirana-kavaja-center',[1,2,3],54],
    ['tirana-gjollesha-lana',[1],68],
    ['tirana-gurakuqi',[1],43]
  ]){
    const route=makeTrack(id);
    for(const slot of slots){
      const r=createRacer(route,'ai-'+slot,'AI '+slot,slot,true);
      const label=id+' '+r.id;
      for(let tick=1;tick<=seconds/STEP && r.lap<2;tick++){
        const before=r.impactId,speed=r.speed;
        stepRace([r],route,STEP,tick*STEP,'pro',options);
        if(r.impactId!==before&&r.impactMaterial==='metal'){
          assert.ok(speed<20,label+' hit the wall at '+speed+' m/s');
        }
      }
      assert.equal(r.lap,2,label+' missed its first-lap deadline');
      assert.ok(r.recoveryAt<0,label+' relied on a recovery');
    }
  }
});

test('ranking stays continuous when reversing past the start and halfway point',()=>{
  const r=player(),n=track.points.length;
  Object.assign(r,{index:1,lap:1,gates:1,nextGate:1,progress:0});
  for(let i=n;i>=Math.floor(n*.42);i--){
    const p=track.points[i%n],before=r.progress;
    Object.assign(r,{x:p.x,z:p.z,yaw:p.yaw,velocityYaw:p.yaw});
    stepRacer(r,{},track,STEP,10+(n-i)*STEP);
    assert.ok(Math.abs(r.progress-before)<.05,'projection jumped at '+i);
  }
  assert.ok(r.progress<-.45);
  assert.equal(r.gates,1);
  assert.equal(r.lap,1);
});

test('the finish line is exactly three laps from the starting line',()=>{
  const r=player(),n=track.points.length,p=track.points[1];
  Object.assign(r,{index:n-2,lap:3,gates:12,nextGate:0,progress:2.99,x:p.x,z:p.z,yaw:p.yaw,velocityYaw:p.yaw});
  stepRacer(r,{},track,STEP,180);
  assert.ok(r.finished);
  assert.equal(r.progress,3);
  assert.equal(r.gates,13);
});
