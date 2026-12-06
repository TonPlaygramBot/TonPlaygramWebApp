import test from 'node:test';
import assert from 'node:assert/strict';
import {CITY_SPRINT_RIVAL_PROFILES,citySprintRivalProfile,createCitySprintRivalPolicy} from '../webapp/src/games/kartroyale/citySprintRivals.mjs';
import {localBattleRival,localTrackRival,rivalMayStartPass,rivalCornerCorrection} from '../webapp/src/games/kartroyale/localRaceRivals.mjs';
import {planRacecraft} from '../webapp/src/games/kartroyale/racecraft.mjs';

const edge=(a,b,width=12)=>({a,b,width});
const straight={path:[edge([0,0],[0,200])]};
const bend={path:[edge([0,0],[0,15]),edge([0,15],[100,15])]};
const racer=(over={})=>({id:'r',x:0,z:0,yaw:0,speed:19,boost:100,...over});
const approach=(p,r,time=0,peers=[],gate)=>{let result;for(let i=0;i<20;i++)result=p.next(r,time+i/60,peers,1/60,gate);return result;};

test('five distinct rivals are seeded on both choices',()=>{
 const names=new Set(CITY_SPRINT_RIVAL_PROFILES.map(v=>v.name));
 assert.equal(names.size,5);
 assert.deepEqual([1,2,3,4,5].map(i=>citySprintRivalProfile(i).route),['direct','alternate','direct','direct','alternate']);
 assert.throws(()=>citySprintRivalProfile(0));
});
test('a sprinter boosts on an empty straight but not racing into occupied traffic or a curve',()=>{
 assert.equal(approach(createCitySprintRivalPolicy(straight,1),racer()).boost,true);
 const occupied=racer({id:'leader',z:2,speed:1});
 const caution=approach(createCitySprintRivalPolicy(straight,1),racer(),0,[occupied]);
 assert.equal(caution.boost,false);
 assert.equal(caution.brake,true);
 const turns=approach(createCitySprintRivalPolicy(bend,1),racer({z:10}));
 assert.equal(turns.boost,false);
 assert.equal(turns.brake,true);
});
test('inside and late styles vary inputs without altering physics fields',()=>{
 const r=racer({z:5,speed:12});
 const snapshot={...r},inside=approach(createCitySprintRivalPolicy(bend,2),r,0);
 const runner=approach(createCitySprintRivalPolicy(bend,1),r,0);
 const late=approach(createCitySprintRivalPolicy(bend,3),r,0);
 assert.notDeepEqual(inside,runner);
 assert.equal(late.boost,false);
 assert.deepEqual(r,snapshot);
 for(const control of [inside,runner,late]){
  assert.ok(Math.abs(control.steer)<=1);
  assert.equal(control.throttle&&control.brake,false);
 }
});
test('physical checkpoint approaches center and a missed gate is never credited by policy',()=>{
 const p=createCitySprintRivalPolicy(straight,1);
 const gate={x:0,z:9,dx:0,dz:1,distance:9,halfWidth:3};
 const steer=approach(p,racer({x:2,z:7,speed:8}),0,[],gate);
 assert.ok(steer.steer>0);
 const r=racer({x:0,z:38,speed:15}),before={...r};
 const retry=approach(p,r,1,[],gate);
 assert.equal(retry.brake,true);
 assert.equal(retry.boost,false);
 assert.deepEqual(r,before);
});
test('local closed styles replace the third role only in normal opt-in circuits',()=>{
 const r={id:'ai-3',slot:3,ai:true};
 const rotatingRoles=new Set([1,2,3,4,5].map(i=>localTrackRival({...r,id:'ai-'+i,slot:i},'test')));
 assert.deepEqual(rotatingRoles,new Set(['inside','sprinter','late-braker']));
 assert.equal(localBattleRival(r,true),'patient');
 assert.equal(localBattleRival(r,false),undefined);
});
test('closed-circuit profiles wait for a straight, briefly correct excessive corner entry, and preserve ordinary traffic logic',()=>{
 const points=[{x:0,z:0},{x:0,z:50},{x:45,z:50},{x:45,z:0}];
 const track={points};
 assert.equal(rivalMayStartPass('sprinter',track,{x:0,z:46,index:0,yaw:0},20),false);
 assert.equal(rivalMayStartPass('sprinter',track,{x:0,z:8,index:0,yaw:0},20),true);
 assert.equal(rivalCornerCorrection('late-braker',{slot:0,speed:20},.1,.3,17,false),true);
 assert.equal(rivalCornerCorrection('late-braker',{slot:0,speed:20},.4,.3,17,false),false);
 assert.equal(rivalCornerCorrection('late-braker',{slot:0,speed:20},.1,.3,17,true),false);
 const near={x:0,z:0,angle:0,lane:0,width:14,yaw:0},self=racer({slot:1}),leader=racer({id:'l',z:10,speed:12});
 assert.ok(planRacecraft(self,near,[self,leader],1).aiPassUntil>1);
 assert.equal(planRacecraft(self,near,[self,leader],1,0,false).aiPassUntil,0);
});

test('wrong-fork contact reanchors guidance on the race-validated branch without moving kart',()=>{
 const p=createCitySprintRivalPolicy(straight,1);
 const alternate={path:[edge([0,0],[0,15]),edge([0,15],[100,15])]};
 const r=racer({x:8,z:15,speed:7,yaw:Math.PI/2}),before={...r};
 const gate={x:12,z:15,dx:1,dz:0,distance:27,halfWidth:3};
 p.adoptCourse(alternate,'alternate',r,gate);
 assert.equal(p.route,'alternate');
 assert.equal(p.profile.route,'direct');
 assert.ok(Math.abs(p.progress-23)<=1);
 assert.deepEqual(r,before);
 const input=p.next(r,1,[],1/60,gate);
 assert.ok(Math.abs(input.steer)<.1);
 const progress=p.progress;
 p.adoptCourse(alternate,'alternate',{...r,x:45},gate);
 assert.equal(p.progress,progress);
});

test('missed gates can backtrack on real controls before attempting a clean forward pass',()=>{
 const p=createCitySprintRivalPolicy(straight,1);
 const gate={x:0,z:9,dx:0,dz:1,distance:9,halfWidth:3};
 const r=racer({z:34,x:1,speed:0});
 const input=approach(p,r,0,[],gate);
 assert.equal(input.reverse,true);
 assert.equal(input.boost,false);
 assert.equal(input.throttle,false);
});
