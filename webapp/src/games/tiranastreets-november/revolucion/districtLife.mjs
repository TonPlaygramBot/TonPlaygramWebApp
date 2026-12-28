// A district owns its cast and vehicles for one Free Protest run. The street
// frame belongs to the camera and player, and can change at every crossing.
import { districts, toLocal, toWorld, walkCity } from './cityWalk.mjs';
import { createCrowd, stepCrowd } from './crowdSim.mjs';
import { startDirector, direct } from './director.mjs';
import { createTrucks, moveTrucks } from './waterCycle.mjs';
import { createField, resetField } from './fieldTeams.mjs';
import { mediaBay } from './newsroom.mjs';
import { custodyBayFor, vanPose } from './parkedVan.mjs';
import { stepRescues } from './fieldRescue.mjs';
import { recoverOfficer } from './officerCondition.mjs';
import { toptaniIndex } from './toptani.mjs';
import { openingFocus } from './crowdLayout.mjs';

const openings = ['gather', 'march', 'chant', 'arrival', 'clash', 'gather', 'march'];
export function opening(director, index, free=true) {
  director.event = openings[index];
  director.focus.z=director.target.z=openingFocus(index,free);
  if (director.event === 'march') director.target.z = -21;
}

export function district(index, session, trucks) {
  const { crowd, director, config, tension, weather } = session;
  return { index, crowd, director, config, tension, weather, trucks, mode:'free',
    field:session.field ?? createField(crowd),
    van:/** @type {import('./parkedVan.mjs').VanState | undefined} */ (undefined),
    x:0, y:0, z:0, yaw:0, distance:0, pending:0, patrolAge:-1, action:false };
}

/** @typedef {ReturnType<typeof district>} District */
export function createDistrictLife() {
  return {
    records: /** @type {(District | null)[]} */ (districts.map(()=>null)),
    visible: /** @type {District[]} */ ([]),
  };
}

function arrive(t, config, index) {
  const seed = (t.seed + 4099 * index) >>> 0;
  const director = startDirector(seed);
  opening(director,index);
  const crowd = createCrowd(config.count,seed,config.tension,index,true);
  return district(index,{crowd,director,config,tension:config.tension,weather:config.weather},createTrucks(0,index));
}

// End transient exchanges without losing identities, condition or positions.
// No references to the player, camera, renderer or previous tour are retained.
export function leaveGathering(s) {
  const t = s.tour;
  if (!t.life) return;
  const record = t.life.records[t.district] = district(t.district,s.session,s.trucks);
  resetField(record.field,record.crowd);
  record.patrolAge = s.patrolAge;
  record.van = s.duel.van;
  for (const a of record.crowd.agents) {
    a.paired = a.challenge = false;
    a.contactId = a.nearId = -1;
    a.contactTime = a.playerPress = 0;
    a.playerTouch = false;
    const v = a.duel;
    v.action = null;
    v.brain = v.surge = undefined;
    v.reach = v.guard = v.yieldTime = v.panelHit = v.stun = v.reaction = v.slow = 0;
    if (!a.knockedOut && !a.rescue) v.fall=0;
    v.novaBrace = 0;
    v.prevX = v.prevZ = undefined;
    v.panelDown = false;
  }
  // The active patch clock ended with the encounter. The vehicle retains
  // its partial tank and any service in progress.
  for (const truck of record.trucks) {
    if (truck.state === 'flow') {
      truck.state = 'parked';
      truck.flowAge = 0;
    }
  }
}

// Attach exactly the objects the player just saw on the approach. Rebuild
// only session-local input/interaction state, using fresh poses for an
// unvisited district. The arcade collider array must share these actors.
export function resumeGathering(next, record) {
  if (!record) return;
  const u = next.session;
  u.crowd = record.crowd;
  u.field = record.field;
  u.tension = record.tension;
  u.director = record.director;
  u.weather = record.weather;
  u.target.x = u.director.focus.x - 1.5;
  u.target.z = u.director.focus.z + 2.4;
  for (const a of u.crowd.agents) {
    const fresh = next.duel.actors[a.id].duel;
    if (!a.duel) a.duel = fresh;
    else {
      // Transient per-round ids must not shadow a subsequent group event.
      a.duel.groupLoad = a.duel.lastRound = 0;
      if (a.duel.withdraw || a.duel.rejoin || a.duel.painted || a.extraction) next.duel.engaged = true;
    }
    a.duel.facing = -a.yaw;
  }
  next.duel.actors = u.crowd.agents;
  next.trucks = record.trucks;
  if (record.van) next.duel.van = record.van;
  next.patrolAge = record.patrolAge;
  for (const truck of next.trucks) truck.lastRound = -1;
}

