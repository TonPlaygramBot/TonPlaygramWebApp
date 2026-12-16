import assert from 'node:assert/strict';
import {test} from 'node:test';
import {MarketDelivery,MARKET_DELIVERY as D,MARKET_PARK_RADIUS} from '../webapp/src/games/tiranastreets-november/street-career/marketDelivery.mjs';
import {StreetSimulation} from '../webapp/src/games/tiranastreets-november/street-career/StreetSimulation.mjs';
import {carPoint,exitPoint,vehicleAnchors} from '../webapp/src/games/tiranastreets-november/street-career/vehicleCore.mjs';
import {createState,FREE_ROAM} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {buildMapGraph,findMapRoute} from '../webapp/src/games/tiranastreets-november/map/mapCore.mjs';

const state=()=>createState([{id:'local',name:'Turi'}],FREE_ROAM.id,'solo');
function face(sim,from,toward,pitch=0){
  const yaw=Math.atan2(from.x-toward.x,from.z-toward.z);
  Object.assign(sim.player,{x:from.x,z:from.z});
  Object.assign(sim.body,{grounded:true,y:from.y??sim.world.surface(from.x,from.z),yaw,pitch,aim:false});
  sim.setIntent({yaw,pitch});
}
function step(sim,n){for(let i=0;i<n;i++)sim.step(1/60);}
function visit(sim,point){
  face(sim,{x:point.x-1,z:point.z},point);
  assert.equal(sim.resolve().find(a=>a.id==='interact'&&a.enabled)?.targetId,point.id);
  assert.equal(sim.execute('interact',point.id),true);
  step(sim,32);
}
test('mapped market, authored pull-off and public bridge approach are navigable and clear',()=>{
  const sim=new StreetSimulation(state());
  const walk=buildMapGraph(WORLD,'walk'),drive=buildMapGraph(WORLD,'drive');
  for(const p of Object.values(D)){
    const floor=sim.world.surface(p.x,p.z);
    assert.ok(floor<.5,'no bridge roof or other elevated collision selected');
    assert.ok(sim.world.clearance({...p,y:floor},1.78,p===D.park?1.4:.4));
  }
  const parkCar={...D.park,heading:.66,model:'sedan',speed:0};
  const exit=exitPoint(sim.state,parkCar,sim.world);
  assert.ok(exit,'both curb collision and exit probes use the real world');
  const first=findMapRoute(walk,sim.player,D.pickup),road=findMapRoute(drive,D.pickup,D.park),
    foot=findMapRoute(walk,exit,D.handoff);
  for(const leg of [first,road,foot])assert.ok(leg.reachable,leg.message);
  assert.ok(road.accessDistance<8);
  const start=road.points.at(-1);
  for(let i=0;i<=10;i++){
    const x=start.x+(D.park.x-start.x)*i/10,z=start.z+(D.park.z-start.z)*i/10;
    const y=sim.world.surface(x,z);
    assert.ok(y<.5&&sim.world.clearance({x,y,z},1.78,1.4),'clear, level curb approach');
  }
  assert.ok(foot.distance>15&&foot.distance<110);
});

test('park requires a driving leg of the same vehicle and distance from the roadway',()=>{
  const d=new MarketDelivery(),park={...D.park,id:'car',speed:0};
  assert.equal(d.visit(D.handoff.id),null);
  assert.ok(d.visit(D.pickup.id));
  assert.equal(d.exit(park),null);
  d.enter(park);assert.equal(d.exit(park),null,'sat in a parked car without the drive');
  d.enter({...park,x:park.x-46});assert.equal(d.exit({...park,id:'wrong'}),null);
  d.enter({...park,x:park.x-46});assert.equal(d.exit({...park,x:park.x+MARKET_PARK_RADIUS+.01}),null);
  d.enter({...park,x:park.x-46});assert.equal(d.exit({...park,speed:3}),null);
  d.enter({...park,x:park.x-46});assert.ok(d.exit(park));
  assert.equal(d.visit(D.pickup.id),null);
  assert.ok(d.visit(D.handoff.id));
  assert.equal(d.visit(D.handoff.id),null);
  assert.equal(d.mapTask().point,undefined);
});

