import assert from 'node:assert/strict';
import {test} from 'node:test';
import {resampleCircuit} from './grandRouteCore.mjs';
import {sampleCircuitDistance} from './circuitMetrics.mjs';
import {createRacer,makeTrack,STEP,stepRacer} from './simulation.mjs';
import {getRaceItemCues,shouldAIUseRaceItem,stepRaceItems} from './raceItems.mjs';
import {RUSH,equipRush,rushStatus,rushWindup} from './rocketRush.mjs';
import {localTrackRival} from './localRaceRivals.mjs';

const circuit=makeTrack('tirana-prokop-mima');
const track={length:2000,width:16,points:[[0,0],[0,500],[500,500],[500,0]].map(([x,z])=>({x,z,width:16}))};
function grid(count=2) {
  const racers=Array.from({length:count},(_,i)=>Object.assign(createRacer(circuit,'ai-'+(i+1),'AI',i,false),
    {x:0,z:70+i*15,yaw:0,velocityYaw:0,index:0,groundY:0,speed:15,progress:(70+i*15)/track.length}));
  equipRush(racers);
  return racers;
}
function step(racers,n=1){
  for(let i=0;i<n;i++){
    for(const r of racers)if(r.ai)r.input.useItem=shouldAIUseRaceItem(r,racers,track,4+i*STEP);
    stepRaceItems(racers,track,STEP,4+i*STEP);
  }
}

test('reversed grid retains all five local circuit roles without granting roles to ordinary mismatched IDs',()=>{
  for(const r of grid(5)) {
    r.ai=true;
    assert.ok(localTrackRival(r,circuit.id));
    const role=localTrackRival(r,circuit.id);
    delete r.rush;
    assert.equal(localTrackRival(r,circuit.id),undefined);
    r.slot++;
    assert.equal(localTrackRival(r,circuit.id),role);
  }
});

test('rear launch shares the reload, hits the trailing nose, never the kart ahead, and counts once',()=>{
  const [back,r,front]=grid(3);
  const racers=[r,back,front];
  const cue=getRaceItemCues(r,racers);
  assert.equal(cue.frontClear,true);
  assert.equal(cue.rearClear,true);
  r.input.useItem=r.input.shootBack=true;
  step(racers);
  assert.ok(r.itemRocket.vz<0 && r.itemRocket.z<r.z);
  assert.equal(getRaceItemCues(back,racers).side,'front');
  assert.equal(getRaceItemCues(front,racers).incoming,null);
  r.input.useItem=false;
  step(racers);
  r.input.useItem=true;r.input.shootBack=false;
  step(racers,30);
  assert.equal(r.rush.shots,1);
  assert.equal(r.rush.rearHits,1);
  assert.equal(r.rush.rearShots,1);
  assert.equal(r.rush.chase,null);
  assert.equal(back.damageFront,12);
  assert.equal(back.damageRear,0);
  assert.equal(front.health,100);
  assert.equal(rushStatus(r).ready,false);
});

test('guarded and airborne karts cue no clear shot, passing rockets do not warn and regular races stay forward only',()=>{
  const [r,t]=grid();
  r.itemShield=1;
  assert.equal(getRaceItemCues(t,[r,t]).rearClear,false);
  t.input.useItem=t.input.shootBack=true;
  step([r,t],25);
  assert.equal(t.rush.rearHits,0);
  assert.equal(r.rush.blocks,1);
  assert.equal(r.health,100);
  t.itemRocket={x:0,z:r.z+6,y:.65,vx:0,vz:52,life:1};
  assert.equal(getRaceItemCues(r,[r,t]).incoming,null);
  t.itemRocket.vz=-52;t.itemRocket.life=.001;
  assert.equal(getRaceItemCues(r,[r,t]).incoming,null);
  r.airborne=true;
  assert.equal(getRaceItemCues(r,[r,t]).incoming,null);
  const [a,b]=grid();
  delete a.rush;delete b.rush;
  b.input.useItem=b.input.shootBack=true;
  step([a,b]);
  assert.ok(b.itemRocket.vz>0);
});

