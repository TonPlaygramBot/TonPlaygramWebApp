import {cellKey, queryKey} from './spatialKeys.mjs';
import {byRoadStart} from './roadOrder.mjs';
import {cityFleet} from '../../tirana-city-source/trafficFleet.mjs';
import {trafficDiversions,openExits,diversionDistance} from './trafficDiversions.mjs';
import {clearStreetPoint} from './streetSafety.mjs';
import {roundaboutGap} from './junctionControl.mjs';
import {scheduledActorStep} from './actorSchedule.mjs';
import {transitStarts,noticeBusArrival} from './streetTransit.mjs';
import {mappedBusDwell} from './mappedBusDwell.mjs';
import {TRANSIT_SITES} from '../../tirana-street-life/transitRows.mjs';
import {BUS_STOPS} from '../../tirana-street-life/transitData.mjs';
import {bikeFor,BIKE_TYPES} from './bikeCatalog.mjs';
import {cornerSpeed} from './drivingScale.mjs';
import {updateTrafficPose} from './trafficPose.mjs';
import { WORLD } from './world.mjs';
import { assignCareerRoadBody, VEHICLE_COLLECTION, roadVehicleFor } from './vehicleCollection.mjs';
import { FORCE_VEHICLE_BOUNDS } from './albanianForces.mjs';
import { CITY_POPULATION } from './cityPopulation.mjs';
import { signalsNear, signalPhase, amberSecondsRemaining, onCarriageway, roadsNear } from './streetLayout.mjs';
import {actorVelocity, civilianDriver, crossingConflict, crossingPadding, DRIVER_SIDE_MARGIN, followingSpeed} from './trafficAwareness.mjs';
const turn=a=>Math.atan2(Math.sin(a),Math.cos(a));
const key=(x,z)=>cellKey(Math.floor(x/32),Math.floor(z/32));
export class TrafficGrid {
  cells=new Map();
  queries=new Map();
  cellPool=[];
  queryPool=[];
  constructor(actors=[],padding=0){this.padding=padding;this.reset(actors);}
  reset(...groups){
    for(const cell of this.cells.values())cell.length=0;
    for(const query of this.queries.values()){query.length=0;this.queryPool.push(query);}
    this.queries.clear();
    for(const actors of groups)for(const a of actors){
      if(!Number.isFinite(a.x)||!Number.isFinite(a.z))continue;
      const k=key(a.x,a.z);let cell=this.cells.get(k);
      if(!cell)this.cells.set(k,cell=this.cellPool.pop()||[]);
      cell.push(a);
    }
    for(const [k,cell] of this.cells)if(!cell.length){this.cells.delete(k);this.cellPool.push(cell);}
    // Bound idle capacity after a crowded district is left.
    this.cellPool.length=Math.min(this.cellPool.length,512);
    this.queryPool.length=Math.min(this.queryPool.length,512);
    return this;
  }
  add(actor){
    const k=key(actor.x,actor.z);
    let cell=this.cells.get(k);
    if(!cell)this.cells.set(k,cell=this.cellPool.pop()||[]);
    cell.push(actor);
    this.queries.clear();
  }
  near(x,z,r=48){
    r+=this.padding;
    const minX=Math.floor((x-r)/32),maxX=Math.floor((x+r)/32),minZ=Math.floor((z-r)/32),maxZ=Math.floor((z+r)/32);
    const query=queryKey(minX,maxX,minZ,maxZ);
    const cached=this.queries.get(query);if(cached)return cached;
    const result=this.queryPool.pop()||[];for(let ix=minX;ix<=maxX;ix++)for(let iz=minZ;iz<=maxZ;iz++){const c=this.cells.get(cellKey(ix,iz));if(c)for(const a of c)result.push(a);}
    this.queries.set(query,result);return result;
  }
}
// Keep initial calls at the two original central berths. On subsequent
// visits consider all mapped bus fixtures, using the sign's pavement offset.
// The 23 m acquisition window plus the 7.5 m door offset fits a 40 m query.
const outerStops=TRANSIT_SITES.filter(row=>row[4]!=='rack').map(([node,x,z,yaw,,name])=>
  ({id:'node/'+node,x,z,yaw,name}));
let platforms;
export function busPlatformsNear(x,z){
  if(!Number.isSafeInteger(Math.floor(x))||!Number.isSafeInteger(Math.floor(z)))return [];
  if(!platforms){
    platforms=new TrafficGrid([...BUS_STOPS,...outerStops]);
  }
  if(platforms.queries.size>256)platforms.queries.clear();
  return platforms.near(x,z,40).filter(p=>(p.x-x)**2+(p.z-z)**2<=40*40);
}
const trafficGrids=new WeakMap();
/** Broad phase is refreshed at 20 Hz. Three metres of extra cell coverage
 * covers 60 m/s between rebuilds; narrow-phase tests always use live poses.
 * Population-count changes, actor-array replacements and time rewinds
 * invalidate immediately. In-place replacements refresh on the next tick. */