test('real Explore simulation completes pickup, boarding, parking exit, and foot delivery with no economy or save changes',()=>{
  const w=state(),sim=new StreetSimulation(w);
  const economy=()=>JSON.stringify([sim.player.cash,sim.player.inventory,sim.player.index,w.missionId]);
  const before=economy();
  assert.equal(sim.marketDeliveryTask().phase,'pickup');
  assert.equal(sim.civicWalkTask().point.id,'civic:lana-bank');
  visit(sim,D.pickup);
  assert.equal(sim.marketDeliveryTask().phase,'park');
  assert.match(sim.marketDeliveryTask().point.id,/^civic:market:vehicle:/);
  assert.equal(sim.execute('interact',D.handoff.id),false);
  const car=w.cars.find(c=>c.id==='car-local');
  const door=vehicleAnchors(car).doors[0],approach=carPoint(car,{...door,x:door.x-.62}),target=carPoint(car,door);
  face(sim,approach,target,-.65);
  assert.equal(sim.execute('interact',car.id),true);
  step(sim,70);
  assert.equal(sim.player.carId,car.id);
  assert.equal(sim.marketDeliveryTask().point.id,D.park.id);
  sim.setIntent({x:0,y:1,yaw:car.heading});
  step(sim,9);
  assert.ok(car.speed>.1);
  // The real map legs were checked above; a fixture places the driven car
  // at the end of the road leg rather than playing 1.2 km in a unit test.
  Object.assign(car,{x:D.park.x,z:D.park.z,heading:.66,speed:0,vx:0,vz:0});
  sim.setIntent({x:0,y:0,yaw:car.heading,brake:true});
  step(sim,1);
  assert.equal(sim.resolve().find(a=>a.id==='interact'&&a.enabled)?.targetId,car.id);
  assert.equal(sim.execute('interact',car.id),true);
  step(sim,48);
  assert.equal(sim.player.carId,null);
  assert.equal(sim.marketDeliveryTask().point.id,D.handoff.id);
  visit(sim,D.handoff);
  assert.equal(sim.marketDeliveryTask().phase,'complete');
  assert.equal(sim.marketDeliveryTask().point,undefined);
  assert.equal(economy(),before);
  assert.equal(w.marketDelivery,undefined);
});

test('preview opt-out and story-mode isolation leave Lana and First Shift intact',()=>{
  const preview=new StreetSimulation(state(),undefined,{civicWalk:false});
  assert.equal(preview.marketDeliveryTask(),undefined);
  const sim=new StreetSimulation(state());
  visit(sim,D.pickup);
  assert.equal(sim.beginMission('first-shift'),true);
  assert.equal(sim.marketDeliveryTask(),undefined);
  assert.equal(sim.civicWalkTask(),undefined);
  assert.equal(sim.beginMission(FREE_ROAM.id),true);
  assert.equal(sim.marketDeliveryTask().phase,'park');
  assert.equal(sim.civicWalkTask().point.id,'civic:lana-bank');
  assert.equal(new StreetSimulation(state()).marketDeliveryTask().phase,'pickup');
});

test('correcting a missed bay in the same car keeps the drive, with separate approach, brake and exit cues',()=>{
  const d=new MarketDelivery(),car={...D.park,id:'local',speed:0};
  d.visit(D.pickup.id);
  assert.equal(d.visit(),null,'an absent interaction cannot skip the drive');
  d.enter({...car,x:car.x-60});
  const short={...car,x:car.x-MARKET_PARK_RADIUS-.01};
  d.drive(short);
  assert.match(d.mapTask(null,short).hint,/Afrohu/);
  assert.equal(d.exit(short),null);
  assert.match(d.mapTask(short).hint,/Kthehu/);
  assert.equal(d.exit(car),null,'an exit cannot be retried on foot');
  d.enter(short);
  assert.match(d.mapTask(null,{...car,speed:-4}).hint,/Freno/);
  assert.equal(d.mapTask(null,car).readyToExit,true);
  assert.ok(d.exit(car));
  assert.equal(d.exit(car),null);
  assert.equal(d.phase,'handoff');
});

