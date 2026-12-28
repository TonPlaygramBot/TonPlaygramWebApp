import {chooseCrowdExit,crowdNeighbors,crowdSteering} from './crowdBehavior.mjs';
import {crossingPadding,vehicleEntryTime,parkedVehicleObstacle} from './trafficAwareness.mjs';
import {bikeFor,BIKE_TYPES} from './bikeCatalog.mjs';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const identities=new WeakMap();
const hash=n=>{let value=identities.get(n);if(value===undefined){value=0;for(const c of String(n.id))value=(Math.imul(value,31)+c.charCodeAt(0))>>>0;identities.set(n,value);}return value;};
const junctions=new WeakMap();
// A single clear traffic estimate does not release an ambient crossing stop.
// Keep this per-instance and transient: no new fields in saves or snapshots.
const crossingConflictAt=new WeakMap();
const gatherings=new WeakMap();
// A distant crowd influences pavement choices without putting ordinary
// passers-by into a permanent sprint or erasing a more urgent danger.
export function noticeGathering(n,source) {
  if (source) gatherings.set(n,source);
  else gatherings.delete(n);
}
function approachesCrowd(n,point,source) {
  const dx=point.x-n.x,dz=point.z-n.z;
  const t=Math.min(1,((source.x-n.x)*dx+(source.z-n.z)*dz)/(dx*dx+dz*dz||1));
  return t>0 && Math.hypot(n.x+t*dx-source.x,n.z+t*dz-source.z)<23;
}
const CLEAR_INTERVAL=.24;
// The crowd maintains a .78 m gap. Allow for a person up to .35 m off centre.
const OCCUPIED_REACH=1.15;

// Café guests face each other at fixed points beside the walking strip.
// Remember the original spot separately from the public two-point route.
// Check both directions once, while the authored strip is still available.
const cafePlaces=new WeakMap();
export const cafeHome = guest => cafePlaces.get(guest)?.home;
export function rememberCafePlace(n,path,clear){
  const home={x:n.x,z:n.z}, exits=[];
  const dx=path.b[0]-path.a[0],dz=path.b[1]-path.a[1],length=Math.hypot(dx,dz);
  if(path.walk&&!path.bridge&&length>1){
    const ux=dx/length,uz=dz/length;
    const along=(n.x-path.a[0])*ux+(n.z-path.a[1])*uz;
    for(const side of [-1,1]){
      const available=(side<0?along:length-along)-.55;
      for(let reach=Math.min(5,available);reach>=1;reach-=1){
        const point={x:n.x+ux*side*reach,z:n.z+uz*side*reach};
        if(clear(home,point)){exits.push(point);break;}
      }
    }
  }
  cafePlaces.set(n,{home,heading:n.heading,exits});
}

function cafeGoal(n,place,danger,time,neighbors){
  const {home,exits}=place;
  if(time<n.panicUntil){
    // Stay put if the original direction is no longer known. An exit
    // beyond the incident would require walking towards it first.
    let goal;
    if(danger)for(const p of exits){
      if((p.x-n.x)*(n.x-danger.x)+(p.z-n.z)*(n.z-danger.z)<0)continue;
      if(!goal||distance(p,danger)>distance(goal,danger))goal=p;
    }
    if(goal&&distance(n,goal)>.15){n.behavior='flee';return goal;}
    n.behavior='wait';
    return null;
  }
  const away=distance(n,home);
  if(away>.08){
    // Wait for someone occupying the spot to move on instead of repeatedly
    // stepping into them and being pushed back by crowd separation.
    if(away<1.6&&neighbors.some(({actor})=>distance(actor,home)<.78)){
      n.behavior='wait';return null;
    }
    n.behavior='return';return home;
  }
  n.behavior='chat';
  return null;
}

