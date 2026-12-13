import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stepSlipstream} from '../webapp/src/games/kartroyale/arcadeRules.mjs';
import {createRaceTelemetry, rivalIntervals} from '../webapp/src/games/kartroyale/raceTelemetry.mjs';
import {planRacecraft} from '../webapp/src/games/kartroyale/racecraft.mjs';
import {createRacer,stepRacer,STEP,makeTrack} from '../webapp/src/games/kartroyale/simulation.mjs';
import {sampleCircuitDistance} from '../webapp/src/games/kartroyale/circuitMetrics.mjs';

function vehicle(id,z,extra={}) {
  return {id, slot:0, x:0, z, yaw:0, speed:20, telemetry:createRaceTelemetry(), ...extra};
}
function follow(count,field,track) {
  for(let i=0;i<count;i++)stepSlipstream(field,STEP,track);
}

test('slipstream rewards time in a moving wake once, resets and respects cooldown',()=>{
  const r=vehicle('me',0), lead=vehicle('ahead',10), field=[r,lead];
  follow(89,field);
  assert.equal(r.telemetry.draftActive,true);
  assert.equal(r.telemetry.draftBoosts,0);
  assert.ok(r.slipstream>1.48);
  const before=structuredClone(field);
  for(const dt of [0,-.1,NaN])stepSlipstream(field,dt);
  assert.deepEqual(field,before);
  follow(1,field);
  assert.equal(r.turbo,1.1);
  assert.equal(r.slipstream,0);
  assert.equal(r.telemetry.draftCooldown,4);
  assert.equal(r.telemetry.draftBoosts,1);
  assert.ok(Math.abs(r.telemetry.draftSeconds-1.5)<1e-9);
  follow(240,field);
  assert.equal(r.telemetry.draftCooldown,0);
  assert.equal(r.slipstream,0);
  assert.equal(r.boostEvent,1);
  follow(90,field);
  assert.equal(r.boostEvent,2);
  assert.equal(r.telemetry.draftBoosts,2);
});

test('off-axis and distant wakes are weaker and extra racers cannot double a charge',()=>{
  function charge(...targets){
    const r=vehicle('me',0);
    follow(45,[r,...targets]);
    return r.slipstream;
  }
  const centre=charge(vehicle('a',10));
  const side=charge(vehicle('b',10,{x:1.75}));
  const far=charge(vehicle('c',18));
  assert.ok(side>0&&side<centre&&far>0&&far<centre);
  assert.equal(charge(vehicle('a',10),vehicle('b',14)),centre);
  assert.equal(charge(vehicle('b',14),vehicle('a',10)),centre);
});

test('no wake from stationary, disabled, opposite or elevated karts and braking cancels stored charge',()=>{
  for(const patch of [{speed:0},{speed:-2},{airborne:true},{reversing:true},{retired:true},{disconnected:true},
      {finished:true},{wallContact:true},{groundY:8},{yaw:Math.PI},{x:2.3}]){
    const r=vehicle('me',0);
    follow(200,[vehicle('ahead',10,patch),r]);
    assert.equal(r.telemetry.draftActive,false);
    assert.equal(r.telemetry.draftSeconds,0);
    assert.equal(r.slipstream,0);
  }
  for(const patch of [{braking:true},{collision:.1},{wallContact:true},{airborne:true}]){
    const r=vehicle('me',0,{slipstream:1.49,...patch});
    follow(1,[r,vehicle('ahead',10)]);
    assert.equal(r.slipstream,0);
    assert.equal(r.telemetry.draftBoosts,0);
  }
});

test('circuit projection rejects different legs and follows a wake through the start line',()=>{
  const track={points:[{x:0,z:0},{x:0,z:100},{x:30,z:100},{x:30,z:-50},{x:0,z:-50}],length:360};
  const r=vehicle('me',-4,{index:4}),lead=vehicle('lead',6,{index:1});
  follow(30,[r,lead],track);
  assert.equal(r.slipstream,0);
  lead.index=0;
  follow(30,[r,lead],track);
  assert.ok(r.slipstream>.49);
});

test('a sprinter sets up a tow then pulls out, releasing the line for closing rear traffic',()=>{
  const near={yaw:0,width:8,lane:0};
  const r=vehicle('me',0),lead=vehicle('lead',13,{x:.7,speed:19});
  const tow=planRacecraft(r,near,[r,lead],1,0,true,true);
  assert.equal(tow.lane,-.7);
  assert.equal(tow.aiPassUntil,0);
  assert.equal(tow.boostSafe,false);
  r.slipstream=1.25;
  const pass=planRacecraft(r,near,[r,lead],1,0,true,true);
  assert.ok(pass.aiPassUntil>1);
  const rear=vehicle('rear',-14,{x:-pass.lane,speed:40});
  const yieldPlan=planRacecraft(r,near,[r,lead,rear],1,0,true,true);
  assert.notEqual(yieldPlan.lane,pass.lane);
});

test('two karts on one route segment have distinct distances and reversing across the line gains no lap',()=>{
  const track=makeTrack('tirana-brryli');
  const racers=[.6,1.7].map((at,i)=>{
    const r=createRacer(track,i,'Racer',i);
    const p=sampleCircuitDistance(track,at);
    Object.assign(r,p,{velocityYaw:p.yaw,lap:1,nextGate:1});
    stepRacer(r,{},track,STEP,1);
    return r;
  });
  assert.equal(racers[0].index,racers[1].index);
  const intervals=rivalIntervals(racers,0,track.length);
  assert.equal(intervals[0].id,1);
  assert.equal(intervals[0].meters,1);
  const r=racers[0],before=r.progress;
  Object.assign(r,sampleCircuitDistance(track,-.1));
  stepRacer(r,{},track,STEP,2);
  assert.ok(r.progress<before&&r.progress>-.01);
  assert.equal(r.lap,1);
  assert.equal(r.nextGate,1);
});
