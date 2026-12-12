// The city backdrop follows the Free Protest clock. Keep a small number of
// actors on their actual mapped routes, with the same obstacle and signal
// decisions, vehicle sizes, steering and stop logic as Career.
import { trafficDecision } from '../shared/trafficSimulation.mjs';
import { updateTrafficPose } from '../shared/trafficPose.mjs';
import { mappedBusDwell } from '../shared/mappedBusDwell.mjs';
import { BUS_STOPS } from '../../tirana-street-life/transitData.mjs';
import { ambientRoutes, streetPosition } from './ambientRoutes.mjs';
import { districts, toWorld } from './cityWalk.mjs';

const distance2=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
const headingDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const FRAME=.05;
export const limits=Object.freeze({cars:3,walkers:8,range:108,busRange:130,walkingRange:71});

function vehicle(route,index,bus,at) {
  const p=streetPosition(route,at);
  const cruise=bus?6.1:6.5+index%4*.65;
  return {
    id:'ambient-'+index,model:bus?'tirana-bus':'city-car',
    collectionVehicle:bus?undefined:index%2?'fiat':'ford',npcDriver:true,driver:null,
    passengers:bus?Array.from({length:6},(_,seat)=>({seat,face:seat%7,shirt:(index+seat)%6})):[],
    livery:index%3,busStopAt:0,doorsUntil:0,stopTarget:null,steering:0,
    x:p.x,y:p.y,z:p.z,heading:p.heading,trailerHeading:p.heading,
    vx:0,vz:0,speed:0,cruise,braking:false,route,at,bus,
    wait:0,visible:true
  };
}

function pedestrian(path,i,seed) {
  return {
    path,i,x:path.x,z:path.z,y:path.y,heading:0,speed:0,
    pace:1.15+(i%7)*.064,phase:(i*11+(seed>>>0))%137/137,
  };
}

export function createAmbientLife(seed) {
  const {lanes,walks}=ambientRoutes();
  const cars=[],buses=[];
  for (let i=0;i<lanes.length;i++) {
    const route=lanes[i], count=Math.max(1,Math.round(route.length/69));
    const bias=.24+((i*17+(seed>>>0))%37)/81;
    for(let j=0;j<count;j++) {
      const bus=route.bus&&j===Math.floor(count/2);
      const at=(j+bias)*route.length/count;
      (bus?buses:cars).push(vehicle(route,cars.length+buses.length,bus,at));
    }
  }
  const walkers=walks.map((path,i)=>pedestrian(path,i,seed));
  return {
    cars,buses,vehicles:[...cars,...buses],walkers,
    nearCars:[],nearPeople:[],nearWalks:[],visibleWalkers:/** @type {ReturnType<typeof pedestrian>[]} */ ([]),
    bus:/** @type {ReturnType<typeof vehicle> | null} */ (null),clock:0,remainder:0,refresh:-1,
    viewer:{x:Infinity,z:Infinity}
  };
}

function walkerPose(w,seconds) {
  // A short stop at each end turns the walker around on their own pavement.
  const p=w.path, length=p.length/w.pace, trip=length+1.1;
  const t=(seconds+2*trip*w.phase)%(2*trip);
  const back=t>=trip, local=back?t-trip:t;
  const along=Math.min(local,length)*w.pace;
  const at=back?p.length-along:along;
  w.x=p.x+p.dx*at;
  w.z=p.z+p.dz*at;
  w.speed=local<length?w.pace:0;
  w.heading=Math.atan2(-p.dx,-p.dz)+(back?Math.PI:0)+Math.PI*Math.min(1,Math.max(0,local-length)/1.1);
}

function pedestrians(life,viewer) {
  const now=life.clock+life.remainder;
  if (now>=life.refresh || distance2(viewer,life.viewer)>100) {
    life.refresh=now+.25;
    life.viewer.x=viewer.x;
    life.viewer.z=viewer.z;
    life.nearWalks.length=0;
    for (const w of life.walkers) {
      walkerPose(w,now);
      if (distance2(w,viewer)<(limits.walkingRange+12)**2) life.nearWalks.push(w);
    }
    life.nearWalks.sort((a,b)=>distance2(a,viewer)-distance2(b,viewer));
  }
  const active=life.visibleWalkers;
  active.length=0;
  for (const w of life.nearWalks) {
    walkerPose(w,now);
    const d=distance2(w,viewer);
    if (d<.82**2 || d>limits.walkingRange**2 || active.some(o=>distance2(o,w)<1)) continue;
    active.push(w);
    if (active.length===limits.walkers) break;
  }
}