const respondingTrucks=new WeakMap();
export function setFireTruck(state,truck){
  if(truck)respondingTrucks.set(state,truck);
  else respondingTrucks.delete(state);
  const grids=trafficGrids.get(state);
  if(grids)grids.time=-Infinity;
}
export function citySpatialGrids(state){
  let grids=trafficGrids.get(state);
  if(!grids){grids={vehicles:new TrafficGrid([],3),people:new TrafficGrid([],3),time:-Infinity,count:0};trafficGrids.set(state,grids);}
  const count=state.cars.length+state.traffic.length+state.units.length+state.npcs.length+Object.keys(state.players).length;
  if(state.elapsed-grids.time>=.05-1e-8||state.elapsed<grids.time||count!==grids.count||grids.cars!==state.cars||grids.traffic!==state.traffic||grids.npcs!==state.npcs||grids.units!==state.units){
    grids.vehicles.reset(state.cars,state.traffic,state.units);
    const truck=respondingTrucks.get(state);
    if(truck)grids.vehicles.add(truck);
    grids.people.reset(state.npcs,Object.values(state.players));
    grids.time=state.elapsed;grids.count=count;grids.cars=state.cars;grids.traffic=state.traffic;grids.npcs=state.npcs;grids.units=state.units;
  }
  return grids;
}
const sizeCache=new WeakMap();
// A checkpoint can restore a different body onto an already placed vehicle.
export function invalidateVehicleSize(car){sizeCache.delete(car);}
export function vehicleSize(car){
  let size=sizeCache.get(car);if(size)return size;size=measureVehicle(car);sizeCache.set(car,size);return size;
}
function measureVehicle(car){
  const bike=bikeFor(car);if(bike)return {length:bike.length,width:bike.width};
  if(car.w>0&&car.d>0)return {length:car.d,width:car.w};
  if(car.model==='tirana-bus')return {length:18,width:2.55};
  const collection=roadVehicleFor(car),force=FORCE_VEHICLE_BOUNDS.find(v=>v.id===car.forceVehicle);
  if(collection)return {length:collection.length,width:collection.width};
  if(force)return {length:force.d,width:force.w};
  return /bike/.test(car.model)?{length:2.25,width:.85}:{length:4.5,width:1.9};
}
/** Minimum separation for oriented vehicle bodies, including the bus's full length. */
export function vehicleSeparation(a,b){
 const sa=vehicleSize(a),sb=vehicleSize(b),dx=a.x-b.x,dz=a.z-b.z;
 if(Math.hypot(dx,dz)>Math.hypot(sa.length,sa.width)/2+Math.hypot(sb.length,sb.width)/2)return null;
 const axes=c=>[{x:Math.cos(c.heading),z:-Math.sin(c.heading)},{x:Math.sin(c.heading),z:Math.cos(c.heading)}],aa=axes(a),bb=axes(b);
 let depth=Infinity,normal;
 for(const n of [...aa,...bb]){
  const dot=(u,v)=>u.x*v.x+u.z*v.z,extent=(s,ax)=>(Math.abs(dot(n,ax[0]))*s.width+Math.abs(dot(n,ax[1]))*s.length)/2;
  const projection=dx*n.x+dz*n.z,overlap=extent(sa,aa)+extent(sb,bb)-Math.abs(projection);
  if(overlap<=0)return null;if(overlap<depth){depth=overlap;normal={x:n.x*(projection<0?-1:1),z:n.z*(projection<0?-1:1)};}
 }
 return {x:normal.x*(depth+.01),z:normal.z*(depth+.01)};
}
let graph;
function roadGraph(){
  if(graph)return graph;
  const nodes=WORLD.graph.nodes,at=new Map(nodes.map((p,i)=>[`${p[0].toFixed(2)},${p[1].toFixed(2)}`,i]));
  const widths=new Map(),corridors=new Set();
  for(const r of WORLD.roads){if(r.walk)continue;const a=at.get(`${r.a[0].toFixed(2)},${r.a[1].toFixed(2)}`),b=at.get(`${r.b[0].toFixed(2)},${r.b[1].toFixed(2)}`);if(a!=null&&b!=null){
    const key=a<b?`${a}:${b}`:`${b}:${a}`;
    widths.set(key,r.w);
    if(r.w>=6.2&&r.w<6.5&&!r.bridge&&!r.tunnel&&/^(primary|secondary|tertiary)$/.test(r.highway))corridors.add(key);
  }}
  const links=nodes.map(()=>[]),edges=[],degree=new Uint8Array(nodes.length);
  WORLD.graph.edges.forEach(([a,b],i)=>{
    const w=widths.get(a<b?`${a}:${b}`:`${b}:${a}`)||5.5,len=Math.hypot(nodes[b][0]-nodes[a][0],nodes[b][1]-nodes[a][1]),direction=WORLD.graph.directions?.[i]||0;
    if(len<.01)return;
    // Include incoming one-way streets, which do not appear in the exits.
    degree[a]++;degree[b]++;
    const add=(from,to)=>{const busLane=w>=6.5||(w>=6.2&&corridors.has(a<b?`${a}:${b}`:`${b}:${a}`));
      const e={from,to,w,len,busLane,lane:direction?0:Math.min(1.65,Math.max(.5,w*.24))};links[from].push(e);if(len>18&&w>=5.5)edges.push(e);};
    if(direction!==-1)add(a,b);if(direction!==1)add(b,a);
  });
  return graph={nodes,links,edges,at,degree};
}
export function lanePoint(e,t=1){const {nodes}=roadGraph(),a=nodes[e.from],b=nodes[e.to],dx=(b[0]-a[0])/e.len,dz=(b[1]-a[1])/e.len;return {x:a[0]+(b[0]-a[0])*t-dz*e.lane,z:a[1]+(b[1]-a[1])*t+dx*e.lane};}
/** Emergency routes use the same right-hand lanes and one-way rules as traffic. */
export function trafficLaneRoute(ids){
 const g=roadGraph(),edges=ids.slice(1).map((to,i)=>g.links[ids[i]]?.find(e=>e.to===to));
 return ids.map((id,i)=>{const a=edges[i-1]&&lanePoint(edges[i-1]),b=edges[i]&&lanePoint(edges[i],0);
  return a&&b?{x:(a.x+b.x)/2,z:(a.z+b.z)/2}:a||b||{x:g.nodes[id][0],z:g.nodes[id][1]};});
}
export function trafficLanePoints(points){
 const g=roadGraph();
 const ids=points.map(p=>g.at.get(`${p.x.toFixed(2)},${p.z.toFixed(2)}`));
 return ids.every(id=>id!==undefined)?trafficLaneRoute(ids):[];
}
const nextRandom=c=>c.seed=(Math.imul(c.seed,1664525)+1013904223)>>>0;
/** Estimate only the entrance of a legal outgoing lane. Moving traffic is
 * cheaper than a stationary queue; wrecks discourage repeatedly taking a
 * blocked street. No global pathfinding or full-city scan is required. */
