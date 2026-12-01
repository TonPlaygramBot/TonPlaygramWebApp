import test from 'node:test';
import assert from 'node:assert/strict';
import {AI_PACE,KARTS,RACING_PACE,STEP,aiInput,createRacer,makeTrack,nearestPoint,stepRace} from '../webapp/src/games/kartroyale/simulation.mjs';
import {planRacecraft} from '../webapp/src/games/kartroyale/racecraft.mjs';
import {localBattleRival,rivalDefensiveSide} from '../webapp/src/games/kartroyale/localRaceRivals.mjs';

const track=makeTrack('tirana-brryli');
const policy={localBattleRivals:true};
const place=(index,slot=1,speed=16)=>{
 const p=track.points[index],n=nearestPoint(track,p.x,p.z,index),r=createRacer(track,`ai-${slot}`,'Rival',slot,true);
 return [Object.assign(r,{x:n.x,z:n.z,index:n.index,yaw:n.yaw,velocityYaw:n.yaw,aiLane:0,speed}),n];
};
const relative=(r,n,meters,speed,lane=0)=>({...r,id:'you',ai:false,x:r.x+Math.sin(n.yaw)*meters-Math.cos(n.yaw)*lane,z:r.z+Math.cos(n.yaw)*meters+Math.sin(n.yaw)*lane,speed});

test('an opted-in inside rival changes lane in the correct direction before a real Brryli bend',()=>{
 const [r,n]=place(50),behind=relative(r,n,-8,15);
 const normal=aiInput(r,track,1,'street',[r,behind]),opted=aiInput(r,track,1,'street',[r,behind],policy);
 const side=rivalDefensiveSide('inside',track,n,r.speed);
 assert.equal(side,1);
 assert.equal(normal.aiPassLane,.65);
 assert.equal(opted.aiPassLane,1.25);
 assert.equal(opted.brake,normal.brake);
 assert.equal(opted.throttle,normal.throttle);
 const [sprinter]=place(50,2);
 assert.deepEqual(aiInput(sprinter,track,1,'rookie',[sprinter,behind],policy),aiInput(sprinter,track,1,'rookie',[sprinter,behind]));
});

test('inside lane keeps safety limits for closing, adjacent and narrow-road traffic and a committed pass',()=>{
 const [r,n0]=place(50),n={...n0,width:n0.width??track.width};
 const viable=relative(r,n,-8,15),fast=relative(r,n,-8,25),side=relative(r,n,0,16,1.3);
 for(const [racer,section,traffic] of [
   [r,n,[fast]],[r,n,[viable,side]],[r,{...n,width:3},[viable]],
   [{...r,aiPassLane:-1,aiPassUntil:10},n,[viable]]
 ]){
   assert.deepEqual(planRacecraft(racer,section,[racer,...traffic],1,1),planRacecraft(racer,section,[racer,...traffic],1));
 }
});

test('on the same straight the sprinter spends existing nitro earlier while the patient rival waits',()=>{
 const [sprinter,n]=place(0,2),[patient]=place(0,3);
 assert.equal(aiInput(sprinter,track,1,'street',[sprinter],policy).boost,true);
 assert.equal(aiInput(patient,track,1,'street',[patient],policy).boost,false);
 assert.equal(aiInput(patient,track,1,'street',[patient]).boost,true);
 assert.equal(aiInput(sprinter,track,1,'rookie',[sprinter],policy).boost,false);
 const blocker=relative(sprinter,n,5,10);
 assert.equal(aiInput(sprinter,track,1,'street',[sprinter,blocker],policy).boost,false);
 assert.equal(localBattleRival({...sprinter,ai:false},true),undefined);
 assert.equal(localBattleRival({...sprinter,id:'online-bot'},true),undefined);
 assert.equal(localBattleRival(sprinter,false),undefined);
});

test('local battle AI all finish and no policy changes the physics speed cap or pre-step inputs',()=>{
 const racers=Array.from({length:5},(_,i)=>createRacer(track,`ai-${i+1}`,'Rival',i+1,true));
 const pristine=structuredClone(racers),optOut=structuredClone(racers);
 for(let tick=1;tick<=90;tick++){
   stepRace(pristine,track,STEP,tick*STEP,'street');
   stepRace(optOut,track,STEP,tick*STEP,'street',{localBattleRivals:false});
 }
 assert.deepEqual(optOut,pristine);
 const max=[];
 for(let tick=1;tick<=60*620&&!racers.every(r=>r.finished);tick++){
   stepRace(racers,track,STEP,tick*STEP,'street',policy);
   for(const [i,r] of racers.entries()){
     const cap=RACING_PACE.turbo*KARTS.find(k=>k.id===r.kartId).speed*(AI_PACE.street+r.slot*.006);
     assert.ok(r.speed<=cap+1e-8);
     max[i]=Math.max(max[i]??0,r.speed);
   }
 }
 assert.ok(racers.every(r=>r.finished&&!r.retired&&r.lapTimes.length===3),JSON.stringify(racers.map(r=>[r.slot,r.finished,r.lap])));
 console.info('Opt-in three-lap fixed-step Brryli results',racers.map((r,i)=>[r.id,Math.round(r.finishTime*10)/10,Math.round(max[i]*10)/10]));
});