// The mapped endpoints already share coordinates. Rounding to metres
// joined unrelated paths and even folded short links back onto themselves.
const walkKey=(x,z)=>x+':'+z;
function walkJunctions(world){
  if(junctions.has(world))return junctions.get(world);
  const map=new Map();
  for(const r of world.roads)if(r.walk){
    for(const [a,b] of [[r.a,r.b],[r.b,r.a]]){
      if(a[0]===b[0]&&a[1]===b[1])continue;
      const key=walkKey(a[0],a[1]);
      let exits=map.get(key);
      if(!exits)map.set(key,exits=[]);
      if(!exits.some(p=>p.x===b[0]&&p.z===b[1]))exits.push({x:b[0],z:b[1]});
    }
  }
  junctions.set(world,map);return map;
}

// Do not consume two closely spaced route points while standing still.
// The movement integrator stops within 2 cm, so keep that minimum tolerance.
function reachedJunction(n,goal,world,beside=false){
  const remaining=distance(n,goal);
  if(remaining>=(beside?OCCUPIED_REACH:.55))return null;
  const exits=walkJunctions(world).get(walkKey(goal.x,goal.z))||[];
  const from=n.path[1-n.pathIndex];
  let shortest=from?distance(goal,from):Infinity;
  for(const next of exits)shortest=Math.min(shortest,distance(goal,next));
  return remaining<Math.max(.02,shortest*(beside ? .45 : .25))?exits:null;
}

// A person standing on the waypoint keeps the walker outside the normal
// arrival radius. Count passing alongside them only after crossing the
// endpoint plane of the incoming path. Keep adjacent arrival areas disjoint.
function passedOccupiedJunction(n,goal,neighbors,canSee){
  if(!neighbors.length||distance(n,goal)>=OCCUPIED_REACH)return false;
  const from=n.path[1-n.pathIndex];
  if(!from||(n.x-goal.x)*(goal.x-from.x)+(n.z-goal.z)*(goal.z-from.z)<0)return false;
  return neighbors.some(({actor})=>Math.abs(actor.speed??0)<.1&&distance(actor,goal)<.35)
    &&canSee(n,goal);
}
/** Hearing an incident supplies its location even beyond visual range. */
export function rememberPedestrianThreat(n,source,time,duration=10){
  if(n.kind!=='civilian'||!source||!Number.isFinite(source.x)||!Number.isFinite(source.z))return;
  n.panicUntil=Math.max(n.panicUntil||0,time+duration);
  // Sound supplies an observed origin, never a live link to a hidden attacker.
  n.fleeMemory={x:source.x,z:source.z,until:Math.min(n.panicUntil,time+3)};
}
/** Stay on connected walking paths; crossing vehicles get right of way before
 * stepping off a kerb. A threat changes the route goal, not world position. */