export function trafficRouteCost(car,start,end,vehicles){
  const dx=end.x-start.x,dz=end.z-start.z,length=Math.hypot(dx,dz);
  if(length<.01)return Infinity;
  const ux=dx/length,uz=dz/length;
  let cost=0;
  for(const other of vehicles){
    if(other===car||other.id===car.id)continue;
    const x=other.x-start.x,z=other.z-start.z,forward=x*ux+z*uz;
    const size=vehicleSize(other);
    if(forward<-.5||forward>Math.min(28,length)||Math.abs(x*uz-z*ux)>size.width*.5+1.1)continue;
    cost+=(other.destroyed||other.burning?12:Math.abs(other.speed||0)<1?2.5:1)*(1-forward/40)*(size.length>10?2:1);
  }
  return cost;
}
function lanePose(edge,p) {
  const {nodes}=roadGraph(),a=nodes[edge.from],b=nodes[edge.to];
  return {...p,heading:Math.atan2(a[0]-b[0],a[1]-b[1]),node:edge.from,next:edge.to,lane:edge.lane,edgeWidth:edge.w};
}

// Different emergency depots can snap to the same junction. Use a legal
// outgoing lane near each requested position and reserve the full body.
export function serviceLane(car,x,z,occupied,vehicleClear){
  const graph=roadGraph();
  let best,range=Infinity;
  for(const edge of graph.edges){
    const [ax,az]=graph.nodes[edge.from];
    if(Math.abs(ax-x)>range+edge.len||Math.abs(az-z)>range+edge.len)continue;
    const p=lanePoint(edge,.35),d=Math.hypot(p.x-x,p.z-z);
    if(d>=range)continue;
    if(occupied.near(p.x,p.z,18).some(c=>Math.hypot(c.x-p.x,c.z-p.z)<(vehicleSize(c).length+vehicleSize(car).length)/2+2))continue;
    const pose=lanePose(edge,p);
    if(vehicleClear&&!vehicleClear({...car,...pose}))continue;
    best=pose;
    range=d;
  }
  return best;
}

// The solo GTI starts on the verge of Myslym Shyri, not at the shared
// mission origin. Use its mapped through lane west of the boulevard.
// Never fall back to a straight-line offset across the park or the plazas.
function starterApproach(state,g){
  const player=state.players?.local;
  if(!player||state.missionId!=='free-roam')return;
  const key=([x,z])=>g.at.get(`${x.toFixed(2)},${z.toFixed(2)}`);
  for(const road of roadsNear(player.x,player.z)){
    if(road.name!=='Rruga Myslym Shyri'||road.walk||road.bridge||road.tunnel||road.w<7)continue;
    const [west,east]=road.a[0]<road.b[0]?[road.a,road.b]:[road.b,road.a];
    const from=key(west),to=key(east);
    const approach=g.links[from]?.find(e=>e.to===to&&e.len>90&&e.w>=7);
    if(approach)return approach;
  }
}

