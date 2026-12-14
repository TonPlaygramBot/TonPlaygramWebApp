import {it,expect} from 'vitest';
import {createBattleDriftMeter,recordSecondBattleFinish,secondBattleEvent} from './battleCareerClassic.mjs';
import {makeTrack,stepRace,createRacer,equipKart,aiInput,STEP} from './simulation.mjs';
import {LOCAL_RACING_DIFFICULTY} from './localRacingPolicy';

const course='tirana-brryli',event='ali-demi-02';
const unlocked={version:1,completedMissionIds:['ali-demi-01'],xp:350};
const result={battleCareerMission:event,battleDriftPoints:200,trackId:course,online:false,playerId:'you',elapsed:158,
  racers:[{id:'you',lap:4,finished:true,finishTime:157,lapTimes:[53,52,52]}]};
it('only activates the catalogued second drift mission; rejects inadequate, locked or wrong finish evidence',()=>{
 expect(secondBattleEvent(event,course).criteria.minDriftPoints).toBe(200);
 expect(secondBattleEvent(event,'other')).toBeNull();
 expect(secondBattleEvent('ali-demi-03',course)).toBeNull();
 expect(recordSecondBattleFinish({},result).accepted).toBe(false);
 for(const override of [{online:true},{online:undefined},{timeTrial:true},{captainDuel:true},{combat:{}},{trackId:'wrong'},
   {battleCareerMission:'ali-demi-01'},{battleDriftPoints:199},{battleDriftPoints:Infinity},{elapsed:155},
   {racers:[{...result.racers[0],finished:false}]}])
   expect(recordSecondBattleFinish(unlocked,{...result,...override}).accepted).toBe(false);
 const won=recordSecondBattleFinish(unlocked,result);
 expect(won).toMatchObject({accepted:true,xpAward:375,progress:{xp:725,completedMissionIds:['ali-demi-01',event]}});
 expect(recordSecondBattleFinish(won.progress,result).xpAward).toBe(0);
});
it('only counts new forward course distance with post-physics active steered drift',()=>{
 const score=createBattleDriftMeter({length:1000}),kart={progress:.005,speed:14,drifting:true};
 score.step(kart);expect(score.points).toBe(10);
 for(const variation of [{progress:.003},{progress:.005},{progress:.007,reversing:true},{progress:.01,airborne:true},
   {progress:.013,drifting:false},{progress:.016,speed:2},{progress:.055},{progress:4,finished:true}])
   score.step({...kart,...variation});
 expect(score.points).toBe(10);
});
// Match KartRenderer.startDriftBattleCareer. Solo races use Pro, only the
// human picks a kart, and the renderer's private LOCAL_BATTLE_RIVALS policy
// enables both the local handling and the five Battle Career rivals.
const localBattleRivals=Object.freeze({localBattleRivals:true,localSteeringPolish:true});
function driveBrryli({difficulty,policy,driftAt}){
 const track=makeTrack(course);
 const meter=createBattleDriftMeter(track);
 const racers=Array.from({length:6},(_,i)=>createRacer(track,i?`ai-${i}`:'you','test',i,i>0));
 const player=racers[0];
 if(policy)equipKart(player,'apex');
 else racers.forEach(r=>equipKart(r,'apex'));
 let elapsed=0;
 while(!player.finished&&elapsed<240){
  elapsed+=STEP;
  const input=aiInput(player,track,elapsed,difficulty,racers,policy);
  player.input={...input,drift:driftAt!==null&&Math.abs(input.steer)>driftAt&&!input.brake};
  stepRace(racers,track,STEP,elapsed,difficulty,policy);
  meter.step(player);
 }
 expect(player.finished).toBe(true);
 expect(player.lapTimes).toHaveLength(3);
 return {...result,elapsed,racers,battleDriftPoints:meter.points};
}

it.each([false,true])('drift target and all three laps on the live six-kart Brryli grid (drift %s)',deliberate=>{
 const finish=driveBrryli({difficulty:LOCAL_RACING_DIFFICULTY,policy:localBattleRivals,driftAt:deliberate?.25:null});
 if(deliberate)expect(finish.battleDriftPoints).toBeGreaterThanOrEqual(200);
 else expect(finish.battleDriftPoints).toBe(0);
 expect(recordSecondBattleFinish(unlocked,finish).accepted).toBe(deliberate);
});

// Retain the original equal-kart Rookie replay. Much of its late steering
// occurs below drift speed. Starting the slide earlier passes the same gate.
it.each([[.25,false],[.16,true]])('checks the three-lap Rookie drift result with steering above %s', (driftAt,qualified)=>{
 const finish=driveBrryli({difficulty:'rookie',driftAt});
 if(qualified)expect(finish.battleDriftPoints).toBeGreaterThanOrEqual(200);
 else expect(finish.battleDriftPoints).toBe(182);
 expect(recordSecondBattleFinish(unlocked,finish).accepted).toBe(qualified);
});

it('explains rejected drift requests without modifying points or keeping a stale scoring cue',()=>{
 const meter=createBattleDriftMeter({length:1000});
 const kart={speed:14,drifting:true,input:{drift:true}};
 meter.step({...kart,progress:.005});
 expect([meter.hint,meter.points]).toEqual(['SCORING',10]);
 for(const [change,hint] of [
  [{progress:.004},'MOVE AHEAD'],
  [{progress:.006,speed:8},'29+ KM/H'],
  [{progress:.007,drifting:false},'TURN'],
  [{progress:.008,drifting:false,input:{drift:true,brake:true}},'RELEASE BRAKE'],
  [{progress:.009,airborne:true},'AIRBORNE'],
  [{progress:.01,reversing:true},'FORWARD'],
  [{progress:.05},'MOVE AHEAD'],
  [{progress:.051,drifting:false,input:{drift:false}},''],
  [{progress:4,finished:true},'']
 ]){
  meter.step({...kart,...change});
  expect([meter.hint,meter.points]).toEqual([hint,10]);
 }
});