export function pedestrianIntent(n,state,nearVehicles,nearPeople,world,neighbors=crowdNeighbors(n,nearPeople),
  players=Object.values(state.players),canSee=()=>true,measureVehicle,canRest,steer,guide){
  const time=state.elapsed;
  if(!n.path?.length)return {goal:n,speed:0,anim:'idle'};
  if (n.cityHost && time >= n.panicUntil) {
    // Let the regular locomotion solver turn the torso smoothly. Do not snap
    // to a passer-by through a wall or keep staring after they leave.
    const visitor = state.players.local;
    const gap = visitor && visitor.health > 0 ? distance(n, visitor) : Infinity;
    const glance = gap > .35 && gap < 8 && canSee(n, visitor)
      ? Math.atan2(n.x-visitor.x,n.z-visitor.z)
      : gap <= .35 ? n.heading : n.homeHeading;
    return { goal:n, speed:0, anim:'idle', glance };
  }
  const cafe=n.role==='cafe-guest'&&cafePlaces.get(n);
  if(!cafe&&n.role==='cafe-guest'&&time>=n.panicUntil)return {goal:n,speed:0,anim:'idle'};
  let danger,nearest=42;
  for(const p of players)if(p.health>0&&time-p.lastCrime<10){
    const d=distance(n,p);if(d<nearest&&canSee(n,p)){nearest=d;danger=p;}
  }
  // A frightened pedestrian keeps escaping the last observed threat for a
  // short time instead of instantly turning back when it leaves awareness.
  if(danger&&time<n.panicUntil)n.fleeMemory={x:danger.x,z:danger.z,until:Math.min(n.panicUntil,time+3)};
  if(!danger&&n.fleeMemory?.until>time)danger=n.fleeMemory;
  if(n.fleeMemory&&n.fleeMemory.until<=time)delete n.fleeMemory;
  const panic=time<n.panicUntil&&danger;
  let goal=n.path[n.pathIndex]||n.path[0];
  if(cafe){
    goal=cafeGoal(n,cafe,panic,time,neighbors);
    if(!goal)return {goal:n,speed:0,anim:'idle',glance:n.behavior==='chat'?cafe.heading:undefined};
  }else if(panic){
    // Finish the current walking segment before considering the next one.
    // Selecting a neighbor of its endpoint early cuts diagonally across corners.
    // The farther end of a long block can be on the other side of the
    // disturbance. In solo play only consider departures that move away,
    // including at the next junction. Never cut across the road to escape.
    const retreats = p => state.mode !== 'solo' ||
      (p.x-n.x)*(n.x-danger.x)+(p.z-n.z)*(n.z-danger.z)>=0;
    let away=retreats(goal)?goal:undefined;
    for (const p of n.path) if (retreats(p) && (!away || distance(p,danger)>distance(away,danger))) away=p;
    if (!away) { n.behavior='wait'; return {goal:n,speed:0,anim:'idle'}; }
    goal=away;
    n.pathIndex=n.path.indexOf(goal);
    n.behavior='flee';n.restUntil=0;
    // Reaching a safe waypoint continues along its connected escape route.
    // Without this, fleeing citizens can remain pinned at one path endpoint.
    const exits=reachedJunction(n,goal,world);
    if(exits){
      const safer=exits.filter(p=>retreats(p)&&distance(p,danger)>distance(n,danger)+.5);
      if(safer.length){
        // Prefer an open stretch of pavement over funnelling everyone onto
        // the longest street. Use only the local crowd grid and mapped exits.
        const next=state.mode==='solo'&&safer.length>1
          ? chooseCrowdExit(n,safer,nearPeople,hash(n))
          : safer.reduce((a,b)=>distance(a,danger)>distance(b,danger)?a:b);
        n.path=[{...goal},{...next}];n.pathIndex=1;goal=next;
      }else if(state.mode==='solo'&&distance(n,goal)<.02){
        n.behavior='wait';
        return {goal:n,speed:0,anim:'idle'};
      }
    }
  }else{
    const street=gatherings.get(n);
    // Reverse on the current pavement, never directly across a road.
    if(street && n.path.length===2 && approachesCrowd(n,goal,street) &&
        !approachesCrowd(n,n.path[1-n.pathIndex],street)) {
      n.pathIndex=1-n.pathIndex;
      goal=n.path[n.pathIndex];
      n.restUntil=0;
    }
    const resting=time<(n.restUntil||0);
    const beside=!resting&&state.mode==='solo'&&(n.motion==='walk'||n.motion==='cycle')&&
      passedOccupiedJunction(n,goal,neighbors,canSee);
    const junction=resting?null:reachedJunction(n,goal,world,beside);
    if(junction){
      n.visits=(n.visits||0)+1;
      const from=n.path[1-n.pathIndex]||n;
      const exits=junction.filter(p=>(p.x!==from.x||p.z!==from.z) &&
        (!street || !approachesCrowd(n,p,street)));
      if(exits.length){const to=chooseCrowdExit(n,exits,nearPeople,hash(n)+n.visits);n.path=[{...goal},{...to}];n.pathIndex=1;}
      else n.pathIndex=1-n.pathIndex;
      goal=n.path[n.pathIndex];
      // Rest away from a busy crossing so one idle person cannot dam the path.
      if(!beside&&n.motion!=='cycle'&&neighbors.length<3&&(hash(n)+n.visits)%4===0)n.restUntil=time+1.5+(hash(n)%30)/10;
    }
    if(time<(n.restUntil||0)){
      // Some walking waypoints are mid-crossing. Check the actual position
      // even during a break, since a crowd can push someone off the curb.
      if(!canRest||canRest(n)){
        if(street && canSee(n,street)) {
          n.behavior='watch';
          return {goal:n,speed:0,anim:'idle',glance:Math.atan2(n.x-street.x,n.z-street.z)};
        }
        n.behavior='rest';return {goal:n,speed:0,anim:'idle'};
      }
      n.restUntil=0; // Keep the chosen exit and run the traffic checks below.
    }
    n.behavior='walk';
    if(guide){
      const waypoint=guide(goal);
      if(!waypoint){
        // Queue facing the crossing, periodically checking both approaches.
        // Offset the look by actor so companions do not move in lockstep.
        n.behavior='wait';
        const glance=Math.atan2(n.x-goal.x,n.z-goal.z);
        const scan=.43*Math.sin(time*1.9+(hash(n)%23)*.27);
        return {goal:n,speed:0,anim:'idle',glance,scan};
      }
      goal=waypoint;
    }
  }
  let speed=panic?3.8:n.motion==='cycle'?4.2:n.role==='child'?1.9:1.05+(hash(n)%5)*.12;
  ({goal,speed}=crowdSteering(n,goal,speed,neighbors));
  // A parked vehicle or wall can turn an otherwise parallel walk across
  // moving traffic. Sweep the local detour while retaining the route in n.path.
  if(steer)goal=steer(goal);
  const dx=goal.x-n.x,dz=goal.z-n.z,len=Math.hypot(dx,dz)||1;
  const velocity={x:dx/len*speed,z:dz/len*speed},horizon=Math.min(1.8,len/Math.max(.01,speed));
  let glance;
  const crossing = state.mode==='solo' && n.kind==='civilian' && !n.cityHost;
  const bike = crossing && n.motion==='cycle' && (n.id ? bikeFor(n) : BIKE_TYPES[0]);
  // A cyclist may be turning or fleeing. Sweep the next stride in its
  // intended direction, not the heading from the previous street.
  const riderHeading=bike?Math.atan2(-dx,-dz):0;
  let first=Infinity, hazard;
  for(const c of nearVehicles){
    if(parkedVehicleObstacle(c))continue;
    // Career uses the same bus, car and bike dimensions as traffic and
    // navigation. Retain the original ordering and sizes in network play.
    const size=crossing ? measureVehicle?.(c) : undefined;
    const width=size?.width ?? (c.w||1.9);
    const length=size?.length ?? (c.d||(c.model==='tirana-bus'?18:4.5));
    const padding=crossingPadding(c.heading,riderHeading,bike);
    const entry=vehicleEntryTime(c,n,velocity,width/2+padding.side,length/2+padding.front,horizon,crossing);
    if(entry===Infinity)continue;
    if(entry<first || (entry===first && distance(n,c)<distance(n,hazard))){
      first=entry;
      hazard=c;
    }
    if(!crossing||panic||bike)break;
  }
  if(hazard){
    speed=0;n.behavior='yield';
    const carDistance=distance(hazard,n);
    if(!panic&&n.kind==='civilian'&&n.motion!=='cycle'&&carDistance>2.5&&carDistance<24){
      const walkingYaw=Math.atan2(n.x-goal.x,n.z-goal.z);
      const delta=Math.atan2(n.x-hazard.x,n.z-hazard.z)-walkingYaw;
      const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
      glance=walkingYaw+Math.max(-.65,Math.min(.65,turn));
    }
  }
  if(!panic&&n.kind==='civilian'&&n.motion!=='cycle'){
    if(n.behavior==='yield')crossingConflictAt.set(n,time);
    else{
      const last=crossingConflictAt.get(n);
      if(last!==undefined&&time>=last&&time-last<CLEAR_INTERVAL){
        speed=0;n.behavior='yield';
      }else if(last!==undefined)crossingConflictAt.delete(n);
    }
  }
  return {goal,speed,glance,anim:speed===0?'idle':n.motion==='cycle'?'ride':panic?'run':'walk'};
}
