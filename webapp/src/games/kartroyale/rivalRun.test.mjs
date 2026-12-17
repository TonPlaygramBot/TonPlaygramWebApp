import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRivalRun} from './rivalRun.mjs';
import {stepSlipstream} from './arcadeRules.mjs';

const length=1000;
const at=(id,m,x=0)=>({id,name:id,x,z:m,progress:m/length,speed:30,yaw:0,impactId:0,recoveryAt:-10});
function advance(r,m,x=r.x){Object.assign(r,{z:m,progress:m/length,x});}
function frame(run,player,rivals,dt,capture=true){
  const racers=[player,...rivals];
  stepSlipstream(racers,dt,undefined,capture);
  return run.step(player,racers,dt);
}
function pass(run,player,rival,rate=60,cut='normal'){
  const dt=1/rate;
  advance(player,rival.z-8,0);
  let boost=0, launch=0, earnedAt, holding=false;
  const phases=new Set();
  for(let i=1;i<=4*rate;i++){
    const time=i/rate;
    const leaving=!!launch && cut!=='follow';
    // After earning the real wake's turbo, take a clear line and move
    // forward at +10 m/s for 1.10 s, then hold a clean three-metre lead.
    advance(player,player.z+(30+(leaving&&time-launch<=1.100001?10:0))*dt,leaving?1.8:0);
    advance(rival,rival.z+30*dt);
    if(cut==='contact'&&holding)player.impactId++;
    boost+=frame(run,player,[rival],dt);
    if(!launch && player.draftCooldown>0){ launch=time; }
    const phase=run.status().phase;
    if(phase)phases.add(phase);
    holding ||= phase==='hold';
    if(boost && !earnedAt)earnedAt=time;
  }
  return {boost,launch,earnedAt,phases};
}

test('a clean pass after the ordinary visible turbo earns once at 30/60/120 Hz',()=>{
  for(const rate of [30,60,120]){
    const mode=createRivalRun(length), me=at('you',40), nova=at('Nova',48);
    const outcome=pass(mode,me,nova,rate);
    assert.equal(outcome.launch,1.5);
    assert.equal(outcome.boost,12);
    assert.ok(outcome.earnedAt>2.4 && outcome.earnedAt<3.05);
    assert.deepEqual([...outcome.phases],['draft','pass','hold']);
    assert.equal(mode.status().passes,1);
    assert.deepEqual(mode.report(true,4),{passes:1,medal:'bronze'});
    me.draftCooldown=0;
    assert.equal(pass(mode,me,nova,rate).boost,0);
    assert.equal(mode.status().passes,1);
    for(const cut of ['follow','contact']){
      const other=createRivalRun(length);
      assert.equal(pass(other,at('you',40),at('Nova',48),rate,cut).boost,0);
    }
  }
});

test('pack mark uses the real wake, not a nearby kart or old tow charge',()=>{
  const me=at('you',80), tooClose=at('Nova',83.75), wake=at('Rift',91);
  const mode=createRivalRun(length);
  for(let i=0;i<20;i++)frame(mode,me,[tooClose,wake],1/60);
  assert.equal(mode.status().target,'Rift');
  assert.equal(mode.status().phase,'draft');
  const afterSwitch=createRivalRun(length), second=at('Jett',89);
  frame(afterSwitch,me,[tooClose,second],1/60);
  assert.equal(afterSwitch.status().target,undefined);
  for(let i=0;i<17;i++)frame(afterSwitch,me,[tooClose,second],1/60);
  assert.equal(afterSwitch.status().target,'Jett');
});

test('receipt does not alter any ordinary draft or serialized racer field',()=>{
  const a=[at('you',80),at('Nova',91)];
  const b=structuredClone(a);
  for(let i=0;i<300;i++){
    stepSlipstream(a,1/60);
    stepSlipstream(b,1/60,undefined,true);
    assert.deepEqual(b,a);
  }
});

test('airborne, different elevation, adjacent, teleport, recovery and broken lead earn nothing',()=>{
  for(const circumstance of ['airborne','upstairs','adjacent','jump','recover','broken lead','expiry']){
    const mode=createRivalRun(length), me=at('you',100), other=at('Opponent',108);
    if(circumstance==='airborne')other.airborne=true;
    if(circumstance==='upstairs')other.groundY=4;
    if(circumstance==='adjacent')other.x=2.8;
    const step=()=>frame(mode,me,[other],1/60);
    for(let i=0;i<20;i++)step();
    const qualified=!['airborne','upstairs','adjacent'].includes(circumstance);
    assert.equal(mode.status().target,qualified?'Opponent':undefined);
    if(circumstance==='jump')advance(me,140,1.8);
    else {advance(me,105,1.8);step();advance(me,111,1.8);}
    if(circumstance==='recover')other.recoveryAt=1;
    if(circumstance==='expiry'){
      advance(me,107,1.8);
      for(let i=0;i<130;i++)step();
      advance(me,111,1.8);
    }
    if(circumstance==='broken lead'){
      for(let i=0;i<12;i++)step();
      advance(me,109,1.8);
    }
    for(let i=0;i<60;i++)assert.equal(step(),0);
    assert.equal(mode.status().passes,0);
  }
});

test('three distinct rivals and a finished podium are required for gold',()=>{
  const mode=createRivalRun(length), me=at('you',40);
  for(const [id,distance] of [['Nova',48],['Jett',240],['Rift',440]]){
    me.draftCooldown=0;
    assert.equal(pass(mode,me,at(id,distance)).boost,12);
  }
  assert.deepEqual(mode.report(true,3),{passes:3,medal:'gold'});
  assert.deepEqual(mode.report(true,4),{passes:3,medal:'silver'});
  assert.deepEqual(mode.report(false,1),{passes:3,medal:null});
  assert.deepEqual(createRivalRun(length).report(true,1),{passes:0,medal:null});
});