test('the trip counts bends but excludes coasting while on foot and starts over for a different car',()=>{
  const d=new MarketDelivery(),car={...D.park,id:'local',speed:0};
  d.visit(D.pickup.id);
  d.enter(car);
  assert.equal(d.exit({...car,x:car.x-5}),null);
  d.drive({...car,x:car.x-100});
  d.enter(car);
  assert.match(d.mapTask(null,car).hint,/40 m/);
  assert.equal(d.exit(car),null);
  const alt={...car,id:'alternate'};
  d.enter(alt);
  assert.match(d.mapTask(null,alt).hint,/45 m/);
  d.drive({...alt,z:alt.z-23});
  assert.ok(d.exit(alt),'a 46 m round trip counts even though origin and destination coincide');
});

test('Explore tracks the actual drive and directs the player back to a usable delivery car after a short stop',()=>{
  const sim=new StreetSimulation(state()),car=sim.state.cars.find(c=>c.id==='car-local');
  sim.marketDelivery.visit(D.pickup.id);
  sim.marketDelivery.enter(car);
  Object.assign(car,{x:D.park.x-3,z:D.park.z,heading:.66,speed:0,vx:0,vz:0,driver:sim.player.id});
  sim.player.carId=car.id;
  sim.setIntent({x:0,y:0,yaw:car.heading,brake:true});
  step(sim,1);
  assert.match(sim.marketDeliveryTask().hint,/Afrohu/);
  sim.finishExit({targetId:car.id});
  assert.equal(sim.player.carId,null);
  const other={...car,id:'other',x:car.x-8};
  sim.state.cars=[other,car];
  sim.player.x=other.x+3;
  sim.player.z=other.z;
  assert.equal(sim.marketDeliveryTask().point.id,'civic:market:vehicle:'+car.id);
  for(const blocked of [{burning:true},{destroyed:true},{speed:4},{npcDriver:true}]){
    sim.state.cars=[{...car,...blocked},other];
    assert.equal(sim.marketDeliveryTask().point.id,'civic:market:vehicle:other');
  }
});

test('a car with two blocked doors stays off the delivery route on either side of 15 m',()=>{
  const sim=new StreetSimulation(state()),w=sim.state;
  sim.marketDelivery.visit(D.pickup.id);
  const other=w.cars.find(c=>c.id==='car-local');
  const car={...other,id:'blocked',x:D.park.x,z:D.park.z,heading:0};
  w.cars=[other,car];
  w.traffic=vehicleAnchors(car).doors.map((door,i)=>({
    ...car,...carPoint(car,door),id:'obstruction-'+i
  }));
  sim.player.z=car.z;
  for(const metres of [15.1,14.9,15.1]){
    sim.player.x=car.x-metres;
    assert.equal(sim.marketDeliveryTask().point.id,'civic:market:vehicle:'+other.id);
  }
  w.traffic.pop();
  assert.equal(sim.marketDeliveryTask().point.id,'civic:market:vehicle:'+car.id,
    'one clear door makes the closer car usable again');
});

test('delivery checks the nearest doors first and bounds the work if every car is blocked',()=>{
  const w=state(),car=w.cars.find(c=>c.id==='car-local');
  let probes=0,blocked=false;
  const sim=new StreetSimulation(w,{
    surface(){probes++;return blocked?NaN:.08;},
    clearance:()=>true,clear:()=>true
  });
  sim.marketDelivery.visit(D.pickup.id);
  Object.assign(sim.player,{x:0,z:0});
  w.traffic=[];w.units=[];
  w.cars=Array.from({length:32},(_,i)=>({...car,id:'car-'+i,x:340-i*10,z:0,heading:0}));
  probes=0;
  assert.equal(sim.marketDeliveryTask().point.id,'civic:market:vehicle:car-31');
  assert.equal(probes,1);
  blocked=true;
  probes=0;
  assert.equal(sim.marketDeliveryTask().point.id,D.park.id);
  assert.equal(probes,16);
});
