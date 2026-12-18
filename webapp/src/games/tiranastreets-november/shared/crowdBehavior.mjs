// Local steering only: routes remain on authored sidewalks and actors retain
// their identity. A fixed neighbor budget bounds work in crowded intersections.
const NEIGHBOR_LIMIT = 12;
const PASS_HORIZON = .9;
const PASS_CLEARANCE = .7;
// Local, transient passing samples. No saved state or shared network timing.
const settleHistory=new WeakMap();
const PASS_HOLD=.34, PASS_SETTLE=.28;

// Original relative-motion test, inspired by the look-ahead steering pattern
// in Yuka (MIT): https://mugen87.github.io/yuka/ . No Yuka code is bundled.
function approachingWalker(other, x, z, ux, uz, speed) {
  const forward=x*ux+z*uz;
  if(forward<-.1)return false;
  const otherSpeed=Number.isFinite(other.heading)&&Number.isFinite(other.speed)
    ? Math.max(0,other.speed):0;
  // Engine headings use negative X/Z when projected into the walking plane.
  const heading=otherSpeed>0?other.heading:0;
  const rx=-Math.sin(heading)*otherSpeed-ux*speed;
  const rz=-Math.cos(heading)*otherSpeed-uz*speed;
  const relativeSq=rx*rx+rz*rz, closing=-(x*rx+z*rz);
  if (closing<=0 || relativeSq<1e-6)
    return forward<.55 && x*x+z*z<PASS_CLEARANCE**2;
  const closestTime=Math.min(PASS_HORIZON,closing/relativeSq);
  return (x+rx*closestTime)**2+(z+rz*closestTime)**2<PASS_CLEARANCE**2;
}
const active = n => n.health > 0 && n.motion !== 'drive' && !n.carId && !n.aircraftId;

export function crowdNeighbors(actor, people, radius = 2.4) {
  const closest = [], radiusSq = radius * radius;
  for (const other of people) {
    if (other === actor || !active(other)) continue;
    const distanceSq = (other.x - actor.x) ** 2 + (other.z - actor.z) ** 2;
    if (distanceSq >= radiusSq) continue;
    let index = closest.length;
    while (index > 0 && (distanceSq < closest[index - 1].distanceSq ||
      distanceSq === closest[index - 1].distanceSq && String(other.id) < String(closest[index - 1].actor.id))) index--;
    if (index >= NEIGHBOR_LIMIT) continue;
    closest.splice(index, 0, { actor: other, distanceSq });
    if (closest.length > NEIGHBOR_LIMIT) closest.pop();
  }
  return closest;
}

/** Passing stays on a short local waypoint. Moving the distant route endpoint
 * barely changed heading and left two opposing walkers stopped forever. */
export function crowdSteering(actor, goal, speed, neighbors, time) {
  if (!(speed > 0)) return { goal, speed };
  const dx = goal.x - actor.x, dz = goal.z - actor.z, length = Math.hypot(dx, dz);
  if (length < .1) return { goal, speed };
  const ux = dx / length, uz = dz / length;
  let blocker, pressure = 0;
  const previous=Number.isFinite(time)?settleHistory.get(actor):undefined;
  let nearPass=false;
  for (const { actor: other, distanceSq } of neighbors) {
    const x = other.x - actor.x, z = other.z - actor.z;
    if (!blocker && approachingWalker(other, x, z, ux, uz, speed)) blocker=other;
    if(previous?.goal===goal&&time>=previous.at&&time-previous.confirmedAt<PASS_HOLD&&other.id===previous.id&&distanceSq<1.6**2&&x*ux+z*uz>-.28)
      nearPass=true;
    if (distanceSq < 1.8 ** 2) pressure++;
  }
  // Finish an already-started pass even if the closest-point test flickers
  // while the same walker is still beside us. Fade, don't snap, on release.
  const blocked=Boolean(blocker)||nearPass;
  let pass=blocked?1:0;
  if (Number.isFinite(time)) {
    const last=settleHistory.get(actor);
    if (blocked) {
      if(last&&last.goal===goal){
        last.at=time;
        if(blocker){last.id=blocker.id;last.confirmedAt=time;}
      }else if(blocker)settleHistory.set(actor,{goal,at:time,confirmedAt:time,id:blocker.id});
    } else if(last&&last.goal===goal&&time>=last.at&&time-last.at<PASS_SETTLE){
      const t=(time-last.at)/PASS_SETTLE;
      pass=1-t*t*(3-2*t);
    } else if(last) settleHistory.delete(actor);
  }
  const freeSpeed=Math.min(speed,pressure>5?1.1:speed);
  if (!pass) return { goal, speed: freeSpeed };
  // Everyone keeps right relative to their own travel direction. Opposing
  // walkers therefore pass on opposite world-space sides, without coin flips.
  const lookAhead = Math.min(1.8, length), side = .75*pass;
  return { goal: { x: actor.x + ux * lookAhead - uz * side, z: actor.z + uz * lookAhead + ux * side },
    speed: freeSpeed+(Math.min(speed,pressure>5?.65:1.05)-freeSpeed)*pass };
}

/** Resolve pre-existing overlaps with a capped correction, never a teleport.
 * Call world collision afterwards, including for resting civilians. */
export function separateCrowd(actor, neighbors, dt, clearance = .78) {
  let x = 0, z = 0;
  for (const { actor: other } of neighbors) {
    const dx = actor.x - other.x, dz = actor.z - other.z, distance = Math.hypot(dx, dz);
    if (distance >= clearance) continue;
    const push = (clearance - distance) * .5;
    if (distance > .001) { x += dx / distance * push; z += dz / distance * push; }
    else x += (String(actor.id) < String(other.id) ? -1 : 1) * push;
  }
  const length = Math.hypot(x, z), limit = Math.min(.2, Math.max(0, dt) * 1.8);
  if (!(length > 0) || !(limit > 0)) return false;
  const scale = Math.min(1, limit / length);
  actor.x += x * scale; actor.z += z * scale;
  return true;
}

/** Prefer an open connected exit while keeping stable route variety. Counts
 * only the first few metres of an exit, so a distant crowd cannot attract AI. */
export function chooseCrowdExit(actor, exits, people, seed) {
  let best, bestCost = Infinity;
  for (let offset = 0; offset < exits.length; offset++) {
    const exit = exits[(seed + offset) % exits.length];
    const dx = exit.x - actor.x, dz = exit.z - actor.z, length = Math.hypot(dx, dz) || 1;
    const ux = dx / length, uz = dz / length;
    let cost = offset * .025;
    for (const other of people) {
      if (other === actor || !active(other)) continue;
      const x = other.x - actor.x, z = other.z - actor.z, forward = x * ux + z * uz;
      if (forward > .35 && forward < Math.min(length, 9) && Math.abs(x * uz - z * ux) < 1.4)
        cost += 1 - forward / 12;
    }
    if (cost < bestCost) { best = exit; bestCost = cost; }
  }
  return best;
}
