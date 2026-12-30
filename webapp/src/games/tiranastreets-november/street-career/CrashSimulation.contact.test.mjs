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

test('Career side swipe scratches only at speed, preserves tangent and permits escalation in the same contact',()=>{
  const wall={x:1,z:0,id:'wall:1',point:{x:-.95,z:.65}};
  const {sim,crashes,injuries,ev,effects}=setup();
  sim.state.mode='solo';sim.streetKitOnly=true;
  const a={...vehicle('a',19,'driver'),vx:-1.2};
  crashes.impact(a,null,wall);
  assert.equal(a.vz,-19);
  assert.equal(a.health,140);
  assert.equal(a.crashUntil,undefined);
  assert.equal(bodyImpulse(a),undefined);
  assert.equal(injuries.length,0);
  assert.equal(ev.length,0);
  const panel=effects[0][2].panelScuffs[0];
  assert.ok(panel.scrape>.8);
  assert.equal(panel.dent,undefined);
  assert.equal(panel.z,.65);
  a.vx=-1.5;
  crashes.impact(a,null,wall);
  assert.equal(effects.length,1);
  a.vx=-13;
  crashes.impact(a,null,wall);
  assert.ok(effects[1][2].panelScuffs[0].dent>.05);
  assert.equal(injuries.length,1);
  assert.equal(ev.length,1);
  for(const [streetKitOnly,mode,speed] of [[true,'solo',3],[false,'solo',19],[true,'royale-local-3d',19]]){
    const control=setup();
    control.sim.streetKitOnly=streetKitOnly;control.sim.state.mode=mode;
    control.crashes.impact({...vehicle('a',speed),vx:-1.2},null,wall);
    assert.equal(control.effects.length,0);
  }
});

test('Career crash severity follows delta-v, keeping breakaway objects, a convoy and other modes safe',()=>{
  const impact=(speed,b,normal=defaultNormal,mode='solo')=>{
    const {sim,injuries,crashes,effects}=setup();
    sim.state.mode=mode;sim.streetKitOnly=true;
    const a=vehicle('a',speed,'driver');
    crashes.impact(a,b,normal);
    return {a,injury:injuries[0]??0,dent:effects[0]?.[2].panelScuffs[0]?.dent??0};
  };
  const moderate=impact(19,null),severe=impact(26,null),fatal=impact(32,null);
  assert.ok(moderate.injury>0 && moderate.injury<severe.injury && severe.injury<100 && fatal.injury>100);
  assert.ok(moderate.dent<severe.dent && severe.dent<fatal.dent && fatal.dent<=.28);
  const post=impact(32,null,{...defaultNormal,breakawayLoss:2});
  assert.ok(post.dent>0 && post.injury===0 && post.a.speed>29);
  assert.equal(impact(32,vehicle('b',31)).injury,0);
  assert.ok(impact(32,vehicle('b',0)).injury<severe.injury);
  assert.equal(impact(42,null,defaultNormal,'royale-local-3d').injury,60);
});

test('fatal Career wall impact uses actual vehicle disable, driver detachment and free-roam respawn',async()=>{
  const {StreetSimulation}=await import('./StreetSimulation.mjs');
  const {StreetWorld}=await import('./spatialCore.mjs');
  const {emptyInput,FREE_ROAM}=await import('../shared/engine.mjs');
  const car=vehicle('sedan',34,'local');
  const player={id:'local',x:0,z:0,health:100,armor:25,carId:car.id,cash:0,kills:0,wanted:0,lastCrime:0,lastDamage:-100,
    weapon:'',carriedSlots:[],inventory:{},input:emptyInput(),inputAt:-100,heading:0,speed:0,index:0,nextShot:0};
  const state={mode:'solo',missionId:FREE_ROAM.id,phase:'active',elapsed:1,difficulty:'normal',players:{local:player},
    npcs:[],units:[],cars:[car],traffic:[],effects:[],effectSeq:0,policeVersion:1,dispatchQueue:{},shops:[],pickups:[]};
  const sim=new StreetSimulation(state,new StreetWorld([],false),{streetKitOnly:true,civicWalk:false});
  sim.body.interaction='driving';
  sim.crashes.impact(car,null,defaultNormal);
  assert.equal(car.destroyed,true);assert.equal(car.driver,null);
  assert.equal(player.health,0);assert.equal(player.carId,null);
  assert.equal(player.respawnAt,state.elapsed+4);assert.equal(sim.body.interaction,'dead');
  assert.equal(state.effects.filter(e=>e.kind==='vehicle-disabled').length,1);
  assert.equal(state.effects.filter(e=>e.kind==='crash').length,1);
  assert.ok(!car.exploded && !player.failed);
});
