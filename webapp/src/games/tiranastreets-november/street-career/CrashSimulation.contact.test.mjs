import test from 'node:test';
import assert from 'node:assert/strict';
import {bodyImpulse,crashResponse,CrashSimulation} from './CrashSimulation.mjs';
import {vehicleSeparation} from '../shared/trafficSimulation.mjs';
import {driveVehicle} from '../shared/vehicleDynamics.mjs';
import {vehiclePolygonContact,slideVehicle} from '../shared/vehicleContacts.mjs';

const defaultNormal={x:0,z:1,id:'wall:1',kind:'building'};
const vehicle=(id,speed=0,driver=null)=>({id,model:'sedan',x:0,z:0,heading:0,w:1.9,d:4.5,health:140,driver,vx:0,vz:-speed,speed});
const setVelocity=(car,speed)=>{car.vx=0;car.vz=-speed;car.speed=speed;};
function setup(){
  const effects=[],ev=[],injuries=[];
  const player={id:'driver',health:100};
  const sim={
    player,state:{elapsed:0,players:{driver:player}},
    combat:{damageVehicle:(car,amount)=>{car.health-=amount;},emit:(...a)=>effects.push(a)},
    damage:(_player,amount)=>injuries.push(amount),event:(...a)=>ev.push(a)
  };
  return {sim,effects,ev,injuries,crashes:new CrashSimulation(sim)};
}

test('parking bump cannot hide a much stronger hit within the same window',()=>{
  const {crashes,sim,effects,injuries}=setup(),a=vehicle('a',4,'driver');
  crashes.impact(a,null,defaultNormal);
  assert.equal(a.health,140);
  sim.state.elapsed=.1;setVelocity(a,19);
  const expected=crashResponse(a,null,defaultNormal).damageA;
  crashes.impact(a,null,defaultNormal);
  assert.ok(expected>0);assert.ok(Math.abs(a.health-(140-expected))<1e-8);
  assert.equal(effects.length,2);assert.equal(injuries.length,1);
  setVelocity(a,18);sim.state.elapsed=.14;
  crashes.impact(a,null,defaultNormal);
  assert.ok(Math.abs(a.health-(140-expected))<1e-8);
  assert.equal(injuries.length,1);assert.equal(effects.length,2);
});

test('an independently identified contact and a later contact can both count',()=>{
  const {crashes,sim,effects}=setup(),a=vehicle('a',14);
  crashes.impact(a,null,defaultNormal);
  const first=a.health;
  sim.state.elapsed=.07;setVelocity(a,14);
  crashes.impact(a,null,{...defaultNormal,id:'wall:2'});
  assert.ok(a.health<first);
  const second=a.health;
  sim.state.elapsed=.55;setVelocity(a,14);
  crashes.impact(a,null,defaultNormal);
  assert.ok(a.health<second);assert.equal(effects.length,3);
});

test('reversed pair order cannot repeat mechanical damage',()=>{
  const {crashes,sim,effects}=setup(),a=vehicle('a',20),b=vehicle('b',0);
  crashes.impact(a,b,defaultNormal);
  const health=[a.health,b.health];
  setVelocity(a,19);setVelocity(b,0);sim.state.elapsed=.1;
  crashes.impact(b,a,{...defaultNormal,z:-1});
  assert.deepEqual([a.health,b.health],health);
  assert.equal(effects.length,1);
});

test('rejects invalid or separating contact normals and preserves tangent on side scrapes',()=>{
  const a=vehicle('a',0);a.vx=24;a.vz=-2;
  for(const n of [null,{x:NaN,z:1},{x:0,z:0},{x:Infinity,z:0},{x:0,z:-1}])
    assert.equal(crashResponse(a,null,n),null);
  const response=crashResponse(a,null,defaultNormal);
  assert.equal(response.damageA,0);assert.equal(response.a.x,24);
});

