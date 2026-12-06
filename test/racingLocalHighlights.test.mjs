import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLocalRaceHighlights,readLocalRaceHighlights,sampleLocalReplay,LOCAL_RACE_HIGHLIGHTS_KEY}
  from '../webapp/src/games/kartroyale/localRaceHighlights.mjs';
const now=Date.UTC(2026,11,7,18);
function memory(){
 const map=new Map();
 return {getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
}
function participants(t,{passAt=8.1,crashAt=Infinity,resetAt=Infinity,finish=10,remote=false,noPhysical=false}={}){
 const lead=t<passAt?-.004:.004;
 const rival={id:'nova',x:2,z:12*t,yaw:-3.13,speed:12,progress:t/20, ai:true, impactId:0,recoveryAt:-1,groundY:2};
 const player={id:'you',x:0,z:12*t+(noPhysical||t<passAt?1:-1),yaw:t<7?3.13:-3.13,speed:t<finish?12:0,ai:false,progress:rival.progress+lead,
  groundY:2,jumpHeight:.15,impactId:t>=crashAt?1:0,recoveryAt:t>=resetAt?resetAt:-1, finished:t>=finish,finishTime:finish};
 if(remote)rival.x=100;
 return [player,rival];
}
function race(storage,opts={},mode='branch',route='direct'){
 const h=createLocalRaceHighlights(),end=opts.finish??10;
 for(let i=0;i<=end*60;i++)h.sample(i/60,participants(i/60,opts),'you');
 return {h,r:h.finish(end,participants(end,opts),'you',{mode,route,now,storage})};
}
test('near-finish clean pass yields exactly five real replay seconds and angular interpolation',()=>{
 const storage=memory(); const {h,r}=race(storage);
 assert.equal(r.weekly.clean,1); assert.ok(r.replay);
 assert.equal(r.replay.duration,5);assert.equal(r.replay.frames[0].t,0);assert.equal(r.replay.frames.at(-1).t,5);
 assert.equal(r.replay.playerId,'you');assert.equal(r.replay.rivalId,'nova');
 const a=sampleLocalReplay(r.replay,0),b=sampleLocalReplay(r.replay,2),c=sampleLocalReplay(r.replay,99);
 assert.ok(c.racers[0].z>a.racers[0].z+50);
 assert.ok(Math.abs(b.racers[0].yaw)>3);
 assert.equal(c.racers[0].groundY,2);assert.equal(c.racers[0].jumpHeight,.15);
 assert.equal(h.finish(10,participants(10),'you',{mode:'branch',route:'direct',now,storage}),null);
 assert.equal(readLocalRaceHighlights(storage,now).clean,1);
});
test('pass on another branch, physical contact and early clean pass do not invent a replay',()=>{
 assert.equal(race(memory(),{remote:true}).r.replay,undefined);
 const reordered=race(memory(),{noPhysical:true}).r;
 assert.equal(reordered.replay,undefined);assert.equal(reordered.weekly.clean,0);
 const hit=race(memory(),{crashAt:8.22}).r;
 assert.equal(hit.replay,undefined);assert.equal(hit.weekly.clean,0);
 const early=race(memory(),{passAt:2.5}).r;
 assert.equal(early.replay,undefined);assert.equal(early.weekly.clean,1);
});
test('a recovery or incomplete/retired race cannot award challenge, replay or time',()=>{
 const storage=memory();
 assert.equal(race(storage,{resetAt:2}).r,null);
 for(const r of [{finished:false},{retired:true},{finishTime:12}]){
  const h=createLocalRaceHighlights(),arr=participants(10);Object.assign(arr[0],r);
  assert.equal(h.finish(10,arr,'you',{mode:'branch',route:'direct',now,storage}),null);
 }
 assert.equal(readLocalRaceHighlights(storage,now).clean,0);assert.equal(storage.getItem(LOCAL_RACE_HIGHLIGHTS_KEY),undefined);
});
test('branch PBs independent, normal circuit never changes them, week reset leaves PBs intact',()=>{
 const storage=memory();
 assert.equal(race(storage,{},'branch','direct').r.branchTime.best,10);
 assert.equal(race(storage,{finish:12},'branch','alternate').r.branchTime.best,12);
 const latest=race(storage,{finish:11},'branch','direct').r.branchTime;
 assert.deepEqual(latest,{route:'direct',time:11,best:10,improved:false});
 assert.equal(race(storage,{},'circuit').r.branchTime,undefined);
 assert.deepEqual(readLocalRaceHighlights(storage,now).bests,{direct:10,alternate:12});
 assert.equal(readLocalRaceHighlights(storage,now).complete,true);
 assert.equal(readLocalRaceHighlights(storage,now+7*86400000).clean,0);
 assert.deepEqual(readLocalRaceHighlights(storage,now+7*86400000).bests,{direct:10,alternate:12});
});
test('storage denial cannot break the game and is not reported as saved',()=>{
 const store={getItem(){throw Error('denied');},setItem(){throw Error('denied');}};
 const {r}=race(store);
 assert.equal(r.saved,false);assert.equal(r.branchTime.best,10);
});
