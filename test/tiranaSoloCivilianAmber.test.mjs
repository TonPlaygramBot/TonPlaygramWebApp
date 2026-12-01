import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {amberSecondsRemaining,signalPhase} from '../webapp/src/games/tiranastreets-november/shared/streetLayout.mjs';
import {redSignalGap,trafficDecision} from '../webapp/src/games/tiranastreets-november/shared/trafficSimulation.mjs';
import {VERIFIED_SIGNALS} from '../webapp/src/games/tiranastreets-november/shared/streetLayout.mjs';

const aliDemi=VERIFIED_SIGNALS.find(s=>s.id==='node/1841668967');
assert.ok(aliDemi);
const seconds=(signal,local)=>local+(signal.axis===0?0:12)-signal.junction*1.7+3200;
const carAt=(forward=6.5,speed=10)=>({id:'test-car',
  x:aliDemi.x+Math.sin(aliDemi.yaw)*forward,z:aliDemi.z+Math.cos(aliDemi.yaw)*forward,
  heading:aliDemi.yaw,model:'sedan',npcDriver:true,driver:null,speed,cruise:11,w:1.9,d:4.5
});
const early=seconds(aliDemi,9.2);
const late=seconds(aliDemi,10.85);

test('existing phase offsets still expose only the two-second amber window on both approaches',()=>{
  for(const axis of [0,1]) {
    const s={...aliDemi,axis};
    for(const [local,phase,remaining] of [[8.9,'green',0],[9.2,'amber',1.8],[10.85,'amber',.15],[11.1,'red',0]]) {
      const at=seconds(s,local);
      assert.equal(signalPhase(s,at),phase);
      assert.ok(Math.abs(amberSecondsRemaining(s,at)-remaining)<1e-8);
    }
  }
});

test('an ordinary moving car too close for a comfortable stop can clear early amber only',()=>{
  const near=carAt();
  assert.ok(Number.isFinite(redSignalGap(near,early)));
  assert.equal(redSignalGap(near,early,true),Infinity);
  assert.ok(Number.isFinite(redSignalGap(near,late,true)));
  assert.ok(Number.isFinite(redSignalGap(near,seconds(aliDemi,11.4),true)));
});

test('a slow, stopped or distant civilian does not enter on amber',()=>{
  for(const car of [carAt(6.5,0),carAt(6.5,3),carAt(26,10)])assert.ok(Number.isFinite(redSignalGap(car,early,true)));
});

test('police, special/service and player-driven vehicles keep the former stop behavior',()=>{
  for(const marker of [{model:'police'},{service:'police'},{forceVehicle:'patrol_sedan'},{responsePhase:'patrol'},{driver:'local'},{npcDriver:false}]){
    assert.ok(Number.isFinite(redSignalGap({...carAt(),...marker},early,true)));
  }
});

test('an approaching car respects a pedestrian and a queue even when no amber stop is required',()=>{
  const approaching=carAt();
  const crossing=carAt(1,0);
  const person={...crossing,id:'walker',kind:'civilian',motion:'walk',health:100};
  const leader={...crossing,id:'leader'};
  assert.equal(trafficDecision(approaching,[],[person],early,true).reason,'pedestrian');
  assert.equal(trafficDecision(approaching,[leader],[],early,true).reason,'vehicle');
});