export function populateTraffic(state,spawn,vehicleClear){
  const fleet=cityFleet(CITY_POPULATION.vehicles-3,BIKE_TYPES);
  const g=roadGraph(),existing=[...state.cars,...state.traffic,...(state.units||[])],occupied=new TrafficGrid(existing);
  const local=byRoadStart(g.edges,spawn,e=>g.nodes[e.from]);
  const ids=new Set(existing.map(c=>c.id));
  const busRoads=local.filter(e=>e.w>=7&&e.len>=28);
  const free=(p,heading)=>!occupied.near(p.x,p.z,25).some(c=>Math.hypot(c.x-p.x,c.z-p.z)<vehicleSize(c).length*.5+11)
    &&(!vehicleClear||vehicleClear({...p,heading,model:'tirana-bus'}));
  const calls=transitStarts(busRoads,lanePoint,BUS_STOPS,free);
  // The extension records main roads at 6.2 m. Keep the original central
  // departures, then spread up to four fleet slots across through roads.
  // Start them in normal traffic so an occupied or missed berth can be skipped.
  const outerRoads=local.filter(e=>e.busLane&&e.w<6.5&&e.len>=28&&
    g.links[e.to].some(exit=>exit.to!==e.from&&exit.busLane));
  const space=(p,heading)=>free(p,heading)&&calls.every(c=>Math.hypot(c.origin.x-p.x,c.origin.z-p.z)>38);
  const regional=transitStarts(outerRoads,lanePoint,outerStops,space,4);
  const reserved=[...calls,...regional];
  const career=state.mode==='solo'&&Number.isInteger(state.trafficSeed)&&!!vehicleClear;
  const approach=career && starterApproach(state,g);
  let nearbyVan=false,nearbyCar=false;
  const make=(i,bus,extra=false)=>{
    const id=bus?`tirana-bus-${i}`:`traffic-${i}`;
    if(ids.has(id))return;
    // Optional traffic only occupies already checked wide through streets.
    const pool=bus||extra?busRoads:local;
    if(extra&&!pool.length)return;
    if(!pool.length)throw Error(`No eligible traffic roads for ${id}`);
    const {model,bike}=bus?{model:'tirana-bus'}:extra?{model:'sedan'}:fleet[i];
    const c={id,model,speed:0,vx:0,vz:0,steering:0,driver:null,npcDriver:true,seed:11+i*29,cruise:bus?7:5+(i%6)};
    if(bike){c.bikeType=bike.id;c.cruise=bike.speed;c.w=bike.width;c.d=bike.length;}
    if(!extra&&['sedan','sedan-sports','taxi'].includes(model)&&i%10===1)c.collectionVehicle=VEHICLE_COLLECTION[Math.floor(i/10)%VEHICLE_COLLECTION.length].id;
    if(model==='police'){c.forceVehicle=i%2?'traffic_bike':'patrol_sedan';c.forceCharacter=i%2?'traffic_officer':'patrol_officer';}
    assignCareerRoadBody(c,state.trafficSeed);
    const van=c.roadVariant==='cargo-van'||c.roadVariant==='passenger-van';
    if(van)c.cruise=Math.min(8,c.cruise);
    const preferApproach=extra && approach && (van ? !nearbyVan : !nearbyCar);
    const start=bus&&reserved[i];
    let pose=start&&lanePose(start.edge,start.origin);
    const length=Math.max(bus?18:4.5,vehicleSize(c).length);
    const attempts=extra?32:Math.max(600,bus?pool.length*3:0);
    for(let attempt=0;!pose&&attempt<attempts;attempt++){
      const n=extra?(i*23+attempt*17)%Math.min(pool.length,192):i<96&&!bus?(i*9+attempt*17)%Math.min(pool.length,500):bus?(i*37+attempt)%pool.length:(i*7919+attempt*193)%pool.length;
      // One existing van draw and one car may pass the start. Other draws
      // still disperse across wide streets. Reject unsafe candidates as usual.
      const preferred=preferApproach&&attempt===0;
      const edge=preferred?approach:pool[n];
      const p=lanePoint(edge,preferred ? (van ? .51 : .28) : .2+((i*37+attempt*13)%60)/100);
      if(preferred){
        const player=state.players.local,d=Math.hypot(p.x-player.x,p.z-player.z);
        if(d<20||d>70||!onCarriageway(p.x,p.z,-vehicleSize(c).width/2))continue;
        if(signalsNear(p.x,p.z).some(s=>Math.hypot(p.x-s.x,p.z-s.z)<s.width/2+6))continue;
      }
      if(extra && (!g.links[edge.to].some(e=>e.to!==edge.from) || occupied.near(p.x,p.z,28).some(o=>Math.hypot(o.x-p.x,o.z-p.z)<18)))continue;
      if(reserved.some(s=>Math.hypot(s.berth.x-p.x,s.berth.z-p.z)<(bus?20:13.25)))continue;
      if(occupied.near(p.x,p.z,22).some(other=>Math.hypot(other.x-p.x,other.z-p.z)<(vehicleSize(other).length+length)*.5+2))continue;
      const candidate=lanePose(edge,p);
      if(vehicleClear&&!vehicleClear({...c,...candidate}))continue;
      if(preferred){if(van)nearbyVan=true;else nearbyCar=true;}
      pose=candidate;
    }
    if(extra&&!pose)return;
    if(!pose)throw Error(`No safe traffic spawn for ${id}`);
    Object.assign(c,pose);
    if(bus){c.passengers=Array.from({length:12+i%9},(_,seat)=>({seat,face:(i+seat*3)%8,shirt:(i+seat)%6}));c.routeName=['UNAZA','KOMBINAT – KINOSTUDIO','TIRANË – KAMËZ'][i%3];c.livery=i%3;c.busStopAt=20+i*3;c.trailerHeading=c.heading;}
    if(start){c.busStopAt=0;if(calls[i])c.stopTarget=start.stop;}
    state.traffic.push(c);ids.add(id);occupied.add(c);
  };
  // Reserve articulated-bus clearance before filling ordinary traffic lanes.
  for(let i=0;i<CITY_POPULATION.buses;i++)make(i,true);
  for(let i=0;i<fleet.length;i++)make(i,false);
  // Reserve all authored, bus and normal traffic slots first. Never force
  // an extra vehicle into a full street or into a world lacking collision checks.
  if(career)
    for(let i=0;i<12;i++)make(fleet.length+i,false,true);
}
// The ordinary NPC brakes at 3 m/s². Abruptly clamping its speed at
// amber is only avoidable if its front can clear before the next red.
const AMBER_HEADROOM=.30;
function canClearAmber(speed,frontGap,remaining){
  if(!Number.isFinite(speed)||speed<2||remaining<=AMBER_HEADROOM)return false;
  const comfortableStop=speed*.25+speed*speed/6;
  const secondsToClear=Math.max(0,frontGap+.90)/speed;
  return comfortableStop>frontGap&&secondsToClear+AMBER_HEADROOM<remaining;
}
export function redSignalGap(car,time,civilianAmber=false){
  const fx=-Math.sin(car.heading),fz=-Math.cos(car.heading),length=vehicleSize(car).length;
  let gap=Infinity,seen;
  for(let ahead=0;ahead<=48;ahead+=16)for(const s of signalsNear(car.x+fx*ahead,car.z+fz*ahead)){
    seen??=new Set();
    if(seen.has(s.id))continue;seen.add(s.id);const phase=signalPhase(s,time);if(phase==='green')continue;
    const ux=Math.sin(s.yaw),uz=Math.cos(s.yaw);if(fx*ux+fz*uz>-.72)continue;
    const dx=car.x-s.x,dz=car.z-s.z,forward=dx*ux+dz*uz,lateral=Math.abs(dx*uz-dz*ux);
    // An axle already across the line must clear the intersection.
    if(forward<=length*.5-.3||lateral>=s.width*.5+.3)continue;
    const frontGap=forward-length*.5-.6;
    if(civilianAmber&&civilianDriver(car)&&phase==='amber'&&canClearAmber(car.speed,frontGap,amberSecondsRemaining(s,time)))continue;
    gap=Math.min(gap,frontGap);
  }
  return gap;
}
// Keep the nearest physical gap for the movement clamp, but let an upcoming
// stop still limit cruise speed behind a moving queue. Only the civilian
// lane follower opts into this look-ahead.
export function trafficDecision(car,vehicles,pedestrians,time,civilianAmber=false,anticipateStops=false,mode,weather){
  const shape=vehicleSize(car),fx=-Math.sin(car.heading),fz=-Math.cos(car.heading);
  let gap=redSignalGap(car,time,civilianAmber),reason=Number.isFinite(gap)?'signal':'',leaderSpeed=0;
  const roundabout=roundaboutGap(car,time);if(roundabout<gap){gap=roundabout;reason='traffic-officer';}
  let stopGap=gap;
  for(const o of vehicles){
    if(o.id===car.id)continue;
    const dx=o.x-car.x,dz=o.z-car.z,f=dx*fx+dz*fz;
    if(!(f>0))continue;
    const side=Math.abs(dx*fz-dz*fx),other=vehicleSize(o);
    const angle=car.heading-o.heading,cos=Math.cos(angle),sin=Math.abs(Math.sin(angle));
    const lateral=(Math.abs(cos)*other.width+sin*other.length)/2;
    const longitudinal=(Math.abs(cos)*other.length+sin*other.width)/2;
    const inLane=side<shape.width/2+lateral+.15;
    if(inLane||crossingConflict(car,o,shape.width/2+lateral+.2,shape.length/2+longitudinal+1.2)){
      const d=f-shape.length/2-longitudinal-1.2;
      if(d<gap||(anticipateStops&&d<stopGap)){
        const velocity=actorVelocity(o);
        const forward=inLane&&cos>.8?Math.max(0,velocity.x*fx+velocity.z*fz):0;
        if(forward<.1)stopGap=Math.min(stopGap,d);
        if(d<gap){gap=d;reason='vehicle';leaderSpeed=forward;}
      }
    }
  }
  for(const n of pedestrians){if(n.health<=0||n.carId||n.aircraftId||n.motion==='drive')continue;const dx=n.x-car.x,dz=n.z-car.z,f=dx*fx+dz*fz;
    if(f<=0)continue;
    const bike=mode==='solo'&&n.motion==='cycle'&&n.kind==='civilian'&&vehicleSize(n);
    const padding=crossingPadding(car.heading,n.heading,bike);
    const width=shape.width*.5+(padding.side+DRIVER_SIDE_MARGIN);
    if(Math.abs(dx*fz-dz*fx)<width||crossingConflict(car,n,width,shape.length*.5+padding.front)){
      const d=f-shape.length*.5-padding.front;
      stopGap=Math.min(stopGap,d);
      if(d<gap){gap=d;reason='pedestrian';leaderSpeed=0;}
    }
  }
  // Rain queues use more road per driver without growing the fleet. Leave up
  // to .55 extra seconds behind a moving car, tapering to zero at a standstill
  // so stopped queues close normally. Never relax the real stop or crossing gap.
  const load=weather&&mode==='solo'&&civilianDriver(car)
    ? Math.min(1,Math.max(0,weather.rain||0,(weather.snow||0)*1.45,(weather.hail||0)*1.7)) : 0;
  const cruise=load ? car.cruise*(1-.26*load) : car.cruise;
  const buffer=load && reason==='vehicle' ? Math.max(0,car.speed-1)*.55*load : 0;
  let target=followingSpeed(cruise,car.speed,gap-buffer,leaderSpeed);
  if(anticipateStops&&leaderSpeed>0&&Number.isFinite(stopGap))
    target=Math.min(target,followingSpeed(car.cruise,car.speed,stopGap));
  return {gap,reason,target};
}

