import assert from 'node:assert/strict';
import test from 'node:test';
import {STEP,aiInput,createRacer,stepRace} from './legacySimulation.mjs';
import {RACE_ITEM_RULES} from './raceItems.mjs';

const local={localTrackRivals:true,localSteeringPolish:true};
const points=[];
for(let i=0;i<100;i++)points.push({x:0,z:i,yaw:0});
for(let i=0;i<100;i++)points.push({x:i,z:100,yaw:Math.PI/2});
for(let i=0;i<100;i++)points.push({x:100,z:100-i,yaw:Math.PI});
for(let i=0;i<100;i++)points.push({x:100-i,z:0,yaw:-Math.PI/2});
const track={id:'hazard-circuit',width:6.2,length:400,points};
function driver(slot,z,x=0,speed=0){
  return Object.assign(createRacer(track,'ai-'+slot,'Kart',slot,slot!==0,{x,z,index:z,yaw:0}),{
    speed,lap:1,nextGate:1,gates:1,progress:z/400
  });
}
function group(slot=1,speed=20,gap=24){
  const me=driver(slot,10,0,speed),owner=driver(0,90);
  owner.tireHazard={x:0,z:10+gap,index:10+gap,y:0,expiresAt:4+RACE_ITEM_RULES.hazardLifetime};
  return [me,owner];
}
const choose=([me,...others],options=local)=>aiInput(me,track,5,'pro',[me,...others],options);
function drive(field,start=0){
  const [me]=field;
  for(let i=start;i<120&&me.z<43;i++){
    stepRace(field,track,STEP,5+STEP*i,'pro',local);
    assert.equal(me.recoveryAt,-10);
    assert.ok(!me.wallContact);
  }
  assert.ok(me.z>=43);
}
test('local drivers avoid a visible trap with steering alone on a clear straight',()=>{
  for(let slot=1;slot<=5;slot++){
    const run=group(slot);
    assert.equal(choose(run).boost,false);
    drive(run);
    assert.equal(run[0].tireDamage,0);
    assert.equal(run[0].impactId,0);
    assert.ok(run[1].tireHazard);
    const repeat=group(slot);
    drive(repeat);
    assert.deepEqual(run,repeat);
  }
});
test('a rival at 30 m/s finishes steering around a trap spotted 22 metres ahead',()=>{
  for(let slot=1;slot<=5;slot++){
    const field=group(slot,30,22);
    const [me,owner]=field;
    const {x,z}=owner.tireHazard;
    let nearest=Infinity;
    for(let tick=0;tick<90&&me.z<z+15;tick++){
      stepRace(field,track,STEP,5+STEP*tick,'pro',local);
      nearest=Math.min(nearest,Math.hypot(me.x-x,me.z-z));
      assert.ok(!me.wallContact&&me.impactId===0&&me.recoveryAt<0);
    }
    assert.ok(me.z>=z+15&&nearest>1.2,'slot '+slot+' passed at '+nearest+' m');
    assert.ok(owner.tireHazard);
    assert.equal(me.tireDamage,0);
    assert.ok(!me.input.aiEvading);
  }
});
test('an escape in progress yields to new traffic and keeps the last-moment shield option',()=>{
  const field=group(1,30,22);
  const [me,owner]=field;
  for(let tick=0;tick<10;tick++)stepRace(field,track,STEP,5+STEP*tick,'pro',local);
  // The wheels are turned, but the chassis has barely moved yet.
  assert.ok(me.steering>0&&Math.abs(me.x)<.1);
  const decide=(r,...traffic)=>aiInput(r,track,5+STEP*10,'pro',[r,owner,...traffic],local);
  const keep=decide(me);
  assert.ok(keep.aiPassLane>1.3&&keep.steer>0);
  // An ordinary lane target at this distance cannot start a fresh dodge.
  const ordinary=decide({...me,input:{...me.input,aiEvading:false}});
  assert.ok(!ordinary.aiEvading&&ordinary.steer<0);
  const rear=driver(0,7,-2,44);
  rear.id='closing';
  const abort=decide(me,rear);
  assert.ok(!abort.aiEvading&&abort.steer<0&&!abort.boost);
  me.raceItem='shield';
  assert.equal(decide(me).useItem,true);
  drive(field,10);
  assert.equal(me.tireDamage,0);
  assert.equal(owner.tireHazard,null);
  assert.ok(me.itemShield>0);
});
function pair(slot,stagger){
  const [me,owner]=group(slot);
  const second=driver(0,76);
  second.id='other';
  const z=owner.tireHazard.z+stagger;
  second.tireHazard={...owner.tireHazard,x:slot%2?-1.56:1.56,z,index:z};
  return [me,owner,second];
}
test('rivals clear both traps when their usual escape lane is occupied',()=>{
  for(const slot of [1,2,3,4,5])for(const stagger of [-3,0,4]){
    const field=pair(slot,stagger);
    const [me,owner,second]=field;
    const plan=choose(field);
    assert.ok(plan.steer*choose([me,owner]).steer<0);
    assert.deepEqual(plan,choose([me,second,owner]));
    drive(field);
    assert.equal(me.tireDamage,0);
    assert.equal(me.impactId,0);
    assert.ok(owner.tireHazard&&second.tireHazard);
  }
});
test('a second trap only rules out a lane when visible on this straight and close enough',()=>{
  const [me,owner,second]=pair(1,2);
  const single=choose([me,owner]);
  assert.deepEqual(choose([me,second]),choose([me]));
  for(const update of [{y:6},{expiresAt:5.2},{expiresAt:5+RACE_ITEM_RULES.hazardLifetime},
    {index:180},{z:20,index:20}]){
    assert.deepEqual(choose([me,owner,{...second,tireHazard:{...second.tireHazard,...update}}]),single);
  }
});
test('a rival saves its boost pickup during a swerve and spends it on clear road',()=>{
  const field=pair(1,0);
  const [me]=field;
  me.raceItem='boost';
  assert.equal(choose(field).useItem,false);
  for(const options of [{},{localBattleRivals:true}]){
    assert.equal(choose(field,options).useItem,true);
  }
  assert.equal(choose([{...me,id:'remote'},...field.slice(1)]).useItem,true);
  drive(field);
  assert.equal(me.tireDamage,0);
  assert.equal(me.raceItem,null);
  assert.equal(me.itemEventKind,'boost');
});
test('traffic in the only clear lane keeps a rival in line with both boosts in reserve',()=>{
  const field=pair(1,0);
  const [me]=field;
  me.raceItem='boost';
  const rear=driver(0,2,2,37);
  const plan=choose([...field,rear]);
  assert.equal(plan.aiLane,0);
  assert.equal(plan.useItem,false);
  assert.equal(plan.boost,false);
  assert.ok(choose(field).steer<0);
});
test('a rival respects closing rear traffic and never changes sides into another kart',()=>{
  const [me,owner]=group();
  const plan=choose([me,owner]);
  const direction=Math.sign(plan.steer);
  const fast=driver(0,2,-direction*2,37);
  const second=choose([me,owner,fast]);
  assert.ok(second.steer*direction<0);
  assert.equal(second.steer,choose([me,fast,owner]).steer);
});
test('a late trap requires a real shield and a free input to prevent tyre damage',()=>{
  const a=group(1,30,11);
  drive(a);
  assert.ok(a[0].tireDamage>0);
  const b=group(1,30,11);
  b[0].raceItem='shield';
  assert.equal(choose(b).useItem,true);
  assert.equal(choose([{...b[0],itemUseHeld:true},b[1]]).useItem,false);
  b[0].itemCooldowns[0]=20; // Leave the next pickup for a later lap.
  drive(b);
  assert.equal(b[0].tireDamage,0);
  assert.equal(b[0].raceItem,null);
  assert.equal(b[1].tireHazard,null);
  assert.ok(b[0].itemShield>0);
});
test('the local reaction respects sight, placement time and multiplayer boundaries',()=>{
  const [me,owner]=group();
  const empty={...owner,tireHazard:null};
  const normal=choose([me,empty]);
  for(const update of [{y:6},{expiresAt:5.1},{expiresAt:5+RACE_ITEM_RULES.hazardLifetime},
    {index:180},{x:3},{z:5,index:5}]){
    assert.deepEqual(choose([me,{...owner,tireHazard:{...owner.tireHazard,...update}}]),normal);
  }
  for(const options of [{},{localBattleRivals:true}]){
    assert.deepEqual(choose([me,owner],options),choose([me,empty],options));
  }
  for(const update of [{id:'remote'},{airborne:true},{wallContact:true},{itemShield:3}]){
    assert.deepEqual(choose([{...me,...update},owner]),choose([{...me,...update},empty]));
  }
});
test('straight-line steering unwinds sooner toward the shoulder on either side',()=>{
  for(const side of [-1,1]){
    const me=driver(1,22,side*1.5,25);
    const sliding={...me,velocityYaw:side*.1};
    const settling={...me,velocityYaw:-side*.1};
    assert.ok((choose([sliding]).steer-choose([me]).steer)*side>0);
    assert.equal(choose([settling]).steer,choose([me]).steer);
    assert.deepEqual(choose([sliding],{}),choose([me],{}));
  }
});
