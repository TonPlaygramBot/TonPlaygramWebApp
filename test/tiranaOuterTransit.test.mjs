import test from 'node:test';
import assert from 'node:assert/strict';
import { BUS_STOPS } from '../webapp/src/games/tirana-street-life/transitData.mjs';
import { TRANSIT_SITES } from '../webapp/src/games/tirana-street-life/transitRows.mjs';
import { createState } from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import { CITY_POPULATION } from '../webapp/src/games/tiranastreets-november/shared/cityPopulation.mjs';
import { WORLD } from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import { busPlatformsNear, lanePoint, TrafficGrid, updateTraffic } from '../webapp/src/games/tiranastreets-november/shared/trafficSimulation.mjs';
import { busVisit } from '../webapp/src/games/tiranastreets-november/shared/streetTransit.mjs';

const outer = TRANSIT_SITES.filter(row => row[4] !== 'rack')
  .map(([node,x,z,yaw,,name]) => ({id:'node/'+node,x,z,yaw,name}));

test('every bus sign uses its pavement coordinates and correct curb, excluding bicycle racks', () => {
  const expected = [...BUS_STOPS,...outer];
  for (const [id,x,z] of [...TRANSIT_SITES,...BUS_STOPS.map(p=>[p.id,p.x,p.z])]) {
    const nearby = busPlatformsNear(x,z);
    const ids = expected.filter(p=>Math.hypot(p.x-x,p.z-z)<=40).map(p=>p.id).sort();
    assert.deepEqual(nearby.map(p=>p.id).sort(),ids,'unexpected platforms by '+id);
    for (const {id,x,z,yaw,name} of nearby) {
      const site = expected.find(p=>p.id===id);
      assert.deepEqual([x,z,yaw,name],[site.x,site.z,site.yaw,site.name]);
    }
  }
});

test('40 m radius is inclusive and filters cached grid cells on each query', () => {
  const p = outer.find(p=>p.id==='node/11195076810');
  const includes = (dx,dz) => busPlatformsNear(p.x+dx,p.z+dz).some(stop=>stop.id===p.id);
  assert.ok(includes(40,0));
  assert.ok(!includes(40.001,0));
  assert.ok(includes(39.999,0));
  assert.ok(includes(-24,32));
  assert.ok(!includes(-24,32.001));
  assert.ok(!includes(30,30));
});

test('invalid coordinates are rejected before iterating grid cells', t => {
  // A regression must fail here without ever trying to increment Infinity.
  t.mock.method(TrafficGrid.prototype,'near',()=>assert.fail('invalid grid query'));
  for (const invalid of [NaN,Infinity,-Infinity,Number.MAX_VALUE]) {
    assert.deepEqual(busPlatformsNear(invalid,0),[]);
    assert.deepEqual(busPlatformsNear(0,invalid),[]);
  }
});

test('a bus continues down Jordan Misja instead of entering the equally wide residential street', () => {
  // Graph junction with two 6.2 m exits: Rruga Hydajet Lezha is residential,
  // while Rruga Jordan Misja is a through road. Ordinary cars may use either.
  const from=53858,to=4042, a=WORLD.graph.nodes[from], b=WORLD.graph.nodes[to];
  const edge={from,to,len:Math.hypot(a[0]-b[0],a[1]-b[1]),lane:6.2*.24};
  function routes(model) {
    const exits=new Set();
    for(let seed=1;seed<=8;seed++){
      const car={...lanePoint(edge),model,node:from,next:to,id:'vehicle',seed,speed:1,npcDriver:true};
      updateTraffic({elapsed:.05,cars:[],units:[],players:{},npcs:[],traffic:[car]},.05,()=>{});
      assert.equal(car.node,to);
      exits.add(car.next);
    }
    return exits;
  }
  assert.deepEqual(routes('sedan'),new Set([4041,53524]));
  assert.deepEqual(routes('tirana-bus'),new Set([53524]));
});

test('live Career acquires four regional berths, holds all six buses for five seconds and drives on', () => {
  const state=createState([{id:'local',name:'You'}],'free-roam');
  const fleet=state.traffic.filter(c=>c.model==='tirana-bus');
  assert.equal(fleet.length,CITY_POPULATION.buses);
  const buses=fleet.filter(c=>c.busStopAt===0);
  assert.equal(buses.length,6);
  assert.deepEqual(buses.filter(c=>c.stopTarget).map(c=>c.stopTarget.name).sort(),['9 Katëshet','Pazari i Ri']);
  assert.equal(buses.filter(c=>!c.stopTarget&&c.edgeWidth===6.2).length,4);

  // Retain the actual approach traffic, pedestrians, signal and lane graph.
  // Only actors too far away to affect these visits are omitted.
  const local=n=>buses.some(b=>Math.hypot(n.x-b.x,n.z-b.z)<75);
  state.traffic=state.traffic.filter(local);
  state.npcs=state.npcs.filter(local);
  const visits=buses.map(bus=>({bus,node:bus.node,next:bus.next,held:0,phases:new Set()}));
  for(let i=0;i<390;i++){
    state.elapsed+=.05;
    updateTraffic(state,.05,()=>{});
    for(const visit of visits){
      const {bus}=visit;
      if(bus.stopTarget)visit.stop ??= bus.stopTarget;
      if(bus.berthedAt){
        assert.ok(visit.stop);
        assert.equal(bus.berthedAt,visit.stop.name);
        assert.equal(bus.speed,0);
        assert.ok(!bus.stopTarget);
        visit.parked ??= [bus.x,bus.z];
        assert.deepEqual([bus.x,bus.z],visit.parked);
        assert.deepEqual([bus.node,bus.next],[visit.node,visit.next]);
        visit.held++;
        visit.phases.add(busVisit(bus,state.elapsed));
      }else if(visit.held && bus.speed>.1){
        assert.equal(bus.doorsUntil,0);
        assert.ok(bus.busStopAt>state.elapsed);
        visit.departed=true;
        if(bus.node===visit.next)visit.exit ??= bus.next;
      }
    }
  }
  const stops=new Map();
  for(const visit of visits){
    assert.equal(visit.held,100,visit.bus.id);
    assert.deepEqual(visit.phases,new Set(['opening','open','closing']));
    assert.ok(visit.departed);
    assert.ok(visit.exit!=null && visit.exit!==visit.node,'must continue rather than turn back');
    stops.set(visit.stop.id,visit.stop.name);
  }
  assert.deepEqual(stops,new Map([
    ['node/5295459711','9 Katëshet'],['node/5291859724','Pazari i Ri'],
    ['node/11195076810','Rruga Vjosa'],['node/5346936323','Isuf Uka'],
    ['node/12068863178','Komisariati 6'],['node/5333386816','At Ze Pëllumbi']
  ]));
});