// The road graph includes survey points in the middle of an uninterrupted
// lane. Keep normal braking and route selection for turns, changes in lane
// offset, junctions, short exits and places where a bus cannot continue.
const continuations=new WeakMap();
const MIN_BEND_COSINE=Math.cos(6.5*Math.PI/180);
function laneContinuation(g,edge){
  if(continuations.has(edge))return continuations.get(edge);
  const exits=g.links[edge.to];
  let through=null;
  if(exits.length<=2){
    const options=exits.filter(option=>option.to!==edge.from);
    const next=options[0];
    if(options.length===1&&next.len>=24&&Math.abs(next.lane-edge.lane)<.1){
      const a=g.nodes[edge.from],b=g.nodes[edge.to],c=g.nodes[next.to];
      const cosine=((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))/(edge.len*next.len);
      if(cosine>.999)through={next};
      // A shallow bend on a full-width road can carry ordinary Career
      // traffic. Require clear run-up, identical lanes and no merge.
      else if(cosine>=MIN_BEND_COSINE&&g.degree[edge.to]===2&&edge.len>=12&&
        edge.w>=5.5&&edge.w===next.w&&edge.lane===next.lane){
        through={next,bendHeading:Math.atan2(b[0]-c[0],b[1]-c[1])};
      }
    }
  }
  continuations.set(edge,through);
  return through;
}

