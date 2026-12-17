import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRivalRun} from './rivalRun.mjs';

const length=1000;
const at=(id,m,x=0)=>({id,name:id,x,z:m,progress:m/length,speed:18,yaw:0,impactId:0,recoveryAt:-10,slipstream:id==='you'?.5:0});
function advance(r,m,x=r.x){Object.assign(r,{z:m,progress:m/length,x});}
function pass(run,player,rival,rate=60){
 const dt=1/rate;
 const start=rival.z;
 advance(player,start-8,0);
 run.step(player,[player,rival],dt);
 let boost=0;
 for(let i=1;i<=rate;i++){
  const elapsed=i/rate;
  advance(rival,start+elapsed*12);
  advance(player,start-8+elapsed*30,1.8);
  boost+=run.step(player,[player,rival],dt);
 }
 return boost;
}
test('draft + held clean pass credits once at 30/60/120 Hz; passing the same rival again gives nothing',()=>{
 for(const rate of [30,60,120]){
  const mode=createRivalRun(length), me=at('you',40), nova=at('Nova',48);
  assert.equal(pass(mode,me,nova,rate),12);
  assert.equal(mode.status().passes,1);
  assert.equal(mode.status().cue,'Nova');
  assert.equal(pass(mode,me,nova,rate),0);
  assert.equal(mode.status().passes,1);
 }
});
test('no credit from a hovering or vertically separated rival, adjacent lanes, or a teleport',()=>{
 for(const circumstance of ['airborne','upstairs','adjacent','jump']){
  const mode=createRivalRun(length), me=at('you',100), other=at('Opponent',108);
  if(circumstance==='airborne')other.airborne=true;
  if(circumstance==='upstairs')other.groundY=4;
  if(circumstance==='adjacent')other.x=2.8;
  mode.step(me,[me,other],1/60);
  if(circumstance==='jump')advance(me,140,1.6);
  else advance(me,112,1.6);
  for(let i=0;i<55;i++)assert.equal(mode.step(me,[me,other],1/60),0);
  assert.equal(mode.status().passes,0);
 }
});
test('crossing without holding lead, impact, recovery and expiration cancel the challenge',()=>{
 for(const variant of ['short','impact','recover','expired','rival recover']){
  const m=createRivalRun(length), me=at('you',100), o=at('Rift',105);
  const step=()=>m.step(me,[me,o],1/60);
  assert.equal(step(),0);
  assert.equal(m.status().target,'Rift');
  me.slipstream=0;
  advance(me,107.3,1.7);
  // Advance continuously to the passing line to avoid the discontinuity guard.
  me.progress=.1068;
  step();
  me.progress=.1073;
  for(let i=0;i<12;i++)assert.equal(step(),0);
  if(variant==='short')advance(me,105.2);
  if(variant==='impact')me.impactId++;
  if(variant==='recover')me.recoveryAt=1;
  if(variant==='rival recover')o.recoveryAt=1;
  if(variant==='expired'){
   advance(me,105.2);
   for(let i=0;i<130;i++)assert.equal(step(),0);
   advance(me,107.3);
  }
  for(let i=0;i<35;i++)assert.equal(step(),0);
  assert.equal(m.status().passes,0);
 }
});
test('three distinct rivals and a finished podium are required for gold',()=>{
 const mode=createRivalRun(length), me=at('you',40);
 for(const [id,distance] of [['Nova',48],['Jett',77],['Rift',106]]){
  assert.equal(pass(mode,me,at(id,distance)),12);
 }
 assert.deepEqual(mode.report(true,3),{passes:3,medal:'gold'});
 assert.deepEqual(mode.report(true,4),{passes:3,medal:'silver'});
 assert.deepEqual(mode.report(false,1),{passes:3,medal:null});
 assert.deepEqual(createRivalRun(length).report(true,1),{passes:0,medal:null});
});
