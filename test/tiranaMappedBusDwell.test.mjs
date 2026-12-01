import assert from 'node:assert/strict';
import {test} from 'node:test';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {lanePoint,updateTraffic} from '../webapp/src/games/tiranastreets-november/shared/trafficSimulation.mjs';
import {findMappedBusStop,mappedBusDwell} from '../webapp/src/games/tiranastreets-november/shared/mappedBusDwell.mjs';
import {BUS_STOPS} from '../webapp/src/games/tirana-street-life/transitData.mjs';

test('only nearest correct curb ahead on the current leg wins, regardless of source order',()=>{
 const start={x:0,z:0},end={x:0,z:-100},bus={x:0,z:-20,heading:0,speed:6};
 const stop=(id,x,z,yaw=-Math.PI/2)=>({id,x,z,yaw});
 const nearer=stop('near',4,-34);
 const markers=[stop('far',4,-42),stop('behind',4,-18),stop('opposite',-4,-33,Math.PI/2),
   stop('side street',3,-30,0),stop('earlier but outside curb',12,-31),stop('next leg',4,-104),nearer];
 assert.equal(findMappedBusStop(bus,start,end,12,markers),nearer);
 assert.equal(findMappedBusStop({...bus,heading:Math.PI},start,end,12,markers),null);
 assert.equal(findMappedBusStop(bus,start,end,12,markers.slice(1,-1)),null);
});

test('abort a stale target if already turning onto another road; never open while rolling',()=>{
 const start={x:0,z:0},end={x:0,z:-100};
 const stop={id:'frontal',x:4,z:-40,yaw:-Math.PI/2};
 const rolling={x:0,z:-32,heading:0,speed:.25,stopTarget:stop};
 assert.equal(mappedBusDwell(rolling,start,end,12,[stop],4),0);
 assert.equal(rolling.doorsUntil,0);
 rolling.speed=0;
 assert.equal(mappedBusDwell(rolling,start,end,12,[stop],4.25),0);
 assert.equal(rolling.doorsUntil,9.25);
 assert.equal(mappedBusDwell(rolling,start,end,12,[stop],9.24),0);
 assert.equal(mappedBusDwell(rolling,start,end,12,[stop],9.25),Infinity);
 const stale={x:0,z:0,heading:0,speed:0,stopTarget:stop};
 assert.equal(mappedBusDwell(stale,start,{x:40,z:0},12,[stop],1),Infinity);
 assert.equal(stale.stopTarget,null);
});

for(const {stopId,from,to,startT} of [
 {stopId:'node/5291859724',from:516,to:517,startT:.25},
 {stopId:'node/5295459711',from:679,to:680,startT:.7},
])test(`real mapped stop ${stopId} opens doors for five seconds then continues its authored lane`,()=>{
 const a=WORLD.graph.nodes[from],b=WORLD.graph.nodes[to],edge={from,to,len:Math.hypot(b[0]-a[0],b[1]-a[1]),lane:1.65};
 const start=lanePoint(edge,0),end=lanePoint(edge),heading=Math.atan2(start.x-end.x,start.z-end.z);
 const origin=lanePoint(edge,startT);
 const bus={...origin,heading,node:from,next:to,model:'tirana-bus',id:'bus',speed:6,busStopAt:1,cruise:7,npcDriver:true};
 assert.equal(findMappedBusStop(bus,start,end,12.4,BUS_STOPS)?.id,stopId);
 const state={elapsed:1,cars:[],traffic:[bus],units:[],npcs:[],players:{}};
 let first,held=0,resumed=false;
 for(let i=0;i<440;i++){
   state.elapsed+=.05;updateTraffic(state,.05,()=>{});
   if(bus.doorsUntil){
     first??={x:bus.x,z:bus.z};
     held++;
     assert.equal(bus.speed,0);
     assert.equal(bus.node,from);assert.equal(bus.next,to);
     assert.deepEqual([bus.x,bus.z],[first.x,first.z]);
   }else if(first&&bus.speed>.5){resumed=true;break;}
 }
 assert.equal(held,100);assert.equal(resumed,true);
});
