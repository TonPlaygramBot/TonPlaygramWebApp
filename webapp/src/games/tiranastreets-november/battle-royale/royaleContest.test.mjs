import assert from 'node:assert/strict';
import {test} from 'node:test';
import {WEAPON_BY_ID} from '../shared/weapons.mjs';
import {royaleOpponentMuzzle} from '../street-career/royaleHeldMotion.mjs';
import {RoyaleMatch3D} from './royaleMatch3D.mjs';

const sidearm='polyPistol01Attack';
const weapon=category=>[...WEAPON_BY_ID.values()].find(w=>w.category===category).id;

function arena(seatCount=2){
 const shots=[];
 const sim={
  world:{surface:()=>0,clear:()=>true,clearance:()=>true,
   move(q,x,z){q.x+=x;q.z+=z;return false;}},
  state:{npcs:[],pickups:[],elapsed:16},
  player:{x:0,z:0,id:'local',health:100},body:{grounded:true,y:0},cars:()=>[],
  combat:{emit(kind,from,data){shots.push({kind,from,...data});}}
 };
 const match=new RoyaleMatch3D(sim,sim.player,{seatCount,openingSeconds:0,zoneSeed:68});
 const tick=(n=1)=>{
  for(let i=0;i<n*3;i++){sim.state.elapsed+=.05;match.step(.05);}
 };
 const [b,rival]=match.bots;
 Object.assign(b,{x:0,y:0,z:-4,weapon:sidearm,heading:0});
 if(rival)Object.assign(rival,{x:2,y:0,z:-4,weapon:sidearm,nextTag:99});
 return {sim,match,tick,b,rival,shots};
}

test('a marksman presents before scoring at a distance where a shotgun entrant needs to close',()=>{
 const long=arena(),short=arena();
 for(const [round,group] of [[long,'marksman'],[short,'shotgun']]){
  Object.assign(round.b,{weapon:weapon(group),z:-11});
  round.tick();
  assert.equal(round.shots.length,0);
 }
 assert.equal(long.b.anim,'aim');
 assert.equal(short.b.goal.type,'search');
 assert.ok(short.b.z>-11);
 long.tick(5);
 assert.equal(long.shots.length,1);
 assert.deepEqual(long.shots[0].from,royaleOpponentMuzzle(long.b));
 assert.equal(long.shots[0].owner,long.b.id);
 assert.equal(long.shots[0].weapon,long.b.weapon);
 assert.equal(long.b.rounds,WEAPON_BY_ID.get(long.b.weapon).magazine-1);
 assert.equal(long.sim.player.health,91);
 long.tick();
 assert.equal(long.shots.length,1);
 assert.equal(long.b.anim,'idle');
});

test('a muzzle obstruction costs no ammo or score, forces a fresh presentation and a safe sidestep',()=>{
 const {sim,tick,shots,b}=arena();
 sim.world.clear=(a,c)=>a.y<=1.12&&c.y<=1.12;
 tick(4);
 assert.equal(b.rounds,WEAPON_BY_ID.get(sidearm).magazine);
 assert.equal(b.aimTarget,null);
 assert.equal(b.firedAt,undefined);
 assert.equal(shots.length,0);
 assert.notEqual(b.x,0);
 sim.world.clear=()=>true;
 tick(3);
 assert.equal(shots.length,0);
 tick();
 assert.equal(shots.length,1);
 assert.equal(sim.player.health,91);
});

test('a local hit interrupts a rival contest, prompts lateral movement and a visible return attempt',()=>{
 const {sim,tick,shots,b,rival}=arena(3);
 tick();
 assert.equal(b.contestId,rival.id);
 b.royaleHitBy=sim.player.id;b.health-=9;
 tick();
 assert.equal(b.contestId,sim.player.id);
 assert.equal(b.anim,'run');
 assert.notEqual(b.x,0);
 assert.equal(b.aimTarget,null);
 tick(2);
 assert.equal(shots.length,0);
 tick(4);
 assert.equal(shots.length,1);
 assert.equal(shots[0].owner,b.id);
 assert.equal(shots[0].toZ,sim.player.z);
 assert.equal(sim.player.health,91);
});

