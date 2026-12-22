import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as G from './golfCore.mjs';
import * as M from './golfModes.mjs';

const [F,L,R]=G.GOLF_HOLES;
const playing=(h)=>G.createGolfRound({holeIds:[h.id]});
const along=(r,power,club='iron')=>G.planGolfShot(r,{club,power,heading:G.aimGolfAt(r.ball,G.currentGolfHole(r).cup)});
const at=(r,x,z)=>Object.freeze({...r,ball:Object.freeze({x,y:Number((G.golfGroundHeight(G.currentGolfHole(r),x,z)+.02135).toFixed(6)),z}),lie:G.golfSurfaceAt(G.currentGolfHole(r),x,z)});
const complete=(r,skill='pro')=>{
 for(let i=0;i<24&&r.phase!=='round-complete';i++){
  if(r.phase==='relief')r=G.takeGolfRelief(r);
  else if(r.phase==='hole-complete')r=G.advanceGolfHole(r);
  else r=G.commitGolfShot(r,M.planGolfAiShot(r,skill));
 }
 assert.equal(r.phase,'round-complete');
 return r;
};
function memory(){const a=new Map();return {writes:0,a,deny:false,getItem:k=>a.get(k)??null,setItem(k,v){if(this.deny)throw Error('quota');a.set(k,v);this.writes++;}};}

test('three frozen fictional holes classify tee, green, sand, fairway, water and out of bounds',()=>{
 assert.deepEqual(G.GOLF_HOLES.map(h=>[h.id,h.par]),[['farke-approach',3],['artificial-lake-edge',3],['farke-ridge',4]]);
 for(const h of G.GOLF_HOLES){
  assert.equal(G.golfSurfaceAt(h,h.tee.x,h.tee.z),'tee');
  assert.equal(G.golfSurfaceAt(h,h.cup.x,h.cup.z),'green');
  assert.equal(G.golfSurfaceAt(h,h.water[0].x,h.water[0].z),'water');
  assert.equal(G.golfSurfaceAt(h,h.bunkers[0].x,h.bunkers[0].z),'sand');
  assert.equal(G.golfSurfaceAt(h,h.fairway[1].x,h.fairway[1].z),'fairway');
  assert.equal(G.golfSurfaceAt(h,h.bounds.maxX+1,h.tee.z),'out-of-bounds');
 }
 assert.equal(G.golfSurfaceAt(F,32,25),'rough');
 assert.throws(()=>G.createGolfRound({holeIds:['real-course']}),TypeError);
 assert.throws(()=>G.createGolfRound({holeIds:[F.id,F.id]}),TypeError);
});

test('portable shot trace is deterministic, continuous in time and higher loft changes the arc',()=>{
 const round=playing(F),before=JSON.stringify(round),a=along(round,.71,'iron'),b=along(round,.71,'iron'),w=along(round,.71,'wedge');
 assert.deepEqual(a,b);
 assert.equal(JSON.stringify(round),before);
 assert.ok(a.land&&a.samples.length>15);
 assert.equal(a.samples[0].t,0);assert.equal(a.samples.at(-1).t,a.duration);
 for(let i=1;i<a.samples.length;i++)assert.ok(a.samples[i].t>a.samples[i-1].t);
 assert.ok(a.samples.some(p=>p.phase==='flight'&&p.y>3));
 assert.notEqual(Math.max(...a.samples.map(p=>p.y)),Math.max(...w.samples.map(p=>p.y)));
 assert.ok(a.land.z>w.land.z);
 assert.equal(a.outcome,'stopped');
 assert.equal(G.recommendedGolfClub(round),'iron');
});

test('putting has lower roll friction on green; a slow swept cup capture is not awarded to a fast ball',()=>{
 const r=playing(F);
 // Parallel rolls away from the hole, so the benchmark is not influenced by cup capture.
 const grass=at(r,1,63),green=at(r,1,95);
 const g=G.planGolfShot(grass,{club:'putter',heading:0,power:.35});
 const p=G.planGolfShot(green,{club:'putter',heading:0,power:.35});
 assert.equal(p.land,null);assert.equal(p.outcome,'stopped');
 assert.ok(p.rest.z-green.ball.z>g.rest.z-grass.ball.z);
 const close=at(r,F.cup.x,F.cup.z-1),heading=G.aimGolfAt(close.ball,F.cup);
 const soft=G.planGolfShot(close,{club:'putter',heading,power:.254});
 assert.equal(soft.outcome,'holed');
 assert.equal(soft.rest.z,F.cup.z);
 const hard=G.planGolfShot(close,{club:'putter',heading,power:.9});
 assert.notEqual(hard.outcome,'holed');
});

