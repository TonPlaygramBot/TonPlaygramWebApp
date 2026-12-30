import assert from 'node:assert/strict';
import test from 'node:test';
import {createState, FREE_ROAM} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {CITY_POPULATION} from '../webapp/src/games/tiranastreets-november/shared/cityPopulation.mjs';
import {onCarriageway, roadsNear} from '../webapp/src/games/tiranastreets-november/shared/streetLayout.mjs';
import {applyCityTraffic, eventSites, marchDistance} from '../webapp/src/games/tiranastreets-november/street-career/city/events.mjs';
import {updateTraffic, vehicleSize} from '../webapp/src/games/tiranastreets-november/shared/trafficSimulation.mjs';
import {CivilianPlateRegistry, civilianPaint} from '../webapp/src/games/tiranastreets-november/shared/civilianAppearance.mjs';
import {roadVehicleFor} from '../webapp/src/games/tiranastreets-november/shared/vehicleCollection.mjs';
import {normalizeCheckpoint, restoreCheckpoint} from '../webapp/src/games/tiranastreets-november/street-career/checkpointCore.mjs';

test('Career mixes civilian cars before checking the lane and keeps reserved vehicles',()=>{
  const state=createState([{id:'local',name:'You'}],FREE_ROAM.id,'solo',false,'normal',2026);
  const cars=state.traffic.filter(car=>!car.service && !car.forceVehicle && roadVehicleFor(car));
  const count=id=>cars.filter(car=>roadVehicleFor(car).id===id).length;
  assert.ok(cars.length>1000);
  assert.ok(count('benz')>0 && count('benz')<cars.length*.25);
  assert.ok(count('ford')>100 && count('audi')>100 && count('jaguar')>100);
  assert.equal(new Set(cars.filter(c=>c.model==='taxi').map(c=>roadVehicleFor(c).id)).size,4);
  assert.ok(count('cargo-van')>10 && count('passenger-van')>10);
  const extras=cars.filter(c=>Number(c.id.slice(8))>=CITY_POPULATION.vehicles-3);
  assert.ok(extras.length>0 && extras.length<=12);
  for(const c of extras){
    for(const other of [...state.cars,...state.traffic,...state.units])
      if(other!==c)assert.ok(Math.hypot(c.x-other.x,c.z-other.z)>=18);
  }
  const player=state.players.local;
  const nearby=extras.filter(c=>Math.hypot(c.x-player.x,c.z-player.z)<=70);
  assert.equal(nearby.length,2);
  assert.equal(nearby.filter(c=>roadVehicleFor(c).id.endsWith('-van')).length,1);
  for(const c of nearby){
    assert.ok(Math.hypot(c.x-player.x,c.z-player.z)>=20);
    assert.ok(onCarriageway(c.x,c.z,-vehicleSize(c).width/2));
    assert.ok(roadsNear(c.x,c.z).some(r=>r.name==='Rruga Myslym Shyri'&&!r.walk));
    assert.ok(eventSites.every(event=>marchDistance(event,c)>24));
  }
  const registry=new CivilianPlateRegistry();
  const tags=cars.map(c=>registry.plateFor(c.id));
  assert.equal(new Set(tags).size,cars.length);
  assert.ok(tags.every(tag=>/^A[AB] [0-9]{3} [A-Z]{2}$/.test(tag)));
  const shades=new Set();
  for(const c of cars){
    const paint=civilianPaint(roadVehicleFor(c).id,c.id);
    if(paint)shades.add(paint.color);
    const {width,length}=roadVehicleFor(c);
    assert.deepEqual(vehicleSize(c),{width,length});
  }
  assert.ok(shades.size>=25);
  assert.equal(new Set(state.cars.filter(c=>/^parked-/.test(c.id)).map(c=>roadVehicleFor(c).id)).size,4);
  assert.ok(state.cars.some(c=>c.collectionVehicle==='golf-gti'));
  for(const c of [...state.cars,...state.traffic]){
    if(c.forceVehicle||c.collectionVehicle||c.bikeType||c.service||c.model==='tirana-bus')assert.equal(c.roadVariant,undefined);
  }
  applyCityTraffic(state,eventSites.map(site=>({...site,phase:'riot'})));
  for(let i=0;i<4;i++){
    state.elapsed+=1/30;
    updateTraffic(state,1/30,()=>{});
  }
  assert.ok(nearby.every(c=>c.speed>0));
});

test('resuming a different session restores the saved vehicle body and updates the collision footprint',()=>{
  for(const [variant,id,model='taxi'] of [['city-ev','jaguar'],[undefined,'benz'],['local-player','benz'],['cargo-van','cargo-van','sedan'],['passenger-van','passenger-van','sedan']]){
    const taxi={id:'traffic-5',model,x:0,z:0,heading:0,roadVariant:'city-car'};
    const prior=vehicleSize(taxi);
    const saved=normalizeCheckpoint({
      version:2,index:0,player:{x:0,z:0,heading:0},car:{...taxi,roadVariant:variant}
    },()=>({}),1);
    const sim={
      player:{id:'local'},body:{},intent:{},mission:{id:'free-roam'},job:{},world:{clearance:()=>true},
      claimed:new Set(),loot:[],state:{cars:[],traffic:[taxi],npcs:[]}
    };
    assert.equal(restoreCheckpoint(sim,saved,()=>{}),true);
    assert.equal(sim.state.traffic.length,0);
    assert.equal(sim.state.cars[0],taxi);
    assert.equal(roadVehicleFor(taxi).id,id);
    assert.notDeepEqual(prior,vehicleSize(taxi));
    assert.deepEqual(vehicleSize(taxi),vehicleSize(saved.car));
  }
});