test('the id of an unseen hit source cannot give away a position through a wall',()=>{
 const {sim,tick,b,rival,shots}=arena(3);
 sim.world.clear=(a,c)=>c.z< -2;
 tick();
 b.royaleHitBy=sim.player.id;b.health-=9;
 sim.player.x=3;
 tick(8);
 assert.equal(b.alertId,sim.player.id);
 assert.equal(b.observed.actor,rival);
 assert.equal(sim.player.health,100);
 assert.ok(shots.every(s=>s.toZ< -2));
});

test('rival against rival contacts use the same damage, reaction and recovery clock',()=>{
 const {sim,tick,b,rival,shots}=arena(3);
 sim.player.x=50;b.nextTag=99;
 Object.assign(rival,{x:0,z:-1,heading:Math.PI,nextTag:0});
 tick(4);
 assert.equal(shots.length,1);
 assert.equal(b.health,91);
 assert.equal(b.royaleHitBy,rival.id);
 assert.ok(b.hitUntil>sim.state.elapsed);
 tick();
 assert.equal(b.alertId,rival.id);
 assert.equal(b.royaleHitBy,null);
 assert.equal(b.aimTarget,null);
});

test('an empty magazine triggers a defensive run during reload, with one transfer and no paused refill',()=>{
 const {sim,match,tick,b,shots}=arena();
 const spec=WEAPON_BY_ID.get(sidearm);
 tick();
 b.rounds=1;
 tick(3);
 assert.equal(shots.length,1);
 assert.equal(b.rounds,0);
 tick();
 const end=b.reloadEnd;
 assert.equal(b.goal.type,'retreat');
 assert.ok(b.speed>0);
 assert.equal(b.reloadUntil,sim.state.elapsed+spec.reload);
 for(let i=0;i<12;i++)match.step(0);
 assert.equal(b.rounds,0);
 assert.equal(b.reloadEnd,end);
 while(match.time+.15<end)tick();
 assert.equal(shots.length,1);
 assert.equal(b.rounds,0);
 tick();
 assert.equal(b.rounds,spec.magazine);
 assert.equal(b.reserve,spec.magazine);
 assert.equal(b.reloadUntil,0);
 tick();
 assert.equal(b.reserve,spec.magazine);
 assert.equal(shots.length,1);
});

test('an exhausted entrant collects a compatible cache only once, in range and with clear access',()=>{
 const {sim,tick,b,shots}=arena();
 tick();
 b.rounds=b.reserve=0;
 const supply={id:'cache',kind:'ammo',x:1,z:-4,ammo:3,weapon:sidearm};
 sim.state.pickups=[{...supply,id:'other',weapon:weapon('rifle'),x:.2},supply];
 sim.world.clear=()=>false;
 tick();
 assert.equal(b.skipPickup,supply.id);
 assert.equal(b.reserve,0);
 assert.equal(supply.collected,undefined);
 sim.world.clear=()=>true;
 const backup={...supply,id:'accessible'};
 sim.state.pickups.push(backup);
 tick();
 assert.equal(backup.collectedBy,b.id);
 assert.equal(b.reserve,3);
 assert.equal(sim.state.pickups[0].collected,undefined);
 tick(11);
 assert.equal(shots.length,0);
 assert.equal(b.rounds,3);
 assert.equal(b.reserve,0);
});

test('starter sidearms upgrade from visible city loot on a quiet turn, never at the expense of a live contact',()=>{
 const {sim,tick,b}=arena();
 const item={id:'rifle',x:.9,z:-4,weapon:weapon('rifle'),ammo:12};
 sim.state.pickups=[{...item,id:'expired',x:.2,expiresAt:10},item];
 tick();
 assert.equal(b.contestId,sim.player.id);
 assert.equal(item.collected,undefined);
 sim.player.x=45;
 b.observed=null;
 tick();
 assert.equal(item.collectedBy,b.id);
 assert.equal(b.weapon,item.weapon);
 assert.equal(b.rounds,12);
 assert.equal(sim.state.pickups[0].collected,undefined);
});

test('repeated light hits cannot reset the same reaction indefinitely',()=>{
 const {sim,tick,b,shots}=arena();
 tick();
 for(let i=0;i<8;i++){
  b.royaleHitBy=sim.player.id;b.health-=5;
  tick();
 }
 assert.equal(shots.length,1);
 assert.equal(sim.player.health,91);
});