// Career's mapped centre lines can split an otherwise uninterrupted lane
// into 3–24 m survey edges. Verify 24 m of straight continuity before helpfully
// carrying speed across a short edge, not simply the first successor's length.
// Cached once per immutable road edge, only when a driver approaches it.
const shortStraightLinks=new WeakMap();
const MIN_THROUGH_DISTANCE=24, MIN_SURVEY_EDGE=3, MAX_SURVEY_LINKS=6;
function surveySuccessor(g,edge,origin){
  const exits=g.links[edge.to];
  if(exits.length>2)return null;
  let next;
  for(const candidate of exits)if(candidate.to!==edge.from){
    if(next)return null;
    next=candidate;
  }
  if(!next||next.len<MIN_SURVEY_EDGE||Math.abs(next.lane-origin.lane)>=.1||
    Math.abs(next.w-origin.w)>.35)return null;
  // Check both the immediate turn and cumulative direction so a series of
  // tiny bends through a real corner doesn't become a straight shortcut.
  const a=g.nodes[edge.from],b=g.nodes[edge.to],c=g.nodes[next.to];
  const o=g.nodes[origin.from],o1=g.nodes[origin.to];
  const nx=c[0]-b[0],nz=c[1]-b[1];
  return ((b[0]-a[0])*nx+(b[1]-a[1])*nz)/(edge.len*next.len)>.999&&
    ((o1[0]-o[0])*nx+(o1[1]-o[1])*nz)/(origin.len*next.len)>.998?next:null;
}
function shortStraightLink(g,edge){
  if(shortStraightLinks.has(edge))return shortStraightLinks.get(edge);
  const first=surveySuccessor(g,edge,edge);
  let next=first,span=0;
  for(let i=0;i<MAX_SURVEY_LINKS&&next;i++){
    span+=next.len;
    if(span>=MIN_THROUGH_DISTANCE)break;
    next=surveySuccessor(g,next,edge);
  }
  const through=span>=MIN_THROUGH_DISTANCE?first:null;
  shortStraightLinks.set(edge,through);
  return through;
}