test('one stroke-and-distance penalty per true water landing or out of bounds; no second drop',()=>{
 const r=playing(F);
 const w=G.planGolfShot(r,{club:'wedge',heading:G.aimGolfAt(r.ball,F.water[0]),power:.77});
 assert.equal(w.outcome,'water');assert.equal(G.golfSurfaceAt(F,w.rest.x,w.rest.z),'water');
 const o=along(r,1,'driver');assert.equal(o.outcome,'out-of-bounds');
 for(const shot of [w,o]){
   const hazard=G.commitGolfShot(r,shot);
   assert.equal(hazard.phase,'relief');assert.equal(hazard.holeStrokes,1);
   assert.throws(()=>G.planGolfShot(hazard,shot.controls),/not waiting/);
   const dropped=G.takeGolfRelief(hazard);
   assert.equal(dropped.phase,'ready');assert.deepEqual(dropped.ball,r.ball);
   assert.equal(dropped.holeStrokes,2);assert.equal(dropped.totalStrokes,2);
   assert.equal(dropped.holePenalties,1);assert.equal(dropped.penalties,1);
   assert.throws(()=>G.takeGolfRelief(dropped),/No golf relief pending/);
 }
});

test('flight can cross surface water while airborne without charged penalty',()=>{
 const r=playing(F);
 const S=G.planGolfShot(r,{club:'driver',heading:G.aimGolfAt(r.ball,F.water[0]),power:.66});
 assert.ok(S.samples.some(p=>p.phase==='flight'&&G.golfSurfaceAt(F,p.x,p.z)==='water'));
 assert.notEqual(S.outcome,'water');
});

test('invalid gesture/controls are rejected, stale shot and tampered result cannot change scoring',()=>{
 const r=playing(F),s=along(r,.71);
 const n=G.commitGolfShot(r,{...s,outcome:'holed',rest:{x:F.cup.x,y:0,z:F.cup.z}});
 assert.equal(n.phase,'ready');assert.deepEqual(n.ball,s.rest);
 assert.throws(()=>G.commitGolfShot(n,s),/Stale/);
 assert.throws(()=>G.commitGolfShot(playing(L),s),/Stale/);
 for(const input of [{club:'putter',heading:0,power:0},{club:'putter',heading:Infinity,power:.5},{club:'wood',heading:0,power:.5},{club:'wedge',heading:0,power:NaN},{club:'wedge',heading:0,power:1.01}])
   assert.throws(()=>G.planGolfShot(r,input),RangeError);
 assert.equal(G.golfTouchPower(40,100),.4);
 assert.equal(G.golfTouchPower(-50,100),0);
 assert.equal(G.golfTouchPower(200,100),1);
 assert.equal(G.golfTouchAim(0,100,400),Math.PI/4);
});

test('real tours advance through every tee; final stroke play card counts all strokes and par',()=>{
 let r=G.createGolfRound();
 const logs=[];
 for(let i=0;i<25&&r.phase!=='round-complete';i++){
   if(r.phase==='hole-complete'){logs.push(r.scorecard.at(-1));r=G.advanceGolfHole(r);}
   else if(r.phase==='relief')r=G.takeGolfRelief(r);
   else r=G.commitGolfShot(r,M.planGolfAiShot(r,'pro'));
 }
 assert.equal(r.phase,'round-complete');assert.equal(logs.length,2);
 assert.equal(r.scorecard.length,3);assert.equal(r.totalPar,10);
 assert.equal(r.totalStrokes,r.scorecard.reduce((n,c)=>n+c.strokes,0));
 assert.equal(r.toPar,r.totalStrokes-r.totalPar);
 assert.deepEqual(r.scorecard.map(c=>c.strokes),[2,2,3]);
 assert.throws(()=>G.advanceGolfHole(r),/not ready to advance/);
});

