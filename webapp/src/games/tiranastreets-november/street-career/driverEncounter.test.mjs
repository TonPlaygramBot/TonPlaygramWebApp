import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,FREE_ROAM} from '../shared/engine.mjs';
import {driverEye} from '../shared/driverView.mjs';
import {StreetWorld} from './spatialCore.mjs';
import {StreetSimulation} from './StreetSimulation.mjs';
import {carPoint,vehicleAnchors} from './vehicleCore.mjs';
import {updateWatch} from './neighbourhoodWatch.mjs';

const base=createState([{id:'local',name:'You'}],FREE_ROAM.id,'solo',false,'normal',2026);
Object.assign(base,{npcs:[],cars:[],units:[],traffic:[],pickups:[],nextDispatch:1e9});
function session(number,career=true){
  const state=structuredClone(base),p=state.players.local;
  const car={id:'traffic-'+number,x:p.x+2.7,z:p.z-.15,heading:0,model:'sedan',speed:0,
    vx:0,vz:0,npcDriver:true,driver:null,steering:0,impactUntil:5};
  state.traffic.push(car);
  p.heading=-Math.PI/2;
  p.weapon='';
  const sim=new StreetSimulation(state,new StreetWorld([],false),{civicWalk:false,streetKitOnly:career});
  updateWatch(state,[]);
  return {sim,state,p,car};
}
function advance(sim,time) {
  for(let i=0;i<Math.round(time*30);i++)sim.step(1/30);
}

test('an occupied stopped car changes lists once, the driver escapes and re-entry does not duplicate the driver',()=>{
  const {sim,state,p,car}=session(3);
  assert.ok(sim.execute('interact',car.id));
  advance(sim,.55);
  assert.equal(state.traffic.length,0);
  assert.equal(state.cars[0],car);
  assert.equal(car.npcDriver,false);
  assert.equal(p.carId,null);
  const driver=state.npcs.find(n=>n.role==='driver');
  assert.ok(driver);
  assert.ok(driver.panicUntil>state.elapsed);
  const {x,z}=driver;
  advance(sim,.75);
  assert.equal(p.carId,car.id);
  assert.equal(car.driver,p.id);
  assert.ok(Math.hypot(driver.x-x,driver.z-z)>.25);
  assert.equal(state.npcs.filter(n=>n.role==='driver').length,1);
  assert.equal(sim.driverEncounters.displace(car,driver),null);
});

test('a nearby resisting driver winds up a punch, interrupting the transfer before the player drives',()=>{
  const {sim,p,car,state}=session(2);
  assert.ok(sim.execute('interact',car.id));
  advance(sim,.6);
  assert.equal(p.health,100);
  assert.equal(state.npcs[0].anim,'fight');
  const driver=state.npcs[0];
  assert.ok(Math.abs(Math.hypot(driver.exitStep.x,driver.exitStep.z)-.46)<1e-8);
  advance(sim,.23);
  assert.equal(p.health,94);
  assert.equal(driver.anim,'fight');
  advance(sim,.42);
  assert.equal(p.carId,null);
  assert.equal(car.driver,null);
  assert.equal(p.health,94);
  assert.equal(state.npcs[0].driverChallenge,null);
});

test('an armed driver uses the existing shot once, unless an active march reaches the street',()=>{
  for(const protest of [false,true]){
    const {sim,p,car,state}=session(9);
    assert.ok(sim.execute('interact',car.id));
    advance(sim,.6);
    const n=state.npcs[0];
    assert.equal(n.anim,'aim');
    if(protest)updateWatch(state,[{x:p.x,z:p.z,c:1,s:0,length:100}]);
    advance(sim,.5);
    assert.equal(n.shotsFired??0,protest?0:1);
    assert.equal(n.weapon,null);
  }
});

test('a blocked or departed car cannot yield a driver, service crews and previews are unaffected',()=>{
  const {sim,state,car}=session(2);
  const door=carPoint(car,vehicleAnchors(car).doors[0]);
  sim.world.clearance=()=>false;
  assert.equal(sim.driverEncounters.displace(car,door),false);
  assert.equal(state.traffic[0],car);
  assert.equal(car.npcDriver,true);
  car.service='ambulance';
  assert.equal(sim.driverEncounters.displace(car,door),null);
  assert.equal(state.npcs.length,0);
  assert.equal(session(2,false).sim.driverEncounters,undefined);
});

test('cabins use the actual driver socket and the first hit, independent of vehicle health',()=>{
  const {sim,state,car}=session(1);
  car.heading=Math.PI/2;
  const eye=driverEye(car);
  function hit(x,y,damage) {
    const muzzle={x,y,z:eye.z+5};
    const hit=sim.world.cast(muzzle,{x:0,y:0,z:-1},15,[car]);
    assert.equal(hit.kind,'car');
    sim.combat.impact(hit,damage,false,muzzle);
  }
  hit(eye.x,.4,80);
  hit(eye.x+1,eye.y,80);
  assert.equal(car.driverHealth,undefined);
  hit(eye.x,eye.y,40);
  assert.equal(car.driverHealth,34);
  assert.equal(state.traffic[0],car);
  hit(eye.x,eye.y,40);
  assert.equal(car.driverHealth,0);
  assert.equal(car.npcDriver,false);
  assert.equal(state.traffic.length,0);
  assert.equal(state.cars[0],car);
  assert.ok(car.health>0);
  assert.ok(!car.destroyed);
});
