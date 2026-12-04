import test from 'node:test';
import assert from 'node:assert/strict';
import {readySpecialAlert,trackSpecialAlert,SPECIAL_RESPONSE_DELAY} from '../shared/specialResponseGate.mjs';
import {dispatchPolice} from '../shared/policeDispatch.mjs';
import {ReneaResponseSimulation} from './ReneaResponseSimulation.mjs';
import {createInstitutionGuards} from '../shared/institutionGuards.mjs';

const player={id:'p',health:100,wanted:340,x:10,z:12};
test('four-star pacing uses sustained game time and resets when the alert lapses',()=>{
 const start=trackSpecialAlert(null,player,4);
 assert.equal(start,4);
 assert.equal(readySpecialAlert(start,4+SPECIAL_RESPONSE_DELAY.air-.1,'air'),false);
 assert.equal(readySpecialAlert(start,4+SPECIAL_RESPONSE_DELAY.air,'air'),true);
 assert.equal(trackSpecialAlert(start,{...player,searching:true},5),null);
 assert.equal(trackSpecialAlert(start,{...player,wanted:300},5),null);
 assert.equal(trackSpecialAlert(start,{...player,arrest:{phase:'escort'}},5),null);
 assert.equal(trackSpecialAlert(start,{...player,arrest:{phase:'pursuit'}},5),4);
 assert.equal(trackSpecialAlert(start,player,2),2);
});
test('ordinary units are assigned first; special ground cars keep their staged coordinates',()=>{
 const unit=(role,x)=>({id:role,role,x,z:2,driver:'npc',duty:'standby',target:null});
 const p={...player}, ordinary=unit('fnsh',3),special=unit('renea',5),state={elapsed:0,players:{p},units:[ordinary,special],dispatchQueue:{}};
 const env={nearestNode:(x,z)=>[x,z],route:()=>[{x:10,z:12}]};
 dispatchPolice(state,env);
 state.elapsed=4;dispatchPolice(state,env);assert.equal(ordinary.target,'p');assert.equal(special.target,null);
 state.elapsed=8;dispatchPolice(state,env);assert.equal(special.target,null);
 state.elapsed=12;dispatchPolice(state,env);assert.equal(special.target,'p');assert.deepEqual([special.x,special.z],[5,2]);
 p.wanted=200;state.elapsed=13;dispatchPolice(state,env);assert.equal(special.duty,'returning');assert.equal(special.target,null);
});
test('air call is cancelled by cooldown-worthy loss of alert and not launched when it first spikes',()=>{
 const p={...player},sim={player:p,state:{elapsed:0,npcs:[],helicopters:[]},arrest:{locked:false}};
 const gate=new ReneaResponseSimulation(sim);let launches=0;gate.dispatch=()=>{launches++;return true;};
 gate.step(.05);assert.equal(launches,0);
 sim.state.elapsed=9;p.searching=true;gate.step(.05);p.searching=false;
 sim.state.elapsed=10;gate.step(.05);
 sim.state.elapsed=27;gate.step(.05);assert.equal(launches,0);
 sim.state.elapsed=28;gate.step(.05);assert.equal(launches,1);
 sim.state.elapsed=29;p.arrest={phase:'escort'};gate.step(.05);assert.equal(launches,1);
});
test('authored fictional civic sites use the FNSH visual model',()=>{
 const world={roads:[]},footprint=[[0,0],[14,0],[14,12],[0,12]];
 const guards=createInstitutionGuards(world,{collide(){}},[{category:'government',name:'Fictional civic office',buildingId:'test',footprint,x:7,z:6}]);
 assert.ok(guards.length>0);
 assert.ok(guards.every(g=>g.forceCharacter==='fnsh_officer'&&g.guardPost));
});
