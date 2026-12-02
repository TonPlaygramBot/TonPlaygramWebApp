import {chooseCrowdExit,crowdNeighbors,crowdSteering} from './crowdBehavior.mjs';
import {sweptVehicleConflict,parkedVehicleObstacle} from './trafficAwareness.mjs';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const identities=new WeakMap();
const hash=n=>{let value=identities.get(n);if(value===undefined){value=0;for(const c of String(n.id))value=(Math.imul(value,31)+c.charCodeAt(0))>>>0;identities.set(n,value);}return value;};
const junctions=new WeakMap();
// A single clear traffic estimate does not release an ambient crossing stop.
// Keep this per-instance and transient: no new fields in saves or snapshots.
const crossingConflictAt=new WeakMap();
const CLEAR_INTERVAL=.24;
// Transient visual/pacing state, never serialized with the crowd.
const civilianReaction=new WeakMap();
const STARTLE_INTERVAL=.18, RECOVERY_INTERVAL=.65;
function civilianReactionPhase(n,time,panic){
  if(n.kind!=='civilian'||n.motion==='cycle'||n.motion==='drive'||!Number.isFinite(time)){
    civilianReaction.delete(n);return null;
  }
  let r=civilianReaction.get(n);
  if(!r||time<r.at){
    civilianReaction.delete(n);r=undefined;
  }
  if(panic){
    if(!r)r={startleUntil:time+STARTLE_INTERVAL,recoverUntil:0,active:true,at:time};
    r.at=time;r.active=true;r.recoverUntil=0;
    civilianReaction.set(n,r);
    return time<r.startleUntil?'startled':null;
  }
  if(!r)return null;
  r.at=time;
  if(r.active){r.active=false;r.recoverUntil=time+RECOVERY_INTERVAL;}
  if(time<r.recoverUntil)return 'recover';
  civilianReaction.delete(n);return null;
}
function walkJunctions(world){
  if(junctions.has(world))return junctions.get(world);
  const map=new Map(),key=p=>`${Math.round(p[0])}:${Math.round(p[1])}`;
  for(const r of world.roads)if(r.walk){
    for(const [a,b] of [[r.a,r.b],[r.b,r.a]]){const k=key(a),list=map.get(k)||[];list.push({x:b[0],z:b[1]});map.set(k,list);}
  }
  junctions.set(world,map);return map;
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
export function pedestrianIntent(n,state,nearVehicles,nearPeople,world,neighbors=crowdNeighbors(n,nearPeople),players=Object.values(state.players),canSee=()=>true){
  const time=state.elapsed;
  if(!n.path?.length)return {goal:n,speed:0,anim:'idle'};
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
  const reaction=civilianReactionPhase(n,time,panic);
  if(reaction){
    n.behavior=reaction;
    if(reaction==='startled')n.restUntil=0;
    // Stand on the current path until the brief reaction completes. Do not
    // change position, add a route or approve any crossing during this phase.
    return {goal:n,speed:0,anim:'idle'};
  }
  if(n.role==='cafe-guest'&&time>=n.panicUntil){
    if(n.behavior==='recover')n.behavior='rest';
    return {goal:n,speed:0,anim:'idle'};
  }
  let goal=n.path[n.pathIndex]||n.path[0];
  if(panic){
    // Finish the current walking segment before considering the next one.
    // Selecting a neighbor of its endpoint early cuts diagonally across corners.
    goal=n.path.reduce((best,p)=>distance(p,danger)>distance(best,danger)?p:best,goal);
    n.pathIndex=n.path.indexOf(goal);
    n.behavior='flee';n.restUntil=0;
    // Reaching a safe waypoint continues along its connected escape route.
    // Without this, fleeing citizens can remain pinned at one path endpoint.
    if(distance(n,goal)<.55){
      const exits=walkJunctions(world).get(`${Math.round(goal.x)}:${Math.round(goal.z)}`)||[];
      const safer=exits.filter(p=>distance(p,danger)>distance(n,danger)+.5);
      if(safer.length){const next=safer.reduce((a,b)=>distance(a,danger)>distance(b,danger)?a:b);n.path=[{...goal},{...next}];n.pathIndex=1;goal=next;}
    }
  }else{
    if(distance(n,goal)<.55){
      n.visits=(n.visits||0)+1;
      const exits=(walkJunctions(world).get(`${Math.round(goal.x)}:${Math.round(goal.z)}`)||[])
        .filter(p=>distance(p,n.path[1-n.pathIndex]||n)>1);
      if(exits.length){const to=chooseCrowdExit(n,exits,nearPeople,hash(n)+n.visits);n.path=[{...goal},{...to}];n.pathIndex=1;}
      else n.pathIndex=1-n.pathIndex;
      goal=n.path[n.pathIndex];
      // Rest away from a busy crossing so one idle person cannot dam the path.
      if(n.motion!=='cycle'&&neighbors.length<3&&(hash(n)+n.visits)%4===0)n.restUntil=time+1.5+(hash(n)%30)/10;
    }
    if(time<(n.restUntil||0)){n.behavior='rest';return {goal:n,speed:0,anim:'idle'};}
    n.behavior='walk';
  }
  let speed=panic?3.8:n.motion==='cycle'?4.2:n.role==='child'?1.9:1.05+(hash(n)%5)*.12;
  ({goal,speed}=crowdSteering(n,goal,speed,neighbors));
  const dx=goal.x-n.x,dz=goal.z-n.z,len=Math.hypot(dx,dz)||1;
  const velocity={x:dx/len*speed,z:dz/len*speed},horizon=Math.min(1.8,len/Math.max(.01,speed));
  let glance;
  for(const c of nearVehicles){
    // Parked bodies are included in the navigation clearance below; waiting
    // forever for an empty car to move used to strand citizens on the kerb.
    if(parkedVehicleObstacle(c))continue;
    if(sweptVehicleConflict(c,n,velocity,(c.w||1.9)/2+.6,(c.d||(c.model==='tirana-bus'?18:4.5))/2+.8,horizon)){
      speed=0;n.behavior='yield';
      const carDistance=Math.hypot(c.x-n.x,c.z-n.z);
      if(!panic&&n.kind==='civilian'&&n.motion!=='cycle'&&carDistance>2.5&&carDistance<24){
        // Readable curbside look without changing path or hands/animation.
        const walkingYaw=Math.atan2(n.x-goal.x,n.z-goal.z);
        const delta=Math.atan2(n.x-c.x,n.z-c.z)-walkingYaw;
        const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
        glance=walkingYaw+Math.max(-.65,Math.min(.65,turn));
      }
      break;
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