test('rivals telegraph a rear shot, abort on evasion, and cannot transfer the countdown to a new driver',()=>{
  const [behind,r,other]=grid(3);
  other.x=5;other.z=behind.z;
  r.ai=true;
  step([r,behind,other],10);
  assert.equal(r.rush.aim,'rear');
  assert.equal(getRaceItemCues(behind,[r,behind,other]).aim,'front');
  assert.equal(r.rush.shots,0);
  behind.x=-5;other.x=0;
  step([r,behind,other]);
  assert.equal(r.rush.aimTime,rushWindup(r.slot,true));
  assert.equal(r.rush.aimId,other.id);
  other.x=5;
  step([r,behind,other]);
  assert.equal(r.rush.aim,'');
  assert.equal(r.rush.shots,0);
  behind.x=0;
  step([r,behind,other],31);
  assert.equal(r.rush.rearShots,1);
  assert.equal(r.rush.aim,'');
});

test('a confirmed pass on the struck driver awards turbo once and cannot be earned by a reset or teleport',()=>{
  for(const scenario of ['pass','teleport','reset','expire','wrong','blocked']){
    const [r,t,other]=grid(3);
    r.input.useItem=true;
    if(scenario==='blocked')t.itemShield=1;
    step([r,t,other],22);
    if(scenario==='blocked'){assert.equal(r.rush.chase,null);continue}
    assert.equal(r.rush.chase.id,t.id);
    if(scenario==='expire') step([r,t,other],Math.ceil(RUSH.passWindow/STEP));
    if(scenario==='reset') t.recoveryAt=16;
    if(scenario==='wrong') other.progress=r.progress-.02;
    if(scenario==='teleport')r.progress+=.013;
    for(let i=0;i<55;i++){
      if(scenario!=='wrong'){r.progress+=.5/track.length;r.z+=.5;}
      step([r,t,other]);
    }
    assert.equal(r.rush.passes,scenario==='pass'?1:0);
    if(scenario==='pass'){
      assert.equal(r.turbo,RUSH.passTurbo);
      assert.equal(rushStatus(r).cue,'pass');
      assert.equal(r.rush.chase,null);
    }
  }
});

test('a tumbling driver cannot launch or telegraph until the tyres settle, including a held tap',()=>{
  const [r,t]=grid();
  r.itemHitImmunity=1.5;
  r.input.useItem=true;
  t.ai=true;t.itemHitImmunity=1.5;
  step([r,t],50);
  assert.equal(rushStatus(r).ready,false);
  assert.equal(t.rush.aim,'');
  assert.equal(r.rush.shots,0);
  step([r,t],12);
  assert.equal(r.rush.shots,0);
  assert.equal(rushStatus(r).ready,true);
  assert.equal(rushStatus(t).ready,true);
  // Both drivers recovered together. The target still has immunity for
  // longer than a rocket would take to arrive. Wait for a valid lane.
  assert.equal(t.rush.aim,'');
  assert.equal(shouldAIUseRaceItem(t,[r,t],track,5),false);
  step([r,t],22);
  assert.equal(t.rush.aim,'rear');
  assert.equal(r.rush.shots,0);
  r.input.useItem=false;
  step([r,t]);
  r.input.useItem=true;
  step([r,t]);
  assert.equal(r.rush.shots,1);
});

test('Rush coasts during a roll and resumes held throttle on landing without spending boost in the air',()=>{
  const straight={...resampleCircuit([[0,0],[0,2000],[2000,2000],[2000,0]],720),width:20};
  const racers=['player','normal','braking'].map((id,i)=>Object.assign(
    createRacer(straight,id,id,i),sampleCircuitDistance(straight,200),
    {speed:23,velocityYaw:0,boost:80,itemHitImmunity:1.5}));
  const [player,normal,braking]=racers;
  equipRush([player,braking]);
  const gas=Object.freeze({throttle:true,boost:true,steer:.25});
  for(const r of [player,normal])stepRacer(r,gas,straight,STEP,0);
  stepRacer(braking,{brake:true},straight,STEP,0);
  assert.ok(braking.speed<player.speed && player.speed<23 && normal.speed>23);
  assert.ok(player.steering>0);
  assert.equal(player.boosting,false);
  assert.ok(player.boost>=80 && normal.boost<80);
  player.itemHitImmunity=.52;
  stepRacer(player,gas,straight,STEP,STEP);
  assert.equal(player.boosting,true);
  assert.ok(player.boost<80);
});
