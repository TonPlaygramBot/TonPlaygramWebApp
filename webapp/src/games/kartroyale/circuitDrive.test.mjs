import assert from 'node:assert/strict';
import test from 'node:test';
import {STEP, aiInput, createRacer, stepRace} from './legacySimulation.mjs';
import {sampleCircuitDistance} from './circuitMetrics.mjs';
import {createCornerStreak} from './cornerStreak.mjs';
import {circuitSteering} from './circuitDrive.mjs';
import {localTrackRival} from './localRaceRivals.mjs';
import {circuitNotes,routeCue} from './raceNavigation.mjs';

const straight={id:'test-straight',width:12,length:1600,topology:'open',points:[
  {x:0,z:0,yaw:0},{x:0,z:400,yaw:Math.PI/2},
  {x:400,z:400,yaw:Math.PI},{x:400,z:0,yaw:-Math.PI/2}
]};
const local={localTrackRivals:true,localSteeringPolish:true,localCircuitDrive:true};
function sprint(options,boost=false){
  const driver=createRacer(straight,'you','You',0,false,sampleCircuitDistance(straight,30));
  driver.input={throttle:true,boost};
  for(let i=0;i<180;i++)stepRace([driver],straight,STEP,i*STEP,'pro',options);
  return driver;
}

test('only the local VS AI policy unlocks circuit power and the boost ceiling',()=>{
  const stock=sprint();
  assert.deepEqual(stock,sprint({localCircuitDrive:true}));
  assert.equal(stock.speed,31);
  assert.equal(sprint(local).speed,36);
  assert.equal(sprint(local,true).speed,47);
  assert.ok(sprint(local).z>stock.z+10);
});

test('high-speed centre corrections stay fine, with more rotation under trail braking',()=>{
  const turn=(speed,steering,braking=false)=>circuitSteering({speed,steering,braking},1,false);
  assert.equal(turn(0,1),0);
  assert.ok(Math.abs(turn(36,.25))<Math.abs(turn(36,1))*.2);
  assert.ok(Math.abs(turn(10,1,true))>Math.abs(turn(10,1)));
  assert.ok(Math.abs(turn(10,1))>Math.abs(turn(36,1)));
  assert.equal(turn(25,1),-turn(25,-1));
});

test('only a sprinter spends nitro at the lights and a bend vetoes all boosts',()=>{
  const choose=(slot,at,speed)=>{
    const r=createRacer(straight,'ai-'+slot,'Rival',slot,true,sampleCircuitDistance(straight,at));
    r.speed=speed;
    return [aiInput(r,straight,2,'pro',[r],local).boost,localTrackRival(r,straight.id)];
  };
  for(let slot=1;slot<=5;slot++){
    const [launch,role]=choose(slot,50,0);
    assert.equal(launch,role==='sprinter');
    assert.equal(choose(slot,385,33)[0],false);
  }
});

test('the exit bonus requires a clean approach, braking and throttle, with no double payout',()=>{
  const track={...straight,topology:undefined};
  const turn=circuitNotes(track).turns.find(turn=>turn.at===400);
  function run({enabled=true,brake=true,crash=false,wait=0}={}){
    const driver=createRacer(track,'you','You');
    const meter=createCornerStreak(track,enabled);
    for(let i=-70;i<75+wait;i++){
      const at=turn.at+i*.2;
      const p=sampleCircuitDistance(track,at);
      const braking=brake&&i<-20;
      Object.assign(driver,p,{lap:1,velocityYaw:p.yaw,progress:at/track.length,speed:12,
        braking,acceleration:braking?-20:0,wallContact:crash&&i===0});
      driver.input.throttle=i>55+wait;
      meter.step(driver,STEP);
      if(i===54&&enabled&&brake&&!crash)assert.equal(meter.cue().exit,'ready');
    }
    return {driver,meter};
  }
  const {driver,meter}=run();
  assert.equal(driver.turbo,.72);
  assert.equal(meter.cue().exit,'boost');
  assert.deepEqual(meter.report(),{total:1,best:1,exits:1});
  for(const option of [{enabled:false},{brake:false},{crash:true},{wait:80}])
    assert.equal(run(option).driver.turbo,0);
});

test('the local brake cue anticipates the current approach, releasing below entry speed',()=>{
  const track={...straight,topology:undefined};
  const cue=(speed,distance,circuitDrive=true)=>{
    const p=sampleCircuitDistance(track,400-distance);
    const racer={...p,id:'you',velocityYaw:p.yaw,speed,lap:1,nextGate:1};
    return routeCue({track,racers:[racer],playerId:racer.id,circuitDrive});
  };
  assert.equal(cue(42,36).brake,true);
  assert.equal(cue(22,36).brake,undefined);
  assert.equal(cue(13,5).brake,undefined);
  assert.equal(cue(42,36,false).brake,undefined);
});