function setTrafficEdge(car,edge){
  car.next=edge.to;
  car.lane=edge.lane;
  car.edgeWidth=edge.w;
}
/** Staggered 20 Hz nearby / 5 Hz distant traffic. All actors persist. */
// Transient Career obstructions are not traffic actors or replicated state.
const obstacles=new WeakMap();
export function registerRoadObstacles(state,moves){obstacles.set(state,moves);}
export function obstacleGap(car,moves){
  const {width,length}=vehicleSize(car),c=Math.cos(car.heading),s=Math.sin(car.heading);
  let gap=Infinity;
  for(const bin of moves.values()){
    const dx=bin.x-car.x,dz=bin.z-car.z;
    if(Math.abs(dx)>42||Math.abs(dz)>42)continue;
    const forward=-s*dx-c*dz;
    if(forward>0&&Math.abs(c*dx-s*dz)<width*.5+.94)
      gap=Math.min(gap,Math.max(0,forward-length*.5-1.24));
  }
  return gap;
}
export function updateTraffic(state,dt,onImpact){
  const bins=obstacles.get(state);
  const g=roadGraph(),diversions=trafficDiversions(state,g,lanePoint,clearStreetPoint);
  const {vehicles,people}=citySpatialGrids(state);
  const viewers=Object.values(state.players);
  state.junctionReservations??={};
  for(const [id,reservation] of Object.entries(state.junctionReservations))if(state.elapsed>reservation.until)delete state.junctionReservations[id];
  for(const car of state.traffic){
    const close=!viewers.length||viewers.some(p=>(p.x-car.x)**2+(p.z-car.z)**2<320**2);
    const step=scheduledActorStep(car,state.elapsed,dt,close?.05:.2);
    if(!step)continue;
    if(car.destroyed||car.burning){car.speed=car.vx=car.vz=car.yawRate=car.steering=car.steerAngle=0;continue;}
    if(state.elapsed<(car.impactUntil||0)){
      car.x+=(car.vx||0)*step;car.z+=(car.vz||0)*step;
      car.vx*=Math.exp(-step*4);car.vz*=Math.exp(-step*4);
      car.speed=-Math.sin(car.heading)*car.vx-Math.cos(car.heading)*car.vz;
      car.braking=true;car.awareness=null;continue;
    }
    if(car.service&&car.responsePhase&&car.responsePhase!=='patrol')continue;
    let e=g.links[car.node]?.find(e=>e.to===car.next);
    if(!e){e=g.links[car.node]?.[0];if(!e){car.speed=0;continue;}car.next=e.to;}
    const goal=lanePoint(e),dx=goal.x-car.x,dz=goal.z-car.z,d=Math.hypot(dx,dz);
    const civilian=civilianDriver(car),bus=car.model==='tirana-bus';
    const careerDriver=civilian&&state.mode==='solo'&&!bus;
    const link=civilian&&d<12?laneContinuation(g,e):null;
    let through=link&&(link.bendHeading==null||careerDriver)?link.next:null;
    if(through&&bus&&!through.busLane)through=null;
    if(!through&&careerDriver&&d<12)through=shortStraightLink(g,e);
    // Routine patrols obey the same closures. Dispatched emergency
    // vehicles follow their own response path outside this lane solver.
    const plan=car.npcDriver && !car.driver && !car.responding ? diversions : undefined;
    const avoid=bus ? plan?.busAvoid : plan?.avoid;
    if(through && avoid?.has(through))through=null;
    if(d<.35&&!through){
      const reserved=state.junctionReservations[car.next];if(reserved?.id===car.id)delete state.junctionReservations[car.next];
      const old=car.node, exits=g.links[car.next];
      const diverted=plan && exits.some(option=>avoid.has(option));
      let options=diverted ? openExits(plan,exits,old,bus,car) :
        exits.filter(e=>e.to!==old&&(!bus||e.busLane));
      if(!options.length && diverted){
        // Wait on the last legal edge. Never invent a reverse one-way edge
        // or roll a new route seed every frame while the street is closed.
        car.speed=car.vx=car.vz=0;
        car.braking=true;
        car.trafficReason='traffic-officer';
        continue;
      }
      car.node=car.next;
      if(!options.length)options=exits.filter(e=>!bus||e.busLane);
      const offset=nextRandom(car)%Math.max(1,options.length),local=vehicles.near(car.x,car.z,36);
      let next,cost=Infinity;
      for(let i=0;i<options.length;i++){
        const option=options[(offset+i)%options.length];
        const candidate=trafficRouteCost(car,lanePoint(option,0),lanePoint(option),local)+i*.025;
        if(candidate<cost){next=option;cost=candidate;}
      }
      if(next)setTrafficEdge(car,next);else{car.next=old;car.speed=0;}
      continue;
    }
    let desired=d>1e-6?Math.atan2(-dx,-dz):car.heading;
    // Look into the bend over roughly one wheelbase. The steering and speed
    // controller both see the turn before the centre crosses the survey point.
    if(through&&link?.bendHeading!=null&&d<3)desired+=turn(link.bendHeading-desired)*(1-d/3);
    const refresh=close||!car.awareness||state.elapsed>=car.awarenessAt;
    const nearbyPeople=refresh?people.near(car.x,car.z,50):[];
    if(refresh){car.awareness=trafficDecision(car,vehicles.near(car.x,car.z,55),nearbyPeople,state.elapsed,true,civilian,state.mode,state.careerWeather);car.awarenessAt=state.elapsed+.25;}
    const decision=car.awareness;
    let target=cornerSpeed(turn(desired-car.heading),decision.target),junctionGap=Infinity;
    if ((civilian || plan) && car.cityPace !== undefined) target = Math.min(target, car.cityPace);
    // Drivers already committed to a closed approach stop short of the
    // officer. Don't trap a vehicle whose centre was inside when it closed.
    const binGap=bins?.size?obstacleGap(car,bins):Infinity;
    if(binGap<Infinity)target=Math.min(target,Math.sqrt(8*binGap));
    let diversionGap=Infinity;
    if (plan) {
      let remaining=diversionDistance(plan,e,car,goal,d);
      // A one-way feeder with no legal onward lane needs room for the
      // whole vehicle before the junction, especially an articulated bus.
      if (!through && d<32 && avoid.has(e) && !plan.blocked.has(e) &&
          !openExits(plan,g.links[car.next],car.node,bus,car).length)
        remaining=Math.min(remaining,d);
      if (remaining<Infinity) {
        diversionGap=Math.max(0,remaining-vehicleSize(car).length*.5-.8);
        target=Math.min(target,Math.sqrt(4*diversionGap));
      }
    }
    if(d<16&&g.links[car.next]?.length>2){
      let reservation=state.junctionReservations[car.next];
      if(!reservation){reservation={id:car.id,until:state.elapsed+8};state.junctionReservations[car.next]=reservation;}
      if(reservation.id!==car.id){junctionGap=Math.max(0,d-6);target=Math.min(target,Math.sqrt(junctionGap*4));}
    }
    // Slow before the current edge ends, so the next lane is reached without
    // high-speed right-angle slides. Long buses need a gentler approach.
    if(d<12&&!through)target=Math.min(target,Math.sqrt(2.4*d+4));
    if(bus){
      const previousStop=car.stopTarget;
      const candidates=!car.stopTarget&&state.elapsed>=car.busStopAt?busPlatformsNear(car.x,car.z):BUS_STOPS;
      target=Math.min(target,mappedBusDwell(car,lanePoint(e,0),goal,e.w,candidates,state.elapsed));
      if(car.stopTarget&&!previousStop){
        const stop=car.stopTarget;
        noticeBusArrival(car,state.elapsed,people.near(stop.x,stop.z,7),n=>!onCarriageway(n.x,n.z,.4));
      }
      car.trailerHeading=(car.trailerHeading??car.heading)+turn(car.heading-(car.trailerHeading??car.heading))*Math.min(1,step*Math.max(.35,car.speed/7));
    }
    const before=car.speed||0,deceleration=decision.gap<before*before/6+2?8:3;
    car.speed=Math.max(0,before+Math.max(-deceleration*step,Math.min(1.8*step,target-before)));
    car.braking=car.speed<before-.01;car.trafficReason=target<.1?decision.reason:'';
    // Cars cannot drive through a stopped queue or the red stop line.
    // An incursion already inside the bumper envelope still uses the physical
    // impact path below; anticipation must not grant instantaneous perfect brakes.
    if((decision.reason!=='pedestrian'||decision.gap>=0)&&decision.gap<car.speed*step)car.speed=Math.max(0,decision.gap/step);
    if(junctionGap<car.speed*step){car.speed=junctionGap/step;car.trafficReason='junction';}
    if(binGap<=car.speed*step){car.speed=binGap/step;car.trafficReason='obstruction';}
    if(diversionGap<=car.speed*step){car.speed=diversionGap/step;car.trafficReason='traffic-officer';}
    const oldX=car.x,oldZ=car.z;
    let move=car.speed*step;
    if(through&&move>=d){
      // Spend the remaining travel on the next legal lane this very tick.
      // Consume the single-choice seed roll just as the route selector does.
      nextRandom(car);
      car.node=car.next;
      setTrafficEdge(car,through);
      const end=lanePoint(through),length=Math.hypot(end.x-goal.x,end.z-goal.z);
      move=Math.min(move,d+length);
      const t=(move-d)/length;
      car.x=goal.x+(end.x-goal.x)*t;
      car.z=goal.z+(end.z-goal.z)*t;
    }else{
      move=Math.min(move,d);
      car.x+=dx/d*move;car.z+=dz/d*move;
    }
    updateTrafficPose(car,desired,move,step);
    decision.gap-=move;
    car.vx=(car.x-oldX)/step;car.vz=(car.z-oldZ)/step;
    if(car.speed>2)for(const n of nearbyPeople){
      if(n.health<=0||n.carId||n.aircraftId||n.motion==='drive'||state.elapsed-(n.trafficHitAt??-10)<2)continue;
      const fx=-Math.sin(car.heading),fz=-Math.cos(car.heading),nx=n.x-car.x,nz=n.z-car.z,shape=vehicleSize(car);
      if(Math.abs(nx*fx+nz*fz)<shape.length*.5+.35&&Math.abs(nx*fz-nz*fx)<shape.width*.5+.25){n.trafficHitAt=state.elapsed;onImpact(n,Math.min(100,car.speed*7),car);car.speed*=.55;}
    }
  }
}
