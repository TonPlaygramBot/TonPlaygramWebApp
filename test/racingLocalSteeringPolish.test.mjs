import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveObstacleContact, resolveWallContact, resolveKartContact } from '../webapp/src/games/kartroyale/collisions.mjs';
import { beginRollover, stepRollover } from '../webapp/src/games/kartroyale/kartDynamics.mjs';
import { createRacer, stepRacer, stepRace, STEP } from '../webapp/src/games/kartroyale/legacySimulation.mjs';

const straight=Array.from({length:512},(_,i)=>({x:0,z:(i-256)*2,yaw:0,width:12}));
const track={id:'test-straight',points:straight,width:12,length:1024,roadFeelVersion:0,boostPads:[],surface:'asphalt'};
const road={x:0,z:0,distance:5.7,yaw:0};
const rider=(yaw=.12)=>({x:5.7,z:0,yaw,velocityYaw:yaw,speed:27,yawRate:0,collisionSpin:0,health:100,hop:0});

test('local curb grazing is physically clipped but causes less than one third of previous chassis kick and no pop',()=>{
 const legacy=rider(.22),local=rider(.22);
 resolveWallContact(legacy,road,12,STEP);
 resolveWallContact(local,road,12,STEP,true,true);
 assert.equal(local.x,legacy.x,'identical hard constraint');
 assert.ok(local.speed>26&&local.speed>=legacy.speed);
 assert.ok(Math.abs(local.yawRate+local.collisionSpin)<Math.abs(legacy.yawRate+legacy.collisionSpin)/3);
 assert.equal(local.hop,0);assert.ok(legacy.hop>0);
 assert.equal(local.impactId,1,'feedback preserved');
 const cleanup=rider();resolveWallContact(cleanup,road,12,STEP,false,true);
 assert.equal(cleanup.yawRate,0);assert.equal(cleanup.collisionSpin,0);
});

test('heavy contact still loses momentum, charges damage once, and does not use a spawn reset',()=>{
 const a=rider(Math.PI*.40),b=rider(Math.PI*.40);
 resolveWallContact(a,road,12,STEP);
 resolveWallContact(b,road,12,STEP,true,true);
 assert.ok(b.speed<10);assert.equal(b.health,a.health);assert.ok(b.health<100);
 assert.equal(b.impactId,1);assert.equal(b.hop,.12);
 const after=b.health;b.x=5.7;b.speed=27;b.velocityYaw=b.yaw;
 resolveWallContact(b,road,12,STEP,true,true);
 assert.ok(b.health>=after-.1);assert.equal(b.impactId,1);
 assert.ok(b.x>4,'remains at the impact location rather than track center');
});

test('local obstacle and kart contacts preserve separation and water remains legacy',()=>{
 const a=rider(-.10),b=rider(-.10);a.drifting=b.drifting=true;a.driftCharge=b.driftCharge=14;
 resolveObstacleContact(a,1,0,.24,STEP,'metal');
 resolveObstacleContact(b,1,0,.24,STEP,'metal',true);
 assert.equal(a.x,b.x);assert.equal(b.driftCharge,14);
 assert.ok(Math.abs(b.collisionSpin)<Math.abs(a.collisionSpin)/3);
 const wetA=rider(-.10),wetB=rider(-.10);
 resolveObstacleContact(wetA,1,0,.24,STEP,'water');
 resolveObstacleContact(wetB,1,0,.24,STEP,'water',true);
 assert.deepEqual(wetB,wetA);assert.equal(wetB.waterRecovery,.9);
 const car=(x,vel)=>({...rider(vel),x,z:0,speed:x?12:27});
 const legacy=[car(0,.09),car(1.9,0)],local=legacy.map(o=>({...o}));
 resolveKartContact(...legacy);resolveKartContact(...local,true);
 assert.equal(local[0].x,legacy[0].x);assert.ok(local[1].x-local[0].x>=2.1);
 assert.ok(Math.abs(local[0].collisionSpin)<Math.abs(legacy[0].collisionSpin)/2);
});

const mk=()=>{
 const r=createRacer(track,'player','local',0,false,{x:0,z:0,yaw:0,index:256});
 return Object.assign(r,{speed:25,collisionSpin:.86});
};
test('after impact local spin recovers faster and touchscreen turn reaches wheels faster without moving UI',()=>{
 const legacy=mk(),local=mk();
 for(let i=0;i<6;i++){
  stepRacer(legacy,{steer:.65,throttle:true},track,STEP,i*STEP);
  stepRacer(local,{steer:.65,throttle:true},track,STEP,i*STEP,'street',null,true);
 }
 assert.ok(local.steering>legacy.steering*1.2);
 assert.ok(local.collisionSpin<legacy.collisionSpin*.70);
 assert.ok(local.z>0&&local.speed>0);
 assert.equal(local.recoveryAt,legacy.recoveryAt);
 for(let i=6;i<36;i++){
  stepRacer(legacy,{steer:-.45,throttle:true},track,STEP,i*STEP);
  stepRacer(local,{steer:-.45,throttle:true},track,STEP,i*STEP,'street',null,true);
 }
 assert.ok(local.steering<-.4);assert.ok(local.collisionSpin<.01);
});

test('closed races opt in explicitly, and rollovers retain the existing lifecycle',()=>{
 const a=mk(),b=mk();a.input=b.input={steer:.65,throttle:true};
 stepRace([a],track,STEP,0);
 stepRace([b],track,STEP,0,'street',{localSteeringPolish:false});
 assert.deepEqual(a,b);
 const roll=mk();
 beginRollover(roll,23,1,0);assert.equal(roll.rollTime,2.2);
 for(let i=0;i<133;i++)stepRollover(roll,STEP);
 assert.equal(roll.rollTime,0);assert.equal(roll.rollAngle,0);
});
