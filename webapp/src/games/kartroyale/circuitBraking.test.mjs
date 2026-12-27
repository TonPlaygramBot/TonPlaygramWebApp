import assert from 'node:assert/strict';
import {test} from 'node:test';
import {STEP,aiInput,createRacer,stepRace} from './legacySimulation.mjs';
import {circuitDistance,sampleCircuitDistance} from './circuitMetrics.mjs';
import {localTrackRival} from './localRaceRivals.mjs';
import {rivalPace} from './rivalPace.mjs';

const local={localTrackRivals:true,localSteeringPolish:true};
const square={id:'corner',width:6.2,length:400,points:[
  {x:0,z:0,yaw:0},{x:0,z:100,yaw:Math.PI/2},
  {x:100,z:100,yaw:Math.PI},{x:100,z:0,yaw:-Math.PI/2}
]};

test('a slowing Pro rival holds the brake, coasts, then accelerates once the corner opens',()=>{
  const start=sampleCircuitDistance(square,80);
  const r=createRacer(square,'ai-1','Rival',1,true,start);
  const target=rivalPace(square,start,r,localTrackRival(r,square.id)).speed;
  const pedals=(traffic=[])=>{
    const input=aiInput(r,square,5,'pro',[r,...traffic],local);
    return [input.brake,input.throttle];
  };
  r.speed=target-.8;
  r.braking=true;
  assert.deepEqual(pedals(),[true,false]);
  r.braking=false;
  assert.deepEqual(pedals(),[false,false]);
  // A stopped kart overrides the coast interval immediately.
  const stopped=createRacer(square,'you','Driver',0,false,sampleCircuitDistance(square,84));
  assert.deepEqual(pedals([stopped]),[true,false]);
  Object.assign(r,sampleCircuitDistance(square,110),{velocityYaw:Math.PI/2});
  assert.deepEqual(pedals(),[false,true]);
});

test('the low-speed coast applies only to a local Pro rival and releases below turning speed',()=>{
  const r=createRacer(square,'ai-1','Rival',1,true,sampleCircuitDistance(square,99));
  const choose=(policy,difficulty='pro')=>aiInput(r,square,5,difficulty,[r],policy);
  r.speed=8.1;
  assert.equal(choose(local).brake,true);
  r.speed=7.9;
  const coast=choose(local);
  assert.deepEqual([coast.brake,coast.throttle,coast.boost],[false,false,false]);
  assert.equal(choose(undefined).throttle,true);
  assert.equal(choose(local,'street').throttle,true);
  r.speed=7.2;
  assert.equal(choose(local).throttle,true);
  r.id='remote';
  r.speed=7.9;
  assert.deepEqual(choose(local),choose(undefined));
});

test('all Pro karts negotiate mapped hairpins without rapid pedal changes or a stalled exit',async()=>{
  const {makeTrack}=await import('./simulation.mjs');
  for(const [id,at] of [['tirana-sulejman-delvina',95],['tirana-marie-kraja',155]]){
    const track=makeTrack(id);
    for(let slot=1;slot<=5;slot++){
      const msg=id+' slot '+slot;
      const r=createRacer(track,'ai-'+slot,'Rival',slot,true,sampleCircuitDistance(track,at));
      r.speed=31;
      let brakeStarts=0,swaps=0,metres=0;
      for(let tick=0;tick<390&&metres<78;tick++){
        const prior=r.input;
        stepRace([r],track,STEP,5+tick*STEP,'pro',local);
        if(r.input.brake&&!prior?.brake)brakeStarts++;
        if((r.input.brake&&prior?.throttle)||(r.input.throttle&&prior?.brake))swaps++;
        metres=circuitDistance(track,r)-at;
      }
      assert.ok(metres>=78&&r.speed>14&&r.recoveryAt<0,msg+' failed to exit at speed');
      assert.ok(brakeStarts>0&&brakeStarts<20,msg+' brake applications '+brakeStarts);
      assert.ok(swaps<10,msg+' direct pedal swaps '+swaps);
    }
  }
});