// Free-roaming passers do not trigger live input, progression or remote
// contact. This off-lane sample keeps the real crowd solver and spatial grid.
const absent = Object.freeze({ x:0, z:50, vx:0, vz:0 });
const dry = Object.freeze([]);
export function advanceDistrict(record, time, delta, visitor, driving) {
  const { crowd, director, trucks } = record;
  moveTrucks(trucks,delta);
  if (record.patrolAge>=0) record.patrolAge += delta;
  for (const a of crowd.agents) {
    if (a.duel) {
      a.duel.immunity=Math.max(0,a.duel.immunity-delta);
      if (a.duel.withdraw || a.duel.rejoin) recoverOfficer(a,delta);
      a.duel.panelRest = Math.max(0,a.duel.panelRest-delta);
      a.duel.rest = Math.max(0,a.duel.rest-delta);
    }
    if (!driving || a.boarding || a.rescue || a.withdrawn) continue;
    // People make space for a passing kart, including a slow or parked one.
    const dx = a.x - visitor.x, dz = a.z - visitor.z;
    const along = dx * visitor.dx + dz * visitor.dz;
    const side = dz * visitor.dx - dx * visitor.dz;
    if (along < -1.6 || along > 7 || Math.abs(side) >= 1.55) continue;
    const shift = Math.sign(side || (a.id%2 ? 1 : -1))*Math.min(1.55-Math.abs(side),delta*3);
    a.x -= shift * visitor.dz;
    a.z += shift * visitor.dx;
    a.vx -= shift * visitor.dz;
    a.vz += shift * visitor.dx;
  }
  // The neighbouring district has no live player, inputs or arrest owner.
  // Give its existing rescue team the district's own street and van.
  const recovery=record.van ? {session:{crowd,field:record.field,mode:record.mode,config:record.config},player:absent,duel:{van:record.van},
    trucks,elapsed:time,contact:{}} : undefined;
  stepCrowd(crowd,{mode:'free',stage:0,district:record.index,player:absent,camera:visitor,trucks,hazards:dry,recovery,
    focus:director.focus,event:director.event,tension:record.tension,time},delta);
  if (recovery && record.config?.career) stepRescues(recovery,delta);
  direct(record,undefined,delta);
}

// Contacts in the live gathering keep their normal fixed clock. Neighbouring
// districts use a slower clock, staggered by district. Outside the streamed
// area the same records sleep until Turi comes back.
export function stepDistricts(s, dt) {
  const t = s.tour;
  if (!t?.life || !(dt>0)) return;
  const world = toWorld(t.district,s.player);
  const driving = t.ride.active >= 0;
  for (let i=0; i<districts.length; i++) {
    if (!t.walking && i===t.district) continue;
    const d = districts[i];
    if (Math.abs(d.x-world.x)>320 || Math.abs(d.z-world.z)>320) continue;
    const visitor = toLocal(i,world);
    const distance = Math.hypot(visitor.x,Math.max(0,visitor.z,-70-visitor.z));
    if (distance>245) continue;
    let record = t.life.records[i];
    if (!record) {
      record = t.life.records[i] = arrive(t,s.session.config,i);
      record.pending = -i*.011;
    }
    record.pending += dt;
    const interval = distance<28 ? 1/15 : distance<92 ? 1/8 : 1/5;
    if (record.pending+1e-8 < interval) continue;
    if (driving) {
      const yaw = t.ride.parked[t.ride.active].yaw - d.yaw;
      visitor.dx = -Math.sin(yaw);
      visitor.dz = -Math.cos(yaw);
    }
    advanceDistrict(record,s.elapsed,record.pending,visitor,driving);
    record.pending = 0;
  }
}

// Transform the street origin only. Every vehicle, person and collider
// keeps its coordinates in its own street, including during a host swap.
export function inDistrictFrame(record, host) {
  const local = toLocal(host, districts[record.index]);
  record.x = local.x;
  record.y = local.y;
  record.z = local.z;
  record.yaw = districts[record.index].yaw - districts[host].yaw;
  return record;
}