test('irregular rendering cadence still integrates the same twelve driving substeps',()=>{
  const a=vehicle('a'),b=vehicle('b'),input={x:.32,y:1,brake:false};
  for(let i=0;i<20;i++){
    driveVehicle(a,input,.1);
    for(let j=0;j<4;j++)driveVehicle(b,input,.025);
  }
  for(const k of ['x','z','vx','vz','heading','speed']) assert.ok(Math.abs(a[k]-b[k])<1e-9,k);
});

test('a fast car does not tunnel through a thin solid in one long game tick',()=>{
  const a=vehicle('a',32);
  const wall={id:'thin',p:[[-8,-3.24],[-8,-3.15],[8,-3.15],[8,-3.24]]};
  let contacts=0;
  driveVehicle(a,{x:0,y:1},.1,car=>{
    const c=vehiclePolygonContact(car,wall);
    if(c){contacts++;car.x+=c.x;car.z+=c.z;slideVehicle(car,c);}
  });
  assert.ok(contacts>0);
  assert.ok(a.z>-1.1,`car crossed wall: ${a.z}`);
  assert.equal(vehiclePolygonContact(a,wall),null);
  assert.ok(Math.abs(a.speed)<.2);
});

function collision(a,b,mode='solo'){
  const {crashes,sim,effects}=setup();
  sim.state.mode=mode;
  // Drive the same separated bodies into the response as movePlayer.
  const normal=vehicleSeparation(a,b);
  assert.ok(normal);
  a.x+=normal.x;a.z+=normal.z;
  crashes.impact(a,b,normal);
  assert.equal(effects.length,1);
  const [kind,point,{panelScuffs}]=effects[0];
  assert.equal(kind,'crash');
  return {point,panelScuffs};
}

test('offset rear-end collision shares the overlapping bumper patch across the debris and both dents',()=>{
  const a=vehicle('driver',21),b={...vehicle('parked'),x:1.08,z:-4.48};
  const {point,panelScuffs}=collision(a,b);
  assert.ok(Math.abs(point.x-.54)<1e-8);
  assert.ok(Math.abs(point.z-(a.z+b.z)/2)<1e-8);
  assert.equal(panelScuffs.length,2);
  for(const panel of panelScuffs){
    assert.ok(Math.abs(panel.x-point.x)<1e-8);
    assert.ok(Math.abs(panel.z-point.z)<.006);
    assert.ok(panel.dent>0);
  }
  assert.equal(bodyImpulse({...a}),undefined);
});

test('an angled bumper hits at the leading corner, including rotated and translated streets',()=>{
  for(const yaw of [0,1.01,Math.PI,-.73]){
    const c=Math.cos(yaw),s=Math.sin(yaw),angle=Math.PI/6;
    const a={...vehicle('a',20),heading:yaw,vx:-20*s,vz:-20*c,x:104,z:-82};
    const gap=2.25+Math.cos(angle)*2.25+Math.sin(angle)*.95-.02;
    const b={...vehicle('b'),heading:yaw+angle,x:a.x-gap*s,z:a.z-gap*c};
    const {point}=collision(a,b);
    const cornerX=2.25*Math.sin(angle)-.95*Math.cos(angle);
    assert.ok(Math.abs((point.x-a.x)*c-(point.z-a.z)*s-cornerX)<1e-8);
    assert.ok(Math.abs((point.x-a.x)*s+(point.z-a.z)*c+2.255)<1e-8);
  }
});

test('T-bone uses the side of the other car, and presentation leaves the response identical across modes',()=>{
  const a=vehicle('a',20),b={...vehicle('b'),x:.6,z:-3.18,heading:Math.PI/2};
  const otherA={...a},otherB={...b};
  const {point,panelScuffs}=collision(a,b);
  assert.ok(Math.abs(point.x)<1e-8);
  assert.ok(Math.abs(point.z-(b.z+.955))<1e-8);
  assert.ok(Math.abs(panelScuffs[1].nz-1)<1e-8);
  const other=collision(otherA,otherB,'royale-local-3d');
  assert.equal(other.point.z,otherA.z);
  assert.deepEqual(a,otherA);assert.deepEqual(b,otherB);
  assert.ok(bodyImpulse(a));assert.equal(bodyImpulse(otherA),undefined);
});