test('VS AI alternates actual deliveries, holds both players before advancing and lower total wins',()=>{
 let m=M.createGolfVsAiMatch({holeIds:[F.id,L.id],skill:'normal'});
 const p=M.planGolfVsAiTurn(m,M.planGolfAiShot(m.player,'pro').controls);
 m=M.commitGolfVsAiTurn(m,p);
 assert.equal(m.turn,'rival');
 assert.throws(()=>M.commitGolfVsAiTurn(m,p),/Stale/);
 let rivalShots=0,moves=0;
 while(m.phase!=='complete'&&moves++<35){
  if(m.phase==='between-holes'){m=M.advanceGolfVsAiHole(m);continue;}
  const position=M.activeGolfVsAiRound(m);
  if(position.phase==='relief'){m=M.takeGolfVsAiRelief(m);continue;}
  const attack=m.turn==='player'?M.planGolfAiShot(position,'pro').controls:undefined;
  const t=M.planGolfVsAiTurn(m,attack);
  if(t.side==='rival')rivalShots++;
  m=M.commitGolfVsAiTurn(m,t);
 }
 assert.equal(m.phase,'complete');assert.ok(rivalShots>=4);
 assert.deepEqual(m.player.scorecard.map(c=>c.strokes),[2,2]);assert.ok(m.rival.totalStrokes>m.player.totalStrokes);
 assert.equal(m.winner,'player');
});

test('Career opens ordered real holes, protects duplicates/retry and keeps verified clears after reload',()=>{
 const s=memory(),ids=M.GOLF_CAREER.map(m=>m.id);
 assert.deepEqual(M.readGolfCareer(s).missions.map(m=>m.status),['available','locked','locked']);
 assert.equal(M.beginGolfCareer(s,ids[1]).status,'locked-mission');
 const stale=M.beginGolfCareer(s,ids[0]),first=M.beginGolfCareer(s,ids[0]);
 assert.equal(M.completeGolfCareer(s,stale.runId,complete(stale.round)).status,'stale-run');
 assert.equal(M.completeGolfCareer(s,first.runId,first.round).status,'invalid-round');
 const result=M.completeGolfCareer(s,first.runId,complete(first.round));
 assert.equal(result.status,'recorded');assert.equal(result.result.passed,true);
 const writes=s.writes;
 assert.equal(M.completeGolfCareer(s,first.runId,null).status,'duplicate');
 assert.equal(s.writes,writes);
 for(const id of ids.slice(1)){
   const x=M.beginGolfCareer(s,id);
   assert.equal(x.status,'started');assert.equal(M.completeGolfCareer(s,x.runId,complete(x.round)).result.passed,true);
 }
 const reloaded=M.readGolfCareer({getItem:k=>s.a.get(k)});
 assert.deepEqual(reloaded.missions.map(m=>m.status),['completed','completed','completed']);
});

test('a stroke-adding penalty can fail Career; recoverable write rejection keeps the run and never clears bad data',()=>{
 const s=memory(),goal=M.GOLF_CAREER[0],x=M.beginGolfCareer(s,goal.id);
 let r=x.round;
 for(let i=0;i<3;i++)r=G.takeGolfRelief(G.commitGolfShot(r,along(r,1,'driver')));
 const terminal=complete(r);
 assert.equal(terminal.totalStrokes,8);
 s.deny=true;assert.equal(M.completeGolfCareer(s,x.runId,terminal).status,'unavailable');s.deny=false;
 assert.equal(M.completeGolfCareer(s,x.runId,terminal).result.passed,false);
 assert.deepEqual(M.readGolfCareer(s).missions.map(m=>m.status),['available','locked','locked']);
 for(const raw of ['{','{"version":9}','{"version":1,"attemptSeq":1,"cleared":[],"active":null,"last":{"runId":"1:abcdefgh"}}']){
   s.a.set(M.GOLF_CAREER_KEY,raw);
   assert.ok(['invalid','unsupported'].includes(M.beginGolfCareer(s,goal.id).status));
   assert.equal(s.a.get(M.GOLF_CAREER_KEY),raw);
 }
});