// A street encounter occupies its own lane in the tour's local frame. Give
// the civilian drivers the actual world-space position and forward velocity.
function passingCar(tour) {
  const v=tour.walking && tour.traffic.car;
  if (!v) return null;
  const p=toWorld(tour.district,v);
  return {id:'encounter',...p,heading:v.yaw+districts[tour.district].yaw,
    speed:v.speed||0, w:2.1,d:v.length};
}

function move(life,car,viewer,now) {
  // A new pass waits for an unoccupied entry. Never jump from one end of a
  // street to the other through the player, even when the route is short.
  if (!car.visible) {
    car.wait-=FRAME;
    if (car.wait>0) return;
    const first=car.route.legs[0];
    if (distance2(viewer,first.a)<(car.bus?27:14)**2 ||
        life.vehicles.some(v=>v!==car&&v.visible&&distance2(v,first.a)<(car.bus||v.bus?23:11)**2)) return;
    car.visible=true;
    car.at=0;
    car.speed=car.vx=car.vz=0;
    car.heading=car.trailerHeading=first.heading;
    car.x=first.a.x;
    car.z=first.a.z;
    car.stopTarget=null;
    car.doorsUntil=0;
  }

  const near=distance2(viewer,car)<(limits.busRange+50)**2;
  let target=car.cruise, gap=Infinity;
  if (near) {
    const decision=trafficDecision(car,life.nearCars,life.nearPeople,now,true);
    gap=decision.gap;
    target=decision.target;
    if (car.bus) {
      // Adjacent OSM segments can split a berth in two. Give the same
      // Career stop finder enough continuous curb to see the whole vehicle.
      const start=streetPosition(car.route,Math.max(0,car.at-12));
      const end=streetPosition(car.route,Math.min(car.route.length,car.at+36));
      target=Math.min(target,mappedBusDwell(car,start,end,start.leg.width,BUS_STOPS,now));
    }
  }
  // Let a nearby viewer see the end of the queue rather than have a car
  // vanish a few metres away when the route runs out of drivable pavement.
  const remaining=car.route.length-car.at;
  if (remaining<30 && distance2(viewer,car.route.legs.at(-1).b)<(car.bus?48:32)**2) {
    gap=Math.min(gap,Math.max(0,remaining-(car.bus?9:2.5)));
    target=Math.min(target,Math.sqrt(Math.max(0,gap)*5));
  }
  const delta=target-car.speed;
  car.braking=delta<-.35||target<.01;
  car.speed+=Math.max(-6*FRAME,Math.min(car.bus ? .11 : .16,delta));
  const travel=Math.min(car.speed*FRAME,Math.max(0,gap));
  if (travel<car.speed*FRAME) car.speed=travel/FRAME;
  car.at+=travel;
  if (car.at>=car.route.length) {
    car.wait=car.bus?5:1.6;
    car.visible=false;
    return;
  }
  const p=streetPosition(car.route,car.at);
  updateTrafficPose(car,p.heading,travel,FRAME);
  car.vx=(p.x-car.x)/FRAME;
  car.vz=(p.z-car.z)/FRAME;
  car.x=p.x;car.z=p.z;car.y=p.y;
  if (car.bus) car.trailerHeading+=headingDelta(car.heading,car.trailerHeading)*travel*.19;
}

export function updateLife(life,tour,viewer,dt,seconds) {
  life.remainder+=Math.min(.2,Math.max(0,dt));
  const encounter=passingCar(tour);
  let count=0;
  while (life.remainder+1e-8>=FRAME && count++<4) {
    life.clock+=FRAME;
    life.remainder-=FRAME;
    life.nearCars.length=0;
    if (encounter) life.nearCars.push(encounter);
    for (const car of life.vehicles) {
      if (car.visible && distance2(car,viewer)<(limits.busRange+80)**2) life.nearCars.push(car);
    }
    life.nearPeople.length=0;
    life.nearPeople.push(viewer);
    for (const car of life.vehicles) move(life,car,viewer,seconds-life.remainder);
  }
  pedestrians(life,viewer);
  const range=limits.busRange**2;
  // Prefer the current articulated bus in close ties to avoid repeated
  // cloning of a driver, passengers and wheels at intersecting routes.
  let next=null,best=Infinity;
  for (const bus of life.buses) {
    const d=distance2(bus,viewer),score=bus===life.bus?d*.72:d;
    if (!bus.visible || d>range || score>=best) continue;
    next=bus;
    best=score;
  }
  life.bus=next;
}