// Rotation and translation into the player's current frame. The distance is
// to the entire avenue, so a crowd is also visible from its far entrance.
export function visibleDistricts(s) {
  const t = s.tour;
  if (!t?.life) return [];
  const { records, visible } = t.life;
  visible.length = 0;
  const world = toWorld(t.district,s.player);
  for (const r of records) {
    if (!r || (!t.walking && r.index===t.district)) continue;
    const eye = toLocal(r.index,world);
    r.distance = Math.hypot(eye.x,Math.max(0,eye.z,-70-eye.z));
    if (r.distance>245) continue;
    visible.push(inDistrictFrame(r, t.district));
  }
  return visible.sort((a,b)=>a.distance-b.distance || a.index-b.index);
}

export function slideBay(prev, p, margin, body, halfWidth, halfDepth) {
  const c = Math.cos(body.yaw), s = Math.sin(body.yaw);
  const side = halfWidth + margin, end = halfDepth + margin;
  const dx = p.x-body.x, dz = p.z-body.z;
  let x = c*dx - s*dz, z = s*dx + c*dz;
  if (Math.abs(x)>=side || Math.abs(z)>=end) return;
  const px = prev.x-body.x, pz = prev.z-body.z;
  const u = c*px-s*pz, v = s*px+c*pz;
  // Slide along the rotated body, keeping the tangent of the input step.
  // Allow the player to escape if the bay streamed in around them.
  if (Math.abs(u)>=side-1e-6) x = Math.sign(u)*side;
  else if (Math.abs(v)>=end-1e-6) z = Math.sign(v)*end;
  else return;
  p.x = body.x + c*x + s*z;
  p.z = body.z - s*x + c*z;
  return true;
}

function aroundBody(t, index, from, p, kart, body, halfWidth, halfDepth) {
  const prev = toLocal(index,toWorld(t.district,from));
  if (!slideBay(prev,p,kart ? .78 : .34,body,halfWidth,halfDepth)) return;
  return walkCity(t.district,from,toLocal(t.district,toWorld(index,p)),true);
}

// Keep the visible parked bodies solid while the camera is in a different
// district frame. Use the same shoulder clearance as the active lane, but
// allow passing around the outside when the pavement actually continues.
export function clearBays(t, from, next, kart=false) {
  if (!t.life) return next;
  const world = toWorld(t.district,next);
  for (const r of t.life.records) {
    if (!r) continue;
    const p = toLocal(r.index,world);
    if (Math.abs(p.y)>1 || p.z< -78) continue;
    if (p.z<0) {
      for (let i=0;i<2;i++) {
        const van=i ? custodyBayFor(r.index) : vanPose(r.van,r.index);
        if (Math.abs(p.x-van.x)>4 || Math.abs(p.z-van.z)>5) continue;
        const moved = aroundBody(t,r.index,from,p,kart,van,van.halfWidth,van.halfDepth);
        if (moved) return moved;
      }
    }
    // The driveway is around the corner, outside the main gathering lane.
    if (p.z>2 || Math.abs(p.x)>(r.index===toptaniIndex ? 70 : 12)) continue;
    const margin=kart ? .78 : .34;
    const widthVan=mediaBay.halfWidth+margin,endVan=mediaBay.halfDepth+margin;
    if (Math.abs(p.x-mediaBay.x)<widthVan && Math.abs(p.z-mediaBay.z)<endVan) {
      const prev=toLocal(r.index,toWorld(t.district,from));
      if (Math.abs(prev.x-mediaBay.x)>=widthVan-1e-6) p.x=mediaBay.x+Math.sign(prev.x-mediaBay.x)*widthVan;
      else if (Math.abs(prev.z-mediaBay.z)>=endVan-1e-6) p.z=mediaBay.z+Math.sign(prev.z-mediaBay.z)*endVan;
      else continue;
      return walkCity(t.district,from,toLocal(t.district,toWorld(r.index,p)),true);
    }
    for (const car of r.trucks) {
      if (car.offStreet || car.state==='refill' || car.visible===false ||
          Math.abs(p.x-car.x)>5 || Math.abs(p.z-car.z)>5) continue;
      // Include the outer trim in the nearest-body test. The old fixed
      // bay rectangle extended into the aisle at parallel kerbs.
      const moved=aroundBody(t,r.index,from,p,kart,car,1.38,3.5);
      if (moved) return moved;
    }
  }
  return next;
}
