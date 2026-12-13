import test from 'node:test';
import assert from 'node:assert/strict';
import {courierArrival} from '../webapp/src/games/tiranastreets-november/street-career/dispatchArrival.mjs';
import {DistrictDispatch} from '../webapp/src/games/tiranastreets-november/street-career/districtDispatch.mjs';

function sidewalk(){
  const player={x:0,z:3,health:100};
  const body={y:0,yaw:0,grounded:true};
  return {player,body,dispatch:{target:{x:0,z:0},targetId:'a'},mission:{type:'free'},
    eye:()=>({...player,y:body.y+1.65}),cars:()=>[{id:'car'}],
    world:{surface:()=>0,clearance:()=>true,clear:()=>true}};
}

test('arrival hints follow the camera, street level and transport state',()=>{
  const s=sidewalk(),hint=()=>courierArrival(s)?.hint;
  assert.equal(hint(),'Look down');
  s.player.z=5;
  assert.equal(hint(),'Move closer');
  s.body.yaw=Math.PI;
  assert.equal(hint(),'Turn around');
  s.body.yaw=-Math.PI/2;
  assert.equal(hint(),'Turn left');
  s.body.yaw=Math.PI/2;
  assert.equal(hint(),'Turn right');
  s.body.y=9;
  assert.equal(hint(),'At street level');
  assert.equal(courierArrival(s).blocked,true);
  s.player.carId='van';
  assert.equal(hint(),'');
  s.player.aircraftId='h';
  assert.equal(courierArrival(s),undefined);
  delete s.player.aircraftId;
  s.mission.type='delivery';
  assert.equal(courierArrival(s),undefined);
  s.mission.type='free';
  s.player.z=30;
  assert.equal(courierArrival(s),undefined);
});

test('only a covered destination gets a free curb point and that point follows vehicle clearance',()=>{
  const s=sidewalk();
  const parked=(a,b,cars)=>!cars||Math.hypot(b.x,b.z)>1;
  s.world.clear=parked;
  const arrival=courierArrival(s);
  assert.equal(arrival.blocked,false);
  assert.ok(Math.abs(arrival.point.z-1.75)<1e-6);
  assert.deepEqual(s.dispatch.target,{x:0,z:0});
  s.world.clearance=()=>false;
  assert.equal(courierArrival(s).blocked,true);
  s.world.clearance=()=>true;
  s.world.surface=(x,z)=>Math.hypot(x,z)>1?2:0;
  assert.equal(courierArrival(s).blocked,true);
  s.world.surface=()=>0;
  s.world.clear=(a,b,cars)=>a.z!==3&&parked(a,b,cars);
  assert.equal(courierArrival(s).blocked,true,'wall occludes marker even without cars');
  s.world.clear=(a,b,cars)=>!cars||a.z!==3;
  assert.equal(courierArrival(s).blocked,true,'intervening traffic cannot move the marker');
  s.world.clear=()=>true;
  assert.deepEqual(courierArrival(s).point,{x:0,z:0,y:1.2});
});

test('settlement itemizes the selected route, time, parcel status and actual cash credit once',()=>{
  const player={x:-65.87,z:96.19,cash:9_999_989,health:100};
  const job=new DistrictDispatch({completed:3,clean:2,streak:2});
  function transfer(){
    Object.assign(player,job.target);
    return job.visit(job.targetId,player,207);
  }
  assert.ok(job.start('local',player));
  const from=job.target.name;
  transfer();
  job.swap();
  const via=job.target.name;
  transfer();
  const to=job.target.name,id=job.targetId;
  const bill=job.task().bill;
  player.health=81;
  job.tick(bill.seconds+.7,player);
  transfer();
  const receipt=job.receipt;
  assert.deepEqual(receipt,{from,via,to,seconds:bill.seconds,condition:81,onTime:false,intact:false,
    paid:11,earned:bill.base,bill,until:216});
  assert.equal(job.visit(id,player,211),'');
  assert.equal(job.receipt,receipt);
  assert.equal(job.data.last,11);
  assert.equal(player.cash,10_000_000);
  assert.equal(new DistrictDispatch(job.data).receipt,null);
  assert.ok(job.start('local',player));
  assert.equal(job.receipt,null);
});
